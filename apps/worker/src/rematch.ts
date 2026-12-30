import type { LiveGameView, RematchOffer } from '@menscacs/core';
import { randomToken } from './crypto';
import type { Deps, Env } from './env';
import { callRoom, failLive, openGame, playerOf } from './game/gateway';
import { jsonNoStore } from './http';
import { removeFromLobby } from './lobby/routes';
import { rateLimited } from './rate-limit';

const isOpen = (game: LiveGameView): boolean => game.status === 'waiting' || game.status === 'started';

/** La revancha ya armada, si todavía sirve (espera o juega); si la rechazaron o terminó, no. */
async function openRematch(env: Env, id: string | null): Promise<LiveGameView | null> {
  if (id === null) return null;
  const reply = await callRoom(env, id, '/view', { method: 'GET' });
  return reply.ok && isOpen(reply.game) ? reply.game : null;
}

/**
 * `POST /api/games/:id/rematch`: la revancha es un desafío por nombre al rival, con el mismo ritmo y
 * handicap y los colores invertidos. Si el rival ya la pidió, se devuelve esa misma partida para aceptarla.
 */
export async function rematchGame(id: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  const player = await playerOf(request, env, deps);
  if (player instanceof Response) return player;
  if (await rateLimited(env.GAME_LIMITER, player.id)) return failLive('rate_limited');
  const asked = await callRoom<{ rematch: RematchOffer }>(env, id, '/rematch', { method: 'POST', body: { userId: player.id } });
  if (!asked.ok) return failLive(asked.error);
  const offer = asked.rematch;

  const reused = await openRematch(env, offer.existing);
  if (reused && offer.existing) return jsonNoStore({ ok: true, id: offer.existing, game: reused });

  const newId = randomToken(9);
  const created = await openGame(env, {
    id: newId,
    timeControl: offer.timeControl,
    handicap: offer.handicap,
    creator: { userId: player.id, username: player.username },
    creatorColor: offer.color,
    invitee: offer.opponent,
    listed: false,
  });
  // Con reloj, la revancha cuenta como el desafío en espera de quien la pide: puede dar `already_waiting`.
  if (!created.ok) return failLive(created.error, created.gameId);

  // Compare-and-set: si el rival se adelantó entre medio, gana su partida y se retira la nuestra.
  const stored = await callRoom<{ rematch: string }>(env, id, '/rematch/set', {
    method: 'POST',
    body: { id: newId, previous: offer.existing },
  });
  if (!stored.ok) return failLive(stored.error);
  if (stored.rematch === newId) return jsonNoStore({ ok: true, id: newId, game: created.game }, 201);

  await removeFromLobby(env, newId);
  const winner = await openRematch(env, stored.rematch);
  if (!winner) return failLive('not_found');
  return jsonNoStore({ ok: true, id: stored.rematch, game: winner });
}
