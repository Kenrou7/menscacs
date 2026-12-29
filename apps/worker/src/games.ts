import { parseCreateGameRequest, type LiveErrorCode, type LiveGameView } from '@menscacs/core';
import { randomToken } from './crypto';
import type { Deps, Env } from './env';
import { USER_HEADER, type CreateBody, type DeclineBody, type JoinBody } from './game/room';
import { jsonNoStore } from './http';
import { addToLobby, removeFromLobby, startInLobby } from './lobby/routes';
import { readJson, sameOrigin } from './request';
import { sessionUser } from './sessions';
import { findUserByUsername, type UserProfile } from './users';

const STATUS: Record<LiveErrorCode, number> = {
  invalid_message: 400,
  invalid_body: 400,
  invalid_time_control: 400,
  unsupported_time_control: 400,
  invalid_color: 400,
  invalid_handicap: 400,
  invalid_opponent: 400,
  unauthorized: 401,
  forbidden: 403,
  own_game: 403,
  not_invited: 403,
  not_a_player: 403,
  not_found: 404,
  user_not_found: 404,
  upgrade_required: 426,
  already_exists: 409,
  game_full: 409,
  declined: 409,
  not_started: 409,
  game_over: 409,
  not_your_turn: 409,
  illegal_move: 409,
  no_draw_offer: 409,
  own_draw_offer: 409,
  cannot_claim_draw: 409,
};

const GAME_ID = /^[A-Za-z0-9_-]{8,32}$/;
const ROUTE = /^\/api\/games(?:\/([^/]+)(?:\/(join|decline|ws))?)?$/;
/** Host ficticio: el Durable Object solo mira el método y la ruta. */
const ROOM_URL = 'https://game';

type RoomReply = { ok: true; game: LiveGameView } | { ok: false; error: LiveErrorCode };

function failLive(error: LiveErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}

function roomOf(env: Env, id: string): DurableObjectStub {
  return env.GAME.get(env.GAME.idFromName(id));
}

async function callRoom(
  env: Env,
  id: string,
  path: string,
  init: { method: 'GET' } | { method: 'POST'; body: CreateBody | JoinBody | DeclineBody },
): Promise<RoomReply> {
  const response = await roomOf(env, id).fetch(`${ROOM_URL}${path}`, {
    method: init.method,
    ...(init.method === 'POST' ? { body: JSON.stringify(init.body) } : {}),
  });
  return (await response.json()) as RoomReply;
}

/** Sesión con nombre de usuario elegido, como en el resto de las acciones de cuenta. */
async function playerOf(request: Request, env: Env, deps: Deps): Promise<{ id: string; username: string } | Response> {
  if (!sameOrigin(request)) return failLive('forbidden');
  const user: UserProfile | null = await sessionUser(env.DB, request, deps.now());
  if (!user) return failLive('unauthorized');
  if (!user.username) return failLive('forbidden');
  return { id: user.id, username: user.username };
}

async function createGame(request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  const body = await readJson(request);
  const parsed = parseCreateGameRequest(body.ok ? body.value : null);
  if (!parsed.ok) return failLive(parsed.error);
  const { timeControl, handicap, color, opponent, listed } = parsed.value;
  let invitee: CreateBody['invitee'] = null;
  if (opponent !== null) {
    const found = await findUserByUsername(env.DB, opponent);
    if (!found) return failLive('user_not_found');
    if (found.id === player.id) return failLive('own_game');
    invitee = { userId: found.id, username: found.username };
  }
  const creatorColor = color === 'random' ? (deps.random() < 0.5 ? 'white' : 'black') : color;
  const id = randomToken(9);
  const reply = await callRoom(env, id, '/create', {
    method: 'POST',
    body: { id, timeControl, handicap, creator: { userId: player.id, username: player.username }, creatorColor, invitee },
  });
  if (!reply.ok) return failLive(reply.error);
  // Las partidas por link no se publican: solo las abiertas y los desafíos pasan por el lobby.
  if (listed || invitee) await addToLobby(env, reply.game, { userId: player.id, color: creatorColor }, invitee);
  return jsonNoStore({ ok: true, id, game: reply.game }, 201);
}

async function joinGame(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  const reply = await callRoom(env, id, '/join', { method: 'POST', body: { userId: player.id, username: player.username } });
  if (!reply.ok) return failLive(reply.error);
  if (reply.game.status === 'started') await startInLobby(env, reply.game);
  else await removeFromLobby(env, id);
  return jsonNoStore({ ok: true, id, game: reply.game });
}

async function declineGame(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  const reply = await callRoom(env, id, '/decline', { method: 'POST', body: { userId: player.id } });
  if (!reply.ok) return failLive(reply.error);
  await removeFromLobby(env, id);
  return jsonNoStore({ ok: true, id, game: reply.game });
}

async function viewGame(id: string, env: Env): Promise<Response> {
  const reply = await callRoom(env, id, '/view', { method: 'GET' });
  return reply.ok ? jsonNoStore({ ok: true, id, game: reply.game }) : failLive(reply.error);
}

async function connectGame(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return failLive('upgrade_required');
  // Con cookie y origen ajeno otra página podría jugar en nombre de la persona.
  if (!sameOrigin(request)) return failLive('forbidden');
  const user = await sessionUser(env.DB, request, deps.now());
  const headers = new Headers(request.headers);
  // El header interno solo lo fija el Worker: el que mande el cliente no vale.
  headers.delete(USER_HEADER);
  if (user) headers.set(USER_HEADER, user.id);
  const response = await roomOf(env, id).fetch(`${ROOM_URL}/ws`, { headers });
  // El 101 no trae cuerpo; los rechazos del Durable Object vienen como JSON.
  if (!response.headers.get('content-type')?.includes('application/json')) return response;
  const reply = (await response.json()) as RoomReply;
  return failLive(reply.ok ? 'not_found' : reply.error);
}

/** Rutas de `/api/games*`; devuelve null si la ruta no es de este módulo. */
export async function handleGames(request: Request, env: Env, deps: Deps): Promise<Response | null> {
  const match = ROUTE.exec(new URL(request.url).pathname);
  if (!match) return null;
  const [, id, action] = match;
  if (id === undefined) return request.method === 'POST' ? createGame(request, env, deps) : null;
  if (!GAME_ID.test(id)) return failLive('not_found');
  if (action === 'join') return request.method === 'POST' ? joinGame(id, request, env, deps) : null;
  if (action === 'decline') return request.method === 'POST' ? declineGame(id, request, env, deps) : null;
  if (action === 'ws') return request.method === 'GET' ? connectGame(id, request, env, deps) : null;
  return request.method === 'GET' ? viewGame(id, env) : null;
}
