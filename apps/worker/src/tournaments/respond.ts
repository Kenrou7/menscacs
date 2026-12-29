import type { Deps, Env } from '../env';
import { jsonNoStore } from '../http';
import { sessionUser } from '../sessions';
import { fail } from './fail';
import { liveOf } from './live';
import { findTournament, loadPlayers } from './store';
import { toView } from './view';

/** El id del usuario de la sesión, o null si no hay (mirar un torneo no pide cuenta). */
export async function viewerOf(request: Request, env: Env, deps: Deps): Promise<string | null> {
  return (await sessionUser(env.DB, request, deps.now()))?.id ?? null;
}

/** El torneo tal como está ahora, visto por `viewerId`; 404 si no existe. */
export async function respondView(env: Env, id: string, viewerId: string | null, status = 200): Promise<Response> {
  const row = await findTournament(env.DB, id);
  if (!row) return fail('not_found');
  const tournament = toView(row, await loadPlayers(env.DB, row), viewerId, await liveOf(env, row, viewerId));
  return jsonNoStore({ ok: true, id, tournament }, status);
}
