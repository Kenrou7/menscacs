import { describe, expect, it } from 'vitest';
import { deletedUserName, type LiveGameView, type PlayerGamesPage, type SessionInfo } from '@menscacs/core';
import { deletedAmong, organizerDeleted } from './deleted';
import { findTournament, loadPlayers } from './tournaments/store';
import { createApp, loginWithGoogle, type App } from './test/app';

const ACCOUNT = '/api/account';
const remove = (app: App, init: { origin?: string | null } = {}): Promise<Response> =>
  app.call(ACCOUNT, { method: 'DELETE', ...init });

const count = (app: App, sql: string, ...params: string[]): number =>
  (app.db.sqlite.prepare(sql).get(...params) as { n: number }).n;
const userId = (app: App, name: string): string =>
  (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;

/** Pepe entra con Google y deja de todo: Elo, preferencias, una partida con Ana y un análisis. */
async function setup() {
  const app = createApp();
  await app.loginAs('Ana');
  await loginWithGoogle(app);
  await app.post('/api/auth/username', { username: 'Pepe' });
  await app.post('/api/account/settings', {
    elo: { blitz: 1700 },
    preferences: { theme: 'dark' },
  });
  const pepe = userId(app, 'Pepe');
  const ana = userId(app, 'Ana');
  app.db.sqlite
    .prepare(
      `INSERT INTO games (id, white_id, black_id, category, time_control, handicap, white_elo, black_elo,
         white_start_ms, black_start_ms, status, winner, reason, moves, created_at, started_at, ended_at)
       VALUES ('g1', ?, ?, 'blitz', ?, NULL, 1700, 1200, 300000, 300000, 'finished', 'white', 'resignation', '[]', 1, 1, 5)`,
    )
    .run(pepe, ana, JSON.stringify({ kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }));
  app.db.sqlite
    .prepare("INSERT INTO analyses (user_id, game_id, data, updated_at) VALUES (?, 'g1', '{}', 1)")
    .run(pepe);
  return { app, pepe, ana };
}

describe('DELETE /api/account', () => {
  it('sin sesión da 401', async () => {
    const res = await remove(createApp());
    expect(res.status).toBe(401);
  });

  it('con origen ajeno da 403 y no borra nada', async () => {
    const { app, pepe } = await setup();
    expect((await remove(app, { origin: 'https://otro.example' })).status).toBe(403);
    expect(count(app, 'SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', pepe)).toBe(1);
  });

  it('borra mail, identidad de Google, sesiones, Elo, preferencias y análisis, y limpia la cookie', async () => {
    const { app, pepe } = await setup();
    const res = await remove(app);
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
    expect(await res.json()).toEqual({ ok: true });

    const row = app.db.sqlite.prepare('SELECT * FROM users WHERE id = ?').get(pepe) as Record<string, unknown>;
    expect(row).toMatchObject({
      google_sub: null,
      email: null,
      username: null,
      username_lower: null,
    });
    expect(row.deleted_at).toEqual(expect.any(Number));
    for (const table of ['sessions', 'user_elo', 'user_preferences', 'analyses']) {
      expect(count(app, `SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`, pepe), table).toBe(0);
    }
    const info = (await (await app.call('/api/auth/me')).json()) as SessionInfo;
    expect(info.user).toBeNull();
  });

  it('la sesión vieja ya no sirve y el nombre queda libre y sin perfil', async () => {
    const { app } = await setup();
    const cookie = [...app.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    await remove(app);
    const old = await app.call(ACCOUNT, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(old.status).toBe(401);
    expect((await app.call('/api/players/Pepe')).status).toBe(404);
    await app.post('/api/auth/test-login', { name: 'Pepe' });
    expect(((await (await app.call('/api/auth/me')).json()) as SessionInfo).user?.username).toBe('Pepe');
  });

  it('volver a ingresar con la misma cuenta de Google crea una cuenta nueva', async () => {
    const { app, pepe } = await setup();
    await remove(app);
    await loginWithGoogle(app);
    const info = (await (await app.call('/api/auth/me')).json()) as SessionInfo;
    expect(info.user).toMatchObject({ username: null, declaredElo: {} });
    expect(count(app, 'SELECT COUNT(*) AS n FROM users WHERE google_sub IS NOT NULL')).toBe(1);
    expect(count(app, 'SELECT COUNT(*) AS n FROM users WHERE id = ? AND google_sub IS NULL', pepe)).toBe(1);
  });

  it('las partidas quedan y el historial del rival muestra la marca de usuario eliminado', async () => {
    const { app } = await setup();
    await remove(app);
    expect(count(app, "SELECT COUNT(*) AS n FROM games WHERE id = 'g1'")).toBe(1);
    const page = (await (await app.call('/api/players/Ana/games')).json()) as PlayerGamesPage;
    expect(page.games[0]?.opponent).toEqual({
      username: deletedUserName(),
      elo: 1700,
    });
  });

  it('borrar dos veces no falla y no pisa la fecha', async () => {
    const { app, pepe } = await setup();
    await remove(app);
    const first = (
      app.db.sqlite.prepare('SELECT deleted_at FROM users WHERE id = ?').get(pepe) as { deleted_at: number }
    ).deleted_at;
    app.state.now += 1000;
    expect((await remove(app)).status).toBe(401);
    expect(
      (app.db.sqlite.prepare('SELECT deleted_at FROM users WHERE id = ?').get(pepe) as { deleted_at: number })
        .deleted_at,
    ).toBe(first);
  });

  it('saca la inscripción de los torneos no empezados y conserva la de los empezados', async () => {
    const { app, pepe, ana } = await setup();
    const insert = app.db.sqlite.prepare(
      `INSERT INTO tournaments (id, organizer_id, name, system, rounds, time_control, category, break_minutes, handicap, status, created_at)
       VALUES (?, ?, 'Copa', 'swiss', 3, '{}', 'blitz', 1, NULL, ?, 1)`,
    );
    const join = app.db.sqlite.prepare(
      'INSERT INTO tournament_players (tournament_id, user_id, joined_at) VALUES (?, ?, 1)',
    );
    for (const [id, status] of [
      ['t-open', 'registration'],
      ['t-closed', 'closed'],
      ['t-run', 'started'],
    ] as const) {
      insert.run(id, ana, status);
      join.run(id, pepe);
    }
    await remove(app);
    const left = (id: string): number =>
      count(app, 'SELECT COUNT(*) AS n FROM tournament_players WHERE tournament_id = ?', id);
    expect([left('t-open'), left('t-closed'), left('t-run')]).toEqual([0, 0, 1]);
    const started = await findTournament(app.env.DB, 't-run');
    if (!started) throw new Error('falta el torneo');
    expect((await loadPlayers(app.env.DB, started)).map((p) => p.username)).toEqual([deletedUserName(1)]);
  });

  it('un organizador eliminado se muestra con la marca', async () => {
    const { app, pepe } = await setup();
    app.db.sqlite
      .prepare(
        `INSERT INTO tournaments (id, organizer_id, name, system, rounds, time_control, category, break_minutes, handicap, status, created_at)
         VALUES ('t1', ?, 'Copa', 'swiss', 3, '{}', 'blitz', 1, NULL, 'registration', 1)`,
      )
      .run(pepe);
    await remove(app);
    const found = await findTournament(app.env.DB, 't1');
    expect(found?.organizer_name).toBe(deletedUserName());
  });
});

describe('deletedAmong', () => {
  it('devuelve solo los ids de cuentas eliminadas y tolera la lista vacía', async () => {
    const { app, pepe, ana } = await setup();
    expect(await deletedAmong(app.env.DB, [])).toEqual(new Set());
    expect(await deletedAmong(app.env.DB, [pepe, ana])).toEqual(new Set());
    await remove(app);
    expect(await deletedAmong(app.env.DB, [pepe, ana, 'no-existe'])).toEqual(new Set([pepe]));
  });
});

describe('organizerDeleted', () => {
  it('avisa si el organizador del torneo borró su cuenta', async () => {
    const { app, pepe } = await setup();
    app.db.sqlite
      .prepare(
        `INSERT INTO tournaments (id, organizer_id, name, system, rounds, time_control, category, break_minutes, handicap, status, created_at)
         VALUES ('t1', ?, 'Copa', 'swiss', 3, '{}', 'blitz', 1, NULL, 'started', 1)`,
      )
      .run(pepe);
    expect(await organizerDeleted(app.env.DB, 't1')).toBe(false);
    await remove(app);
    expect(await organizerDeleted(app.env.DB, 't1')).toBe(true);
    expect(await organizerDeleted(app.env.DB, 'otro')).toBe(false);
  });
});

describe('partida con una cuenta eliminada', () => {
  it('la sala muestra la marca en lugar del nombre', async () => {
    const app = createApp();
    const clock = { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 };
    const ana = await app.loginAs('ana');
    const beto = await app.loginAs('beto');
    const send = (cookie: string, path: string, body?: unknown): Promise<Response> =>
      app.call(path, { method: 'POST', headers: { cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    const { id } = (await (await send(ana, '/api/games', { timeControl: clock, color: 'white' })).json()) as { id: string };
    await send(beto, `/api/games/${id}/join`);

    const gone = await app.call(ACCOUNT, { method: 'DELETE', headers: { cookie: beto } });
    expect(gone.status).toBe(200);

    const text = await (await app.call(`/api/games/${id}`)).text();
    const view = JSON.parse(text) as { game: LiveGameView };
    expect(view.game.players.white?.username).toBe('ana');
    expect(view.game.players.black?.username).toBe(deletedUserName());
    expect(text).not.toContain('beto');
  });
});
