import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionInfo } from '@menscacs/core';
import { createApp, loginWithGoogle, ORIGIN, type App } from './test/app';
import { TEST_CLIENT_ID, TEST_EMAIL, validClaims } from './test/google-fake';

async function me(app: App): Promise<SessionInfo> {
  return (await (await app.call('/api/auth/me')).json()) as SessionInfo;
}

function count(app: App, table: string): number {
  const row = app.db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
  return row.n;
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('ingreso con Google', () => {
  it('sin secrets: start da 503 y me avisa que Google está deshabilitado', async () => {
    const app = createApp({ google: false });
    const res = await app.call('/api/auth/google/start');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: 'google_disabled' });
    expect((await me(app)).googleEnabled).toBe(false);
  });

  it('start redirige a Google con PKCE S256, state y solo los permisos pedidos', async () => {
    const app = createApp();
    const res = await app.call('/api/auth/google/start');
    expect(res.status).toBe(302);
    const url = new URL(res.headers.get('location') ?? '');
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe(TEST_CLIENT_ID);
    expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');

    const [state, verifier] = (app.cookies.get('menscacs_oauth') ?? '').split('.');
    expect(state).toBe(url.searchParams.get('state'));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    expect(url.searchParams.get('code_challenge')).toBe(Buffer.from(digest).toString('base64url'));
    expect(res.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(res.headers.get('set-cookie')).toContain('Path=/api/auth');
  });

  it('el flujo completo crea usuario y sesión, y manda el verifier a Google', async () => {
    const app = createApp();
    const res = await loginWithGoogle(app);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/onboarding');
    expect(app.cookies.has('menscacs_oauth')).toBe(false);

    const [request] = app.google.requests;
    expect(request?.url).toBe('https://oauth2.googleapis.com/token');
    expect(request?.params.get('code')).toBe('codigo-123');
    expect(request?.params.get('grant_type')).toBe('authorization_code');
    expect(request?.params.get('client_secret')).toBe('secreto-de-prueba');
    expect(request?.params.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(request?.params.get('code_verifier')).toMatch(/^[\w-]{40,}$/);

    expect(await me(app)).toMatchObject({ user: { username: null }, googleEnabled: true, testLoginEnabled: true });
  });

  it('la cookie de sesión es HttpOnly, Secure y SameSite, y en D1 no queda el token', async () => {
    const app = createApp();
    const res = await loginWithGoogle(app);
    const session = res.headers.getSetCookie().find((line) => line.startsWith('menscacs_session='));
    expect(session).toMatch(/HttpOnly/);
    expect(session).toMatch(/Secure/);
    expect(session).toMatch(/SameSite=Lax/);
    expect(session).toMatch(/Path=\//);
    const token = app.cookies.get('menscacs_session') ?? '';
    expect(token.length).toBeGreaterThanOrEqual(40);
    const stored = app.db.sqlite.prepare('SELECT * FROM sessions').all();
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(JSON.stringify(app.db.sqlite.prepare('SELECT * FROM users').all())).not.toContain(token);
  });

  it('el mismo usuario de Google que vuelve entra a la portada y no se duplica', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    await app.post('/api/auth/username', { username: 'Pepe' });
    app.cookies.clear();
    const res = await loginWithGoogle(app);
    expect(res.headers.get('location')).toBe('/');
    expect(count(app, 'users')).toBe(1);
    expect((await me(app)).user?.username).toBe('Pepe');
  });

  it('con next válido vuelve ahí; sin nombre pasa por el onboarding conservándolo', async () => {
    const app = createApp();
    const first = await loginWithGoogle(app, '/challenge/abc.1?x=1');
    expect(first.headers.get('location')).toBe(`/onboarding?next=${encodeURIComponent('/challenge/abc.1?x=1')}`);
    await app.post('/api/auth/username', { username: 'Pepe' });
    app.cookies.clear();
    const again = await loginWithGoogle(app, '/challenge/abc.1?x=1');
    expect(again.headers.get('location')).toBe('/challenge/abc.1?x=1');
    expect(app.cookies.has('menscacs_oauth')).toBe(false);
  });

  it('un next externo o inválido se descarta y se vuelve a la portada', async () => {
    for (const next of ['https://evil.example', '//evil.example', '/\\evil.example', '/%2fevil.example', 'play']) {
      const app = createApp();
      const res = await loginWithGoogle(app, next);
      expect(res.headers.get('location'), next).toBe('/onboarding');
    }
  });

  it('un next manipulado en la cookie se vuelve a validar al volver de Google', async () => {
    const app = createApp();
    const start = await app.call('/api/auth/google/start');
    const state = new URL(start.headers.get('location') ?? '').searchParams.get('state') ?? '';
    app.cookies.set('menscacs_oauth', `${app.cookies.get('menscacs_oauth')}.${encodeURIComponent('//evil.example')}`);
    const res = await app.call(`/api/auth/google/callback?code=codigo-123&state=${state}`);
    expect(res.headers.get('location')).toBe('/onboarding');
  });

  it('un state que no coincide se rechaza y no crea sesión', async () => {
    const app = createApp();
    await app.call('/api/auth/google/start');
    const res = await app.call('/api/auth/google/callback?code=x&state=otro');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=state');
    expect(count(app, 'sessions')).toBe(0);
    expect(app.google.requests).toHaveLength(0);
    expect(app.cookies.has('menscacs_oauth')).toBe(false);
  });

  it('sin state en la query, o sin cookie, se rechaza', async () => {
    const app = createApp();
    await app.call('/api/auth/google/start');
    expect((await app.call('/api/auth/google/callback?code=x')).headers.get('location')).toBe('/login?error=state');

    const sinCookie = createApp();
    const res = await sinCookie.call('/api/auth/google/callback?code=x&state=abc');
    expect(res.headers.get('location')).toBe('/login?error=state');
    expect(sinCookie.google.requests).toHaveLength(0);
  });

  it('si Google informa un error (el usuario canceló) vuelve al login', async () => {
    const app = createApp();
    const start = await app.call('/api/auth/google/start');
    const state = new URL(start.headers.get('location') ?? '').searchParams.get('state');
    const res = await app.call(`/api/auth/google/callback?error=access_denied&state=${state}`);
    expect(res.headers.get('location')).toBe('/login?error=denied');
  });

  it.each([
    ['aud', { aud: 'otro-cliente' }],
    ['iss', { iss: 'https://evil.example' }],
    ['exp', { exp: 1_700_000_000 }],
    ['sub', { sub: undefined }],
  ])('rechaza un id_token con %s inválido', async (_name, override) => {
    const app = createApp();
    app.state.claims = validClaims(app.state.now, override);
    const res = await loginWithGoogle(app);
    expect(res.headers.get('location')).toBe('/login?error=failed');
    expect(count(app, 'users')).toBe(0);
    expect(count(app, 'sessions')).toBe(0);
    expect(console.error).toHaveBeenCalled();
  });

  it('acepta el issuer sin esquema', async () => {
    const app = createApp();
    app.state.claims = validClaims(app.state.now, { iss: 'accounts.google.com' });
    expect((await loginWithGoogle(app)).headers.get('location')).toBe('/onboarding');
  });

  it('un id_token sin claims falla sin crear nada', async () => {
    const app = createApp();
    app.state.claims = {};
    const res = await loginWithGoogle(app);
    expect(res.headers.get('location')).toBe('/login?error=failed');
    expect(count(app, 'users')).toBe(0);
  });
});

describe('sesión y nombre de usuario', () => {
  it('sin sesión: me da user null y username responde 401', async () => {
    const app = createApp();
    expect(await me(app)).toEqual({ user: null, googleEnabled: true, testLoginEnabled: true });
    expect((await app.post('/api/auth/username', { username: 'Pepe' })).status).toBe(401);
  });

  it('me nunca se cachea', async () => {
    expect((await createApp().call('/api/auth/me')).headers.get('cache-control')).toBe('no-store');
  });

  it('elige nombre y Elo; lo no cargado vale 1200', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    const res = await app.post('/api/auth/username', { username: 'Pepe', elo: { blitz: 1800, rapid: 100 } });
    expect(res.status).toBe(200);
    const info = (await res.json()) as SessionInfo;
    expect(info.user).toEqual({
      username: 'Pepe',
      elo: { bullet: 1200, blitz: 1800, rapid: 100, classical: 1200, correspondence: 1200 },
      declaredElo: { blitz: 1800, rapid: 100 },
      preferences: {},
    });
    expect(await me(app)).toEqual(info);
    expect(count(app, 'user_elo')).toBe(2);
  });

  it('rechaza nombre o Elo inválidos sin guardar nada', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    expect(await (await app.post('/api/auth/username', { username: 'a' })).json()).toMatchObject({
      error: 'invalid_username',
    });
    const bad = await app.post('/api/auth/username', { username: 'Pepe', elo: { blitz: 99 } });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: 'invalid_elo' });
    const malformed = await app.call('/api/auth/username', { method: 'POST', body: '{no es json' });
    expect(malformed.status).toBe(400);
    expect((await me(app)).user?.username).toBeNull();
    expect(count(app, 'user_elo')).toBe(0);
  });

  it('el nombre no se puede cambiar', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    await app.post('/api/auth/username', { username: 'Pepe', elo: { blitz: 1500 } });
    const res = await app.post('/api/auth/username', { username: 'Otro', elo: { blitz: 2000 } });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: 'username_already_set' });
    expect((await me(app)).user).toMatchObject({ username: 'Pepe', elo: { blitz: 1500 } });
  });

  it('el nombre es único sin distinguir mayúsculas', async () => {
    const a = createApp();
    await loginWithGoogle(a);
    await a.post('/api/auth/username', { username: 'Pepe' });
    // Segundo usuario en la misma base: otra sesión.
    const resB = await a.post('/api/auth/test-login');
    expect(resB.status).toBe(200);
    const taken = await a.post('/api/auth/username', { username: 'PEPE' });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({ error: 'username_taken' });
  });

  it('dos altas simultáneas de "Pepe" y "pepe": una gana y la otra recibe 409', async () => {
    const a = createApp();
    const first = await a.post('/api/auth/test-login');
    const cookieA = a.cookies.get('menscacs_session') ?? '';
    expect(first.status).toBe(200);
    await a.post('/api/auth/test-login');
    const cookieB = a.cookies.get('menscacs_session') ?? '';
    expect(cookieA).not.toBe(cookieB);

    const send = (cookie: string, username: string): Promise<Response> =>
      a.call('/api/auth/username', {
        method: 'POST',
        headers: { cookie: `menscacs_session=${cookie}` },
        body: JSON.stringify({ username }),
      });
    const results = await Promise.all([send(cookieA, 'Pepe'), send(cookieB, 'pepe')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(count(a, 'users WHERE username IS NOT NULL')).toBe(1);
  });

  it('un error de la base que no es de unicidad se propaga', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    app.db.sqlite.exec('DROP TABLE user_elo');
    await expect(app.post('/api/auth/username', { username: 'Pepe', elo: { blitz: 1500 } })).rejects.toThrow();
  });

  it('cerrar sesión la invalida en el servidor aunque se reenvíe la cookie', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    await app.post('/api/auth/username', { username: 'Pepe' });
    const token = app.cookies.get('menscacs_session') ?? '';
    const res = await app.post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect(count(app, 'sessions')).toBe(0);

    app.cookies.set('menscacs_session', token);
    expect((await me(app)).user).toBeNull();
  });

  it('una sesión vencida no vale', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    expect((await me(app)).user).not.toBeNull();
    app.state.now += 31 * 24 * 60 * 60 * 1000;
    expect((await me(app)).user).toBeNull();
  });

  it('los POST con otro Origin se rechazan', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    const res = await app.post('/api/auth/username', { username: 'Pepe' }, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect((await app.post('/api/auth/logout', undefined, { origin: 'https://evil.example' })).status).toBe(403);
    expect(count(app, 'sessions')).toBe(1);
  });

  it('el mail no aparece en ninguna respuesta, ni siquiera en me', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    await app.post('/api/auth/username', { username: 'Pepe', elo: { blitz: 1500 } });
    await me(app);
    await app.post('/api/auth/logout');
    expect(app.bodies.length).toBeGreaterThan(3);
    for (const body of app.bodies) expect(body).not.toContain(TEST_EMAIL);
    // El mail sí se guarda: es lo que el control tiene que poder distinguir.
    expect(JSON.stringify(app.db.sqlite.prepare('SELECT email FROM users').all())).toContain(TEST_EMAIL);
  });
});

describe('ingreso de prueba', () => {
  it.each(['dev', 'production', 'staging', 'Local', ''])('con APP_ENV=%j no existe (404 como cualquier ruta)', async (appEnv) => {
    const app = createApp({ appEnv });
    const res = await app.post('/api/auth/test-login', { name: 'Pepe' });
    const missing = await app.post('/api/auth/no-existe');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual(await missing.json());
    expect(count(app, 'users')).toBe(0);
    expect(count(app, 'sessions')).toBe(0);
    expect((await me(app)).testLoginEnabled).toBe(false);
  });

  it('con APP_ENV=local crea usuario y sesión; sin nombre queda para el onboarding', async () => {
    const app = createApp({ appEnv: 'local' });
    const res = await app.post('/api/auth/test-login');
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(((await res.json()) as SessionInfo).user?.username).toBeNull();
  });

  it('con nombre válido y libre ya queda con ese nombre; si está ocupado o es inválido, sin nombre', async () => {
    const app = createApp();
    expect(((await (await app.post('/api/auth/test-login', { name: 'Ana' })).json()) as SessionInfo).user?.username).toBe('Ana');
    const taken = (await (await app.post('/api/auth/test-login', { name: 'ana' })).json()) as SessionInfo;
    expect(taken.user?.username).toBeNull();
    const invalid = (await (await app.post('/api/auth/test-login', { name: 'a' })).json()) as SessionInfo;
    expect(invalid.user?.username).toBeNull();
    expect((await app.post('/api/auth/test-login', { name: 5 })).status).toBe(400);
  });

  it('wrangler.toml no declara ningún APP_ENV local', () => {
    const toml = readFileSync(join(import.meta.dirname, '..', 'wrangler.toml'), 'utf8');
    const values = [...toml.matchAll(/^\s*APP_ENV\s*=\s*"([^"]*)"/gm)].map((match) => match[1]);
    expect(values.length).toBeGreaterThanOrEqual(2);
    expect(values).not.toContain('local');
  });
});
