import { describe, expect, it } from 'vitest';
import { parseTestLoginRequest, parseUsernameRequest } from './api';

describe('parseUsernameRequest', () => {
  it('acepta nombre solo o con Elo', () => {
    expect(parseUsernameRequest({ username: 'Pepe' })).toEqual({ ok: true, value: { username: 'Pepe', elo: {} } });
    expect(parseUsernameRequest({ username: 'Pepe', elo: { blitz: 1500 } })).toEqual({
      ok: true,
      value: { username: 'Pepe', elo: { blitz: 1500 } },
    });
  });
  it('rechaza cuerpos que no son objetos', () => {
    for (const body of [null, undefined, 'x', [], 3]) {
      expect(parseUsernameRequest(body)).toEqual({ ok: false, error: 'invalid_body' });
    }
  });
  it('rechaza nombre inválido o ausente', () => {
    expect(parseUsernameRequest({})).toEqual({ ok: false, error: 'invalid_username' });
    expect(parseUsernameRequest({ username: 'a' })).toEqual({ ok: false, error: 'invalid_username' });
  });
  it('rechaza Elo inválido', () => {
    expect(parseUsernameRequest({ username: 'Pepe', elo: { blitz: 99 } })).toEqual({ ok: false, error: 'invalid_elo' });
    expect(parseUsernameRequest({ username: 'Pepe', elo: null })).toEqual({ ok: false, error: 'invalid_elo' });
  });
});

describe('parseTestLoginRequest', () => {
  it('el cuerpo es opcional', () => {
    expect(parseTestLoginRequest(undefined)).toEqual({ ok: true, value: {} });
    expect(parseTestLoginRequest({})).toEqual({ ok: true, value: {} });
  });
  it('pasa el nombre tal cual (se valida después)', () => {
    expect(parseTestLoginRequest({ name: 'x' })).toEqual({ ok: true, value: { name: 'x' } });
  });
  it('rechaza nombre que no es texto o cuerpo inválido', () => {
    expect(parseTestLoginRequest({ name: 3 })).toEqual({ ok: false, error: 'invalid_name' });
    expect(parseTestLoginRequest('x')).toEqual({ ok: false, error: 'invalid_body' });
  });
});
