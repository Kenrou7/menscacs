import { describe, expect, it, vi } from 'vitest';
import type { SessionInfo } from '@menscacs/core';
import { chooseUsername, fetchSession, logout, testLogin } from './api';
import { createSessionStore } from './store';

const ANON: SessionInfo = { user: null, googleEnabled: true, testLoginEnabled: false };
const elo = { bullet: 1200, blitz: 1200, rapid: 1200, classical: 1200, correspondence: 1200 };
const LOGGED: SessionInfo = { user: { username: 'Pepe', elo, declaredElo: {}, preferences: {} }, googleEnabled: true, testLoginEnabled: false };

function fakeFetch(handler: (path: string, init?: RequestInit) => Response | Promise<Response>) {
  return vi.fn((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(String(input), init))) as unknown as typeof fetch &
    ReturnType<typeof vi.fn>;
}

describe('api de sesión', () => {
  it('fetchSession devuelve la sesión', async () => {
    const f = fakeFetch(() => Response.json(ANON));
    expect(await fetchSession(f)).toEqual({ ok: true, value: ANON });
    expect(f).toHaveBeenCalledWith('/api/auth/me', undefined);
  });

  it('chooseUsername manda el cuerpo como JSON y traduce el error del servidor', async () => {
    const f = fakeFetch(() => Response.json({ ok: false, error: 'username_taken' }, { status: 409 }));
    expect(await chooseUsername(f, { username: 'Pepe', elo: { blitz: 1500 } })).toEqual({
      ok: false,
      error: 'username_taken',
    });
    const [path, init] = f.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/auth/username');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ username: 'Pepe', elo: { blitz: 1500 } });
  });

  it('una respuesta que no es JSON o un corte de red dan error genérico', async () => {
    expect(await fetchSession(fakeFetch(() => new Response('<html>', { status: 502 })))).toEqual({
      ok: false,
      error: 'unexpected',
    });
    const caido = vi.fn(() => Promise.reject(new Error('sin red'))) as unknown as typeof fetch;
    expect(await fetchSession(caido)).toEqual({ ok: false, error: 'unexpected' });
  });

  it('testLogin manda el nombre solo si hay; logout hace POST', async () => {
    const f = fakeFetch(() => Response.json(LOGGED));
    await testLogin(f);
    await testLogin(f, 'Ana');
    await logout(f);
    const calls = f.mock.calls as [string, RequestInit][];
    expect(calls[0]?.[1].body).toBeUndefined();
    expect(JSON.parse(String(calls[1]?.[1].body))).toEqual({ name: 'Ana' });
    expect(calls[2]?.[0]).toBe('/api/auth/logout');
  });
});

describe('store de sesión', () => {
  it('empieza cargando, carga al primer suscriptor y avisa', async () => {
    const f = fakeFetch(() => Response.json(ANON));
    const store = createSessionStore(f);
    expect(store.getSnapshot()).toEqual({ status: 'loading' });
    const listener = vi.fn();
    store.subscribe(listener);
    store.subscribe(listener);
    await vi.waitFor(() => expect(store.getSnapshot()).toEqual({ status: 'ready', info: ANON }));
    expect(f).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalled();
  });

  it('un error de carga queda como error', async () => {
    const store = createSessionStore(fakeFetch(() => new Response('x', { status: 500 })));
    store.subscribe(() => undefined);
    await vi.waitFor(() => expect(store.getSnapshot()).toEqual({ status: 'error' }));
  });

  it('elegir nombre actualiza el estado; si falla, lo deja como estaba', async () => {
    const respuestas = [Response.json(ANON), Response.json({ error: 'username_taken' }, { status: 409 }), Response.json(LOGGED)];
    const store = createSessionStore(fakeFetch(() => respuestas.shift() ?? new Response('', { status: 500 })));
    store.subscribe(() => undefined);
    await vi.waitFor(() => expect(store.getSnapshot().status).toBe('ready'));
    expect((await store.chooseUsername({ username: 'Pepe', elo: {} })).ok).toBe(false);
    expect(store.getSnapshot()).toEqual({ status: 'ready', info: ANON });
    expect((await store.chooseUsername({ username: 'Pepe', elo: {} })).ok).toBe(true);
    expect(store.getSnapshot()).toEqual({ status: 'ready', info: LOGGED });
  });

  it('guardar la configuración manda el pedido y adopta la sesión devuelta', async () => {
    const saved: SessionInfo = {
      ...LOGGED,
      user: { username: 'Pepe', elo: { ...elo, blitz: 1500 }, declaredElo: { blitz: 1500 }, preferences: { theme: 'dark' } },
    };
    const f = fakeFetch((path) => Response.json(path === '/api/auth/me' ? LOGGED : saved));
    const store = createSessionStore(f);
    store.subscribe(() => undefined);
    await vi.waitFor(() => expect(store.getSnapshot().status).toBe('ready'));
    expect((await store.saveSettings({ elo: { blitz: 1500 }, preferences: { theme: 'dark' } })).ok).toBe(true);
    expect(store.getSnapshot()).toEqual({ status: 'ready', info: saved });
    const [path, init] = f.mock.calls[1] as [string, RequestInit];
    expect(path).toBe('/api/account/settings');
    expect(JSON.parse(String(init.body))).toEqual({ elo: { blitz: 1500 }, preferences: { theme: 'dark' } });
  });

  it('cerrar sesión vuelve a pedir la sesión', async () => {
    const respuestas = [Response.json(LOGGED), Response.json({ ok: true }), Response.json(ANON)];
    const store = createSessionStore(fakeFetch(() => respuestas.shift() ?? new Response('', { status: 500 })));
    store.subscribe(() => undefined);
    await vi.waitFor(() => expect(store.getSnapshot()).toEqual({ status: 'ready', info: LOGGED }));
    await store.logout();
    expect(store.getSnapshot()).toEqual({ status: 'ready', info: ANON });
  });

  it('borrar la cuenta hace DELETE y vuelve a pedir la sesión; si falla no la toca', async () => {
    const respuestas = [Response.json(LOGGED), Response.json({ ok: true }), Response.json(ANON)];
    const f = fakeFetch(() => respuestas.shift() ?? new Response('', { status: 500 }));
    const store = createSessionStore(f);
    store.subscribe(() => undefined);
    await vi.waitFor(() => expect(store.getSnapshot()).toEqual({ status: 'ready', info: LOGGED }));
    expect((await store.deleteAccount()).ok).toBe(true);
    const [path, init] = f.mock.calls[1] as [string, RequestInit];
    expect([path, init.method]).toEqual(['/api/account', 'DELETE']);
    expect(store.getSnapshot()).toEqual({ status: 'ready', info: ANON });

    const failing = createSessionStore(
      fakeFetch((path) =>
        path === '/api/account'
          ? Response.json({ ok: false, error: 'unauthorized' }, { status: 401 })
          : Response.json(LOGGED),
      ),
    );
    failing.subscribe(() => undefined);
    await vi.waitFor(() => expect(failing.getSnapshot()).toEqual({ status: 'ready', info: LOGGED }));
    expect(await failing.deleteAccount()).toEqual({
      ok: false,
      error: 'unauthorized',
    });
    expect(failing.getSnapshot()).toEqual({ status: 'ready', info: LOGGED });
  });
});
