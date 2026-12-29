import type { TournamentRunState } from './run';
import type { GameResult } from './types';

export type CorrectionStep = { ok: true; state: TournamentRunState } | { ok: false; error: 'not_found' | 'game_in_progress' };

/**
 * El organizador corrige el resultado de una partida terminada y queda anotado quién, cuándo y qué cambió.
 * No rehace nada: la fase, la ronda y los emparejamientos ya hechos siguen igual (las rondas de suizo que
 * falten se arman con el resultado corregido). Dar el mismo resultado no cambia nada (mismo estado).
 */
export function correctResult(state: TournamentRunState, gameId: string, result: GameResult, by: string, now: number): CorrectionStep {
  const game = state.rounds.flatMap((r) => r.games).find((g) => g.gameId === gameId);
  if (!game) return { ok: false, error: 'not_found' };
  if (game.result === null) return { ok: false, error: 'game_in_progress' };
  if (game.result === result) return { ok: true, state };
  const rounds = state.rounds.map((r) => ({
    ...r,
    games: r.games.map((g) => (g.gameId === gameId ? { ...g, result } : g)),
  }));
  const correction = { gameId, round: game.round, white: game.white, black: game.black, from: game.result, to: result, by, at: now };
  return { ok: true, state: { ...state, rounds, corrections: [...(state.corrections ?? []), correction] } };
}
