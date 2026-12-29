import type { Color, LiveGameView } from '@menscacs/core';
import { baseMs } from '../game/clockDisplay';

/**
 * Lo que le quedaba a cada color en la posición `index` (0 = inicial; `n` = tras la jugada `n`).
 * Sin jugadas de un color vale el tiempo con el que empezó; después, el reloj que dejó su última jugada.
 * Por correspondencia no hay relojes que mostrar: `null`.
 */
export function clocksAt(view: LiveGameView, index: number): Record<Color, number> | null {
  if (view.timeControl.kind === 'correspondence') return null;
  const base = baseMs(view);
  const clocks: Record<Color, number> = {
    white: view.startingMs?.white ?? base,
    black: view.startingMs?.black ?? base,
  };
  const shown = Math.min(Math.max(0, index), view.moves.length);
  for (let i = 0; i < shown; i++) {
    const move = view.moves[i];
    if (move) clocks[i % 2 === 0 ? 'white' : 'black'] = move.clockMs;
  }
  return clocks;
}
