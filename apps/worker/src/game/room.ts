import {
  applyAction,
  correspondenceEntryOf,
  cancelLiveGame,
  createLiveGame,
  createTournamentGame,
  declineLiveGame,
  joinLiveGame,
  nextDeadline,
  parseClientMessage,
  rematchOffer,
  settle,
  viewOf,
  type ClockControl,
  type Color,
  type HandicapConfig,
  type LiveErrorCode,
  type LiveGameState,
  type LiveInvitee,
  type LivePlayer,
  type LiveTournamentRef,
  type ServerMessage,
  type TimeControl,
} from '@menscacs/core';
import { defaultDeps, type Deps, type Env } from '../env';
import { json } from '../http';
import { endInLobby, setCorrespondenceInLobby } from '../lobby/routes';
import { reportTournamentResult } from '../tournaments/gateway';
import { DeletedNames } from './deleted-names';
import { declaredElos, recordGame } from './record';

/** Header interno: lo fija el Worker a partir de la sesión; el del cliente se descarta. */
export const USER_HEADER = 'x-menscacs-user-id';

/** Si D1 falla al registrar, la alarma vuelve a intentar pasado este tiempo. */
export const RECORD_RETRY_MS = 60_000;

const STATE_KEY = 'game';

export interface CreateBody {
  id: string;
  timeControl: TimeControl;
  handicap: HandicapConfig | null;
  creator: { userId: string; username: string };
  creatorColor: Color;
  invitee: LiveInvitee | null;
  /** Se publica en la lista de partidas abiertas. */
  listed: boolean;
}

/** Partida de una ronda de torneo: nace empezada, con los Elo congelados del torneo. */
export interface TournamentGameBody {
  id: string;
  timeControl: ClockControl;
  handicap: HandicapConfig | null;
  white: LivePlayer;
  black: LivePlayer;
  tournament: LiveTournamentRef;
  /** Inicio de la ronda: desde ahí corre el reloj de blancas, aunque la partida se arme más tarde. */
  startedAt: number;
}

export interface JoinBody {
  userId: string;
  username: string;
}

export interface DeclineBody {
  userId: string;
}

export interface RematchSetBody {
  id: string;
  /** Lo que quien pide creía que estaba guardado; si ya cambió, pierde la carrera. */
  previous: string | null;
}

/** Lo mínimo que se usa del contexto del Durable Object (para poder reemplazarlo en tests). */
export interface RoomSocket {
  send(data: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
  close(code?: number, reason?: string): void;
}

export interface RoomContext {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    setAlarm(scheduledTime: number): Promise<void>;
    deleteAlarm(): Promise<void>;
  };
  acceptWebSocket(ws: RoomSocket): void;
  getWebSockets(): RoomSocket[];
}

const fail = (error: LiveErrorCode): Response => json({ ok: false, error });

/** Un Durable Object por partida: jugadas, reloj y conexiones. */
export class GameRoom {
  private readonly names: DeletedNames;

  constructor(
    private readonly ctx: RoomContext,
    private readonly env: Env,
    private readonly deps: Deps = defaultDeps,
  ) {
    this.names = new DeletedNames(env.DB);
  }

  async fetch(request: Request): Promise<Response> {
    const route = `${request.method} ${new URL(request.url).pathname}`;
    switch (route) {
      case 'POST /create':
        return this.create((await request.json()) as CreateBody);
      case 'POST /tournament':
        return this.createForTournament((await request.json()) as TournamentGameBody);
      case 'POST /resign':
        return this.resign((await request.json()) as DeclineBody);
      case 'POST /join':
        return this.join((await request.json()) as JoinBody);
      case 'POST /decline':
        return this.decline((await request.json()) as DeclineBody);
      case 'POST /cancel':
        return this.cancel((await request.json()) as DeclineBody);
      case 'POST /rematch':
        return this.rematch((await request.json()) as DeclineBody);
      case 'POST /rematch/set':
        return this.setRematch((await request.json()) as RematchSetBody);
      case 'GET /view':
        return this.view();
      case 'GET /ws':
        return this.upgrade(request);
      default:
        return fail('not_found');
    }
  }

  private load(): Promise<LiveGameState | undefined> {
    return this.ctx.storage.get<LiveGameState>(STATE_KEY);
  }

  private async create(body: CreateBody): Promise<Response> {
    const now = this.deps.now();
    const { category } = createLiveGame({ ...body, now });
    // El Elo se lee antes de mirar el estado: así no hay esperas entre el chequeo y el guardado.
    const elos = await declaredElos(this.env.DB, [body.creator.userId], category);
    if (await this.load()) return fail('already_exists');
    const state = createLiveGame({ ...body, creator: { ...body.creator, elo: elos[body.creator.userId] }, now });
    await this.commit(state, now);
    return json({ ok: true, game: viewOf(state, now) });
  }

  /** Lo pide la sala del torneo al lanzar la ronda; repetirlo da `already_exists` y no pisa nada. */
  private async createForTournament(body: TournamentGameBody): Promise<Response> {
    if (await this.load()) return fail('already_exists');
    const { startedAt, ...params } = body;
    const state = createTournamentGame({ ...params, now: startedAt });
    await this.commit(state, this.deps.now());
    return json({ ok: true, game: viewOf(state, this.deps.now()) });
  }

  /** La sala del torneo abandona por quien se retira. */
  private async resign(body: DeclineBody): Promise<Response> {
    const loaded = await this.load();
    if (!loaded) return fail('not_found');
    const now = this.deps.now();
    const result = applyAction(loaded, body.userId, { type: 'resign' }, now);
    // Aunque se rechace, el estado asentado (bandera caída) se guarda como en un mensaje del socket.
    if (result.state !== loaded) await this.commit(result.state, now);
    return result.ok ? json({ ok: true, game: viewOf(result.state, now) }) : fail(result.error);
  }

  /** Los ingresos se atienden de a uno: solo uno puede ocupar el lugar libre, aunque lleguen a la vez. */
  private joining: Promise<unknown> = Promise.resolve();

  private join(body: JoinBody): Promise<Response> {
    const turn = this.joining.then(() => this.joinNow(body));
    this.joining = turn.catch(() => undefined);
    return turn;
  }

  private async joinNow(body: JoinBody): Promise<Response> {
    const first = await this.load();
    if (!first) return fail('not_found');
    const ids = [body.userId, first.players.white?.userId ?? first.players.black?.userId ?? ''];
    const elos = await declaredElos(this.env.DB, ids, first.category);
    // Se vuelve a leer: durante la consulta a D1 pudo entrar otra persona.
    const state = await this.load();
    if (!state) return fail('not_found');
    const now = this.deps.now();
    const result = joinLiveGame(state, { userId: body.userId, username: body.username }, elos, now);
    if (!result.ok) return fail(result.error);
    await this.commit(result.state, now);
    return json({ ok: true, game: viewOf(result.state, now) });
  }

  private async decline(body: DeclineBody): Promise<Response> {
    const state = await this.load();
    if (!state) return fail('not_found');
    const result = declineLiveGame(state, body.userId);
    if (!result.ok) return fail(result.error);
    const now = this.deps.now();
    // Rechazar dos veces no cambia nada: no hace falta guardar ni difundir de nuevo.
    if (result.state !== state) await this.commit(result.state, now);
    return json({ ok: true, game: viewOf(result.state, now) });
  }

  /** El creador retira su partida antes de que empiece. */
  private async cancel(body: DeclineBody): Promise<Response> {
    const state = await this.load();
    if (!state) return fail('not_found');
    const result = cancelLiveGame(state, body.userId);
    if (!result.ok) return fail(result.error);
    const now = this.deps.now();
    // Cancelar dos veces no cambia nada: no hace falta guardar ni difundir de nuevo.
    if (result.state !== state) await this.commit(result.state, now);
    return json({ ok: true, game: viewOf(result.state, now) });
  }

  private async rematch(body: DeclineBody): Promise<Response> {
    const state = await this.load();
    if (!state) return fail('not_found');
    const result = rematchOffer(state, body.userId);
    return result.ok ? json({ ok: true, rematch: result.offer }) : fail(result.error);
  }

  /** Compare-and-set del id de revancha: si los dos la piden a la vez, queda una sola. */
  private async setRematch(body: RematchSetBody): Promise<Response> {
    const state = await this.load();
    if (!state) return fail('not_found');
    const current = state.rematch ?? null;
    if (current !== body.previous) return json({ ok: true, rematch: current });
    // Solo se guarda el id: no cambia nada de lo que se ve, así que no se difunde ni se toca la alarma.
    await this.ctx.storage.put(STATE_KEY, { ...state, rematch: body.id });
    return json({ ok: true, rematch: body.id });
  }

  private async view(): Promise<Response> {
    const loaded = await this.load();
    if (!loaded) return fail('not_found');
    const now = this.deps.now();
    const { state, changed } = settle(loaded, now);
    if (changed) await this.commit(state, now);
    return json({ ok: true, game: await this.names.view(state, now, true) });
  }

  private async upgrade(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('upgrade_required');
    if (!(await this.load())) return fail('not_found');
    const pair = new WebSocketPair();
    await this.connect(pair[1] as unknown as RoomSocket, request.headers.get(USER_HEADER));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** Acepta el socket con hibernación y le manda el estado completo. */
  async connect(ws: RoomSocket, userId: string | null): Promise<void> {
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ userId });
    const loaded = await this.load();
    if (!loaded) return this.send(ws, { type: 'error', code: 'not_found' });
    const now = this.deps.now();
    const { state, changed } = settle(loaded, now);
    if (changed) await this.commit(state, now);
    this.send(ws, { type: 'state', game: await this.names.view(state, now, true) });
  }

  async webSocketMessage(ws: RoomSocket, message: string | ArrayBuffer): Promise<void> {
    const parsed = parseClientMessage(typeof message === 'string' ? message : null);
    if (!parsed.ok) return this.send(ws, { type: 'error', code: parsed.error });
    const loaded = await this.load();
    if (!loaded) return this.send(ws, { type: 'error', code: 'not_found' });
    const attachment = ws.deserializeAttachment() as { userId?: string | null } | null;
    const now = this.deps.now();
    const result = applyAction(loaded, attachment?.userId ?? null, parsed.value, now);
    if (result.ok) {
      await this.commit(result.state, now);
      return;
    }
    this.send(ws, { type: 'error', code: result.error });
    // El estado asentado (plazo vencido o bandera caída) se guarda y se difunde.
    if (result.state !== loaded) await this.commit(result.state, now);
    else this.send(ws, { type: 'state', game: await this.names.view(result.state, now, false) });
  }

  webSocketClose(ws: RoomSocket): void {
    try {
      ws.close(1000, 'closed');
    } catch {
      // Ya estaba cerrado: no hay nada que hacer.
    }
  }

  async alarm(): Promise<void> {
    const loaded = await this.load();
    if (!loaded) return;
    const now = this.deps.now();
    const { state, changed } = settle(loaded, now);
    if (changed) await this.commit(state, now);
    else await this.afterChange(state, now);
  }

  /** Guarda, difunde, registra si terminó y reprograma la alarma. */
  private async commit(state: LiveGameState, now: number): Promise<void> {
    await this.ctx.storage.put(STATE_KEY, state);
    await this.broadcast(state, now);
    await this.notifyCorrespondence(state);
    await this.afterChange(state, now);
  }

  /** Cada partida por correspondencia en curso le avisa al lobby de quién tiene el turno y hasta cuándo. */
  private async notifyCorrespondence(state: LiveGameState): Promise<void> {
    const entry = correspondenceEntryOf(state);
    if (!entry) return;
    try {
      await setCorrespondenceInLobby(this.env, entry);
    } catch (error) {
      // La jugada ya se guardó: el próximo cambio de turno vuelve a avisar.
      console.error('game: no se pudo avisar al lobby del turno', state.id, error);
    }
  }

  private async afterChange(state: LiveGameState, now: number): Promise<void> {
    const over = state.status === 'finished' || state.status === 'aborted';
    let recorded = state.recorded;
    if (over && !recorded) {
      try {
        await recordGame(this.env.DB, state);
        // Todos los pasos son idempotentes: si uno falla, el reintento los repite.
        await endInLobby(this.env, state.id);
        // Si es de torneo, el torneo se entera acá mismo: un fallo se reintenta con la alarma.
        await reportTournamentResult(this.env, state);
        recorded = true;
        // Se relee: entre medio pudo guardarse la revancha y no hay que pisarla.
        await this.ctx.storage.put(STATE_KEY, { ...((await this.load()) ?? state), recorded: true });
      } catch (error) {
        console.error('game: no se pudo registrar la partida o avisar al lobby', state.id, error);
      }
    }
    const deadline = over ? (recorded ? null : now + RECORD_RETRY_MS) : nextDeadline(state, now);
    if (deadline === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(deadline);
  }

  private async broadcast(state: LiveGameState, now: number): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const message: ServerMessage = { type: 'state', game: await this.names.view(state, now, false) };
    for (const ws of sockets) this.send(ws, message);
  }

  private send(ws: RoomSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Socket que se cerró entre medio: se limpia solo en webSocketClose.
    }
  }
}
