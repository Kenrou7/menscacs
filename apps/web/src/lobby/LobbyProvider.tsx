import type { LobbyView } from '@menscacs/core';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  browserSocket,
  browserTimers,
  createConnection,
  lobbySocketUrl,
  type ConnectionStatus,
} from '../game/connection';
import { useSession } from '../session/useSession';
import { EMPTY_LOBBY, parseLobbyMessage } from './messages';

export interface LobbyState extends LobbyView {
  status: ConnectionStatus;
}

const LobbyContext = createContext<LobbyState>({ ...EMPTY_LOBBY, status: 'connecting' });

export const useLobby = (): LobbyState => useContext(LobbyContext);

/**
 * Una sola conexión al lobby para toda la app: con ella llegan los desafíos a cualquier página y
 * la lista de partidas abiertas. Se reconecta sola; al cambiar de identidad (ingresar o salir) se
 * abre de nuevo porque el servidor fija quién es cada socket al conectarlo.
 */
export function LobbyProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const [view, setView] = useState<LobbyView>(EMPTY_LOBBY);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const loading = session.status === 'loading';
  const user = session.status === 'ready' ? session.info.user : null;
  // Sin nombre elegido igual hay sesión: el servidor distingue "con cuenta" de "sin cuenta".
  const identity = user ? (user.username ?? '#') : '';

  useEffect(() => {
    // Hasta saber quién es no se conecta: abrir primero como anónimo y reabrir sería un viaje de más.
    if (loading) return;
    const connection = createConnection({
      url: lobbySocketUrl(window.location),
      connect: browserSocket,
      timers: browserTimers,
      parse: parseLobbyMessage,
      onStatus: setStatus,
      onMessage: ({ open, incoming, outgoing, live, correspondence }) =>
        setView({ open, incoming, outgoing, live, correspondence }),
    });
    return () => {
      connection.close();
      setView(EMPTY_LOBBY);
    };
  }, [loading, identity]);

  return <LobbyContext.Provider value={{ ...view, status }}>{children}</LobbyContext.Provider>;
}
