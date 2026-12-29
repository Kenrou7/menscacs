import { describe, expect, it } from 'vitest';
import { RELAXATION_LEVELS, pairSwissRound } from './swiss';
import type { SwissPlayer } from './swiss';
import { buildSwissInput } from './swiss-state';
import { roundRobinSchedule } from './round-robin';
import { makeIds, mulberry32, simulateSwiss } from './test-helpers';
import type { TournamentGame } from './types';

const fresh = (id: string, seed: number): SwissPlayer => ({
  id,
  seed,
  score: 0,
  opponents: [],
  colors: [],
  hadBye: false,
});

describe('pairSwissRound: primera ronda', () => {
  it('6 jugadores: mitad superior contra inferior, el 1 con blancas', () => {
    const players = makeIds(6).map(fresh);
    const result = pairSwissRound({ round: 1, players: [...players].reverse() });
    expect(result).toEqual({
      pairings: [
        { white: 'p0', black: 'p3' },
        { white: 'p4', black: 'p1' },
        { white: 'p2', black: 'p5' },
      ],
      bye: null,
      relaxation: 0,
    });
  });

  it('5 jugadores: el último del orden queda libre', () => {
    const result = pairSwissRound({ round: 1, players: makeIds(5).map(fresh) });
    expect(result.bye).toBe('p4');
    expect(result.pairings).toEqual([
      { white: 'p0', black: 'p2' },
      { white: 'p3', black: 'p1' },
    ]);
  });
});

describe('pairSwissRound: rondas siguientes', () => {
  const round1: TournamentGame[] = [
    { round: 1, white: 'p0', black: 'p2', result: 'white' },
    { round: 1, white: 'p3', black: 'p1', result: 'black' },
  ];

  it('segunda ronda de 4: ganadores juntos y colores compensados', () => {
    const input = buildSwissInput({ round: 2, seeds: makeIds(4), games: round1, byes: [], withdrawn: [] });
    expect(pairSwissRound(input)).toEqual({
      pairings: [
        { white: 'p1', black: 'p0' },
        { white: 'p2', black: 'p3' },
      ],
      bye: null,
      relaxation: 0,
    });
  });

  it('cantidad impar: el punto libre va al último que no lo tuvo', () => {
    const games: TournamentGame[] = [{ round: 1, white: 'p0', black: 'p1', result: 'white' }];
    const input = buildSwissInput({
      round: 2,
      seeds: makeIds(3),
      games,
      byes: [{ round: 1, player: 'p2' }],
      withdrawn: [],
    });
    expect(pairSwissRound(input)).toEqual({
      pairings: [{ white: 'p2', black: 'p0' }],
      bye: 'p1',
      relaxation: 0,
    });
  });

  it('un retirado no se empareja más y sus partidas siguen contando', () => {
    const input = buildSwissInput({ round: 2, seeds: makeIds(4), games: round1, byes: [], withdrawn: ['p1'] });
    expect(input.players.map((p) => p.id)).not.toContain('p1');
    const result = pairSwissRound(input);
    const used = [...result.pairings.flatMap((p) => [p.white, p.black]), result.bye];
    expect(used.sort()).toEqual(['p0', 'p2', 'p3']);
    // p0 ganó en la ronda 1 y p3 perdió: sus puntajes se mantienen.
    expect(input.players.find((p) => p.id === 'p0')?.score).toBe(1);
  });

  it('es determinista', () => {
    const input = buildSwissInput({ round: 2, seeds: makeIds(4), games: round1, byes: [], withdrawn: [] });
    expect(pairSwissRound(input)).toEqual(pairSwissRound(input));
  });
});

describe('pairSwissRound: relajación', () => {
  it('niveles documentados', () => {
    expect(RELAXATION_LEVELS).toEqual(['strict', 'colors', 'byes', 'rematches']);
  });

  it('colors: dos jugadores que no pueden volver a llevar blancas', () => {
    const a: SwissPlayer = { ...fresh('a', 0), score: 2, opponents: ['x', 'y'], colors: ['white', 'white'] };
    const b: SwissPlayer = { ...fresh('b', 1), score: 2, opponents: ['z', 'w'], colors: ['white', 'white'] };
    const result = pairSwissRound({ round: 3, players: [a, b] });
    expect(result.relaxation).toBe(1);
    expect(result.pairings).toHaveLength(1);
  });

  it('byes: todos ya tuvieron punto libre pero no se enfrentaron', () => {
    const players: SwissPlayer[] = [
      { ...fresh('a', 0), score: 1, opponents: ['b'], colors: ['white'], hadBye: true },
      { ...fresh('b', 1), score: 0, opponents: ['a'], colors: ['black'], hadBye: true },
      { ...fresh('c', 2), score: 0.5, hadBye: true },
    ];
    expect(pairSwissRound({ round: 4, players })).toEqual({
      pairings: [{ white: 'c', black: 'a' }],
      bye: 'b',
      relaxation: 2,
    });
  });

  it('rematches: 4 jugadores en la ronda 4 ya se enfrentaron todos', () => {
    const ids = makeIds(4);
    const games: TournamentGame[] = roundRobinSchedule(ids).flatMap((r) =>
      r.pairings.map((p) => ({ round: r.round, ...p, result: 'draw' as const })),
    );
    const input = buildSwissInput({ round: 4, seeds: ids, games, byes: [], withdrawn: [] });
    const result = pairSwissRound(input);
    expect(result.relaxation).toBe(3);
    expect(result.pairings).toHaveLength(2);
    expect(result.bye).toBeNull();
  });

  it('con 2 jugadores siempre hay solución', () => {
    const a: SwissPlayer = { ...fresh('a', 0), score: 3, opponents: ['b', 'b', 'b'], colors: ['white', 'black', 'white'] };
    const b: SwissPlayer = { ...fresh('b', 1), score: 0, opponents: ['a', 'a', 'a'], colors: ['black', 'white', 'black'] };
    expect(pairSwissRound({ round: 4, players: [a, b] }).relaxation).toBe(3);
  });
});

describe('pairSwissRound: simulaciones', () => {
  const rng = mulberry32(2024);
  const sims = Array.from({ length: 200 }, () => {
    const n = 2 + Math.floor(rng() * 19);
    const rounds = 1 + Math.floor(rng() * Math.min(n - 1, 9));
    const withdraw = rng() < 0.5 ? 0.15 : 0;
    return { n, rounds, withdraw, sim: simulateSwiss(n, rounds, rng, withdraw) };
  });

  it('cada jugador activo aparece una sola vez por ronda', () => {
    for (const { sim } of sims) {
      for (const { input, result } of sim.rounds) {
        const used = [...result.pairings.flatMap((p) => [p.white, p.black]), ...(result.bye ? [result.bye] : [])];
        expect(used.sort()).toEqual(input.players.map((p) => p.id).sort());
      }
    }
  });

  it('niveles 0 y 1 no repiten rivales ni punto libre', () => {
    for (const { sim } of sims) {
      for (const { input, result } of sim.rounds) {
        if (result.relaxation > 1) continue;
        const byId = new Map(input.players.map((p) => [p.id, p]));
        for (const { white, black } of result.pairings) {
          expect(byId.get(white)?.opponents).not.toContain(black);
        }
        if (result.bye) expect(byId.get(result.bye)?.hadBye).toBe(false);
      }
    }
  });

  it('con nivel 0 en todas las rondas, |blancas − negras| ≤ 2 y nunca 3 colores seguidos', () => {
    for (const { sim } of sims) {
      if (sim.levels.some((l) => l !== 0)) continue;
      for (const id of sim.seeds) {
        const colors = sim.games
          .filter((g) => g.white === id || g.black === id)
          .map((g) => (g.white === id ? 'white' : 'black'));
        let balance = 0;
        let run = 0;
        for (let i = 0; i < colors.length; i++) {
          balance += colors[i] === 'white' ? 1 : -1;
          run = i > 0 && colors[i] === colors[i - 1] ? run + 1 : 1;
          expect(Math.abs(balance)).toBeLessThanOrEqual(2);
          expect(run).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('sin retiros y pocas rondas no hacen falta revanchas (nivel < 3)', () => {
    let checked = 0;
    for (const { n, rounds, withdraw, sim } of sims) {
      if (withdraw > 0 || rounds > Math.ceil(Math.log2(n)) + 1) continue;
      checked++;
      expect(Math.max(...sim.levels)).toBeLessThan(3);
    }
    expect(checked).toBeGreaterThan(10);
  });
});
