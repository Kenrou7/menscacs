import type { Color } from '@menscacs/core';
import type { Snapshot } from '../game/useLiveGame';
import { useGameSounds } from './useGameSounds';

/**
 * No muestra nada: existe para que el reloj propio, que se actualiza varias veces por segundo
 * mientras corre, vuelva a dibujar solo este componente y no toda la pantalla de la partida.
 */
export function GameSounds({ snapshot, mine }: { snapshot: Snapshot; mine: Color | null }): null {
  useGameSounds(snapshot, mine);
  return null;
}
