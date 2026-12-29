import { parseCreateTournamentRequest } from '@menscacs/core';
import { randomToken } from '../crypto';
import type { Deps, Env } from '../env';
import { jsonNoStore } from '../http';
import { rateLimited } from '../rate-limit';
import { readJson, sameOrigin } from '../request';
import { sessionUser } from '../sessions';
import { isActionName, runAction, type ActionName } from './actions';
import { connectTournament } from './connect';
import { fail } from './fail';
import { respondView, viewerOf } from './respond';
import { findTournament, insertTournament, listTournaments } from './store';
import { toSummary } from './view';

const TOURNAMENT_ID = /^[A-Za-z0-9_-]{8,32}$/;
const ROUTE = /^\/api\/tournaments(?:\/([^/]+)(?:\/([a-z]+))?)?$/;

/** Sesión con nombre de usuario elegido, como en el resto de las acciones de cuenta. */
async function actorOf(request: Request, env: Env, deps: Deps): Promise<{ id: string } | Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  if (!user) return fail('unauthorized');
  return user.username ? { id: user.id } : fail('forbidden');
}

/** El organizador no queda inscripto: se inscribe como cualquiera. */
async function createTournament(request: Request, env: Env, deps: Deps): Promise<Response> {
  const actor = await actorOf(request, env, deps);
  if (actor instanceof Response) return actor;
  if (await rateLimited(env.TOURNAMENT_LIMITER, actor.id)) return fail('rate_limited');
  const body = await readJson(request);
  const parsed = parseCreateTournamentRequest(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  const id = randomToken(9);
  await insertTournament(env.DB, { id, organizerId: actor.id, request: parsed.value, now: deps.now() });
  return respondView(env, id, actor.id, 201);
}

async function listPublic(env: Env): Promise<Response> {
  return jsonNoStore({ ok: true, tournaments: (await listTournaments(env.DB)).map(toSummary) });
}

async function act(id: string, name: ActionName, request: Request, env: Env, deps: Deps): Promise<Response> {
  if (!sameOrigin(request)) return fail('forbidden');
  const actor = await actorOf(request, env, deps);
  if (actor instanceof Response) return actor;
  const row = await findTournament(env.DB, id);
  return row ? runAction(name, { env, deps, request, row, actor }) : fail('not_found');
}

/** Rutas de `/api/tournaments*`; devuelve null si la ruta no es de este módulo. */
export async function handleTournaments(request: Request, env: Env, deps: Deps): Promise<Response | null> {
  const match = ROUTE.exec(new URL(request.url).pathname);
  if (!match) return null;
  const [, id, action] = match;
  const get = request.method === 'GET';
  const post = request.method === 'POST';
  if (id === undefined) {
    if (get) return listPublic(env);
    if (!post) return null;
    return sameOrigin(request) ? createTournament(request, env, deps) : fail('forbidden');
  }
  if (!TOURNAMENT_ID.test(id)) return fail('not_found');
  if (action === undefined) return get ? respondView(env, id, await viewerOf(request, env, deps)) : null;
  if (action === 'ws') return get ? connectTournament(id, request, env, deps) : null;
  return post && isActionName(action) ? act(id, action, request, env, deps) : null;
}
