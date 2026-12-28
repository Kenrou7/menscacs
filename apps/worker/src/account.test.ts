import { describe, expect, it } from 'vitest';
import type { SessionInfo } from '@menscacs/core';
import { createApp, loginWithGoogle, type App } from './test/app';
import { TEST_EMAIL } from './test/google-fake';

const SETTINGS = '/api/account/settings';

async function me(app: App): Promise<SessionInfo> {
  return (await (await app.call('/api/auth/me')).json()) as SessionInfo;
}

/** Ingresa con Google y elige nombre. */
async function loggedIn(app = createApp()): Promise<App> {
  await loginWithGoogle(app);
  const res = await app.post('/api/auth/username', { username: 'Pepe' });
  expect(res.status).toBe(200);
  return app;
}

describe('POST /api/account/settings', () => {
  it('sin sesión da 401', async () => {
    const res = await createApp().post(SETTINGS, { preferences: { theme: 'dark' } });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: 'unauthorized' });
  });

  it('sin nombre de usuario elegido da 403', async () => {
    const app = createApp();
    await loginWithGoogle(app);
    const res = await app.post(SETTINGS, { preferences: { theme: 'dark' } });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: 'forbidden' });
  });

  it('con origen ajeno da 403 y no guarda nada', async () => {
    const app = await loggedIn();
    const res = await app.post(SETTINGS, { preferences: { theme: 'dark' } }, { origin: 'https://otro.example' });
    expect(res.status).toBe(403);
    expect((await me(app)).user?.preferences).toEqual({});
  });

  it('guarda el Elo y lo borra con null: vuelve a 1200 y deja de figurar como cargado', async () => {
    const app = await loggedIn();
    const saved = (await (await app.post(SETTINGS, { elo: { blitz: 1750, rapid: 1500 } })).json()) as SessionInfo;
    expect(saved.user?.elo).toMatchObject({ blitz: 1750, rapid: 1500, bullet: 1200 });
    expect(saved.user?.declaredElo).toEqual({ blitz: 1750, rapid: 1500 });

    const cleared = (await (await app.post(SETTINGS, { elo: { blitz: null } })).json()) as SessionInfo;
    expect(cleared.user?.elo.blitz).toBe(1200);
    expect(cleared.user?.declaredElo).toEqual({ rapid: 1500 });
    expect((await me(app)).user?.declaredElo).toEqual({ rapid: 1500 });
  });

  it('borrar un Elo que no estaba cargado no falla', async () => {
    const app = await loggedIn();
    const res = await app.post(SETTINGS, { elo: { bullet: null } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as SessionInfo).user?.declaredElo).toEqual({});
  });

  it('rechaza cuerpos inválidos con 400 y no guarda nada de un pedido a medias', async () => {
    const app = await loggedIn();
    const cases: [unknown, string][] = [
      [[], 'invalid_body'],
      [{ elo: { blitz: 99 } }, 'invalid_elo'],
      [{ elo: { blitz: 1500, ajedrez: 1500 } }, 'invalid_elo'],
      [{ preferences: { theme: 'rojo' } }, 'invalid_preferences'],
      [{ elo: { blitz: 1500 }, preferences: { sound: 'si' } }, 'invalid_preferences'],
    ];
    for (const [body, error] of cases) {
      const res = await app.post(SETTINGS, body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error });
    }
    const raw = await app.call(SETTINGS, { method: 'POST', body: '{no es json', headers: { 'content-type': 'application/json' } });
    expect(raw.status).toBe(400);
    expect((await me(app)).user).toMatchObject({ declaredElo: {}, preferences: {} });
  });

  it('las preferencias parciales se mezclan con lo ya guardado', async () => {
    const app = await loggedIn();
    await app.post(SETTINGS, { preferences: { theme: 'dark', locale: 'en' } });
    const res = (await (await app.post(SETTINGS, { preferences: { sound: false, theme: 'light' } })).json()) as SessionInfo;
    expect(res.user?.preferences).toEqual({ theme: 'light', locale: 'en', sound: false });
    // Un pedido solo de Elo no pisa las preferencias.
    await app.post(SETTINGS, { elo: { blitz: 1400 } });
    expect((await me(app)).user?.preferences).toEqual({ theme: 'light', locale: 'en', sound: false });
  });

  it('otro dispositivo del mismo usuario ve lo guardado al ingresar', async () => {
    const app = await loggedIn();
    await app.post(SETTINGS, { elo: { classical: 2000 }, preferences: { theme: 'dark', sound: true } });

    // Segundo "navegador": jar de cookies vacío y una sesión nueva del mismo usuario de Google.
    app.cookies.clear();
    expect((await me(app)).user).toBeNull();
    await loginWithGoogle(app);
    expect((await me(app)).user).toMatchObject({
      username: 'Pepe',
      declaredElo: { classical: 2000 },
      preferences: { theme: 'dark', sound: true },
    });
  });

  it('nunca devuelve el mail', async () => {
    const app = await loggedIn();
    const text = await (await app.post(SETTINGS, { preferences: { locale: 'en' } })).text();
    expect(text).not.toContain(TEST_EMAIL);
    expect(text).not.toContain('@');
  });
});
