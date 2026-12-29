import { TournamentError } from './errors';
import type { PlayerId, RoundPairings } from './types';

/**
 * Fixture americano con tablas de Berger (método del círculo): el último
 * queda fijo y los demás rotan. Con cantidad impar se suma un fantasma:
 * quien le toca descansa (`bye`) y no suma.
 *
 * Colores: la regla de paridad de abajo deja a cada jugador con
 * |blancas − negras| ≤ 1 en una vuelta (verificado por test para n = 2..12).
 * La segunda vuelta repite la primera con los colores cambiados, así que en
 * dos vueltas cada jugador queda con blancas y negras exactamente iguales.
 */
export function roundRobinSchedule(seeds: readonly PlayerId[], cycles: 1 | 2 = 1): RoundPairings[] {
  if (cycles !== 1 && cycles !== 2) throw new TournamentError('invalid_cycles');
  if (seeds.length < 2) throw new TournamentError('too_few_players');
  if (new Set(seeds).size !== seeds.length) throw new TournamentError('duplicate_player');

  const slots: (PlayerId | null)[] = [...seeds];
  if (slots.length % 2 === 1) slots.push(null); // el fantasma
  const size = slots.length;
  const at = (i: number): PlayerId | null => slots[i] ?? null;
  const fixed = at(size - 1);
  const ring = size - 1;

  const firstCycle: RoundPairings[] = [];
  for (let r = 0; r < ring; r++) {
    const round: RoundPairings = { round: r + 1, pairings: [], bye: null };
    const boards: [PlayerId | null, PlayerId | null][] = [];
    // En la ronda r se enfrentan i y j con i + j ≡ r (mod ring); si i = j,
    // juega contra el fijo. Con i < j, el de índice menor lleva blancas
    // cuando i + j es par; contra el fijo, blancas si i es par.
    for (let i = 0; i < ring; i++) {
      const j = (((r - i) % ring) + ring) % ring;
      if (i === j) boards.push(i % 2 === 0 ? [at(i), fixed] : [fixed, at(i)]);
      else if (i < j) boards.push((i + j) % 2 === 0 ? [at(i), at(j)] : [at(j), at(i)]);
    }
    for (const [white, black] of boards) {
      if (white === null) round.bye = black;
      else if (black === null) round.bye = white;
      else round.pairings.push({ white, black });
    }
    firstCycle.push(round);
  }
  if (cycles === 1) return firstCycle;

  const secondCycle = firstCycle.map((round) => ({
    round: round.round + firstCycle.length,
    pairings: round.pairings.map((p) => ({ white: p.black, black: p.white })),
    bye: round.bye,
  }));
  return [...firstCycle, ...secondCycle];
}
