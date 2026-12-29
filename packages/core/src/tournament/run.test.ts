import { describe, expect, it } from 'vitest';
import { standingsOf } from './live-view';
import { advance, recordResult, startRun, withdraw, type RunConfig, type RunGame, type TournamentRunState } from './run';
import { makeIds, mulberry32, randomResult } from './test-helpers';

const T0 = 1_000_000;
const BREAK = 60_000;

/** Ids de partida predecibles: g1, g2, ... */
function counter(): () => string {
  let n = 0;
  return () => `g${++n}`;
}

interface Played {
  state: TournamentRunState;
  /** Instante en que arrancó cada ronda. */
  starts: number[];
  all: RunGame[];
}

/** Juega todo el torneo con resultados al azar (semilla fija), avanzando el reloj por el descanso. */
function playAll(config: RunConfig, seed = 7): Played {
  const rng = mulberry32(seed);
  const newId = counter();
  let { state, launched } = startRun(config, T0, newId);
  let now = T0;
  const starts = [T0];
  const all = [...launched];
  while (state.phase !== 'finished') {
    for (const game of launched) {
      now += 1_000;
      state = recordResult(state, game.gameId, randomResult(rng), now);
    }
    if (state.phase === 'break') {
      now = state.nextRoundAt as number;
      const step = advance(state, now, newId);
      state = step.state;
      launched = step.launched;
      if (launched.length > 0) starts.push(now);
      all.push(...launched);
    }
  }
  return { state, starts, all };
}

const pairKey = (g: RunGame): string => [g.white, g.black].sort().join('-');

describe('torneo suizo de 5 jugadores', () => {
  const played = playAll({ system: 'swiss', rounds: 3, seeds: makeIds(5), breakMs: BREAK });

  it('juega las 3 rondas y termina', () => {
    expect(played.state.phase).toBe('finished');
    expect(played.state.rounds.map((r) => r.round)).toEqual([1, 2, 3]);
    expect(played.state.rounds.every((r) => r.games.length === 2)).toBe(true);
    expect(played.state.nextRoundAt).toBeNull();
    expect(played.state.finishedAt).not.toBeNull();
  });

  it('cada ronda arranca tras el descanso de la anterior', () => {
    expect(played.starts[1]).toBeGreaterThanOrEqual(played.starts[0] as number);
    expect(played.starts).toHaveLength(3);
  });

  it('todos tuvieron un punto libre a lo sumo una vez y nadie repite rival', () => {
    const byes = played.state.rounds.map((r) => r.bye);
    expect(byes.every((b) => b !== null)).toBe(true);
    expect(new Set(byes).size).toBe(3);
    expect(new Set(played.all.map(pairKey)).size).toBe(played.all.length);
  });

  it('la tabla reparte 9 puntos (6 de partidas y 3 de libres)', () => {
    const standings = standingsOf(played.state);
    expect(standings).toHaveLength(5);
    expect(standings.reduce((sum, row) => sum + row.points, 0)).toBe(9);
    expect(standings.every((row) => row.tiebreaks.buchholz !== undefined)).toBe(true);
  });
});

describe('torneo americano de 5 jugadores', () => {
  it('una vuelta: 5 rondas, todos contra todos y cada uno descansa una vez', () => {
    const { state, all } = playAll({ system: 'round-robin', rounds: 1, seeds: makeIds(5), breakMs: BREAK });
    expect(state.phase).toBe('finished');
    expect(state.rounds).toHaveLength(5);
    expect(all).toHaveLength(10);
    expect(new Set(all.map(pairKey)).size).toBe(10);
    expect(new Set(state.rounds.map((r) => r.bye)).size).toBe(5);
    // El descanso del americano no suma: 10 partidas, 10 puntos.
    expect(standingsOf(state).reduce((sum, row) => sum + row.points, 0)).toBe(10);
  });

  it('dos vueltas: 10 rondas y 20 partidas, con blancas y negras parejas', () => {
    const { state, all } = playAll({ system: 'round-robin', rounds: 2, seeds: makeIds(5), breakMs: 0 });
    expect(state.rounds).toHaveLength(10);
    expect(all).toHaveLength(20);
    for (const id of makeIds(5)) {
      const white = all.filter((g) => g.white === id).length;
      expect(white).toBe(4);
    }
    expect(standingsOf(state).reduce((sum, row) => sum + row.points, 0)).toBe(20);
  });
});

describe('avance de rondas', () => {
  const config: RunConfig = { system: 'swiss', rounds: 2, seeds: makeIds(4), breakMs: BREAK };

  it('arranca con la ronda 1 lanzada y las partidas sin resultado', () => {
    const { state, launched } = startRun(config, T0, counter());
    expect(state).toMatchObject({ phase: 'playing', round: 1, nextRoundAt: null });
    expect(launched.map((g) => g.gameId)).toEqual(['g1', 'g2']);
    expect(state.rounds[0]?.startedAt).toBe(T0);
  });

  it('el último resultado de la ronda abre el descanso y la ronda siguiente espera su hora', () => {
    const newId = counter();
    const { state, launched } = startRun(config, T0, newId);
    const half = recordResult(state, 'g1', 'white', T0 + 5_000);
    expect(half.phase).toBe('playing');
    const done = recordResult(half, 'g2', 'draw', T0 + 9_000);
    expect(done).toMatchObject({ phase: 'break', nextRoundAt: T0 + 9_000 + BREAK });
    expect(advance(done, T0 + 9_000 + BREAK - 1, newId).launched).toEqual([]);
    const next = advance(done, T0 + 9_000 + BREAK, newId);
    expect(next.state).toMatchObject({ phase: 'playing', round: 2, nextRoundAt: null });
    expect(next.launched).toHaveLength(2);
    expect(launched).toHaveLength(2);
  });

  it('sin descanso la ronda siguiente se puede lanzar en el mismo instante', () => {
    const newId = counter();
    const { state } = startRun({ ...config, breakMs: 0 }, T0, newId);
    const done = recordResult(recordResult(state, 'g1', 'white', T0 + 1), 'g2', 'black', T0 + 2);
    expect(done.nextRoundAt).toBe(T0 + 2);
    expect(advance(done, T0 + 2, newId).launched).toHaveLength(2);
  });

  it('repetir un resultado o mandar una partida ajena no cambia nada', () => {
    const { state } = startRun(config, T0, counter());
    const once = recordResult(state, 'g1', 'white', T0 + 1);
    expect(recordResult(once, 'g1', 'black', T0 + 2)).toBe(once);
    expect(recordResult(once, 'otra', 'draw', T0 + 2)).toBe(once);
    expect(once.rounds[0]?.games[0]?.result).toBe('white');
  });

  it('el estado es JSON plano', () => {
    const { state } = startRun(config, T0, counter());
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it('advance fuera del descanso no hace nada', () => {
    const { state } = startRun(config, T0, counter());
    expect(advance(state, T0 + 10 * BREAK, counter())).toEqual({ state, launched: [] });
  });
});

describe('retiros', () => {
  it('suizo: el retirado ya no se empareja y su partida en juego se devuelve para abandonarla', () => {
    const newId = counter();
    const { state } = startRun({ system: 'swiss', rounds: 3, seeds: makeIds(4), breakMs: 0 }, T0, newId);
    const ongoing = state.rounds[0]?.games[0] as RunGame;
    const step = withdraw(state, ongoing.white, T0 + 1);
    expect(step.resign).toBe(ongoing.gameId);
    const resolved = recordResult(recordResult(step.state, ongoing.gameId, 'black', T0 + 2), state.rounds[0]?.games[1]?.gameId as string, 'draw', T0 + 3);
    const next = advance(resolved, T0 + 3, newId);
    // Quedan 3 activos: una partida y un punto libre.
    expect(next.launched).toHaveLength(1);
    expect(next.launched.every((g) => g.white !== ongoing.white && g.black !== ongoing.white)).toBe(true);
    expect(next.state.rounds[1]?.bye).not.toBe(ongoing.white);
  });

  it('suizo: si quedan menos de 2 activos el torneo termina al cerrarse la ronda', () => {
    const newId = counter();
    const { state } = startRun({ system: 'swiss', rounds: 3, seeds: makeIds(2), breakMs: BREAK }, T0, newId);
    const game = state.rounds[0]?.games[0] as RunGame;
    const { state: out, resign } = withdraw(state, game.black, T0 + 1);
    expect(resign).toBe(game.gameId);
    expect(recordResult(out, game.gameId, 'white', T0 + 2)).toMatchObject({ phase: 'finished', finishedAt: T0 + 2 });
  });

  it('americano: no se lanzan las partidas futuras del retirado y su rival descansa', () => {
    const newId = counter();
    const { state } = startRun({ system: 'round-robin', rounds: 1, seeds: makeIds(4), breakMs: 0 }, T0, newId);
    // Retira antes de jugar la primera ronda: pierde todo y sus partidas no se lanzan más.
    const out = withdraw(state, 'p0', T0 + 1);
    const resigned = out.resign ? recordResult(out.state, out.resign, 'black', T0 + 2) : out.state;
    const rest = state.rounds[0]?.games.find((g) => g.gameId !== out.resign) as RunGame;
    let current = recordResult(resigned, rest.gameId, 'draw', T0 + 3);
    const launched: RunGame[] = [];
    while (current.phase === 'break') {
      const step = advance(current, current.nextRoundAt as number, newId);
      current = step.state;
      launched.push(...step.launched);
      for (const game of step.launched) current = recordResult(current, game.gameId, 'draw', T0 + 10);
    }
    expect(current.phase).toBe('finished');
    expect(launched.some((g) => g.white === 'p0' || g.black === 'p0')).toBe(false);
    // Jugó menos de la mitad (1 de 3): sus partidas se anulan en la tabla.
    expect(standingsOf(current).at(-1)).toMatchObject({ player: 'p0', annulled: true, points: 0 });
  });

  it('americano: quien jugó la mitad o más pierde las que faltan', () => {
    const newId = counter();
    let { state } = startRun({ system: 'round-robin', rounds: 1, seeds: makeIds(4), breakMs: 0 }, T0, newId);
    // Dos rondas con empate y después se retira p3, que ya jugó 2 de 3.
    for (let i = 0; i < 2; i++) {
      for (const game of state.rounds.at(-1)?.games ?? []) state = recordResult(state, game.gameId, 'draw', T0 + i);
      state = advance(state, state.nextRoundAt as number, newId).state;
    }
    const step = withdraw(state, 'p3', T0 + 50);
    state = step.state;
    for (const gameId of [step.resign, ...(state.rounds.at(-1)?.games ?? []).map((g) => g.gameId)]) {
      if (gameId) state = recordResult(state, gameId, 'black' as const, T0 + 60);
    }
    expect(state.phase).toBe('finished');
    const row = standingsOf(state).find((r) => r.player === 'p3');
    expect(row).toMatchObject({ annulled: false, played: 3 });
  });

  it('en el descanso, si no queda con quién jugar el torneo termina al retirarse', () => {
    const newId = counter();
    const { state } = startRun({ system: 'swiss', rounds: 3, seeds: makeIds(2), breakMs: BREAK }, T0, newId);
    const game = state.rounds[0]?.games[0] as RunGame;
    const broken = recordResult(state, game.gameId, 'draw', T0 + 1);
    expect(broken.phase).toBe('break');
    const step = withdraw(broken, 'p1', T0 + 2);
    expect(step).toMatchObject({ resign: null, state: { phase: 'finished', finishedAt: T0 + 2 } });
  });

  it('retirar a alguien dos veces o a un desconocido no cambia nada', () => {
    const { state } = startRun({ system: 'swiss', rounds: 2, seeds: makeIds(4), breakMs: 0 }, T0, counter());
    const once = withdraw(state, 'p1', T0).state;
    expect(withdraw(once, 'p1', T0).state).toBe(once);
    expect(withdraw(state, 'nadie', T0).state).toBe(state);
  });
});
