import { describe, expect, it } from 'vitest';
import worker, { handleRequest } from './index';

describe('worker', () => {
  it('GET /api/health responde ok', async () => {
    const res = handleRequest(new Request('http://localhost/api/health'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
  it('el handler exportado usa el mismo ruteo', () => {
    const res = worker.fetch(new Request('http://localhost/api/health'));
    expect(res.status).toBe(200);
  });
  it('otras rutas dan 404 JSON', async () => {
    const res = handleRequest(new Request('http://localhost/api/nada'));
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ ok: false, error: 'not_found' });
  });
  it('otros métodos sobre health dan 404', () => {
    const res = handleRequest(new Request('http://localhost/api/health', { method: 'POST' }));
    expect(res.status).toBe(404);
  });
});
