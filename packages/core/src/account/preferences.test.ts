import { describe, expect, it } from 'vitest';
import { validatePreferences } from './preferences';

describe('validatePreferences', () => {
  it('acepta objetos parciales y completos', () => {
    expect(validatePreferences({})).toEqual({ ok: true, value: {} });
    expect(validatePreferences({ theme: 'dark' })).toEqual({ ok: true, value: { theme: 'dark' } });
    expect(validatePreferences({ theme: 'system', locale: 'en', sound: false })).toEqual({
      ok: true,
      value: { theme: 'system', locale: 'en', sound: false },
    });
  });
  it.each([null, undefined, 'x', 3, [], { theme: 'rojo' }, { locale: 'fr' }, { sound: 'on' }, { theme: null }, { otra: 1 }])(
    'rechaza %j',
    (raw) => {
      expect(validatePreferences(raw)).toEqual({ ok: false, error: 'invalid_preferences' });
    },
  );
});
