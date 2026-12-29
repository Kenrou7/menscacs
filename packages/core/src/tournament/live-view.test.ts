import { describe, expect, it } from 'vitest';
import { liveViewOf, parseTournamentServerMessage } from './live-view';
import { recordResult, startRun, withdraw } from './run';
import { makeIds } from './test-helpers';

const NAMES = { p0: 'ana', p1: 'beto', p2: 'carla', p3: 'dani' };

function started() {
  return startRun({ system: 'swiss', rounds: 2, seeds: makeIds(4), breakMs: 1000 }, 100, (() => {
    let n = 0;
    return () => `g${++n}`;
  })()).state;
}

describe('liveViewOf', () => {
  it('usa nombres de usuario, nunca ids, y marca la partida en curso de quien mira', () => {
    const state = started();
    const view = liveViewOf({ state, names: NAMES, viewer: 'p0', now: 500 });
    const text = JSON.stringify(view);
    expect(text).not.toMatch(/"p[0-3]"/);
    expect(view).toMatchObject({ phase: 'playing', round: 1, totalRounds: 2, serverNow: 500, nextRoundAt: null });
    const mine = view.rounds[0]?.games.find((g) => g.white === 'ana' || g.black === 'ana');
    expect(view.viewer).toEqual({ currentGameId: mine?.gameId, withdrawn: false });
    expect(view.standings).toHaveLength(4);
  });

  it('sin sesión o con la partida terminada no hay partida en curso; un retirado figura como tal', () => {
    let state = started();
    expect(liveViewOf({ state, names: NAMES, viewer: null, now: 1 }).viewer.currentGameId).toBeNull();
    const [first] = state.rounds[0]?.games ?? [];
    state = recordResult(state, first?.gameId ?? '', 'draw', 2);
    const done = liveViewOf({ state, names: NAMES, viewer: first?.white ?? null, now: 3 });
    expect(done.viewer.currentGameId).toBeNull();
    state = withdraw(state, 'p3', 4).state;
    const view = liveViewOf({ state, names: NAMES, viewer: 'p3', now: 5 });
    expect(view.viewer.withdrawn).toBe(true);
    expect(view.standings.find((row) => row.username === 'dani')?.withdrawn).toBe(true);
  });
});

describe('parseTournamentServerMessage', () => {
  it('entiende estado y error y descarta lo demás', () => {
    expect(parseTournamentServerMessage('{"type":"state","live":{}}')).toEqual({ type: 'state', live: {} });
    expect(parseTournamentServerMessage('{"type":"error","code":"not_found"}')).toEqual({ type: 'error', code: 'not_found' });
    expect(parseTournamentServerMessage('{"type":"state"}')).toBeNull();
    expect(parseTournamentServerMessage('no es json')).toBeNull();
    expect(parseTournamentServerMessage('3')).toBeNull();
  });
});
