import {
  seedPlayers,
  type ClockControl,
  type HandicapConfig,
  type TimeCategory,
  type TournamentLiveView,
  type TournamentPlayerView,
  type TournamentSummary,
  type TournamentView,
} from '@menscacs/core';
import type { PlayerRow, SummaryRow, TournamentRow } from './store';

/**
 * Inscriptos en el orden inicial. Empezado, el orden congelado (`seed`); antes, por Elo
 * descendente con desempate por orden de inscripción (las filas ya vienen en ese orden).
 */
export function orderPlayers(rows: readonly PlayerRow[], started: boolean): PlayerRow[] {
  if (started) return [...rows].sort((a, b) => (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER));
  const byId = new Map(rows.map((row) => [row.user_id, row]));
  return seedPlayers(rows.map((row) => ({ id: row.user_id, elo: row.elo }))).map((id) => byId.get(id) as PlayerRow);
}

const toPlayerView = (row: PlayerRow): TournamentPlayerView => ({ username: row.username, elo: row.elo });

export function toSummary(row: SummaryRow): TournamentSummary {
  return {
    id: row.id,
    name: row.name,
    system: row.system,
    rounds: row.rounds,
    timeControl: JSON.parse(row.time_control) as ClockControl,
    category: row.category as TimeCategory,
    status: row.status,
    organizer: row.organizer_name,
    playerCount: row.player_count,
    createdAt: row.created_at,
  };
}

/** La vista pública; `viewerId` es el usuario de la sesión (si hay) y solo sirve para `viewer`. */
export function toView(
  row: TournamentRow,
  players: readonly PlayerRow[],
  viewerId: string | null,
  live: TournamentLiveView | null,
): TournamentView {
  return {
    id: row.id,
    name: row.name,
    system: row.system,
    rounds: row.rounds,
    timeControl: JSON.parse(row.time_control) as ClockControl,
    category: row.category as TimeCategory,
    breakMinutes: row.break_minutes,
    handicap: row.handicap === null ? null : (JSON.parse(row.handicap) as HandicapConfig),
    status: row.status,
    organizer: { username: row.organizer_name },
    players: orderPlayers(players, row.status === 'started' || row.status === 'finished').map(toPlayerView),
    createdAt: row.created_at,
    startedAt: row.started_at,
    viewer: {
      isOrganizer: viewerId !== null && viewerId === row.organizer_id,
      joined: viewerId !== null && players.some((player) => player.user_id === viewerId),
    },
    live,
  };
}
