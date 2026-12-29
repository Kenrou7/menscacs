import { roundRobinSchedule } from './round-robin';
import type { RunGame, TournamentRunState } from './run';
import { computeStandings, type StandingRow } from './standings';
import type { PlayerId, TournamentBye, TournamentGame } from './types';
import type { TournamentLiveView, TournamentServerMessage } from './view';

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

/** Tabla de posiciones del torneo en juego. El punto libre solo suma en suizo. */
export function standingsOf(state: TournamentRunState): StandingRow[] {
  const byes: TournamentBye[] =
    state.system === 'swiss' ? state.rounds.flatMap((r) => (r.bye === null ? [] : [{ round: r.round, player: r.bye }])) : [];
  return computeStandings({
    system: state.system,
    seeds: state.seeds,
    games: fixtureGames(state),
    byes,
    withdrawn: state.withdrawn,
    cycles: state.cycles,
  });
}

const nameOf = (names: Readonly<Record<PlayerId, string>>, id: PlayerId): string => names[id] ?? '?';

function ongoingGame(state: TournamentRunState, viewer: PlayerId | null): RunGame | undefined {
  if (viewer === null || state.phase !== 'playing') return undefined;
  return state.rounds.at(-1)?.games.find((g) => g.result === null && (g.white === viewer || g.black === viewer));
}

/** Lo propio de quien mira: se calcula aparte para armar la parte común una sola vez por cambio. */
export function viewerOf(state: TournamentRunState, viewer: PlayerId | null): TournamentLiveView['viewer'] {
  return {
    currentGameId: ongoingGame(state, viewer)?.gameId ?? null,
    withdrawn: viewer !== null && state.withdrawn.includes(viewer),
  };
}

/**
 * Vista pública del torneo en juego. `names` pasa de id de jugador a nombre de usuario y `viewer` es el
 * id de quien mira (o null): los ids no salen de acá.
 */
export function liveViewOf(args: {
  state: TournamentRunState;
  names: Readonly<Record<PlayerId, string>>;
  viewer: PlayerId | null;
  now: number;
}): TournamentLiveView {
  const { state, names, viewer, now } = args;
  const withdrawn = new Set(state.withdrawn);
  return {
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    nextRoundAt: state.nextRoundAt,
    finishedAt: state.finishedAt,
    serverNow: now,
    rounds: state.rounds.map((r) => ({
      round: r.round,
      startedAt: r.startedAt,
      bye: r.bye === null ? null : nameOf(names, r.bye),
      games: r.games.map((g) => ({
        gameId: g.gameId,
        white: nameOf(names, g.white),
        black: nameOf(names, g.black),
        result: g.result,
      })),
    })),
    standings: standingsOf(state).map((row) => ({
      rank: row.rank,
      username: nameOf(names, row.player),
      points: row.points,
      played: row.played,
      withdrawn: withdrawn.has(row.player),
      annulled: row.annulled,
      tiebreaks: row.tiebreaks,
    })),
    viewer: viewerOf(state, viewer),
  };
}

/** Valida lo mínimo de un mensaje del servidor; lo que no se entiende se descarta. */
export function parseTournamentServerMessage(raw: string): TournamentServerMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (record.type === 'state' && typeof record.live === 'object' && record.live !== null) {
    return { type: 'state', live: record.live as TournamentLiveView };
  }
  if (record.type === 'error' && typeof record.code === 'string') {
    return { type: 'error', code: record.code as Extract<TournamentServerMessage, { type: 'error' }>['code'] };
  }
  return null;
}
