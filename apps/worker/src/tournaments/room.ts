import {
  advance,
  correctResult,
  deletedUserName,
  liveViewOf,
  recordResult,
  startRun,
  viewerOf,
  withdraw,
  type RunGame,
  type TournamentApiErrorCode,
  type TournamentLiveView,
  type TournamentRunState,
  type TournamentServerMessage,
} from '@menscacs/core';
import { randomToken } from '../crypto';
import { deletedAmong, organizerDeleted } from '../deleted';
import { defaultDeps, type Deps, type Env } from '../env';
import { callRoom } from '../game/gateway';
import { USER_HEADER, type RoomContext, type RoomSocket, type TournamentGameBody } from '../game/room';
import { json } from '../http';
import { startInLobby } from '../lobby/routes';
import { type CorrectBody, type ResultBody, type RoomPlayer, type StartBody, type WithdrawBody } from './gateway';
import { changeStatus } from './store';

/** Si crear una partida o cerrar el torneo en D1 falla, la alarma lo reintenta pasado este tiempo. */
export const TOURNAMENT_RETRY_MS = 30_000;

const STATE_KEY = 'tournament';

/** Lo que guarda la sala: la configuración congelada y la máquina de rondas (JSON plano). */
interface RoomRecord {
  id: string;
  timeControl: StartBody['timeControl'];
  handicap: StartBody['handicap'];
  /** En el orden inicial. */
  players: RoomPlayer[];
  run: TournamentRunState;
  /** Partidas de la ronda cuya creación todavía no se confirmó. */
  pending: RunGame[];
  /** El estado `finished` ya quedó en D1. */
  closed: boolean;
}

const fail = (error: TournamentApiErrorCode): Response => json({ ok: false, error });

const newGameId = (): string => randomToken(9);

/**
 * Un Durable Object por torneo: lanza las partidas de cada ronda, anota los resultados que le avisan las
 * partidas y pasa de ronda con una alarma. Nada depende de que alguien esté conectado.
 */
export class TournamentRoom {
  /** Los cambios se atienden de a uno: dos resultados a la vez no se pisan. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly ctx: RoomContext,
    private readonly env: Env,
    private readonly deps: Deps = defaultDeps,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const route = `${request.method} ${new URL(request.url).pathname}`;
    switch (route) {
      case 'POST /start':
        return this.exclusive(async () => this.start((await request.json()) as StartBody));
      case 'POST /result':
        return this.exclusive(async () => this.result((await request.json()) as ResultBody));
      case 'POST /correct':
        return this.exclusive(async () => this.correct((await request.json()) as CorrectBody));
      case 'POST /withdraw':
        return this.withdraw((await request.json()) as WithdrawBody);
      case 'GET /view':
        return this.view(request.headers.get(USER_HEADER));
      case 'GET /ws':
        return this.upgrade(request);
      default:
        return fail('not_found');
    }
  }

  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const turn = this.queue.then(job);
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  private load(): Promise<RoomRecord | undefined> {
    return this.ctx.storage.get<RoomRecord>(STATE_KEY);
  }

  /** Empieza el torneo con la ronda 1; si ya empezó no hace nada (la acción puede repetirse). */
  private async start(body: StartBody): Promise<Response> {
    if (await this.load()) return json({ ok: true });
    const now = this.deps.now();
    const config = { system: body.system, rounds: body.rounds, seeds: body.players.map((p) => p.userId), breakMs: body.breakMinutes * 60_000 };
    const step = startRun(config, now, newGameId);
    const record: RoomRecord = {
      id: body.id,
      timeControl: body.timeControl,
      handicap: body.handicap,
      players: body.players,
      run: step.state,
      pending: step.launched,
      closed: false,
    };
    await this.commit(record, now);
    return json({ ok: true });
  }

  /** Resultado de una partida; repetido o ajeno no cambia nada. */
  private async result(body: ResultBody): Promise<Response> {
    const record = await this.load();
    if (!record) return fail('not_found');
    const now = this.deps.now();
    const run = recordResult(record.run, body.gameId, body.result, now);
    if (run !== record.run) await this.commit({ ...record, run }, now);
    return json({ ok: true });
  }

  /**
   * El organizador corrige el resultado de una partida terminada. Solo cambia el torneo (tabla, cruces y
   * rondas que falten): el registro de la partida, en su propio Durable Object y en D1, queda como estaba.
   */
  private async correct(body: CorrectBody): Promise<Response> {
    const record = await this.load();
    if (!record) return fail('not_started');
    const now = this.deps.now();
    const step = correctResult(record.run, body.gameId, body.result, body.by, now);
    if (!step.ok) return fail(step.error);
    if (step.state !== record.run) await this.commit({ ...record, run: step.state }, now);
    return json({ ok: true });
  }

  /**
   * El retiro se anota con el torneo bloqueado, pero la partida en juego se abandona después: su resultado
   * vuelve a esta sala por `/result` y necesita el turno.
   */
  private async withdraw(body: WithdrawBody): Promise<Response> {
    const outcome = await this.exclusive(() => this.withdrawNow(body));
    if (outcome.ok && outcome.resign !== null) await this.resign(outcome.resign, body.userId);
    return outcome.ok ? json({ ok: true }) : fail(outcome.error);
  }

  private async withdrawNow(body: WithdrawBody): Promise<{ ok: true; resign: string | null } | { ok: false; error: TournamentApiErrorCode }> {
    const record = await this.load();
    if (!record) return { ok: false, error: 'not_started' };
    if (record.run.phase === 'finished') return { ok: false, error: 'already_finished' };
    if (!record.run.seeds.includes(body.userId)) return { ok: false, error: 'not_joined' };
    if (record.run.withdrawn.includes(body.userId)) return { ok: false, error: 'already_withdrawn' };
    const now = this.deps.now();
    const step = withdraw(record.run, body.userId, now);
    await this.commit({ ...record, run: step.state }, now);
    return { ok: true, resign: step.resign };
  }

  private async resign(gameId: string, userId: string): Promise<void> {
    try {
      const reply = await callRoom(this.env, gameId, '/resign', { method: 'POST', body: { userId } });
      // Que ya haya terminado está bien; si no existe todavía, pierde por tiempo al no presentarse.
      if (!reply.ok && reply.error !== 'game_over') console.error('tournament: no se pudo abandonar', gameId, reply.error);
    } catch (error) {
      console.error('tournament: falló el abandono de', gameId, error);
    }
  }

  private async view(userId: string | null): Promise<Response> {
    const record = await this.load();
    if (!record) return fail('not_found');
    return json({ ok: true, live: await this.liveView(record, this.deps.now(), userId, true) });
  }

  /** Cuentas eliminadas de este torneo: se consultan al cargar o conectar y se recuerdan para los difundidos. */
  private deleted: Set<string> | null = null;
  private organizerGone = false;

  /** Los nombres guardados al empezar, con la marca de "usuario eliminado" para quien borró su cuenta. */
  private async namesOf(record: RoomRecord, refresh: boolean): Promise<Record<string, string>> {
    if (refresh || this.deleted === null) {
      try {
        this.deleted = await deletedAmong(this.env.DB, record.players.map((p) => p.userId));
        this.organizerGone = await organizerDeleted(this.env.DB, record.id);
      } catch (error) {
        // Mostrar el nombre guardado es mejor que no mostrar el torneo.
        console.error('tournament: no se pudo consultar las cuentas eliminadas', record.id, error);
      }
    }
    return Object.fromEntries(
      record.players.map((p, i) => [p.userId, this.deleted?.has(p.userId) ? deletedUserName(i + 1) : p.username]),
    );
  }

  private async liveView(record: RoomRecord, now: number, userId: string | null, refresh: boolean): Promise<TournamentLiveView> {
    const names = await this.namesOf(record, refresh);
    const live = liveViewOf({ state: record.run, names, viewer: userId, now });
    if (!this.organizerGone) return live;
    // Las correcciones llevan el nombre del organizador de cuando las hizo.
    return { ...live, corrections: live.corrections.map((c) => ({ ...c, by: deletedUserName() })) };
  }

  private async upgrade(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('upgrade_required');
    const pair = new WebSocketPair();
    await this.connect(pair[1] as unknown as RoomSocket, request.headers.get(USER_HEADER));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /**
   * Acepta el socket con hibernación y le manda el estado completo. Antes de empezar el torneo no hay estado:
   * el socket queda esperando y recibe la vista apenas empieza.
   */
  async connect(ws: RoomSocket, userId: string | null): Promise<void> {
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ userId });
    const record = await this.load();
    if (!record) return this.send(ws, { type: 'error', code: 'not_started' });
    this.send(ws, { type: 'state', live: await this.liveView(record, this.deps.now(), userId, true) });
  }

  /** El cliente no manda nada: se ignora. */
  webSocketMessage(): void {}

  webSocketClose(ws: RoomSocket): void {
    try {
      ws.close(1000, 'closed');
    } catch {
      // Ya estaba cerrado: no hay nada que hacer.
    }
  }

  async alarm(): Promise<void> {
    await this.exclusive(async () => {
      const record = await this.load();
      if (record) await this.commit(record, this.deps.now());
    });
  }

  /**
   * Todo cambio pasa por acá: lanza la ronda si el descanso terminó, guarda ANTES de crear partidas (los ids
   * quedan guardados y crear es idempotente), cierra el torneo en D1, difunde y programa la alarma.
   */
  private async commit(initial: RoomRecord, now: number): Promise<void> {
    const step = advance(initial.run, now, newGameId);
    let record: RoomRecord = { ...initial, run: step.state, pending: [...initial.pending, ...step.launched] };
    await this.ctx.storage.put(STATE_KEY, record);
    const pending = await this.launchPending(record, now);
    const closed = record.closed || (await this.closeInD1(record));
    if (pending.length !== record.pending.length || closed !== record.closed) {
      record = { ...record, pending, closed };
      await this.ctx.storage.put(STATE_KEY, record);
    }
    await this.broadcast(record, now);
    await this.schedule(record, now);
  }

  /** Crea las partidas que faltan; las que fallan quedan pendientes para el reintento. */
  private async launchPending(record: RoomRecord, now: number): Promise<RunGame[]> {
    const failed: RunGame[] = [];
    for (const game of record.pending) {
      try {
        await this.launch(record, game, now);
      } catch (error) {
        console.error('tournament: no se pudo crear la partida', game.gameId, error);
        failed.push(game);
      }
    }
    return failed;
  }

  private async launch(record: RoomRecord, game: RunGame, now: number): Promise<void> {
    const startedAt = record.run.rounds.find((r) => r.round === game.round)?.startedAt ?? now;
    const player = (userId: string): TournamentGameBody['white'] => {
      const found = record.players.find((p) => p.userId === userId);
      if (!found) throw new Error(`launch: ${userId} no está en el torneo`);
      return found;
    };
    const body: TournamentGameBody = {
      id: game.gameId,
      timeControl: record.timeControl,
      handicap: record.handicap,
      white: player(game.white),
      black: player(game.black),
      tournament: { id: record.id, round: game.round },
      startedAt,
    };
    let reply = await callRoom(this.env, game.gameId, '/tournament', { method: 'POST', body });
    // Un reintento después de que la partida ya se había creado.
    if (!reply.ok && reply.error === 'already_exists') {
      reply = await callRoom(this.env, game.gameId, '/view', { method: 'GET' });
    }
    if (!reply.ok) throw new Error(`la partida respondió ${reply.error}`);
    // Una partida que ya terminó no se publica como en curso.
    if (reply.game.status === 'started') await startInLobby(this.env, reply.game);
  }

  private async closeInD1(record: RoomRecord): Promise<boolean> {
    if (record.run.phase !== 'finished') return false;
    try {
      await changeStatus(this.env.DB, record.id, 'started', 'finished');
      return true;
    } catch (error) {
      console.error('tournament: no se pudo cerrar el torneo en D1', record.id, error);
      return false;
    }
  }

  private async schedule(record: RoomRecord, now: number): Promise<void> {
    const retry = record.pending.length > 0 || (record.run.phase === 'finished' && !record.closed);
    const times = [retry ? now + TOURNAMENT_RETRY_MS : null, record.run.nextRoundAt].filter((t): t is number => t !== null);
    if (times.length === 0) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.min(...times));
  }

  /** Cada socket recibe su propia vista: `viewer.currentGameId` cambia de uno a otro. */
  private async broadcast(record: RoomRecord, now: number): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const common = await this.liveView(record, now, null, false);
    for (const ws of sockets) {
      const userId = (ws.deserializeAttachment() as { userId?: string | null } | null)?.userId ?? null;
      this.send(ws, { type: 'state', live: { ...common, viewer: viewerOf(record.run, userId) } });
    }
  }

  private send(ws: RoomSocket, message: TournamentServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Socket que se cerró entre medio: se limpia solo en webSocketClose.
    }
  }
}
