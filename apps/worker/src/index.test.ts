import { describe, expect, it, vi } from 'vitest';
import worker, { attachEcho, handleRequest, type Env } from './index';

function fakeEnv(fail = false): Env {
  return {
    APP_ENV: 'dev',
    GAME: {} as unknown as DurableObjectNamespace,
    LOBBY: {} as unknown as DurableObjectNamespace,
    TOURNAMENT: {} as unknown as DurableObjectNamespace,
    DB: {
      prepare: () => ({
        first: () => (fail ? Promise.reject(new Error('boom')) : Promise.resolve({ ok: 1 })),
      }),
    } as unknown as D1Database,
  };
}

const get = (path: string, init?: RequestInit) => new Request(`http://localhost${path}`, init);

describe('worker', () => {
  it('GET /api/health responde ok con el entorno y la base', async () => {
    const res = await handleRequest(get('/api/health'), fakeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, env: 'dev', db: true });
  });
  it('health da 503 y loguea si la base falla', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await handleRequest(get('/api/health'), fakeEnv(true));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, env: 'dev', db: false });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  it('el handler exportado usa el mismo ruteo', async () => {
    const res = await worker.fetch(get('/api/health'), fakeEnv());
    expect(res.status).toBe(200);
  });
  it('otras rutas dan 404 JSON', async () => {
    const res = await handleRequest(get('/api/nada'), fakeEnv());
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ ok: false, error: 'not_found' });
  });
  it('otros métodos sobre health dan 404', async () => {
    const res = await handleRequest(get('/api/health', { method: 'POST' }), fakeEnv());
    expect(res.status).toBe(404);
  });
  it('ws/echo sin Upgrade da 426', async () => {
    const res = await handleRequest(get('/api/ws/echo'), fakeEnv());
    expect(res.status).toBe(426);
  });
  it('attachEcho acepta la conexión y devuelve cada mensaje', () => {
    let listener: (event: { data: unknown }) => void = () => undefined;
    const sent: unknown[] = [];
    const accept = vi.fn();
    attachEcho({
      accept,
      addEventListener: (_type, fn) => {
        listener = fn;
      },
      send: (data) => sent.push(data),
    });
    listener({ data: 'hola' });
    expect(accept).toHaveBeenCalled();
    expect(sent).toEqual(['hola']);
  });
});
