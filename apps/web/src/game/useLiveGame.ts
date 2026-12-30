import type { ClientMessage, LiveErrorCode, LiveGameView } from '@menscacs/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clockOffset } from './clockDisplay';
import {
  browserSocket,
  browserTimers,
  createConnection,
  gameSocketUrl,
  parseServerMessage,
  type Connection,
  type ConnectionStatus,
} from './connection';
import { extendPositions, type Position } from './replay';

/** Estados en los que la partida ya no cambia: se cierra la conexión. */
const GAME_OVER: readonly LiveGameView['status'][] = ['finished', 'aborted', 'declined', 'cancelled'];

/** Último estado recibido, con lo que hace falta para mostrarlo sin recalcular. */
export interface Snapshot {
  view: LiveGameView;
  /** Hora del servidor menos la local, medida al recibirlo. */
  offset: number;
  /** Hora local al recibirlo: el reloj nunca muestra un instante anterior. */
  receivedAt: number;
  positions: Position[];
}

export interface ServerError {
  code: LiveErrorCode;
  /** Distingue dos errores iguales seguidos. */
  n: number;
}

export interface LiveGame {
  snapshot: Snapshot | null;
  status: ConnectionStatus;
  /** Se reconectó hace un momento: se avisa unos segundos. */
  restored: boolean;
  notFound: boolean;
  error: ServerError | null;
  /** Se mandó una jugada y todavía no hay respuesta: no se permite otra. */
  pending: boolean;
  send: (message: ClientMessage) => void;
}

const RESTORED_MS = 3_000;
const ERROR_MS = 4_000;

/** Conexión en vivo con una partida; se cierra al terminar la partida o al salir de la pantalla. */
export function useLiveGame(id: string): LiveGame {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [restored, setRestored] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<ServerError | null>(null);
  const [pending, setPending] = useState(false);
  const connection = useRef<Connection | null>(null);
  const errors = useRef(0);

  useEffect(() => {
    let previous: ConnectionStatus = 'connecting';
    const conn = createConnection({
      url: gameSocketUrl(id, window.location),
      connect: browserSocket,
      timers: browserTimers,
      parse: parseServerMessage,
      onStatus: (next) => {
        setStatus(next);
        setRestored(previous === 'reconnecting' && next === 'open');
        previous = next;
      },
      onMessage: (message) => {
        setPending(false);
        if (message.type === 'error') {
          if (message.code === 'not_found') {
            setNotFound(true);
            conn.close();
          } else {
            errors.current += 1;
            setError({ code: message.code, n: errors.current });
          }
          return;
        }
        const { game } = message;
        const receivedAt = Date.now();
        setSnapshot((old) => ({
          view: game,
          offset: clockOffset(game.serverNow, receivedAt),
          receivedAt,
          positions: extendPositions(old?.positions ?? [], game.moves),
        }));
        if (GAME_OVER.includes(game.status)) conn.close();
      },
    });
    connection.current = conn;
    // Si la partida no existe el servidor rechaza el WebSocket con un 404 que el navegador no deja ver:
    // se pregunta por HTTP para distinguirlo de una conexión caída (y no reintentar para siempre).
    const abort = new AbortController();
    fetch(`/api/games/${encodeURIComponent(id)}`, { signal: abort.signal })
      .then((response) => {
        if (response.status !== 404) return;
        setNotFound(true);
        conn.close();
      })
      .catch(() => {
        // Sin red: ya lo muestra el aviso de conexión.
      });
    return () => {
      abort.abort();
      conn.close();
      connection.current = null;
    };
  }, [id]);

  useEffect(() => {
    if (!restored) return;
    const timer = setTimeout(() => setRestored(false), RESTORED_MS);
    return () => clearTimeout(timer);
  }, [restored]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), ERROR_MS);
    return () => clearTimeout(timer);
  }, [error]);

  const send = useCallback((message: ClientMessage): void => {
    if (connection.current?.send(message) && message.type === 'move') setPending(true);
  }, []);

  return { snapshot, status, restored, notFound, error, pending, send };
}
