import type { ClockControl, HandicapConfig, TournamentLiveView } from '@menscacs/core';
import type { Env } from '../env';
import { callTournament, type StartBody } from './gateway';
import { loadPlayers, type TournamentRow } from './store';
import { orderPlayers } from './view';

/** Empieza la sala del torneo con lo congelado en D1. Repetirlo no cambia nada. */
export async function startRoom(env: Env, row: TournamentRow): Promise<void> {
  const players = orderPlayers(await loadPlayers(env.DB, row), true);
  const body: StartBody = {
    id: row.id,
    system: row.system,
    rounds: row.rounds,
    timeControl: JSON.parse(row.time_control) as ClockControl,
    handicap: row.handicap === null ? null : (JSON.parse(row.handicap) as HandicapConfig),
    breakMinutes: row.break_minutes,
    players: players.map((p) => ({ userId: p.user_id, username: p.username, elo: p.elo })),
  };
  const reply = await callTournament(env, row.id, '/start', { method: 'POST', body });
  if (!reply.ok) throw new Error(`tournament: la sala de ${row.id} no pudo empezar: ${reply.error}`);
}

/**
 * El torneo en juego visto por `viewerId`; null si todavía no empezó. Si D1 dice que empezó y la sala no
 * lo sabe (se cayó la llamada que la arranca), se la arranca acá: así el torneo siempre se recupera.
 */
export async function liveOf(env: Env, row: TournamentRow, viewerId: string | null): Promise<TournamentLiveView | null> {
  if (row.status !== 'started' && row.status !== 'finished') return null;
  let reply = await callTournament<{ live: TournamentLiveView }>(env, row.id, '/view', { method: 'GET', viewerId });
  if (!reply.ok && reply.error === 'not_found' && row.status === 'started') {
    await startRoom(env, row);
    reply = await callTournament<{ live: TournamentLiveView }>(env, row.id, '/view', { method: 'GET', viewerId });
  }
  if (!reply.ok) throw new Error(`tournament: la sala de ${row.id} respondió ${reply.error}`);
  return reply.live;
}
