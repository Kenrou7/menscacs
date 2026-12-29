import type { ClientMessage, LiveErrorCode, LiveGameView, ServerMessage } from '@menscacs/core';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface SocketHandlers {
  onOpen: () => void;
  onMessage: (data: string) => void;
  onClose: () => void;
}

export interface SocketHandle {
  send: (data: string) => void;
  close: () => void;
}

/** Abre un WebSocket; se inyecta para probar la reconexión sin red. */
export type SocketFactory = (url: string, handlers: SocketHandlers) => SocketHandle;

export interface Timers {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

/** Esperas entre intentos: 0,5 s, 1 s, 2 s, 4 s y después siempre 5 s. */
export const RECONNECT_DELAYS_MS: readonly number[] = [500, 1_000, 2_000, 4_000, 5_000];

export interface ConnectionOptions<In = ServerMessage> {
  url: string;
  connect: SocketFactory;
  timers: Timers;
  onStatus: (status: ConnectionStatus) => void;
  /** Interpreta un mensaje crudo; lo que devuelve `null` se descarta. */
  parse: (raw: string) => In | null;
  onMessage: (message: In) => void;
  delays?: readonly number[];
}

export interface Connection {
  /** `false` si no hay conexión abierta: el mensaje no se manda ni se guarda. */
  send: (message: ClientMessage) => boolean;
  /** Cierra y no vuelve a conectar (la partida terminó o se salió de la pantalla). */
  close: () => void;
}

/** Valida lo mínimo de un mensaje del servidor; lo que no se entiende se descarta. */
export function parseServerMessage(raw: string): ServerMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (record.type === 'state' && typeof record.game === 'object' && record.game !== null) {
    return { type: 'state', game: record.game as LiveGameView };
  }
  if (record.type === 'error' && typeof record.code === 'string') {
    return { type: 'error', code: record.code as LiveErrorCode };
  }
  return null;
}

/**
 * Mantiene el WebSocket de una partida. Si se corta, reintenta con espera creciente; al reconectar el
 * servidor manda el estado completo, así que no hay que reconstruir nada del lado del cliente.
 */
export function createConnection<In = ServerMessage>(options: ConnectionOptions<In>): Connection {
  const { url, connect, timers, onStatus, onMessage, parse } = options;
  const delays = options.delays ?? RECONNECT_DELAYS_MS;
  let handle: SocketHandle | null = null;
  let timer: unknown = null;
  let attempt = 0;
  let status: ConnectionStatus = 'connecting';
  let stopped = false;

  function setStatus(next: ConnectionStatus): void {
    if (next === status) return;
    status = next;
    onStatus(next);
  }

  function scheduleReconnect(): void {
    setStatus('reconnecting');
    const delay = delays[Math.min(attempt, delays.length - 1)] ?? 0;
    attempt++;
    timer = timers.setTimeout(open, delay);
  }

  function open(): void {
    timer = null;
    // Los eventos de un socket que ya no es el actual se ignoran.
    let mine: SocketHandle | null = null;
    const isCurrent = (): boolean => !stopped && mine !== null && handle === mine;
    try {
      mine = connect(url, {
        onOpen: () => {
          if (!isCurrent()) return;
          attempt = 0;
          setStatus('open');
        },
        onMessage: (data) => {
          if (!isCurrent()) return;
          const message = parse(data);
          if (message) onMessage(message);
        },
        onClose: () => {
          if (!isCurrent()) return;
          handle = null;
          scheduleReconnect();
        },
      });
    } catch {
      scheduleReconnect();
      return;
    }
    handle = mine;
  }

  open();

  return {
    send(message) {
      if (status !== 'open' || !handle) return false;
      handle.send(JSON.stringify(message));
      return true;
    },
    close() {
      stopped = true;
      if (timer !== null) timers.clearTimeout(timer);
      timer = null;
      const current = handle;
      handle = null;
      current?.close();
      setStatus('closed');
    },
  };
}

/** WebSocket del navegador adaptado a `SocketFactory`. */
export const browserSocket: SocketFactory = (url, handlers) => {
  const socket = new WebSocket(url);
  socket.onopen = () => handlers.onOpen();
  socket.onmessage = (event) => {
    if (typeof event.data === 'string') handlers.onMessage(event.data);
  };
  socket.onclose = () => handlers.onClose();
  return { send: (data) => socket.send(data), close: () => socket.close() };
};

export const browserTimers: Timers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** `ws://` o `wss://` según la página, siempre al mismo origen. */
function socketUrl(path: string, location: { protocol: string; host: string }): string {
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${location.host}${path}`;
}

export const gameSocketUrl = (id: string, location: { protocol: string; host: string }): string =>
  socketUrl(`/api/games/${encodeURIComponent(id)}/ws`, location);

export const tournamentSocketUrl = (id: string, location: { protocol: string; host: string }): string =>
  socketUrl(`/api/tournaments/${encodeURIComponent(id)}/ws`, location);

export const lobbySocketUrl = (location: { protocol: string; host: string }): string =>
  socketUrl('/api/lobby/ws', location);
