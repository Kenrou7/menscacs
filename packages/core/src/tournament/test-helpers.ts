import { buildSwissInput } from './swiss-state';
import { pairSwissRound } from './swiss';
import type { RelaxationLevel, SwissRoundInput, SwissRoundResult } from './swiss';
import type { GameResult, PlayerId, TournamentBye, TournamentGame } from './types';

/** PRNG determinista (mulberry32) para simulaciones reproducibles. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const makeIds = (n: number): PlayerId[] => Array.from({ length: n }, (_, i) => `p${i}`);

export function randomResult(rng: () => number): GameResult {
  const x = rng();
  return x < 0.4 ? 'white' : x < 0.8 ? 'black' : 'draw';
}

export interface SwissSimRound {
  input: SwissRoundInput;
  result: SwissRoundResult;
}

export interface SwissSim {
  seeds: PlayerId[];
  games: TournamentGame[];
  byes: TournamentBye[];
  withdrawn: PlayerId[];
  rounds: SwissSimRound[];
  levels: RelaxationLevel[];
}

/** Juega un suizo completo con resultados al azar y retiros ocasionales. */
export function simulateSwiss(
  n: number,
  roundCount: number,
  rng: () => number,
  withdrawProbability: number,
): SwissSim {
  const seeds = makeIds(n);
  const sim: SwissSim = { seeds, games: [], byes: [], withdrawn: [], rounds: [], levels: [] };
  for (let round = 1; round <= roundCount; round++) {
    if (rng() < withdrawProbability && seeds.length - sim.withdrawn.length > 2) {
      const left = seeds.filter((id) => !sim.withdrawn.includes(id));
      sim.withdrawn.push(left[Math.floor(rng() * left.length)] as PlayerId);
    }
    const input = buildSwissInput({ round, seeds, games: sim.games, byes: sim.byes, withdrawn: sim.withdrawn });
    const result = pairSwissRound(input);
    sim.rounds.push({ input, result });
    sim.levels.push(result.relaxation);
    for (const p of result.pairings) {
      sim.games.push({ round, white: p.white, black: p.black, result: randomResult(rng) });
    }
    if (result.bye) sim.byes.push({ round, player: result.bye });
  }
  return sim;
}
