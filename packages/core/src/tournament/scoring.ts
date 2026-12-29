import type { Color, GameResult } from './types';

/** Puntos que obtiene el jugador de color `color` con ese resultado: 1, ½ o 0. */
export function resultScore(result: GameResult, color: Color): number {
  if (result === 'draw') return 0.5;
  return result === color ? 1 : 0;
}
