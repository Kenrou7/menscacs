import { roundRobinSchedule } from './round-robin';
import type { TournamentRunState } from './run';
import { computeStandings, type StandingRow, type StandingsInput } from './standings';
import type { PlayerId, TournamentBye, TournamentGame } from './types';

const gameKey = (g: { round: number; white: PlayerId; black: PlayerId }): string => `${g.round}:${g.white}:${g.black}`;

/**
 * Partidas para `computeStandings`. En americano van todas las del fixture, también las que no se
 * lanzaron (sin resultado): hacen falta para darle al rival las que pierde un retirado.
 */
function fixtureGames(state: TournamentRunState): TournamentGame[] {
  const played = state.rounds.flatMap((r) => r.games);
  if (state.system === 'swiss') return played;
  const results = new Map(played.map((g) => [gameKey(g), g.result]));
  return roundRobinSchedule(state.seeds, state.cycles).flatMap((r) =>
    r.pairings.map((p) => ({ round: r.round, white: p.white, black: p.black, result: results.get(gameKey({ round: r.round, ...p })) ?? null })),
  );
}

/** Lo que alimenta la tabla y el cuadro de cruces: los dos se calculan igual. El punto libre solo suma en suizo. */
export function standingsInputOf(state: TournamentRunState): StandingsInput {
  const byes: TournamentBye[] =
    state.system === 'swiss' ? state.rounds.flatMap((r) => (r.bye === null ? [] : [{ round: r.round, player: r.bye }])) : [];
  return {
    system: state.system,
    seeds: state.seeds,
    games: fixtureGames(state),
    byes,
    withdrawn: state.withdrawn,
    cycles: state.cycles,
  };
}

/** Tabla de posiciones del torneo en juego. */
export function standingsOf(state: TournamentRunState): StandingRow[] {
  return computeStandings(standingsInputOf(state));
}
