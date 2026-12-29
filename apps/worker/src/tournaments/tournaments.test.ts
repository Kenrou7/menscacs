import { describe, expect, it } from 'vitest';
import type { TournamentView } from '@menscacs/core';
import { createApp, type App } from './../test/app';
import { findTournament, loadPlayers, startTournament } from './store';

const BODY = {
  name: 'Copa de verano',
  system: 'swiss',
  rounds: 3,
  timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
  breakMinutes: 1,
  handicap: null,
};

interface Reply {
  status: number;
  body: { ok: boolean; error?: string; id?: string; tournament?: TournamentView; tournaments?: { id: string }[] };
}

async function reply(res: Response): Promise<Reply> {
  return { status: res.status, body: (await res.json()) as Reply['body'] };
}

/** Un navegador por usuario: cada uno con su cookie, sobre la misma base. */
async function setup(names: string[] = ['org', 'ana', 'beto', 'carla']) {
  const app = createApp();
  const cookies: Record<string, string> = {};
  for (const name of names) cookies[name] = await app.loginAs(name);
  const as = (name: string) => ({
    get: async (path: string): Promise<Reply> => reply(await app.call(path, { headers: { cookie: cookies[name] ?? '' } })),
    post: async (path: string, body?: unknown, origin?: string | null): Promise<Reply> =>
      reply(
        await app.call(path, {
          method: 'POST',
          headers: { cookie: cookies[name] ?? '' },
          body: body === undefined ? undefined : JSON.stringify(body),
          ...(origin === undefined ? {} : { origin }),
        }),
      ),
  });
  const org = as('org');
  async function create(patch: Record<string, unknown> = {}): Promise<string> {
    const made = await org.post('/api/tournaments', { ...BODY, ...patch });
    expect(made.status).toBe(201);
    return made.body.id as string;
  }
  return { app, as, org, create };
}

const setElo = (app: App, name: string, category: string, elo: number): void => {
  const id = (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
  app.db.sqlite.prepare('INSERT OR REPLACE INTO user_elo (user_id, category, elo) VALUES (?, ?, ?)').run(id, category, elo);
};

const names = (view: TournamentView | undefined): string[] => view?.players.map((player) => player.username) ?? [];

describe('POST /api/tournaments', () => {
  it('crea el torneo sin inscribir al organizador', async () => {
    const { org } = await setup();
    const made = await org.post('/api/tournaments', { ...BODY, name: '  Copa de verano ' });
    expect(made.status).toBe(201);
    expect(made.body.tournament).toMatchObject({
      name: 'Copa de verano',
      system: 'swiss',
      rounds: 3,
      category: 'blitz',
      breakMinutes: 1,
      handicap: null,
      status: 'registration',
      organizer: { username: 'org' },
      players: [],
      startedAt: null,
      viewer: { isOrganizer: true, joined: false },
    });
  });

  it('rechaza pedidos inválidos', async () => {
    const { org } = await setup();
    const cases: Record<string, unknown>[] = [
      { name: 'ab' },
      { system: 'knockout' },
      { rounds: 0 },
      { system: 'round-robin', rounds: 3 },
      { breakMinutes: 6 },
      { timeControl: { kind: 'correspondence', daysPerMove: 3 } },
      { handicap: { percentPerStep: 0, eloPerStep: 200 } },
    ];
    for (const patch of cases) {
      const res = await org.post('/api/tournaments', { ...BODY, ...patch });
      expect(res, JSON.stringify(patch)).toMatchObject({ status: 400, body: { error: 'invalid_tournament' } });
    }
    expect(await org.post('/api/tournaments')).toMatchObject({ status: 400, body: { error: 'invalid_body' } });
  });

  it('pide sesión, nombre elegido y el mismo origen', async () => {
    const { app, org } = await setup();
    expect(await reply(await app.post('/api/tournaments', BODY))).toMatchObject({ status: 401 });
    await app.post('/api/auth/test-login');
    expect(await reply(await app.post('/api/tournaments', BODY))).toMatchObject({ status: 403, body: { error: 'forbidden' } });
    expect(await org.post('/api/tournaments', BODY, 'https://otro.example')).toMatchObject({
      status: 403,
      body: { error: 'forbidden' },
    });
  });

  it('solo responde a GET y POST', async () => {
    const { app } = await setup();
    expect((await app.call('/api/tournaments', { method: 'DELETE' })).status).toBe(404);
  });
});

describe('GET /api/tournaments', () => {
  it('lista los torneos, el más reciente primero, sin sesión y con la cantidad de inscriptos', async () => {
    const { app, as, create } = await setup();
    const first = await create({ name: 'Primero' });
    app.state.now += 1000;
    const second = await create({ name: 'Segundo', system: 'round-robin', rounds: 2 });
    await as('ana').post(`/api/tournaments/${first}/join`);
    const res = await reply(await app.call('/api/tournaments'));
    expect(res.status).toBe(200);
    expect(res.body.tournaments?.map((t) => t.id)).toEqual([second, first]);
    expect(res.body.tournaments?.[1]).toMatchObject({
      name: 'Primero',
      organizer: 'org',
      playerCount: 1,
      status: 'registration',
      category: 'blitz',
    });
    expect(res.body.tournaments?.[0]).toMatchObject({ system: 'round-robin', rounds: 2, playerCount: 0 });
  });
});

describe('GET /api/tournaments/:id', () => {
  it('es público y el viewer depende de la sesión', async () => {
    const { app, as, org, create } = await setup();
    const id = await create();
    await as('ana').post(`/api/tournaments/${id}/join`);
    const anon = await reply(await app.call(`/api/tournaments/${id}`));
    expect(anon.body.tournament?.viewer).toEqual({ isOrganizer: false, joined: false });
    expect((await as('ana').get(`/api/tournaments/${id}`)).body.tournament?.viewer).toEqual({ isOrganizer: false, joined: true });
    expect((await org.get(`/api/tournaments/${id}`)).body.tournament?.viewer).toEqual({ isOrganizer: true, joined: false });
  });

  it('da 404 si no existe o el id es inválido', async () => {
    const { app } = await setup();
    for (const id of ['inexistente1', 'x', 'a%20b']) {
      expect((await app.call(`/api/tournaments/${id}`)).status).toBe(404);
    }
  });

  it('nunca incluye mails ni ids de usuario', async () => {
    const { app, as, create } = await setup();
    app.db.sqlite.prepare("UPDATE users SET email = 'secreto@example.com'").run();
    const id = await create();
    await as('ana').post(`/api/tournaments/${id}/join`);
    const text = await (await app.call(`/api/tournaments/${id}`)).text();
    const list = await (await app.call('/api/tournaments')).text();
    const userIds = (app.db.sqlite.prepare('SELECT id FROM users').all() as { id: string }[]).map((row) => row.id);
    for (const body of [text, list]) {
      expect(body).not.toContain('@');
      for (const userId of userIds) expect(body).not.toContain(userId);
    }
    expect(app.bodies.join('')).not.toContain('secreto');
  });
});

describe('orden de los inscriptos', () => {
  it('va por Elo declarado de la categoría del torneo, y ante igualdad por orden de inscripción', async () => {
    const { app, as, create } = await setup();
    setElo(app, 'ana', 'blitz', 1500);
    setElo(app, 'carla', 'blitz', 1900);
    setElo(app, 'beto', 'rapid', 2800); // otra categoría: no cuenta
    const id = await create();
    for (const name of ['beto', 'ana', 'carla']) {
      app.state.now += 10;
      await as(name).post(`/api/tournaments/${id}/join`);
    }
    const view = (await as('beto').get(`/api/tournaments/${id}`)).body.tournament;
    expect(view?.players).toEqual([
      { username: 'carla', elo: 1900 },
      { username: 'ana', elo: 1500 },
      { username: 'beto', elo: 1200 },
    ]);
  });

  it('el Elo vigente reordena mientras no empiece', async () => {
    const { app, as, create } = await setup();
    const id = await create();
    await as('ana').post(`/api/tournaments/${id}/join`);
    app.state.now += 10;
    await as('beto').post(`/api/tournaments/${id}/join`);
    setElo(app, 'beto', 'blitz', 2000);
    expect(names((await as('ana').get(`/api/tournaments/${id}`)).body.tournament)).toEqual(['beto', 'ana']);
  });

  it('queda fijo al empezar: cambiar el Elo después no reordena', async () => {
    const { app, as, org, create } = await setup();
    setElo(app, 'ana', 'blitz', 1800);
    const id = await create();
    for (const name of ['beto', 'ana', 'carla']) {
      app.state.now += 10;
      await as(name).post(`/api/tournaments/${id}/join`);
    }
    expect((await org.post(`/api/tournaments/${id}/start`)).status).toBe(200);
    setElo(app, 'carla', 'blitz', 3000);
    setElo(app, 'ana', 'blitz', 100);
    const view = (await org.get(`/api/tournaments/${id}`)).body.tournament;
    expect(view?.status).toBe('started');
    expect(view?.players).toEqual([
      { username: 'ana', elo: 1800 },
      { username: 'beto', elo: 1200 },
      { username: 'carla', elo: 1200 },
    ]);
    const seeds = app.db.sqlite.prepare('SELECT seed, elo FROM tournament_players ORDER BY seed').all();
    expect(seeds.map((row) => ({ ...row }))).toEqual([
      { seed: 0, elo: 1800 },
      { seed: 1, elo: 1200 },
      { seed: 2, elo: 1200 },
    ]);
  });
});

describe('inscripción', () => {
  it('se inscribe, se da de baja y no se puede repetir', async () => {
    const { as, create } = await setup();
    const id = await create();
    const ana = as('ana');
    const joined = await ana.post(`/api/tournaments/${id}/join`);
    expect(joined.status).toBe(200);
    expect(names(joined.body.tournament)).toEqual(['ana']);
    expect(joined.body.tournament?.viewer.joined).toBe(true);
    expect(await ana.post(`/api/tournaments/${id}/join`)).toMatchObject({ status: 409, body: { error: 'already_joined' } });
    const left = await ana.post(`/api/tournaments/${id}/leave`);
    expect(names(left.body.tournament)).toEqual([]);
    expect(await ana.post(`/api/tournaments/${id}/leave`)).toMatchObject({ status: 409, body: { error: 'not_joined' } });
  });

  it('el organizador se inscribe como cualquiera', async () => {
    const { org, create } = await setup();
    const id = await create();
    expect(names((await org.post(`/api/tournaments/${id}/join`)).body.tournament)).toEqual(['org']);
  });

  it('con la inscripción cerrada no entra nadie, y reabrir lo permite', async () => {
    const { as, org, create } = await setup();
    const id = await create();
    expect((await org.post(`/api/tournaments/${id}/close`)).body.tournament?.status).toBe('closed');
    expect(await as('ana').post(`/api/tournaments/${id}/join`)).toMatchObject({
      status: 409,
      body: { error: 'registration_closed' },
    });
    expect((await org.post(`/api/tournaments/${id}/open`)).body.tournament?.status).toBe('registration');
    expect((await as('ana').post(`/api/tournaments/${id}/join`)).status).toBe(200);
  });

  it('cerrar y reabrir dos veces no da error', async () => {
    const { org, create } = await setup();
    const id = await create();
    expect((await org.post(`/api/tournaments/${id}/open`)).body.tournament?.status).toBe('registration');
    await org.post(`/api/tournaments/${id}/close`);
    expect((await org.post(`/api/tournaments/${id}/close`)).body.tournament?.status).toBe('closed');
  });

  it('con la inscripción cerrada se puede dar de baja', async () => {
    const { as, org, create } = await setup();
    const id = await create();
    await as('ana').post(`/api/tournaments/${id}/join`);
    await org.post(`/api/tournaments/${id}/close`);
    expect(names((await as('ana').post(`/api/tournaments/${id}/leave`)).body.tournament)).toEqual([]);
  });

  it('pide sesión con nombre y el mismo origen', async () => {
    const { app, as, create } = await setup();
    const id = await create();
    expect((await reply(await app.post(`/api/tournaments/${id}/join`))).status).toBe(401);
    expect((await as('ana').post(`/api/tournaments/${id}/join`, undefined, 'https://otro.example')).status).toBe(403);
    await app.post('/api/auth/test-login');
    expect((await reply(await app.post(`/api/tournaments/${id}/join`))).status).toBe(403);
  });

  it('un torneo inexistente da 404', async () => {
    const { as } = await setup();
    expect((await as('ana').post('/api/tournaments/inexistente1/join')).status).toBe(404);
  });
});

describe('acciones del organizador', () => {
  it('un no-organizador recibe 403 en cada una, aunque esté inscripto', async () => {
    const { as, create } = await setup();
    const id = await create();
    const ana = as('ana');
    await ana.post(`/api/tournaments/${id}/join`);
    await as('beto').post(`/api/tournaments/${id}/join`);
    const attempts: [string, unknown][] = [
      ['close', undefined],
      ['open', undefined],
      ['remove', { username: 'beto' }],
      ['rounds', { rounds: 2 }],
      ['start', undefined],
    ];
    for (const [action, body] of attempts) {
      expect(await ana.post(`/api/tournaments/${id}/${action}`, body), action).toMatchObject({
        status: 403,
        body: { error: 'forbidden' },
      });
    }
    const view = (await ana.get(`/api/tournaments/${id}`)).body.tournament;
    expect(view).toMatchObject({ status: 'registration', rounds: 3 });
    expect(names(view)).toHaveLength(2);
  });

  it('saca a un jugador, sin distinguir mayúsculas', async () => {
    const { as, org, create } = await setup();
    const id = await create();
    await as('ana').post(`/api/tournaments/${id}/join`);
    await as('beto').post(`/api/tournaments/${id}/join`);
    const removed = await org.post(`/api/tournaments/${id}/remove`, { username: 'ANA' });
    expect(names(removed.body.tournament)).toEqual(['beto']);
    expect(await org.post(`/api/tournaments/${id}/remove`, { username: 'ana' })).toMatchObject({
      status: 409,
      body: { error: 'not_joined' },
    });
    expect(await org.post(`/api/tournaments/${id}/remove`, { username: 'nadie' })).toMatchObject({ body: { error: 'not_joined' } });
    expect(await org.post(`/api/tournaments/${id}/remove`, { username: 'a b' })).toMatchObject({
      status: 400,
      body: { error: 'invalid_tournament' },
    });
  });

  it('cambia las rondas dentro del rango del sistema', async () => {
    const { org, create } = await setup();
    const swiss = await create();
    expect((await org.post(`/api/tournaments/${swiss}/rounds`, { rounds: 7 })).body.tournament?.rounds).toBe(7);
    expect(await org.post(`/api/tournaments/${swiss}/rounds`, { rounds: 21 })).toMatchObject({
      status: 400,
      body: { error: 'invalid_tournament' },
    });
    const robin = await create({ system: 'round-robin', rounds: 1 });
    expect((await org.post(`/api/tournaments/${robin}/rounds`, { rounds: 2 })).body.tournament?.rounds).toBe(2);
    expect((await org.post(`/api/tournaments/${robin}/rounds`, { rounds: 3 })).status).toBe(400);
  });

  it('no empieza con menos de 2 inscriptos', async () => {
    const { as, org, create } = await setup();
    const id = await create({ rounds: 1 });
    expect(await org.post(`/api/tournaments/${id}/start`)).toMatchObject({ status: 409, body: { error: 'not_enough_players' } });
    await as('ana').post(`/api/tournaments/${id}/join`);
    expect(await org.post(`/api/tournaments/${id}/start`)).toMatchObject({ body: { error: 'not_enough_players' } });
    expect((await org.get(`/api/tournaments/${id}`)).body.tournament?.status).toBe('registration');
  });

  it('en suizo no empieza con más rondas que el máximo sin repetir rivales', async () => {
    const { as, org, create } = await setup();
    const id = await create({ rounds: 4 });
    for (const name of ['ana', 'beto', 'carla']) await as(name).post(`/api/tournaments/${id}/join`);
    // Con 3 jugadores el máximo es 3; con 4 rondas no alcanza.
    expect(await org.post(`/api/tournaments/${id}/start`)).toMatchObject({ status: 409, body: { error: 'too_many_rounds' } });
    await org.post(`/api/tournaments/${id}/rounds`, { rounds: 3 });
    expect((await org.post(`/api/tournaments/${id}/start`)).body.tournament).toMatchObject({ status: 'started', rounds: 3 });
  });

  it('el americano empieza con cualquier cantidad de vueltas válida', async () => {
    const { as, org, create } = await setup();
    const id = await create({ system: 'round-robin', rounds: 2 });
    for (const name of ['ana', 'beto']) await as(name).post(`/api/tournaments/${id}/join`);
    expect((await org.post(`/api/tournaments/${id}/start`)).body.tournament?.status).toBe('started');
  });

  it('empieza también con la inscripción cerrada y guarda cuándo', async () => {
    const { app, as, org, create } = await setup();
    const id = await create({ rounds: 1 });
    for (const name of ['ana', 'beto']) await as(name).post(`/api/tournaments/${id}/join`);
    await org.post(`/api/tournaments/${id}/close`);
    const started = await org.post(`/api/tournaments/${id}/start`);
    expect(started.body.tournament).toMatchObject({ status: 'started', startedAt: app.state.now });
  });

  it('después de empezar todo cambio da already_started', async () => {
    const { as, org, create } = await setup();
    const id = await create({ rounds: 1 });
    for (const name of ['ana', 'beto']) await as(name).post(`/api/tournaments/${id}/join`);
    await org.post(`/api/tournaments/${id}/start`);
    const attempts: [string, string, unknown][] = [
      ['org', 'close', undefined],
      ['org', 'open', undefined],
      ['org', 'remove', { username: 'ana' }],
      ['org', 'rounds', { rounds: 2 }],
      ['org', 'start', undefined],
      ['carla', 'join', undefined],
      ['ana', 'leave', undefined],
    ];
    for (const [who, action, body] of attempts) {
      expect(await as(who).post(`/api/tournaments/${id}/${action}`, body), action).toMatchObject({
        status: 409,
        body: { error: 'already_started' },
      });
    }
    expect(names((await org.get(`/api/tournaments/${id}`)).body.tournament)).toHaveLength(2);
  });
});

describe('startTournament', () => {
  it('no empieza si los inscriptos cambiaron entre la lectura y el batch', async () => {
    const { app, as, create } = await setup();
    const id = await create({ rounds: 1 });
    for (const name of ['ana', 'beto', 'carla']) await as(name).post(`/api/tournaments/${id}/join`);
    const row = await findTournament(app.env.DB, id);
    const players = row ? await loadPlayers(app.env.DB, row) : [];
    // Se leyó la lista sin carla, como si se hubiera inscripto justo después de la lectura.
    const stale = players.filter((p) => p.username !== 'carla').map((p) => ({ userId: p.user_id, elo: p.elo }));
    expect(await startTournament(app.env.DB, id, stale, app.state.now)).toBe(false);
    const seeds = app.db.sqlite.prepare('SELECT seed FROM tournament_players WHERE tournament_id = ?').all(id);
    expect(seeds.every((r) => (r as { seed: number | null }).seed === null)).toBe(true);
    expect((await findTournament(app.env.DB, id))?.status).toBe('registration');
  });
});
