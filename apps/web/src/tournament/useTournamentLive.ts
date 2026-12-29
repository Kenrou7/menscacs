import { parseTournamentServerMessage, type TournamentLiveView, type TournamentServerMessage } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { clockOffset } from '../game/clockDisplay';
import {
  browserSocket,
  browserTimers,
  createConnection,
  tournamentSocketUrl,
  type ConnectionStatus,
} from '../game/connection';

/** Última vista del torneo recibida, con lo que hace falta para mostrar la cuenta regresiva. */
export interface LiveSnapshot {
  live: TournamentLiveView;
  /** Hora del servidor menos la local, medida al recibirla. */
  offset: number;
  /** Hora local al recibirla: la cuenta nunca muestra un instante anterior. */
  receivedAt: number;
}

/** La vista que vino con la carga del torneo, como si hubiera llegado por el WebSocket. */
export function snapshotOf(live: TournamentLiveView | null, receivedAt: number): LiveSnapshot | null {
  return live && { live, offset: clockOffset(live.serverNow, receivedAt), receivedAt };
}

export interface TournamentLive {
  snapshot: LiveSnapshot | null;
  status: ConnectionStatus;
  /** El servidor avisó que el torneo todavía no empezó (la conexión sigue abierta esperando). */
  waiting: boolean;
}

/**
 * Sigue el torneo por WebSocket (sin polling). Si se corta, reintenta; al reconectar el servidor manda el
 * estado completo. Con `enabled` en falso no conecta (por ejemplo, una partida que todavía se está jugando).
 */
export function useTournamentLive(id: string, enabled = true): TournamentLive {
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const connection = createConnection<TournamentServerMessage>({
      url: tournamentSocketUrl(id, window.location),
      connect: browserSocket,
      timers: browserTimers,
      parse: parseTournamentServerMessage,
      onStatus: setStatus,
      onMessage: (message) => {
        if (message.type === 'error') {
          setWaiting(message.code === 'not_started');
          return;
        }
        setWaiting(false);
        const receivedAt = Date.now();
        setSnapshot({ live: message.live, offset: clockOffset(message.live.serverNow, receivedAt), receivedAt });
      },
    });
    return () => connection.close();
  }, [id, enabled]);

  return { snapshot, status, waiting };
}
