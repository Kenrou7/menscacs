import { describe, expect, it } from 'vitest';
import type { LiveGameView, LobbyMessage } from '@menscacs/core';
import { USER_HEADER } from './game/room';
import { createApp, type App } from './test/app';
import { FakeSocket } from './test/room-ctx';

const CLOCK = { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 };
type Body = { ok: boolean; error?: string; id?: string; game?: LiveGameView };

async function body(res: Response): Promise<Body> {
  return (await res.json()) as Body;
}

function as(app: App, cookie: string) {
  return {
    get: (path: string, headers: Record<string, string> = {}) => app.call(path, { headers: { cookie, ...headers } }),
    post: (path: string, payload?: unknown, init: { origin?: string | null } = {}) =>
      app.call(path, {
        method: 'POST',
        headers: { cookie },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        ...init,
      }),
  };
}

async function setup() {
  const app = createApp();
  const ana = as(app, await app.loginAs('ana'));
  const beto = as(app, await app.loginAs('beto'));
  const cris = as(app, await app.loginAs('cris'));
  const userId = (name: string): string =>
    (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
  return { app, ana, beto, cris, userId };
}

describe('POST /api/games', () => {
  it('sin sesión da 401', async () => {
    const res = await createApp().post('/api/games', { timeControl: CLOCK });
    expect(res.status).toBe(401);
    expect(await body(res)).toEqual({ ok: false, error: 'unauthorized' });
  });

  it('sin nombre de usuario elegido da 403', async () => {
    const app = createApp();
    await app.post('/api/auth/test-login');
    const res = await app.post('/api/games', { timeControl: CLOCK });
    expect(res.status).toBe(403);
  });

  it('con origen ajeno da 403 y no crea nada', async () => {
    const { ana, app } = await setup();
    const res = await ana.post('/api/games', { timeControl: CLOCK }, { origin: 'https://otro.example' });
    expect(res.status).toBe(403);
    expect(app.games.rooms.size).toBe(0);
  });

  it('valida el cuerpo', async () => {
    const { ana } = await setup();
    const cases: [unknown, number, string][] = [
      [undefined, 400, 'invalid_body'],
      [{}, 400, 'invalid_time_control'],
      [{ timeControl: { kind: 'clock', baseMinutes: 500, incrementSeconds: 0 } }, 400, 'invalid_time_control'],
      [{ timeControl: { kind: 'correspondence', daysPerMove: 15 } }, 400, 'invalid_time_control'],
      [
        { timeControl: { kind: 'correspondence', daysPerMove: 3 }, handicap: { percentPerStep: 20, eloPerStep: 200 } },
        400,
        'invalid_handicap',
      ],
      [{ timeControl: CLOCK, color: 'verde' }, 400, 'invalid_color'],
      [{ timeControl: CLOCK, handicap: { percentPerStep: 0, eloPerStep: 100 } }, 400, 'invalid_handicap'],
    ];
    for (const [payload, status, error] of cases) {
      const res = await ana.post('/api/games', payload);
      expect([res.status, (await body(res)).error]).toEqual([status, error]);
    }
  });

  it('crea la partida y resuelve el color al azar con el azar inyectado', async () => {
    const { app, ana, userId } = await setup();
    app.state.random = 0.25;
    const first = await ana.post('/api/games', { timeControl: CLOCK, color: 'random' });
    expect(first.status).toBe(201);
    expect(first.headers.get('cache-control')).toBe('no-store');
    const created = await body(first);
    expect(created.id).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(created.game).toMatchObject({ status: 'waiting', players: { white: { username: 'ana' }, black: null } });

    app.state.random = 0.75;
    const second = await body(await ana.post('/api/games', { timeControl: CLOCK, color: 'random' }));
    expect(second.game?.players).toMatchObject({ white: null, black: { username: 'ana' } });

    const fixed = await body(await ana.post('/api/games', { timeControl: CLOCK, color: 'white' }));
    expect(fixed.game?.players.white?.username).toBe('ana');
    expect(JSON.stringify(created)).not.toContain(userId('ana'));
  });
});

describe('unirse y mirar', () => {
  it('se une el rival; el creador y un tercero no', async () => {
    const { ana, beto, cris } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, color: 'white' }));
    const own = await ana.post(`/api/games/${id}/join`);
    expect([own.status, (await body(own)).error]).toEqual([403, 'own_game']);

    const joined = await beto.post(`/api/games/${id}/join`);
    expect(joined.status).toBe(200);
    expect((await body(joined)).game).toMatchObject({
      status: 'started',
      players: { white: { username: 'ana' }, black: { username: 'beto' } },
    });

    const third = await cris.post(`/api/games/${id}/join`);
    expect([third.status, (await body(third)).error]).toEqual([409, 'game_full']);
  });

  it('unirse exige sesión, nombre y origen propio', async () => {
    const { app, ana, beto } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK }));
    expect((await app.post(`/api/games/${id}/join`)).status).toBe(401);
    expect((await beto.post(`/api/games/${id}/join`, undefined, { origin: 'https://otro.example' })).status).toBe(403);
  });

  it('cualquiera puede ver la partida, sin sesión', async () => {
    const { app, ana } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK }));
    const res = await app.call(`/api/games/${id}`);
    expect(res.status).toBe(200);
    expect((await body(res)).game).toMatchObject({ id, status: 'waiting', timeControl: CLOCK });
  });

  it('un id inexistente o mal formado da 404', async () => {
    const { app, beto } = await setup();
    const missing = await app.call('/api/games/aaaaaaaaaaaa');
    expect([missing.status, (await body(missing)).error]).toEqual([404, 'not_found']);
    expect((await app.call('/api/games/corto')).status).toBe(404);
    expect((await app.call('/api/games/' + 'a'.repeat(40))).status).toBe(404);
    expect((await beto.post('/api/games/aaaaaaaaaaaa/join')).status).toBe(404);
    expect((await app.call('/api/games/aaaaaaaaaaaa/ws', { headers: { upgrade: 'websocket' } })).status).toBe(404);
  });
});

describe('GET /api/games/:id/ws', () => {
  const upgrade = { upgrade: 'websocket' };

  it('sin upgrade da 426', async () => {
    const { app, ana } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK }));
    const res = await app.call(`/api/games/${id}/ws`);
    expect([res.status, (await body(res)).error]).toEqual([426, 'upgrade_required']);
  });

  it('el header de usuario lo fija el Worker: el del cliente se descarta', async () => {
    const { app, ana, userId } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK }));
    app.games.calls.length = 0;

    await ana.get(`/api/games/${id}/ws`, { ...upgrade, [USER_HEADER]: 'falso' });
    await app.call(`/api/games/${id}/ws`, { headers: { ...upgrade, [USER_HEADER]: 'falso' } });

    const [withSession, anonymous] = app.games.calls;
    expect(withSession?.path).toBe('/ws');
    expect(withSession?.headers.get(USER_HEADER)).toBe(userId('ana'));
    expect(anonymous?.headers.get(USER_HEADER)).toBeNull();
  });

  it('con origen ajeno da 403', async () => {
    const { ana } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK }));
    const res = await ana.get(`/api/games/${id}/ws`, { ...upgrade, origin: 'https://otro.example' });
    expect(res.status).toBe(403);
  });
});

describe('desafíos y partidas abiertas', () => {
  const lobbyEntries = (app: App): { gameId: string }[] =>
    (app.lobby.ctx.data.get('lobby') as { entries: { gameId: string }[] } | undefined)?.entries ?? [];

  it('una partida abierta se publica, y al aceptarla desaparece de la lista', async () => {
    const { app, ana, beto } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, listed: true }));
    expect(lobbyEntries(app).map((e) => e.gameId)).toEqual([id]);
    expect((await beto.post(`/api/games/${id}/join`)).status).toBe(200);
    expect(lobbyEntries(app)).toEqual([]);
  });

  it('una partida por link no pasa por el lobby', async () => {
    const { app, ana } = await setup();
    await ana.post('/api/games', { timeControl: CLOCK });
    expect(lobbyEntries(app)).toEqual([]);
  });

  it('nadie acepta su propia partida abierta y sigue en la lista', async () => {
    const { app, ana } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, listed: true }));
    const res = await ana.post(`/api/games/${id}/join`);
    expect([res.status, (await body(res)).error]).toEqual([403, 'own_game']);
    expect(lobbyEntries(app)).toHaveLength(1);
  });

  it('desafía por nombre (sin distinguir mayúsculas) y solo el desafiado puede aceptar', async () => {
    const { app, ana, beto, cris } = await setup();
    const created = await ana.post('/api/games', { timeControl: CLOCK, opponent: 'BETO' });
    expect(created.status).toBe(201);
    const { id, game } = await body(created);
    expect(game?.invitee).toBe('beto');
    expect(lobbyEntries(app)).toHaveLength(1);
    const intruder = await cris.post(`/api/games/${id}/join`);
    expect([intruder.status, (await body(intruder)).error]).toEqual([403, 'not_invited']);
    expect((await beto.post(`/api/games/${id}/join`)).status).toBe(200);
    expect(lobbyEntries(app)).toEqual([]);
  });

  it('desafiar a un usuario inexistente, a uno mismo o con un cuerpo inválido falla', async () => {
    const { app, ana } = await setup();
    const unknown = await ana.post('/api/games', { timeControl: CLOCK, opponent: 'nadie' });
    expect([unknown.status, (await body(unknown)).error]).toEqual([404, 'user_not_found']);
    const self = await ana.post('/api/games', { timeControl: CLOCK, opponent: 'Ana' });
    expect([self.status, (await body(self)).error]).toEqual([403, 'own_game']);
    const bad = await ana.post('/api/games', { timeControl: CLOCK, opponent: 'a b' });
    expect([bad.status, (await body(bad)).error]).toEqual([400, 'invalid_opponent']);
    const both = await ana.post('/api/games', { timeControl: CLOCK, opponent: 'beto', listed: true });
    expect([both.status, (await body(both)).error]).toEqual([400, 'invalid_body']);
    expect(app.games.rooms.size).toBe(0);
  });

  it('el desafiado rechaza: la partida queda rechazada y sale del lobby', async () => {
    const { app, ana, beto, cris } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, opponent: 'beto' }));
    const wrong = await cris.post(`/api/games/${id}/decline`);
    expect([wrong.status, (await body(wrong)).error]).toEqual([403, 'not_invited']);
    expect((await ana.post(`/api/games/${id}/decline`)).status).toBe(403);
    const res = await beto.post(`/api/games/${id}/decline`);
    expect(res.status).toBe(200);
    expect((await body(res)).game?.status).toBe('declined');
    expect(lobbyEntries(app)).toEqual([]);
    const late = await beto.post(`/api/games/${id}/join`);
    expect([late.status, (await body(late)).error]).toEqual([409, 'declined']);
  });

  it('una sola partida con reloj esperando por persona, sea abierta o desafío', async () => {
    const { app, ana, beto } = await setup();
    const first = await body(await ana.post('/api/games', { timeControl: CLOCK, listed: true }));
    const second = await ana.post('/api/games', { timeControl: CLOCK, listed: true });
    expect([second.status, await second.json()]).toEqual([
      409,
      { ok: false, error: 'already_waiting', gameId: first.id },
    ]);
    const challenge = await ana.post('/api/games', { timeControl: CLOCK, opponent: 'beto' });
    expect([challenge.status, (await body(challenge)).error]).toEqual([409, 'already_waiting']);
    // La sala de la rechazada no queda colgada y el lobby sigue con la primera.
    expect(lobbyEntries(app).map((e) => e.gameId)).toEqual([first.id]);
    const rooms = [...app.games.rooms.values()].map((r) => (r.ctx.data.get('game') as { status: string }).status);
    expect(rooms.sort()).toEqual(['cancelled', 'cancelled', 'waiting']);
    // Otra persona no se ve afectada.
    expect((await beto.post('/api/games', { timeControl: CLOCK, listed: true })).status).toBe(201);
  });

  it('por link y por correspondencia no cuentan para el tope', async () => {
    const { ana } = await setup();
    const days = { kind: 'correspondence', daysPerMove: 3 };
    expect((await ana.post('/api/games', { timeControl: CLOCK })).status).toBe(201);
    expect((await ana.post('/api/games', { timeControl: CLOCK, listed: true })).status).toBe(201);
    expect((await ana.post('/api/games', { timeControl: days, listed: true })).status).toBe(201);
    expect((await ana.post('/api/games', { timeControl: days, listed: true })).status).toBe(201);
    expect((await ana.post('/api/games', { timeControl: days, opponent: 'beto' })).status).toBe(201);
  });

  it('el creador cancela: queda cancelada, sale del lobby y puede crear otra', async () => {
    const { app, ana, beto } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, listed: true }));
    const wrong = await beto.post(`/api/games/${id}/cancel`);
    expect([wrong.status, (await body(wrong)).error]).toEqual([403, 'not_a_player']);
    const res = await ana.post(`/api/games/${id}/cancel`);
    expect(res.status).toBe(200);
    expect((await body(res)).game?.status).toBe('cancelled');
    expect(lobbyEntries(app)).toEqual([]);
    expect((await ana.post(`/api/games/${id}/cancel`)).status).toBe(200);
    const late = await beto.post(`/api/games/${id}/join`);
    expect([late.status, (await body(late)).error]).toEqual([409, 'cancelled']);
    expect((await ana.post('/api/games', { timeControl: CLOCK, listed: true })).status).toBe(201);
  });

  it('no se cancela una partida empezada; cancelar exige sesión y origen propio', async () => {
    const { app, ana, beto } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, listed: true }));
    expect((await app.post(`/api/games/${id}/cancel`)).status).toBe(401);
    expect((await ana.post(`/api/games/${id}/cancel`, undefined, { origin: 'https://otro.example' })).status).toBe(403);
    expect((await ana.post('/api/games/aaaaaaaaaaaa/cancel')).status).toBe(404);
    await beto.post(`/api/games/${id}/join`);
    const res = await ana.post(`/api/games/${id}/cancel`);
    expect([res.status, (await body(res)).error]).toEqual([409, 'game_full']);
  });

  it('rechazar exige sesión y origen propio', async () => {
    const { app, ana, beto } = await setup();
    const { id } = await body(await ana.post('/api/games', { timeControl: CLOCK, opponent: 'beto' }));
    expect((await app.post(`/api/games/${id}/decline`)).status).toBe(401);
    expect((await beto.post(`/api/games/${id}/decline`, undefined, { origin: 'https://otro.example' })).status).toBe(403);
    expect((await beto.post('/api/games/aaaaaaaaaaaa/decline')).status).toBe(404);
  });
});

describe('partidas en curso en el lobby', () => {
  async function started() {
    const t = await setup();
    const watcher = new FakeSocket();
    await t.app.lobby.lobby().connect(watcher, null);
    const { id = '' } = await body(await t.ana.post('/api/games', { timeControl: CLOCK }));
    const liveIds = (): string[] => (watcher.last as unknown as LobbyMessage).live.map((e) => e.gameId);
    return { ...t, id, watcher, liveIds };
  }

  it('al aceptar la partida aparece en curso para quien mira, sin ids de usuario', async () => {
    const { beto, id, watcher, liveIds } = await started();
    expect(liveIds()).toEqual([]);
    expect((await beto.post(`/api/games/${id}/join`)).status).toBe(200);
    expect(liveIds()).toEqual([id]);
    expect(JSON.parse(watcher.sent.at(-1) ?? '{}').live[0]).toMatchObject({
      white: { username: expect.any(String) },
      black: { username: expect.any(String) },
      timeControl: CLOCK,
      category: 'blitz',
    });
    expect(watcher.sent.at(-1)).not.toMatch(/userId/);
  });

  it('al abandonar sale de la lista', async () => {
    const { app, beto, userId, id, liveIds } = await started();
    await beto.post(`/api/games/${id}/join`);
    const room = app.games.roomFor(id).room;
    const ws = new FakeSocket();
    await room.connect(ws, userId('beto'));
    await room.webSocketMessage(ws, JSON.stringify({ type: 'resign' }));
    expect(liveIds()).toEqual([]);
  });

  it('la partida anulada por no hacer la primera jugada sale de la lista', async () => {
    const { app, beto, id, liveIds } = await started();
    await beto.post(`/api/games/${id}/join`);
    expect(liveIds()).toEqual([id]);
    app.state.now += 30_000;
    await app.games.roomFor(id).room.alarm();
    expect(liveIds()).toEqual([]);
  });
});

describe('GET /api/lobby/ws', () => {
  const upgrade = { upgrade: 'websocket' };

  it('sin upgrade da 426 y con origen ajeno 403', async () => {
    const { app, ana } = await setup();
    expect((await app.call('/api/lobby/ws')).status).toBe(426);
    expect((await ana.get('/api/lobby/ws', { ...upgrade, origin: 'https://otro.example' })).status).toBe(403);
  });

  it('el header de usuario lo fija el Worker, también sin sesión', async () => {
    const { app, ana, userId } = await setup();
    await ana.get('/api/lobby/ws', { ...upgrade, [USER_HEADER]: 'falso' });
    await app.call('/api/lobby/ws', { headers: { ...upgrade, [USER_HEADER]: 'falso' } });
    const [withSession, anonymous] = app.lobby.wsHeaders;
    expect(withSession?.get(USER_HEADER)).toBe(userId('ana'));
    expect(anonymous?.get(USER_HEADER)).toBeNull();
  });
});
