import { describe, expect, it } from 'vitest';
import type { RateLimiter } from './env';
import { rateLimited } from './rate-limit';
import { createApp } from './test/app';
import { BODY, setup } from './test/tournament-clients';

const CLOCK = { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 };

/** Deja pasar `allowed` pedidos y rechaza el resto; guarda las claves que vio. */
function fakeLimiter(allowed: number): RateLimiter & { keys: string[] } {
  const keys: string[] = [];
  return {
    keys,
    async limit({ key }) {
      keys.push(key);
      return { success: keys.length <= allowed };
    },
  };
}

describe('rateLimited', () => {
  it('sin binding deja pasar', async () => {
    expect(await rateLimited(undefined, 'x')).toBeNull();
  });

  it('responde 429 con rate_limited y Retry-After al pasarse', async () => {
    const limiter = fakeLimiter(1);
    expect(await rateLimited(limiter, 'x')).toBeNull();
    const res = await rateLimited(limiter, 'x');
    expect(res?.status).toBe(429);
    expect(res?.headers.get('retry-after')).toBe('60');
    expect(await res?.json()).toEqual({ ok: false, error: 'rate_limited' });
  });
});

describe('límites en las rutas', () => {
  it('crear partidas: 429 al pasarse, por usuario, y sin binding no se limita', async () => {
    const app = createApp();
    const cookie = await app.loginAs('ana');
    const create = () =>
      app.call('/api/games', { method: 'POST', headers: { cookie }, body: JSON.stringify({ timeControl: CLOCK }) });

    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(201);

    const limiter = fakeLimiter(1);
    app.env.GAME_LIMITER = limiter;
    expect((await create()).status).toBe(201);
    const limited = await create();
    expect(limited.status).toBe(429);
    expect(((await limited.json()) as { error: string }).error).toBe('rate_limited');
    // La clave es el usuario, no la IP.
    expect(new Set(limiter.keys).size).toBe(1);
    expect(limiter.keys[0]).not.toBe('unknown');
  });

  it('crear partidas sin sesión no gasta el límite', async () => {
    const app = createApp();
    const limiter = fakeLimiter(0);
    app.env.GAME_LIMITER = limiter;
    const res = await app.post('/api/games', { timeControl: CLOCK });
    expect(res.status).toBe(401);
    expect(limiter.keys).toEqual([]);
  });

  it('crear torneos: 429 al pasarse y no escribe en D1', async () => {
    const { app, org } = await setup(['org']);
    app.env.TOURNAMENT_LIMITER = fakeLimiter(1);
    expect((await org.post('/api/tournaments', BODY)).status).toBe(201);
    const limited = await org.post('/api/tournaments', BODY);
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe('rate_limited');
    const count = app.db.sqlite.prepare('SELECT COUNT(*) AS n FROM tournaments').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('inicio del ingreso con Google: vuelve a /login con rate_limited, por IP', async () => {
    const app = createApp();
    const limiter = fakeLimiter(1);
    app.env.AUTH_LIMITER = limiter;
    const headers = { 'cf-connecting-ip': '203.0.113.7' };
    const first = await app.call('/api/auth/google/start', { headers });
    expect(first.status).toBe(302);
    expect(first.headers.get('location')).toContain('accounts.google.com');
    const second = await app.call('/api/auth/google/start', { headers });
    expect(second.status).toBe(302);
    expect(second.headers.get('location')).toBe('/login?error=rate_limited');
    expect(limiter.keys).toEqual(['203.0.113.7', '203.0.113.7']);
  });

  it('elegir nombre de usuario: 429 al pasarse', async () => {
    const app = createApp();
    const cookie = await app.loginAs('ana');
    app.env.AUTH_LIMITER = fakeLimiter(0);
    const res = await app.call('/api/auth/username', {
      method: 'POST',
      headers: { cookie },
      body: JSON.stringify({ username: 'otro', elo: {} }),
    });
    expect(res.status).toBe(429);
  });

  it('el ingreso de prueba no se limita', async () => {
    const app = createApp();
    const limiter = fakeLimiter(0);
    app.env.AUTH_LIMITER = limiter;
    const res = await app.post('/api/auth/test-login', { name: 'ana' });
    expect(res.status).toBe(200);
    expect(limiter.keys).toEqual([]);
  });
});
