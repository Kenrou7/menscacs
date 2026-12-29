import { describe, expect, it } from 'vitest';
import { TournamentError } from './errors';
import { roundRobinSchedule } from './round-robin';
import { makeIds } from './test-helpers';

describe('roundRobinSchedule', () => {
  it('rechaza menos de 2 jugadores, repetidos y vueltas inválidas', () => {
    expect(() => roundRobinSchedule(['a'])).toThrow(TournamentError);
    expect(() => roundRobinSchedule(['a', 'a'])).toThrow(TournamentError);
    expect(() => roundRobinSchedule(['a', 'b'], 3 as 1)).toThrow(TournamentError);
  });

  it('con 4 jugadores arma 3 rondas conocidas', () => {
    const rounds = roundRobinSchedule(['a', 'b', 'c', 'd']);
    expect(rounds.map((r) => r.pairings.length)).toEqual([2, 2, 2]);
    expect(rounds.every((r) => r.bye === null)).toBe(true);
  });

  for (const cycles of [1, 2] as const) {
    for (let n = 2; n <= 12; n++) {
      it(`n=${n}, ${cycles} vuelta(s): todos contra todos y colores parejos`, () => {
        const ids = makeIds(n);
        const rounds = roundRobinSchedule(ids, cycles);
        const perCycle = n % 2 === 0 ? n - 1 : n;
        expect(rounds).toHaveLength(perCycle * cycles);
        expect(rounds.map((r) => r.round)).toEqual(rounds.map((_, i) => i + 1));

        const meetings = new Map<string, number>();
        const whites = new Map(ids.map((id) => [id, 0]));
        const blacks = new Map(ids.map((id) => [id, 0]));
        const rests = new Map(ids.map((id) => [id, 0]));
        for (const round of rounds) {
          const seen = new Set<string>();
          for (const { white, black } of round.pairings) {
            for (const id of [white, black]) {
              expect(seen.has(id)).toBe(false);
              seen.add(id);
            }
            const key = [white, black].sort().join('|');
            meetings.set(key, (meetings.get(key) ?? 0) + 1);
            whites.set(white, (whites.get(white) ?? 0) + 1);
            blacks.set(black, (blacks.get(black) ?? 0) + 1);
          }
          if (round.bye) {
            expect(seen.has(round.bye)).toBe(false);
            seen.add(round.bye);
            rests.set(round.bye, (rests.get(round.bye) ?? 0) + 1);
          }
          expect(seen.size).toBe(n);
          expect(round.bye === null).toBe(n % 2 === 0);
        }
        expect(meetings.size).toBe((n * (n - 1)) / 2);
        for (const count of meetings.values()) expect(count).toBe(cycles);
        for (const id of ids) {
          const gap = Math.abs((whites.get(id) ?? 0) - (blacks.get(id) ?? 0));
          expect(gap).toBeLessThanOrEqual(cycles === 1 ? 1 : 0);
          if (n % 2 === 1) expect(rests.get(id)).toBe(cycles);
        }
      });
    }
  }
});
