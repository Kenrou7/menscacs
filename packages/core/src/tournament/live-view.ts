import { crosstableOf } from './crosstable';
import { standingsOf } from './fixture';
import type { RunGame, TournamentRunState } from './run';
import type { PlayerId } from './types';
import type { TournamentLiveView, TournamentServerMessage } from './view';

export { standingsOf };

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
  const corrections = state.corrections ?? [];
  const corrected = new Set(corrections.map((c) => c.gameId));
  const table = crosstableOf(state);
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
        corrected: corrected.has(g.gameId),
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
    crosstable: table && { players: table.players.map((id) => nameOf(names, id)), cells: table.cells },
    corrections: corrections.map((c) => ({
      round: c.round,
      white: nameOf(names, c.white),
      black: nameOf(names, c.black),
      from: c.from,
      to: c.to,
      by: c.by,
      at: c.at,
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
