import { describe, expect, it } from 'vitest';
import type { LiveGameView } from '@menscacs/core';
import { USER_HEADER } from './game/room';
import { createApp, type App } from './test/app';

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
      [{ timeControl: { kind: 'correspondence', daysPerMove: 3 } }, 400, 'unsupported_time_control'],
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
