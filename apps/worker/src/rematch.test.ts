import { describe, expect, it } from 'vitest';
import type { LiveGameView } from '@menscacs/core';
import { createApp } from './test/app';
import { FakeSocket } from './test/room-ctx';

const CLOCK = { kind: 'clock', baseMinutes: 3, incrementSeconds: 2 };
const HANDICAP = { percentPerStep: 25, eloPerStep: 150 };
type Body = { ok: boolean; error?: string; id?: string; game?: LiveGameView };

const body = async (res: Response): Promise<Body> => (await res.json()) as Body;

function as(app: ReturnType<typeof createApp>, cookie: string) {
  return {
    post: (path: string, payload?: unknown, init: { origin?: string | null } = {}) =>
      app.call(path, {
        method: 'POST',
        headers: { cookie },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        ...init,
      }),
  };
}

/** Ana (blancas) y beto juegan; ana abandona, así que la partida queda terminada. */
async function finishedGame() {
  const app = createApp();
  const ana = as(app, await app.loginAs('ana'));
  const beto = as(app, await app.loginAs('beto'));
  const cris = as(app, await app.loginAs('cris'));
  const userId = (name: string): string =>
    (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
  const created = await body(await ana.post('/api/games', { timeControl: CLOCK, handicap: HANDICAP, color: 'white' }));
  const id = created.id ?? '';
  await beto.post(`/api/games/${id}/join`);
  const lobbyIds = (): string[] =>
    ((app.lobby.ctx.data.get('lobby') as { entries: { gameId: string }[] } | undefined)?.entries ?? []).map((e) => e.gameId);
  async function resign(name: string, game = id): Promise<void> {
    const room = app.games.roomFor(game).room;
    const ws = new FakeSocket();
    await room.connect(ws, userId(name));
    await room.webSocketMessage(ws, JSON.stringify({ type: 'resign' }));
  }
  await resign('ana');
  return { app, ana, beto, cris, id, lobbyIds, resign };
}

describe('POST /api/games/:id/rematch', () => {
  it('crea un desafío al rival con el mismo ritmo y handicap y los colores invertidos', async () => {
    const { ana, id, lobbyIds } = await finishedGame();
    const res = await ana.post(`/api/games/${id}/rematch`);
    expect(res.status).toBe(201);
    const reply = await body(res);
    expect(reply.id).not.toBe(id);
    expect(reply.game).toMatchObject({
      status: 'waiting',
      timeControl: CLOCK,
      handicap: HANDICAP,
      invitee: 'beto',
      players: { white: null, black: { username: 'ana' } },
    });
    expect(lobbyIds()).toEqual([reply.id]);
  });

  it('el rival puede aceptarla y juega con blancas', async () => {
    const { ana, beto, id } = await finishedGame();
    const created = await body(await ana.post(`/api/games/${id}/rematch`));
    const joined = await body(await beto.post(`/api/games/${created.id}/join`));
    expect(joined.game).toMatchObject({ status: 'started', players: { white: { username: 'beto' }, black: { username: 'ana' } } });
  });

  it('si el rival también la pide, recibe la misma partida (y al revés)', async () => {
    const { ana, beto, id, lobbyIds } = await finishedGame();
    const first = await body(await ana.post(`/api/games/${id}/rematch`));
    const second = await beto.post(`/api/games/${id}/rematch`);
    expect(second.status).toBe(200);
    expect((await body(second)).id).toBe(first.id);
    const again = await body(await ana.post(`/api/games/${id}/rematch`));
    expect(again.id).toBe(first.id);
    expect(lobbyIds()).toEqual([first.id]);
  });

  it('si ya empezó, devuelve esa partida en curso', async () => {
    const { ana, beto, id } = await finishedGame();
    const created = await body(await ana.post(`/api/games/${id}/rematch`));
    await beto.post(`/api/games/${created.id}/join`);
    const again = await body(await ana.post(`/api/games/${id}/rematch`));
    expect(again).toMatchObject({ id: created.id, game: { status: 'started' } });
  });

  it('si la rechazaron, la siguiente revancha crea una nueva', async () => {
    const { ana, beto, id } = await finishedGame();
    const first = await body(await ana.post(`/api/games/${id}/rematch`));
    await beto.post(`/api/games/${first.id}/decline`);
    const res = await beto.post(`/api/games/${id}/rematch`);
    expect(res.status).toBe(201);
    const second = await body(res);
    expect(second.id).not.toBe(first.id);
    expect(second.game).toMatchObject({ invitee: 'ana', players: { white: { username: 'beto' } } });
  });

  it('si la revancha ya terminó, se arma otra', async () => {
    const { ana, beto, id, resign } = await finishedGame();
    const first = await body(await ana.post(`/api/games/${id}/rematch`));
    await beto.post(`/api/games/${first.id}/join`);
    await resign('beto', first.id);
    const second = await ana.post(`/api/games/${id}/rematch`);
    expect(second.status).toBe(201);
    expect((await body(second)).id).not.toBe(first.id);
  });

  it('quien ya tiene un desafío con reloj esperando no puede pedir revancha', async () => {
    const { ana, id, lobbyIds } = await finishedGame();
    const waiting = await body(await ana.post('/api/games', { timeControl: CLOCK, listed: true }));
    const res = await ana.post(`/api/games/${id}/rematch`);
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: 'already_waiting', gameId: waiting.id }]);
    expect(lobbyIds()).toEqual([waiting.id]);
  });

  it('quien no jugó recibe 403', async () => {
    const { cris, id } = await finishedGame();
    const res = await cris.post(`/api/games/${id}/rematch`);
    expect([res.status, (await body(res)).error]).toEqual([403, 'not_a_player']);
  });

  it('con la partida en curso da 409', async () => {
    const app = createApp();
    const ana = as(app, await app.loginAs('ana'));
    const beto = as(app, await app.loginAs('beto'));
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK }));
    await beto.post(`/api/games/${id}/join`);
    const res = await ana.post(`/api/games/${id}/rematch`);
    expect([res.status, (await body(res)).error]).toEqual([409, 'game_not_over']);
  });

  it('exige sesión y origen propio, y la partida tiene que existir', async () => {
    const { app, ana, id } = await finishedGame();
    expect((await app.post(`/api/games/${id}/rematch`)).status).toBe(401);
    expect((await ana.post(`/api/games/${id}/rematch`, undefined, { origin: 'https://otro.example' })).status).toBe(403);
    expect((await ana.post('/api/games/inexistente1/rematch')).status).toBe(404);
  });
});
