import { parseCreateGameRequest } from '@menscacs/core';
import { randomToken } from './crypto';
import type { Deps, Env } from './env';
import { callRoom, failLive, openGame, playerOf, roomOf, type RoomReply } from './game/gateway';
import { USER_HEADER, type CreateBody } from './game/room';
import { jsonNoStore } from './http';
import { removeFromLobby, startInLobby } from './lobby/routes';
import { rematchGame } from './rematch';
import { rateLimited } from './rate-limit';
import { readJson, sameOrigin } from './request';
import { sessionUser } from './sessions';
import { findUserByUsername } from './users';

const GAME_ID = /^[A-Za-z0-9_-]{8,32}$/;
const ROUTE = /^\/api\/games(?:\/([^/]+)(?:\/(join|decline|cancel|rematch|ws))?)?$/;
/** Host ficticio: el Durable Object solo mira el método y la ruta. */
const ROOM_URL = 'https://game';

async function createGame(request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  if (await rateLimited(env.GAME_LIMITER, player.id)) return failLive('rate_limited');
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
  const reply = await openGame(env, {
    id,
    timeControl,
    handicap,
    creator: { userId: player.id, username: player.username },
    creatorColor,
    invitee,
    listed,
  });
  if (!reply.ok) return failLive(reply.error, reply.gameId);
  return jsonNoStore({ ok: true, id, game: reply.game }, 201);
}

async function joinGame(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  const reply = await callRoom(env, id, '/join', { method: 'POST', body: { userId: player.id, username: player.username } });
  if (!reply.ok) return failLive(reply.error);
  // Las de correspondencia no van a "en curso": la sala las avisa al lobby como partida de cada jugador.
  if (reply.game.status !== 'started') await removeFromLobby(env, id);
  else if (reply.game.timeControl.kind === 'clock') await startInLobby(env, reply.game);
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

/** El creador retira su partida mientras espera rival; deja de estar en el lobby. */
async function cancelGame(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  const reply = await callRoom(env, id, '/cancel', { method: 'POST', body: { userId: player.id } });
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
  if (action === 'cancel') return request.method === 'POST' ? cancelGame(id, request, env, deps) : null;
  if (action === 'rematch') return request.method === 'POST' ? rematchGame(id, request, env, deps) : null;
  if (action === 'ws') return request.method === 'GET' ? connectGame(id, request, env, deps) : null;
  return request.method === 'GET' ? viewGame(id, env) : null;
}
