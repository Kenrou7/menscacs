import { describe, expect, it } from 'vitest';
import { correctResult } from './correction';
import { liveViewOf } from './live-view';
import { advance, recordResult, startRun, type TournamentRunState } from './run';
import { makeIds } from './test-helpers';

const NAMES = { p0: 'ana', p1: 'beto', p2: 'carla', p3: 'dani' };

/** Americano de 4 con descanso 0: se juegan las rondas indicadas con las blancas ganando siempre. */
function played(rounds: number): TournamentRunState {
  let n = 0;
  const newId = () => `g${++n}`;
  let { state, launched } = startRun({ system: 'round-robin', rounds: 1, seeds: makeIds(4), breakMs: 0 }, 0, newId);
  for (let round = 1; round <= rounds; round += 1) {
    for (const game of launched) state = recordResult(state, game.gameId, 'white', round * 10);
    if (state.phase === 'break') {
      const step = advance(state, round * 10, newId);
      state = step.state;
      launched = step.launched;
    }
  }
  return state;
}

describe('correctResult', () => {
  it('rechaza una partida que no existe o sin terminar', () => {
    const state = played(0);
    expect(correctResult(state, 'nada', 'draw', 'org', 5)).toEqual({ ok: false, error: 'not_found' });
    expect(correctResult(state, 'g1', 'draw', 'org', 5)).toEqual({ ok: false, error: 'game_in_progress' });
  });

  it('el mismo resultado no cambia nada ni deja registro', () => {
    const state = played(1);
    const step = correctResult(state, 'g1', 'white', 'org', 99);
    expect(step.ok && step.state).toBe(state);
  });

  it('cambia el resultado y anota quién, cuándo y qué, sin tocar la fase ni lo emparejado', () => {
    const state = played(1);
    const first = state.rounds[0]?.games[0];
    const step = correctResult(state, 'g1', 'black', 'org', 99);
    if (!step.ok) throw new Error('se esperaba ok');
    expect(step.state.rounds[0]?.games[0]?.result).toBe('black');
    expect(step.state.rounds[0]?.games[1]?.result).toBe('white');
    expect(step.state.corrections).toEqual([
      { gameId: 'g1', round: 1, white: first?.white, black: first?.black, from: 'white', to: 'black', by: 'org', at: 99 },
    ]);
    expect(step.state).toMatchObject({ phase: state.phase, round: state.round, nextRoundAt: state.nextRoundAt });
    expect(step.state.rounds).toHaveLength(state.rounds.length);
    // Una segunda corrección se suma a la anterior.
    const again = correctResult(step.state, 'g1', 'draw', 'org', 120);
    expect(again.ok && again.state.corrections?.map((c) => [c.from, c.to])).toEqual([['white', 'black'], ['black', 'draw']]);
  });

  it('también corrige con el torneo terminado y sigue terminado', () => {
    const state = played(3);
    expect(state.phase).toBe('finished');
    const step = correctResult(state, 'g5', 'draw', 'org', 500);
    expect(step.ok && step.state).toMatchObject({ phase: 'finished', finishedAt: state.finishedAt });
  });

  it('un estado guardado antes, sin `corrections`, se corrige y se muestra', () => {
    const old = played(1);
    delete old.corrections;
    const before = liveViewOf({ state: old, names: NAMES, viewer: null, now: 1 });
    expect(before.corrections).toEqual([]);
    const step = correctResult(old, 'g1', 'draw', 'org', 7);
    if (!step.ok) throw new Error('se esperaba ok');
    const after = liveViewOf({ state: step.state, names: NAMES, viewer: null, now: 8 });
    expect(after.corrections).toHaveLength(1);
    expect(after.rounds[0]?.games.map((g) => g.corrected)).toEqual([true, false]);
    expect(after.standings.reduce((sum, row) => sum + row.points, 0)).toBe(2);
  });
});
