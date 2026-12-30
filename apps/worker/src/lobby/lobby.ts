import {
  addEntry,
  dropStale,
  emptyLobby,
  endGame,
  LOBBY_GRACE_MS,
  lobbyViewFor,
  nextWithdrawal,
  normalizeLobby,
  removeEntry,
  setCorrespondence,
  startGame,
  syncPresence,
  waitingLiveEntryOf,
  withdrawAbsent,
  type CorrespondenceEntry,
  type LiveEntry,
  type LobbyEntry,
  type LobbyMessage,
  type LobbyState,
} from '@menscacs/core';
import { defaultDeps, type Deps, type Env } from '../env';
import { USER_HEADER, type RoomContext, type RoomSocket } from '../game/room';
import { json } from '../http';

const STATE_KEY = 'lobby';

export interface RemoveBody {
  gameId: string;
}

export interface StartBody {
  gameId: string;
  live: LiveEntry;
}

/**
 * Un único Durable Object con las partidas que esperan rival (abiertas y desafíos) y los
 * sockets de quienes miran. Cada cambio le llega a cada socket ya personalizado.
 */
export class Lobby {
  constructor(
    private readonly ctx: RoomContext,
    // Cloudflare construye el objeto con (estado, entorno); el entorno no se usa acá.
    _env: Env,
    private readonly deps: Deps = defaultDeps,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const route = `${request.method} ${new URL(request.url).pathname}`;
    switch (route) {
      case 'POST /add':
        return this.add((await request.json()) as LobbyEntry);
      case 'POST /remove':
        return this.remove(((await request.json()) as RemoveBody).gameId);
      case 'POST /start': {
        const body = (await request.json()) as StartBody;
        await this.change((state) => startGame(state, body.gameId, body.live));
        return json({ ok: true });
      }
      case 'POST /correspondence': {
        const entry = (await request.json()) as CorrespondenceEntry;
        await this.change((state) => setCorrespondence(state, entry));
        return json({ ok: true });
      }
      case 'POST /end':
        return this.end(((await request.json()) as RemoveBody).gameId);
      case 'GET /ws':
        return this.upgrade(request);
      default:
        return json({ ok: false, error: 'not_found' }, 404);
    }
  }

  private async load(): Promise<LobbyState> {
    const stored = await this.ctx.storage.get<Parameters<typeof normalizeLobby>[0]>(STATE_KEY);
    return stored ? normalizeLobby(stored) : emptyLobby();
  }

  /** Quiénes tienen algún socket abierto; `leaving` es el que se está cerrando. */
  private presentUsers(leaving?: RoomSocket): Set<string> {
    const present = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === leaving) continue;
      const attachment = ws.deserializeAttachment() as { userId?: string | null } | null;
      if (attachment?.userId) present.add(attachment.userId);
    }
    return present;
  }

  /** Aplica la presencia y los plazos vencidos, guarda lo que cambió y reprograma la alarma. */
  private async settle(
    stored: LobbyState,
    desired: LobbyState = stored,
    leaving?: RoomSocket,
  ): Promise<LobbyState> {
    const now = this.deps.now();
    const next = dropStale(
      withdrawAbsent(syncPresence(desired, this.presentUsers(leaving), now), now, LOBBY_GRACE_MS),
      now,
    );
    // Las conexiones de quien solo mira no escriben: el storage cuenta cada escritura.
    const changed = JSON.stringify(next) !== JSON.stringify(stored);
    if (changed) await this.ctx.storage.put(STATE_KEY, next);
    const deadline = nextWithdrawal(next, LOBBY_GRACE_MS);
    if (deadline !== null) await this.ctx.storage.setAlarm(deadline);
    else if (changed) await this.ctx.storage.deleteAlarm();
    return next;
  }

  private async change(update: (state: LobbyState) => LobbyState): Promise<void> {
    const stored = await this.load();
    this.broadcast(await this.settle(stored, update(stored)));
  }

  private async add(entry: LobbyEntry): Promise<Response> {
    // Una sola con reloj esperando por persona; se decide acá adentro para que no haya carreras.
    // La entrada con el mismo id es la misma partida: la reemplaza. Correspondencia no tiene tope.
    const existing = entry.timeControl.kind === 'clock' ? waitingLiveEntryOf(await this.load(), entry.creatorUserId) : null;
    if (existing && existing.gameId !== entry.gameId) {
      return json({ ok: false, error: 'already_waiting', gameId: existing.gameId }, 409);
    }
    await this.change((state) => addEntry(state, entry));
    return json({ ok: true });
  }

  private async remove(gameId: string): Promise<Response> {
    // Las partidas por link no están en el lobby: no hay nada que difundir.
    if ((await this.load()).entries.some((entry) => entry.gameId === gameId)) {
      await this.change((state) => removeEntry(state, gameId));
    }
    return json({ ok: true });
  }

  private async end(gameId: string): Promise<Response> {
    // El aviso de fin puede repetirse (reintento del registro): solo se difunde si había algo.
    const { live, correspondence } = await this.load();
    if ([...live, ...correspondence].some((entry) => entry.gameId === gameId)) {
      await this.change((state) => endGame(state, gameId));
    }
    return json({ ok: true });
  }

  private async upgrade(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return json({ ok: false, error: 'upgrade_required' }, 426);
    }
    const pair = new WebSocketPair();
    await this.connect(pair[1] as unknown as RoomSocket, request.headers.get(USER_HEADER));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** Acepta el socket con hibernación y le manda la lista; sin sesión (`userId` null) solo ve las abiertas. */
  async connect(ws: RoomSocket, userId: string | null): Promise<void> {
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ userId });
    const before = await this.load();
    const state = await this.settle(before);
    // Si venció algún plazo, el resto también tiene que enterarse.
    if (state.entries.length === before.entries.length && state.live.length === before.live.length) {
      this.sendView(ws, state);
    } else {
      this.broadcast(state);
    }
  }

  async webSocketClose(ws: RoomSocket): Promise<void> {
    try {
      ws.close(1000, 'closed');
    } catch {
      // Ya estaba cerrado: no hay nada que hacer.
    }
    await this.afterLeave(ws);
  }

  async webSocketError(ws: RoomSocket): Promise<void> {
    await this.afterLeave(ws);
  }

  /** Arranca el plazo de gracia de quien se fue; si vuelve a conectar antes, no pasa nada. */
  private async afterLeave(ws: RoomSocket): Promise<void> {
    const stored = await this.load();
    this.broadcast(await this.settle(stored, stored, ws));
  }

  async alarm(): Promise<void> {
    this.broadcast(await this.settle(await this.load()));
  }

  private broadcast(state: LobbyState): void {
    for (const ws of this.ctx.getWebSockets()) this.sendView(ws, state);
  }

  private sendView(ws: RoomSocket, state: LobbyState): void {
    const attachment = ws.deserializeAttachment() as { userId?: string | null } | null;
    const message: LobbyMessage = { type: 'lobby', ...lobbyViewFor(state, attachment?.userId ?? null) };
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Socket que se cerró entre medio: se limpia solo en webSocketClose.
    }
  }
}
