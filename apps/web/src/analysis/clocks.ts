import type { Color, LiveGameView } from '@menscacs/core';

/**
 * Lo que le quedaba a cada color en la posición `index` (0 = inicial; `n` = tras la jugada `n`).
 * Sin jugadas de un color vale el tiempo con el que empezó; después, el reloj que dejó su última jugada.
 */
export function clocksAt(view: LiveGameView, index: number): Record<Color, number> {
  const base = view.timeControl.baseMinutes * 60_000;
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
