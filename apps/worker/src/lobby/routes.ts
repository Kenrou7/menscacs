import type { Color, CorrespondenceEntry, LiveEntry, LiveGameView, LobbyEntry } from '@menscacs/core';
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

type LobbyPath = '/add' | '/remove' | '/start' | '/correspondence' | '/end';

function postLobby(env: Env, path: LobbyPath, body: unknown): Promise<Response> {
  return lobbyStub(env).fetch(`${LOBBY_URL}${path}`, { method: 'POST', body: JSON.stringify(body) });
}

async function callLobby(env: Env, path: LobbyPath, body: unknown): Promise<void> {
  const response = await postLobby(env, path, body);
  if (!response.ok) throw new Error(`lobby ${path}: respondió ${response.status}`);
}

/** Resultado de publicar: el lobby rechaza si quien crea ya tiene otra partida con reloj esperando. */
export type AddReply = { ok: true } | { ok: false; error: 'already_waiting'; gameId: string };

/** Publica una partida que espera rival (abierta o desafío). */
export async function addToLobby(
  env: Env,
  game: LiveGameView,
  creator: { userId: string; color: Color },
  invitee: LobbyEntry['invitee'],
): Promise<AddReply> {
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
  const response = await postLobby(env, '/add', entry);
  // 409 es el rechazo esperado; cualquier otro fallo corta.
  if (!response.ok && response.status !== 409) throw new Error(`lobby /add: respondió ${response.status}`);
  return (await response.json()) as AddReply;
}

/** La partida ya no espera: la aceptaron, la rechazaron o se retiró. */
export function removeFromLobby(env: Env, gameId: string): Promise<void> {
  return callLobby(env, '/remove', { gameId });
}

/** La partida arrancó: sale de la espera (si estaba) y pasa a la lista de en curso. */
export function startInLobby(env: Env, game: LiveGameView): Promise<void> {
  const { white, black } = game.players;
  if (!white || !black) throw new Error(`startInLobby: la partida ${game.id} no tiene los dos jugadores`);
  const live: LiveEntry = {
    gameId: game.id,
    white: { username: white.username, elo: white.elo },
    black: { username: black.username, elo: black.elo },
    timeControl: game.timeControl,
    category: game.category,
    handicap: game.handicap,
    startedAt: game.serverNow,
  };
  return callLobby(env, '/start', { gameId: game.id, live });
}

/** Una partida por correspondencia empezó o cambió el turno: sale de la espera y de ahí a "tus partidas". */
export function setCorrespondenceInLobby(env: Env, entry: CorrespondenceEntry): Promise<void> {
  return callLobby(env, '/correspondence', entry);
}

/** La partida terminó o se anuló: ya no está en curso. */
export function endInLobby(env: Env, gameId: string): Promise<void> {
  return callLobby(env, '/end', { gameId });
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
