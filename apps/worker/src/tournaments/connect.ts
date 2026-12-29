import type { Deps, Env } from '../env';
import { USER_HEADER } from '../game/room';
import { sameOrigin } from '../request';
import { sessionUser } from '../sessions';
import { fail } from './fail';
import { tournamentRoomOf, type TournamentReply } from './gateway';
import { liveOf } from './live';
import { findTournament } from './store';

/** `GET /api/tournaments/:id/ws`: el torneo en vivo; cada socket recibe su propia vista. */
export async function connectTournament(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('upgrade_required');
  // Con cookie y origen ajeno otra página podría mirar el torneo como la persona.
  if (!sameOrigin(request)) return fail('forbidden');
  const row = await findTournament(env.DB, id);
  if (!row) return fail('not_found');
  // Antes de empezar también se conecta: así quien espera en la página se entera del comienzo sin recargar.
  // Si D1 dice que empezó y la sala no lo sabe, se la arranca antes de conectar.
  await liveOf(env, row, null);
  const user = await sessionUser(env.DB, request, deps.now());
  const headers = new Headers(request.headers);
  // El header interno solo lo fija el Worker: el que mande el cliente no vale.
  headers.delete(USER_HEADER);
  if (user) headers.set(USER_HEADER, user.id);
  const response = await tournamentRoomOf(env, id).fetch('https://tournament/ws', { headers });
  // El 101 no trae cuerpo; los rechazos de la sala vienen como JSON.
  if (!response.headers.get('content-type')?.includes('application/json')) return response;
  const reply = (await response.json()) as TournamentReply;
  return fail(reply.ok ? 'not_found' : reply.error);
}
