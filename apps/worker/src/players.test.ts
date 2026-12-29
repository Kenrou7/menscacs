import { describe, expect, it } from 'vitest';
import type { PlayerGamesPage, PlayerProfile } from '@menscacs/core';
import { createApp } from './test/app';

interface GameSpec {
  id: string;
  white: string;
  black: string;
  status?: 'finished' | 'aborted';
  winner?: 'white' | 'black' | null;
  category?: string;
  endedAt?: number;
}

async function setup() {
  const app = createApp();
  for (const name of ['Ana', 'beto', 'carla']) await app.loginAs(name);
  const userId = (name: string): string =>
    (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
  /** Registra la partida directo en D1: lo que pasa en el Durable Object ya se prueba aparte. */
  function addGame(spec: GameSpec): void {
    const status = spec.status ?? 'finished';
    app.db.sqlite
      .prepare(
        `INSERT INTO games (id, white_id, black_id, category, time_control, handicap, white_elo, black_elo,
           white_start_ms, black_start_ms, status, winner, reason, moves, created_at, started_at, ended_at)
         VALUES (?, ?, ?, ?, ?, NULL, 1500, 1300, 300000, 300000, ?, ?, ?, ?, 1, 1, ?)`,
      )
      .run(
        spec.id,
        userId(spec.white),
        userId(spec.black),
        spec.category ?? 'blitz',
        JSON.stringify({ kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }),
        status,
        spec.winner ?? null,
        status === 'aborted' ? 'no_first_move' : 'resignation',
        JSON.stringify([{ uci: 'e2e4' }, { uci: 'e7e5' }, { uci: 'g1f3' }]),
        spec.endedAt ?? 1000,
      );
  }
  const games = async (name: string, query = ''): Promise<PlayerGamesPage> =>
    (await (await app.call(`/api/players/${name}/games${query}`)).json()) as PlayerGamesPage;
  const ids = (page: PlayerGamesPage): string[] => page.games.map((game) => game.id);
  return { app, addGame, games, ids };
}

describe('GET /api/players/:username', () => {
  it('un usuario que no existe da 404', async () => {
    const { app } = await setup();
    for (const path of ['/api/players/nadie', '/api/players/nadie/games', '/api/players/%E0%A4%A']) {
      const res = await app.call(path);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ ok: false, error: 'not_found' });
    }
  });

  it('un usuario sin nombre elegido no tiene perfil', async () => {
    const { app } = await setup();
    await app.post('/api/auth/test-login');
    expect((await app.call('/api/players/undefined')).status).toBe(404);
  });

  it('busca sin distinguir mayúsculas y devuelve el nombre real, sin sesión', async () => {
    const { app } = await setup();
    const res = await app.call('/api/players/aNA');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { ok: true; player: PlayerProfile };
    expect(body.player.username).toBe('Ana');
  });

  it('resuelve el Elo: 1200 sin cargar y el declarado donde lo hay', async () => {
    const { app } = await setup();
    const id = (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get('beto') as { id: string }).id;
    app.db.sqlite.prepare("INSERT INTO user_elo (user_id, category, elo) VALUES (?, 'rapid', 1800)").run(id);
    const { player } = (await (await app.call('/api/players/beto')).json()) as { player: PlayerProfile };
    expect(player.elo).toEqual({ bullet: 1200, blitz: 1200, rapid: 1800, classical: 1200, correspondence: 1200 });
    expect(player.declaredElo).toEqual({ rapid: 1800 });
  });

  it('nunca incluye el mail ni ids internos', async () => {
    const { app } = await setup();
    app.db.sqlite.prepare("UPDATE users SET email = 'secreto@example.com' WHERE username = 'Ana'").run();
    const id = (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get('Ana') as { id: string }).id;
    const text = await (await app.call('/api/players/Ana')).text();
    expect(text).not.toContain('secreto');
    expect(text).not.toContain('@');
    expect(text).not.toContain(id);
  });

  it('solo responde a GET', async () => {
    const { app } = await setup();
    expect((await app.post('/api/players/Ana')).status).toBe(404);
  });
});

describe('GET /api/players/:username/games', () => {
  it('muestra la partida desde el lado del jugador, con blancas o negras', async () => {
    const { addGame, games } = await setup();
    addGame({ id: 'p-blancas', white: 'Ana', black: 'beto', winner: 'white', endedAt: 2000 });
    addGame({ id: 'p-negras', white: 'beto', black: 'Ana', winner: 'white', endedAt: 1000 });
    const page = await games('Ana');
    expect(page.games[0]).toEqual({
      id: 'p-blancas',
      color: 'white',
      opponent: { username: 'beto', elo: 1300 },
      elo: 1500,
      category: 'blitz',
      timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
      status: 'finished',
      winner: 'white',
      reason: 'resignation',
      outcome: 'win',
      moveCount: 3,
      endedAt: 2000,
    });
    expect(page.games[1]).toMatchObject({
      color: 'black',
      opponent: { username: 'beto', elo: 1500 },
      elo: 1300,
      outcome: 'loss',
    });
    expect(page).toMatchObject({ page: 1, hasMore: false });
  });

  it('no mezcla partidas de otros y ordena de la más reciente a la más vieja', async () => {
    const { addGame, games, ids } = await setup();
    addGame({ id: 'a', white: 'Ana', black: 'beto', endedAt: 100 });
    addGame({ id: 'b', white: 'beto', black: 'Ana', endedAt: 300 });
    addGame({ id: 'c', white: 'beto', black: 'carla', endedAt: 200 });
    addGame({ id: 'd', white: 'carla', black: 'Ana', endedAt: 300 });
    expect(ids(await games('Ana'))).toEqual(['d', 'b', 'a']);
    expect(ids(await games('carla'))).toEqual(['d', 'c']);
  });

  it('pagina de a 20 y avisa si hay más', async () => {
    const { addGame, games, ids } = await setup();
    for (let i = 1; i <= 25; i += 1) addGame({ id: `g${String(i).padStart(2, '0')}`, white: 'Ana', black: 'beto', endedAt: i });
    const first = await games('Ana');
    expect(first.games).toHaveLength(20);
    expect(first).toMatchObject({ page: 1, hasMore: true });
    expect(first.games[0]?.id).toBe('g25');
    const second = await games('Ana', '?page=2');
    expect(ids(second)).toEqual(['g05', 'g04', 'g03', 'g02', 'g01']);
    expect(second).toMatchObject({ page: 2, hasMore: false });
    expect(await games('Ana', '?page=3')).toMatchObject({ games: [], hasMore: false });
  });

  it('con exactamente 20 no hay página siguiente', async () => {
    const { addGame, games } = await setup();
    for (let i = 1; i <= 20; i += 1) addGame({ id: `g${i}`, white: 'Ana', black: 'beto', endedAt: i });
    expect((await games('Ana')).hasMore).toBe(false);
  });

  it('filtra por resultado desde el punto de vista del jugador', async () => {
    const { addGame, games, ids } = await setup();
    addGame({ id: 'gana-b', white: 'Ana', black: 'beto', winner: 'white', endedAt: 1 });
    addGame({ id: 'gana-n', white: 'beto', black: 'Ana', winner: 'black', endedAt: 2 });
    addGame({ id: 'pierde-b', white: 'Ana', black: 'beto', winner: 'black', endedAt: 3 });
    addGame({ id: 'pierde-n', white: 'beto', black: 'Ana', winner: 'white', endedAt: 4 });
    addGame({ id: 'tablas', white: 'Ana', black: 'beto', winner: null, endedAt: 5 });
    addGame({ id: 'anulada', white: 'beto', black: 'Ana', status: 'aborted', endedAt: 6 });
    expect(ids(await games('Ana', '?result=win'))).toEqual(['gana-n', 'gana-b']);
    expect(ids(await games('Ana', '?result=loss'))).toEqual(['pierde-n', 'pierde-b']);
    expect(ids(await games('Ana', '?result=draw'))).toEqual(['tablas']);
    expect(ids(await games('Ana', '?result=aborted'))).toEqual(['anulada']);
    expect(ids(await games('beto', '?result=win'))).toEqual(['pierde-n', 'pierde-b']);
    expect((await games('Ana', '?result=')).games).toHaveLength(6);
  });

  it('filtra por categoría y combina filtros', async () => {
    const { addGame, games, ids } = await setup();
    addGame({ id: 'b1', white: 'Ana', black: 'beto', winner: 'white', category: 'blitz', endedAt: 1 });
    addGame({ id: 'b2', white: 'Ana', black: 'beto', winner: 'black', category: 'blitz', endedAt: 2 });
    addGame({ id: 'r1', white: 'Ana', black: 'beto', winner: 'white', category: 'rapid', endedAt: 3 });
    expect(ids(await games('Ana', '?category=blitz'))).toEqual(['b2', 'b1']);
    expect(ids(await games('Ana', '?category=rapid&result=win'))).toEqual(['r1']);
    expect(ids(await games('Ana', '?category=blitz&result=win'))).toEqual(['b1']);
    expect(await games('Ana', '?category=bullet')).toMatchObject({ games: [] });
  });

  it('una consulta inválida da 400', async () => {
    const { app } = await setup();
    for (const query of ['?page=0', '?page=x', '?page=99999', '?result=ganadas', '?category=ajedrez']) {
      const res = await app.call(`/api/players/Ana/games${query}`);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'invalid_query' });
    }
  });

  it('no manda las jugadas ni ids de usuario', async () => {
    const { app, addGame } = await setup();
    addGame({ id: 'p1', white: 'Ana', black: 'beto' });
    const text = await (await app.call('/api/players/Ana/games')).text();
    expect(text).not.toContain('e2e4');
    expect(text).not.toContain('white_id');
  });
});
