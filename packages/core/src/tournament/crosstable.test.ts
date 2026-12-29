import { describe, expect, it } from 'vitest';
import { crosstableOf } from './crosstable';
import { liveViewOf } from './live-view';
import { advance, recordResult, startRun, withdraw, type TournamentRunState } from './run';
import { standingsOf } from './fixture';
import { makeIds } from './test-helpers';
import type { GameResult } from './types';

/** Juega el americano entero (descanso 0); `pick` decide cada resultado. */
function play(players: number, cycles: 1 | 2, pick: (white: string, black: string) => GameResult = () => 'white'): TournamentRunState {
  let n = 0;
  const newId = () => `g${++n}`;
  let { state, launched } = startRun({ system: 'round-robin', rounds: cycles, seeds: makeIds(players), breakMs: 0 }, 0, newId);
  while (state.phase !== 'finished') {
    for (const game of launched) state = recordResult(state, game.gameId, pick(game.white, game.black), 1);
    const step = advance(state, 1, newId);
    state = step.state;
    launched = step.launched;
  }
  return state;
}

describe('crosstableOf', () => {
  it('en suizo no hay cuadro', () => {
    const state = startRun({ system: 'swiss', rounds: 2, seeds: makeIds(4), breakMs: 0 }, 0, () => 'x').state;
    expect(crosstableOf(state)).toBeNull();
  });

  it('una vuelta: diagonal nula, una partida por cruce y puntos espejados, en el orden de la tabla', () => {
    // p0 le gana a todos, p1 a p2 y p3, p2 a p3.
    const state = play(4, 1, (white, black) => (white < black ? 'white' : 'black'));
    const table = crosstableOf(state);
    if (!table) throw new Error('se esperaba cuadro');
    expect(table.players).toEqual(standingsOf(state).map((r) => r.player));
    expect(table.players).toEqual(['p0', 'p1', 'p2', 'p3']);
    table.cells.forEach((row, i) =>
      row.forEach((cell, j) => {
        if (i === j) return expect(cell).toBeNull();
        expect(cell).toHaveLength(1);
        const mirror = table.cells[j]?.[i];
        expect((cell?.[0]?.score ?? 0) + (mirror?.[0]?.score ?? 0)).toBe(1);
        expect(cell?.[0]?.gameId).toBe(mirror?.[0]?.gameId);
        expect(cell?.[0]?.gameId).toEqual(expect.stringMatching(/^g\d+$/));
      }),
    );
    expect(table.cells[0]?.[1]?.[0]?.score).toBe(1);
    expect(table.cells[3]?.[0]?.[0]?.score).toBe(0);
  });

  it('dos vueltas: dos resultados por cruce, por ronda y con colores invertidos', () => {
    const state = play(3, 2, () => 'draw');
    const table = crosstableOf(state);
    if (!table) throw new Error('se esperaba cuadro');
    for (const [i, row] of table.cells.entries()) {
      for (const [j, cell] of row.entries()) {
        if (i === j) continue;
        expect(cell?.map((c) => c.score)).toEqual([0.5, 0.5]);
        expect(new Set(cell?.map((c) => c.gameId)).size).toBe(2);
      }
    }
  });

  it('lo que falta jugar queda vacío', () => {
    const state = startRun({ system: 'round-robin', rounds: 1, seeds: makeIds(4), breakMs: 0 }, 0, (() => {
      let n = 0;
      return () => `g${++n}`;
    })()).state;
    const table = crosstableOf(state);
    expect(table?.cells.flat().filter((c) => c !== null && c.length > 0)).toHaveLength(0);
  });

  /** Americano de 4 con descanso: se juegan `rounds` rondas (todas con tablas) y queda en el descanso. */
  function inBreak(rounds: number): TournamentRunState {
    let n = 0;
    const newId = () => `g${++n}`;
    let { state, launched } = startRun({ system: 'round-robin', rounds: 1, seeds: makeIds(4), breakMs: 1000 }, 0, newId);
    for (let round = 1; round <= rounds; round += 1) {
      for (const game of launched) state = recordResult(state, game.gameId, 'draw', 1);
      if (round === rounds) break;
      const step = advance(state, state.nextRoundAt ?? 0, newId);
      state = step.state;
      launched = step.launched;
    }
    return state;
  }

  it('las ganadas por retiro figuran sin partida', () => {
    // Jugó 2 de 3: pierde la que falta, que nunca se lanzó.
    const state = withdraw(inBreak(2), 'p0', 3).state;
    const table = crosstableOf(state);
    if (!table) throw new Error('se esperaba cuadro');
    const forfeits = table.cells.flat().flatMap((cell) => cell ?? []).filter((cell) => cell.gameId === null);
    expect(forfeits.map((cell) => cell.score).sort()).toEqual([0, 1]);
    const view = liveViewOf({ state, names: { p0: 'a', p1: 'b', p2: 'c', p3: 'd' }, viewer: null, now: 9 });
    expect(view.crosstable?.players).toEqual(view.standings.map((row) => row.username));
  });

  it('las partidas de un anulado no figuran y queda al final', () => {
    // Jugó 1 de 3: menos de la mitad.
    const state = withdraw(inBreak(1), 'p3', 3).state;
    const table = crosstableOf(state);
    if (!table) throw new Error('se esperaba cuadro');
    const col = table.players.indexOf('p3');
    expect(col).toBe(3);
    expect(table.cells[col]?.every((cell) => cell === null || cell.length === 0)).toBe(true);
    expect(table.cells.every((row) => row[col] === null || row[col]?.length === 0)).toBe(true);
  });
});
