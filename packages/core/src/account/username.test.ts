import { describe, expect, it } from 'vitest';
import { deletedUserName, isDeletedUserName, normalizeUsername, validateUsername } from './username';

describe('cuenta eliminada', () => {
  it('la marca no es un nombre válido y se reconoce', () => {
    expect(validateUsername(deletedUserName(2)).ok).toBe(false);
    expect(isDeletedUserName(deletedUserName())).toBe(true);
    expect(isDeletedUserName('pepe')).toBe(false);
  });
});

describe('validateUsername', () => {
  it.each(['abc', 'a'.repeat(20), 'Pepe_1-x', 'ABC'])('acepta %s', (name) => {
    expect(validateUsername(name)).toEqual({ ok: true, value: name });
  });
  it.each(['ab', '', 'a'.repeat(21), 'pe pe', ' pepe', 'pepe ', 'pepé', 'pe.pe', 'pe\npe', 'pepe\n'])(
    'rechaza %j',
    (name) => {
      expect(validateUsername(name)).toEqual({ ok: false, error: 'invalid_username' });
    },
  );
  it('rechaza lo que no es texto', () => {
    for (const raw of [undefined, null, 5, {}, ['abc']]) {
      expect(validateUsername(raw)).toEqual({ ok: false, error: 'invalid_username' });
    }
  });
  it('normaliza a minúsculas', () => {
    expect(normalizeUsername('PePe_A')).toBe('pepe_a');
  });
});
