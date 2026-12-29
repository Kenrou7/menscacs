import { describe, expect, it } from 'vitest';
import { roundRobinSchedule } from './round-robin';
import { computeStandings } from './standings';
import type { StandingRow } from './standings';
import { makeIds, mulberry32, randomResult, simulateSwiss } from './test-helpers';
import type { GameResult, TournamentGame } from './types';

const ids4 = ['A', 'B', 'C', 'D'];
const g = (white: string, black: string, result: GameResult | null, round = 1): TournamentGame => ({
  round,
  white,
  black,
  result,
});
const summary = (rows: StandingRow[]) => rows.map((r) => [r.player, r.rank, r.points]);

describe('computeStandings: americano', () => {
  it('desempata por resultado entre los empatados', () => {
    // A: gana a B y C, pierde con D = 2. B: pierde con A, gana a C y D = 2.
    // C: pierde con A y B, gana a D = 1. D: gana a A, pierde con B y C = 1.
    // A y B (2): entre ellos ganó A (1 a 0). C y D (1): entre ellos ganó C.
    const games = [
      g('A', 'B', 'white'),
      g('A', 'C', 'white'),
      g('D', 'A', 'white'),
      g('B', 'C', 'white'),
      g('B', 'D', 'white'),
      g('C', 'D', 'white'),
    ];
    const rows = computeStandings({ system: 'round-robin', seeds: ids4, games, byes: [], withdrawn: [] });
    expect(summary(rows)).toEqual([['A', 1, 2], ['B', 2, 2], ['C', 3, 1], ['D', 4, 1]]);
    expect(rows[0]?.tiebreaks.headToHead).toBe(1);
    expect(rows[1]?.tiebreaks.headToHead).toBe(0);
  });

  it('con igual resultado entre ellos desempata Sonneborn-Berger', () => {
    // A-B tablas; A gana a C y pierde con D: A = 0,5 + 1 + 0 = 1,5.
    // B: tablas con A, pierde con C, gana a D: 0,5 + 0 + 1 = 1,5.
    // C: pierde con A, gana a B, gana a D = 2. D: gana a A, pierde con B y C = 1.
    // A y B empatan en 1,5 y entre ellos sacaron 0,5 cada uno.
    // SB de A = 0,5×1,5 (B) + 1×2 (C) + 0×1 (D) = 2,75.
    // SB de B = 0,5×1,5 (A) + 0×2 (C) + 1×1 (D) = 1,75. Queda A antes que B.
    const games = [
      g('A', 'B', 'draw'),
      g('A', 'C', 'white'),
      g('D', 'A', 'white'),
      g('B', 'C', 'black'),
      g('B', 'D', 'white'),
      g('C', 'D', 'white'),
    ];
    const rows = computeStandings({ system: 'round-robin', seeds: ids4, games, byes: [], withdrawn: [] });
    expect(summary(rows)).toEqual([['C', 1, 2], ['A', 2, 1.5], ['B', 3, 1.5], ['D', 4, 1]]);
    expect(rows[1]?.tiebreaks.sonnebornBerger).toBe(2.75);
    expect(rows[2]?.tiebreaks.sonnebornBerger).toBe(1.75);
  });

  it('empate total: comparten puesto (1, 1, 1, 4)', () => {
    // A gana a B, B gana a C, C gana a A y los tres ganan a D: 2, 2, 2, 0.
    // Entre ellos 1 cada uno; SB de cada uno = 2 (rival ganado) + 0 (D) = 2.
    const games = [
      g('A', 'B', 'white'),
      g('B', 'C', 'white'),
      g('C', 'A', 'white'),
      g('A', 'D', 'white'),
      g('B', 'D', 'white'),
      g('C', 'D', 'white'),
    ];
    const rows = computeStandings({ system: 'round-robin', seeds: ids4, games, byes: [], withdrawn: [] });
    expect(summary(rows)).toEqual([['A', 1, 2], ['B', 1, 2], ['C', 1, 2], ['D', 4, 0]]);
  });

  it('el descanso del americano no suma', () => {
    const rows = computeStandings({
      system: 'round-robin',
      seeds: ['A', 'B', 'C'],
      games: [g('A', 'B', 'draw')],
      byes: [{ round: 1, player: 'C' }],
      withdrawn: [],
    });
    expect(rows.find((r) => r.player === 'C')?.points).toBe(0);
  });

  it('retirado con la mitad o más jugada: pierde las que faltan', () => {
    // A jugó 2 de 3 (≥ 1,5). A-D sin resultado: gana D por retiro.
    // A: 1 (B) + 0,5 (C) = 1,5. B: 0 + 1 (C) = 1. C: 0,5 + 0 = 0,5. D: 1.
    // B y D empatan en 1 sin partida entre ellos: SB de D = 1×1,5 (A) = 1,5
    // y SB de B = 1×0,5 (C) = 0,5, así que D queda antes.
    const games = [
      g('A', 'B', 'white'),
      g('A', 'C', 'draw'),
      g('A', 'D', null),
      g('B', 'C', 'white'),
      g('B', 'D', null),
      g('C', 'D', null),
    ];
    const rows = computeStandings({ system: 'round-robin', seeds: ids4, games, byes: [], withdrawn: ['A'] });
    expect(rows.map((r) => [r.player, r.points])).toEqual([['A', 1.5], ['D', 1], ['B', 1], ['C', 0.5]]);
    expect(rows.find((r) => r.player === 'D')?.played).toBe(1);
    expect(rows.every((r) => !r.annulled)).toBe(true);
  });

  it('retirado con menos de la mitad: sus partidas se anulan y va al final', () => {
    // A jugó 1 de 3 (< 1,5): se descarta A-B. B: 1 (C) + 0,5 (D) = 1,5.
    // C: 0 + 0 (D le ganó) = 0. D: 0,5 + 1 = 1,5. B y D empatan y comparten
    // el puesto: entre ellos 0,5 cada uno y SB = 0,5×1,5 + 1×0 = 0,75 ambos.
    const games = [
      g('A', 'B', 'white'),
      g('A', 'C', null),
      g('A', 'D', null),
      g('B', 'C', 'white'),
      g('B', 'D', 'draw'),
      g('C', 'D', 'black'),
    ];
    const rows = computeStandings({ system: 'round-robin', seeds: ids4, games, byes: [], withdrawn: ['A'] });
    expect(summary(rows)).toEqual([['B', 1, 1.5], ['D', 1, 1.5], ['C', 3, 0], ['A', 4, 0]]);
    expect(rows[3]).toMatchObject({ annulled: true, played: 0 });
  });

  it('rechaza jugadores desconocidos', () => {
    expect(() =>
      computeStandings({ system: 'round-robin', seeds: ['A'], games: [g('A', 'Z', 'draw')], byes: [], withdrawn: [] }),
    ).toThrow();
  });
});

describe('computeStandings: suizo', () => {
  it('Buchholz y Sonneborn-Berger con punto libre', () => {
    // R1: A gana a B, C-D tablas, E libre. R2: A gana a C, E gana a B, D libre.
    // Puntos: A 2, B 0, C 0,5, D 0,5 + 1 = 1,5, E 1 + 1 = 2.
    // A: Buchholz = B 0 + C 0,5 = 0,5; SB = 1×0 + 1×0,5 = 0,5.
    // E: Buchholz = B 0 (el libre suma 0) = 0; SB = 1×0 = 0.
    // C: Buchholz = D 1,5 + A 2 = 3,5; SB = 0,5×1,5 + 0×2 = 0,75.
    // D: Buchholz = C 0,5; SB = 0,5×0,5 = 0,25. B: Buchholz = 2 + 2 = 4; SB = 0.
    // A y E empatan en 2: Buchholz 0,5 contra 0 → A primero.
    const rows = computeStandings({
      system: 'swiss',
      seeds: ['A', 'B', 'C', 'D', 'E'],
      games: [
        g('A', 'B', 'white', 1),
        g('C', 'D', 'draw', 1),
        g('A', 'C', 'white', 2),
        g('E', 'B', 'white', 2),
      ],
      byes: [
        { round: 1, player: 'E' },
        { round: 2, player: 'D' },
      ],
      withdrawn: [],
    });
    expect(summary(rows)).toEqual([['A', 1, 2], ['E', 2, 2], ['D', 3, 1.5], ['C', 4, 0.5], ['B', 5, 0]]);
    const by = Object.fromEntries(rows.map((r) => [r.player, r.tiebreaks]));
    expect(by.A).toEqual({ buchholz: 0.5, sonnebornBerger: 0.5 });
    expect(by.E).toEqual({ buchholz: 0, sonnebornBerger: 0 });
    expect(by.C).toEqual({ buchholz: 3.5, sonnebornBerger: 0.75 });
    expect(by.D).toEqual({ buchholz: 0.5, sonnebornBerger: 0.25 });
    expect(by.B).toEqual({ buchholz: 4, sonnebornBerger: 0 });
  });

  it('un retirado en suizo sigue en la tabla con lo que jugó', () => {
    const rows = computeStandings({
      system: 'swiss',
      seeds: ['A', 'B'],
      games: [g('A', 'B', 'white')],
      byes: [],
      withdrawn: ['B'],
    });
    expect(summary(rows)).toEqual([['A', 1, 1], ['B', 2, 0]]);
    expect(rows[1]?.annulled).toBe(false);
  });
});

describe('computeStandings: simulaciones', () => {
  function checkRanks(rows: StandingRow[]) {
    rows.forEach((row, i) => {
      if (row.annulled) return;
      const prev = rows[i - 1];
      if (prev && !prev.annulled) {
        expect(row.points).toBeLessThanOrEqual(prev.points);
        expect(row.rank === prev.rank || row.rank === i + 1).toBe(true);
        expect(row.rank).toBeGreaterThanOrEqual(prev.rank);
      } else {
        expect(row.rank).toBe(1);
      }
    });
  }

  it('americano con resultados al azar: puntos y puestos coherentes', () => {
    const rng = mulberry32(7);
    for (let n = 2; n <= 12; n++) {
      for (const cycles of [1, 2] as const) {
        const seeds = makeIds(n);
        const games = roundRobinSchedule(seeds, cycles).flatMap((r) =>
          r.pairings.map((p) => ({ round: r.round, ...p, result: randomResult(rng) as GameResult | null })),
        );
        const rows = computeStandings({ system: 'round-robin', seeds, games, byes: [], withdrawn: [], cycles });
        expect(rows).toHaveLength(n);
        expect(rows.reduce((s, r) => s + r.points, 0)).toBe(games.length);
        expect(rows.reduce((s, r) => s + r.played, 0)).toBe(games.length * 2);
        checkRanks(rows);
      }
    }
  });

  it('suizo simulado: la suma de puntos es partidas + puntos libres', () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 60; i++) {
      const n = 2 + Math.floor(rng() * 14);
      const sim = simulateSwiss(n, Math.min(n - 1, 6), rng, 0.1);
      const rows = computeStandings({
        system: 'swiss',
        seeds: sim.seeds,
        games: sim.games,
        byes: sim.byes,
        withdrawn: sim.withdrawn,
      });
      expect(rows.reduce((s, r) => s + r.points, 0)).toBe(sim.games.length + sim.byes.length);
      checkRanks(rows);
    }
  });
});
