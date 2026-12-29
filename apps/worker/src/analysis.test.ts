import { describe, expect, it } from 'vitest';
import { ANALYSIS_MAX_BYTES, type SavedAnalysis } from '@menscacs/core';
import { createApp, type App } from './test/app';

const GAME_ID = 'partida-terminada';
const MOVES = ['e2e4', 'e7e5', 'g1f3'].map((uci) => ({ san: uci, uci, clockMs: 1000, spentMs: 100 }));
const ANALYSIS: SavedAnalysis = {
  version: 1,
  nextId: 7,
  moves: [
    { id: 'n4', parent: 'n2', uci: 'd2d4' },
    { id: 'n5', parent: 'n4', uci: 'd7d5' },
    { id: 'n6', parent: 'root', uci: 'd2d4' },
  ],
};

function as(app: App, cookie: string) {
  return {
    get: (id = GAME_ID) => app.call(`/api/games/${id}/analysis`, { headers: { cookie } }),
    put: (payload: unknown, init: { origin?: string | null; id?: string } = {}) =>
      app.call(`/api/games/${init.id ?? GAME_ID}/analysis`, {
        method: 'PUT',
        headers: { cookie },
        body: typeof payload === 'string' ? payload : JSON.stringify(payload),
        ...(init.origin === undefined ? {} : { origin: init.origin }),
      }),
  };
}

async function setup() {
  const app = createApp();
  const ana = as(app, await app.loginAs('ana'));
  const beto = as(app, await app.loginAs('beto'));
  const userId = (name: string): string =>
    (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
  /** Registra una partida directo en D1: lo que se juega en el Durable Object ya está probado aparte. */
  function addGame(id: string, status: 'finished' | 'aborted'): void {
    app.db.sqlite
      .prepare(
        `INSERT INTO games (id, white_id, black_id, category, time_control, handicap, white_elo, black_elo,
           white_start_ms, black_start_ms, status, winner, reason, moves, created_at, started_at, ended_at)
         VALUES (?, ?, ?, 'blitz', '{}', NULL, 1200, 1200, 300000, 300000, ?, NULL, 'resign', ?, 1, 1, 1)`,
      )
      .run(id, userId('ana'), userId('beto'), status, JSON.stringify(MOVES));
  }
  addGame(GAME_ID, 'finished');
  const rows = (): number => (app.db.sqlite.prepare('SELECT COUNT(*) AS n FROM analyses').get() as { n: number }).n;
  return { app, ana, beto, addGame, rows };
}

const error = async (res: Response): Promise<unknown> => ((await res.json()) as { error?: string }).error;

describe('/api/games/:id/analysis', () => {
  it('sin sesión da 401 y sin nombre de usuario 403', async () => {
    const { app } = await setup();
    expect((await app.call(`/api/games/${GAME_ID}/analysis`)).status).toBe(401);
    expect((await app.call(`/api/games/${GAME_ID}/analysis`, { method: 'PUT', body: JSON.stringify(ANALYSIS) })).status).toBe(401);
    await app.post('/api/auth/test-login');
    expect((await app.call(`/api/games/${GAME_ID}/analysis`)).status).toBe(403);
  });

  it('el PUT con origen ajeno da 403 y no guarda', async () => {
    const { ana, rows } = await setup();
    const res = await ana.put(ANALYSIS, { origin: 'https://otro.example' });
    expect(res.status).toBe(403);
    expect(rows()).toBe(0);
  });

  it('sin nada guardado devuelve null, sin caché', async () => {
    const { ana } = await setup();
    const res = await ana.get();
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: true, analysis: null });
  });

  it('guarda y devuelve lo mismo, con una sola fila por usuario y partida', async () => {
    const { ana, rows } = await setup();
    expect(await (await ana.put(ANALYSIS)).json()).toEqual({ ok: true });
    expect(await (await ana.get()).json()).toEqual({ ok: true, analysis: ANALYSIS });
    const shorter: SavedAnalysis = { ...ANALYSIS, moves: ANALYSIS.moves.slice(0, 1) };
    expect((await ana.put(shorter)).status).toBe(200);
    expect(await (await ana.get()).json()).toEqual({ ok: true, analysis: shorter });
    expect(rows()).toBe(1);
  });

  it('es privado: otro usuario no lo ve ni lo pisa', async () => {
    const { app, ana, beto, rows } = await setup();
    await ana.put(ANALYSIS);
    expect(await (await beto.get()).json()).toEqual({ ok: true, analysis: null });
    const other: SavedAnalysis = { ...ANALYSIS, moves: ANALYSIS.moves.slice(0, 1) };
    expect((await beto.put(other)).status).toBe(200);
    expect(rows()).toBe(2);
    expect(await (await ana.get()).json()).toEqual({ ok: true, analysis: ANALYSIS });
    expect(await (await beto.get()).json()).toEqual({ ok: true, analysis: other });
    expect((await app.call(`/api/games/${GAME_ID}/analysis`)).status).toBe(401);
  });

  it('un cuerpo mal formado da 400 invalid_body', async () => {
    const { ana } = await setup();
    for (const payload of ['no es json', {}, { ...ANALYSIS, version: 2 }, { ...ANALYSIS, moves: [{ id: 'n4' }] }]) {
      const res = await ana.put(payload);
      expect([res.status, await error(res)]).toEqual([400, 'invalid_body']);
    }
  });

  it('una jugada que no cierra con la partida da 400 invalid_analysis', async () => {
    const { ana, rows } = await setup();
    const illegal: SavedAnalysis = { ...ANALYSIS, moves: [{ id: 'n4', parent: 'n2', uci: 'a1a5' }] };
    const orphan: SavedAnalysis = { ...ANALYSIS, moves: [{ id: 'n4', parent: 'n99', uci: 'd2d4' }] };
    for (const payload of [illegal, orphan]) {
      const res = await ana.put(payload);
      expect([res.status, await error(res)]).toEqual([400, 'invalid_analysis']);
    }
    expect(rows()).toBe(0);
  });

  it('pasado el tope da 413 y no guarda', async () => {
    const { ana, rows } = await setup();
    // Cada jugada ocupa unos 40 bytes: esto supera el tope sin importar si son legales.
    const moves = Array.from({ length: Math.ceil(ANALYSIS_MAX_BYTES / 30) }, (_, i) => ({
      id: `n${i + 4}`,
      parent: 'n2',
      uci: 'd2d4',
    }));
    const res = await ana.put({ version: 1, nextId: moves.length + 10, moves });
    expect([res.status, await error(res)]).toEqual([413, 'analysis_too_large']);
    expect(rows()).toBe(0);
  });

  it('una partida inexistente da 404 y una anulada 409', async () => {
    const { ana, addGame } = await setup();
    const unknown = await ana.put(ANALYSIS, { id: 'no-existe-nunca' });
    expect([unknown.status, await error(unknown)]).toEqual([404, 'not_found']);
    addGame('partida-anulada', 'aborted');
    const aborted = await ana.put(ANALYSIS, { id: 'partida-anulada' });
    expect([aborted.status, await error(aborted)]).toEqual([409, 'not_finished']);
  });

  it('guardar un análisis sin variantes borra la fila', async () => {
    const { ana, rows } = await setup();
    await ana.put(ANALYSIS);
    expect(rows()).toBe(1);
    expect((await ana.put({ version: 1, nextId: 7, moves: [] })).status).toBe(200);
    expect(rows()).toBe(0);
    expect(await (await ana.get()).json()).toEqual({ ok: true, analysis: null });
  });

  it('no filtra el mail ni ids de usuario', async () => {
    const { app, ana } = await setup();
    await ana.put(ANALYSIS);
    await ana.get();
    expect(app.bodies.join('\n')).not.toMatch(/@|user_id|userId/);
  });
});
