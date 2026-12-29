import type { Color, LiveGameView, LobbyEntry } from '@menscacs/core';
import type { Deps, Env } from '../env';
import { USER_HEADER } from '../game/room';
import { json } from '../http';
import { sameOrigin } from '../request';
import { sessionUser } from '../sessions';

/** Host ficticio: el Durable Object solo mira el método y la ruta. */
const LOBBY_URL = 'https://lobby';

function lobbyStub(env: Env): DurableObjectStub {
  return env.LOBBY.get(env.LOBBY.idFromName('lobby'));
}

async function callLobby(env: Env, path: '/add' | '/remove', body: unknown): Promise<void> {
  const response = await lobbyStub(env).fetch(`${LOBBY_URL}${path}`, { method: 'POST', body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`lobby ${path}: respondió ${response.status}`);
}

/** Publica una partida que espera rival (abierta o desafío). */
export function addToLobby(
  env: Env,
  game: LiveGameView,
  creator: { userId: string; color: Color },
  invitee: LobbyEntry['invitee'],
): Promise<void> {
  const player = game.players[creator.color];
  if (!player) throw new Error(`addToLobby: la partida ${game.id} no tiene creador de ese color`);
  const entry: LobbyEntry = {
    gameId: game.id,
    creatorUserId: creator.userId,
    creator: player,
    timeControl: game.timeControl,
    category: game.category,
    handicap: game.handicap,
    creatorColor: creator.color,
    invitee,
    createdAt: game.serverNow,
  };
  return callLobby(env, '/add', entry);
}

/** La partida ya no espera: la aceptaron, la rechazaron o se retiró. */
export function removeFromLobby(env: Env, gameId: string): Promise<void> {
  return callLobby(env, '/remove', { gameId });
}

/** `GET /api/lobby/ws`; devuelve null si la ruta no es de este módulo. */
export async function handleLobby(request: Request, env: Env, deps: Deps): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/lobby/ws' || request.method !== 'GET') return null;
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return json({ ok: false, error: 'upgrade_required' }, 426);
  }
  // Con cookie y origen ajeno otra página podría mirar los desafíos de la persona.
  if (!sameOrigin(request)) return json({ ok: false, error: 'forbidden' }, 403);
  const user = await sessionUser(env.DB, request, deps.now());
  const headers = new Headers(request.headers);
  // El header interno solo lo fija el Worker: el que mande el cliente no vale.
  headers.delete(USER_HEADER);
  if (user) headers.set(USER_HEADER, user.id);
  return lobbyStub(env).fetch(`${LOBBY_URL}/ws`, { headers });
}
