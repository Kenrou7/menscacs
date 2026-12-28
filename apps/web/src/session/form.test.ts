import { describe, expect, it } from 'vitest';
import { buildUsernameRequest, errorMessageKey } from './form';
import { messages } from '../i18n';

describe('buildUsernameRequest', () => {
  it('los campos de Elo vacíos no se mandan', () => {
    expect(buildUsernameRequest('Pepe', { blitz: '', rapid: ' ' })).toEqual({
      ok: true,
      value: { username: 'Pepe', elo: {} },
    });
  });
  it('convierte los Elo a números', () => {
    expect(buildUsernameRequest('Pepe', { blitz: '1500', bullet: '100' })).toEqual({
      ok: true,
      value: { username: 'Pepe', elo: { blitz: 1500, bullet: 100 } },
    });
  });
  it('rechaza nombre inválido', () => {
    expect(buildUsernameRequest('a b', {})).toEqual({ ok: false, error: 'invalid_username' });
  });
  it.each(['99', '3501', '1200.5', 'abc', '12abc'])('rechaza el Elo %s', (text) => {
    expect(buildUsernameRequest('Pepe', { blitz: text })).toEqual({ ok: false, error: 'invalid_elo' });
  });
});

describe('errorMessageKey', () => {
  it('cada código de error tiene su mensaje', () => {
    for (const code of ['invalid_username', 'invalid_elo', 'invalid_preferences', 'username_taken', 'unauthorized', 'unexpected'] as const) {
      expect(messages.es[errorMessageKey(code)]).toBeTruthy();
    }
  });
});
