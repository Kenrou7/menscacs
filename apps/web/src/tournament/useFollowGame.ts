import { useEffect } from 'react';
import { navigate } from '../router/navigation';
import { gameToFollow } from './liveDisplay';

/**
 * Lleva a quien juega a su partida apenas el torneo se la asigna, sin que la busque.
 * `known` es la partida con la que ya estaba al abrir la pantalla: esa no cuenta como nueva.
 */
export function useFollowGame(currentGameId: string | null, known: string | null): void {
  useEffect(() => {
    const path = gameToFollow(currentGameId, known);
    if (path !== null) navigate(path);
  }, [currentGameId, known]);
}
