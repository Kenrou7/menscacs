import type { LiveErrorCode, LiveGameView } from '@menscacs/core';
import type { Deps, Env } from '../env';
import { jsonNoStore } from '../http';
import { addToLobby } from '../lobby/routes';
import { sameOrigin } from '../request';
import { sessionUser } from '../sessions';
import type { UserProfile } from '../users';
import type { CreateBody } from './room';

/** Cómo el Worker habla con la partida (Durable Object) y responde a los errores de las rutas de partidas. */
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
  game_not_over: 409,
  not_your_turn: 409,
  illegal_move: 409,
  no_draw_offer: 409,
  own_draw_offer: 409,
  cannot_claim_draw: 409,
};

/** Host ficticio: el Durable Object solo mira el método y la ruta. */
const ROOM_URL = 'https://game';

/** Respuesta de la partida: lo que cada ruta agrega a `ok: true` va en `T`. */
export type RoomReply<T = { game: LiveGameView }> = ({ ok: true } & T) | { ok: false; error: LiveErrorCode };

export function failLive(error: LiveErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}

export function roomOf(env: Env, id: string): DurableObjectStub {
  return env.GAME.get(env.GAME.idFromName(id));
}

export async function callRoom<T = { game: LiveGameView }>(
  env: Env,
  id: string,
  path: string,
  init: { method: 'GET' } | { method: 'POST'; body: object },
): Promise<RoomReply<T>> {
  const response = await roomOf(env, id).fetch(`${ROOM_URL}${path}`, {
    method: init.method,
    ...(init.method === 'POST' ? { body: JSON.stringify(init.body) } : {}),
  });
  return (await response.json()) as RoomReply<T>;
}

export interface Player {
  id: string;
  username: string;
}

/** Sesión con nombre de usuario elegido, como en el resto de las acciones de cuenta. */
export async function playerOf(request: Request, env: Env, deps: Deps): Promise<Player | Response> {
  if (!sameOrigin(request)) return failLive('forbidden');
  const user: UserProfile | null = await sessionUser(env.DB, request, deps.now());
  if (!user) return failLive('unauthorized');
  if (!user.username) return failLive('forbidden');
  return { id: user.id, username: user.username };
}

/**
 * Crea la partida en su Durable Object y, si es abierta o un desafío, la publica en el lobby.
 * Las partidas por link no se publican.
 */
export async function openGame(env: Env, body: CreateBody, listed: boolean): Promise<RoomReply> {
  const reply = await callRoom(env, body.id, '/create', { method: 'POST', body });
  if (!reply.ok) return reply;
  if (listed || body.invitee) {
    await addToLobby(env, reply.game, { userId: body.creator.userId, color: body.creatorColor }, body.invitee);
  }
  return reply;
}
