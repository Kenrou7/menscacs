import { describe, expect, it } from 'vitest';
import { parseArgs, validateHealth, validateHome, wsUrl } from './smoke.mjs';

describe('validateHealth', () => {
  const good = { ok: true, db: true, env: 'dev' };
  it('acepta la respuesta correcta', () => {
    expect(validateHealth(200, good, 'dev')).toBeNull();
  });
  it('detecta que dev use otro entorno', () => {
    expect(validateHealth(200, { ...good, env: 'production' }, 'dev')).toMatch(/env/);
  });
  it('detecta status, ok y db incorrectos', () => {
    expect(validateHealth(503, good, 'dev')).toMatch(/503/);
    expect(validateHealth(200, { ...good, ok: false }, 'dev')).toMatch(/ok/);
    expect(validateHealth(200, { ...good, db: false }, 'dev')).toMatch(/db/);
    expect(validateHealth(200, null, 'dev')).toMatch(/ok/);
  });
});

describe('validateHome', () => {
  it('pide 200 y HTML', () => {
    expect(validateHome(200, 'text/html; charset=utf-8')).toBeNull();
    expect(validateHome(404, 'text/html')).toMatch(/404/);
    expect(validateHome(200, 'application/json')).toMatch(/HTML/);
    expect(validateHome(200, null)).toMatch(/HTML/);
  });
});

describe('wsUrl', () => {
  it('usa wss para https y ws para http', () => {
    expect(wsUrl('https://dev.menscacs.pages.dev')).toBe('wss://dev.menscacs.pages.dev/api/ws/echo');
    expect(wsUrl('http://localhost:8787')).toBe('ws://localhost:8787/api/ws/echo');
  });
});

describe('parseArgs', () => {
  it('valida los argumentos', () => {
    expect(parseArgs(['https://x.dev', 'dev'])).toEqual({ baseUrl: 'https://x.dev', expectedEnv: 'dev' });
    expect(() => parseArgs([])).toThrow(/Uso/);
    expect(() => parseArgs(['https://x.dev', 'otro'])).toThrow(/Uso/);
    expect(() => parseArgs(['no-url', 'dev'])).toThrow();
  });
});
