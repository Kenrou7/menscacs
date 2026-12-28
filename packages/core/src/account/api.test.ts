import { describe, expect, it } from 'vitest';
import { parseSettingsRequest, parseTestLoginRequest, parseUsernameRequest } from './api';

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

describe('parseSettingsRequest', () => {
  it('acepta Elo (con null para borrar) y preferencias parciales', () => {
    expect(parseSettingsRequest({})).toEqual({ ok: true, value: {} });
    expect(parseSettingsRequest({ elo: { blitz: 1500, rapid: null }, preferences: { sound: false } })).toEqual({
      ok: true,
      value: { elo: { blitz: 1500, rapid: null }, preferences: { sound: false } },
    });
  });
  it('rechaza cuerpos que no son objetos', () => {
    for (const body of [null, undefined, 'x', [], 3]) {
      expect(parseSettingsRequest(body)).toEqual({ ok: false, error: 'invalid_body' });
    }
  });
  it('rechaza Elo fuera de rango, no entero, categoría desconocida o que no es objeto', () => {
    for (const elo of [{ blitz: 99 }, { blitz: 3501 }, { blitz: 1200.5 }, { blitz: '1500' }, { ajedrez: 1500 }, 5, null, []]) {
      expect(parseSettingsRequest({ elo })).toEqual({ ok: false, error: 'invalid_elo' });
    }
  });
  it('rechaza preferencias inválidas', () => {
    expect(parseSettingsRequest({ preferences: { theme: 'rojo' } })).toEqual({ ok: false, error: 'invalid_preferences' });
    expect(parseSettingsRequest({ preferences: null })).toEqual({ ok: false, error: 'invalid_preferences' });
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
