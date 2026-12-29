import { describe, expect, it } from 'vitest';
import { applyAction, nextDeadline, settle } from './live-game';
import { rematchOffer } from './rematch';
import { createTournamentGame } from './tournament-game';
import { viewOf } from './view';

const T0 = 5_000_000;
const BASE = 5 * 60_000;

function round(handicap: { percentPerStep: number; eloPerStep: number } | null = null, elos = [1500, 1500]) {
  return createTournamentGame({
    id: 'g1',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    handicap,
    white: { userId: 'u1', username: 'ana', elo: elos[0] ?? 1500 },
    black: { userId: 'u2', username: 'beto', elo: elos[1] ?? 1500 },
    tournament: { id: 't1', round: 2 },
    now: T0,
  });
}

describe('partida de torneo', () => {
  it('nace empezada, con el reloj de blancas corriendo y sin plazo de primera jugada', () => {
    const state = round();
    expect(state).toMatchObject({ status: 'started', firstMoveDeadline: null, startedAt: T0 });
    expect(state.clock).toMatchObject({ running: 'white', since: T0 });
    expect(viewOf(state, T0).tournament).toEqual({ id: 't1', round: 2 });
  });

  it('aplica el handicap con el Elo congelado', () => {
    const state = round({ percentPerStep: 20, eloPerStep: 200 }, [2000, 1800]);
    expect(state.startingMs).toEqual({ white: 240_000, black: BASE });
  });

  it('la alarma es la caída de bandera de blancas y no hay anulación', () => {
    const state = round();
    expect(nextDeadline(state, T0 + 10_000)).toBe(T0 + BASE);
    expect(settle(state, T0 + 60_000).changed).toBe(false);
  });

  it('si blancas no se presenta pierde por tiempo', () => {
    const { state, changed } = settle(round(), T0 + BASE + 5_000);
    expect(changed).toBe(true);
    expect(state).toMatchObject({ status: 'finished', endedAt: T0 + BASE, result: { winner: 'black', reason: 'timeout' } });
  });

  it('la primera jugada de blancas mueve el reloj a negras y si negras no responde pierde por tiempo', () => {
    const moved = applyAction(round(), 'u1', { type: 'move', from: 'e2', to: 'e4' }, T0 + 20_000);
    if (!moved.ok) throw new Error(moved.error);
    expect(moved.state.clock?.running).toBe('black');
    const { state } = settle(moved.state, T0 + 20_000 + BASE);
    expect(state.result).toMatchObject({ winner: 'white', reason: 'timeout' });
  });

  it('no admite revancha', () => {
    const over = applyAction(round(), 'u1', { type: 'resign' }, T0 + 1000);
    if (!over.ok) throw new Error(over.error);
    expect(rematchOffer(over.state, 'u1')).toEqual({ ok: false, error: 'forbidden' });
  });
});
