import { deletedUserName } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { displayName, hasProfile } from './displayName';

describe('displayName', () => {
  it('deja el nombre de una cuenta común como está', () => {
    const t = (key: Parameters<typeof translate>[1]): string => translate('es', key);
    expect(displayName('Pepe', t)).toBe('Pepe');
    expect(hasProfile('Pepe')).toBe(true);
  });

  it('muestra la marca de cuenta eliminada en cada idioma, también las numeradas', () => {
    for (const mark of [deletedUserName(), deletedUserName(3)]) {
      expect(displayName(mark, (key) => translate('es', key))).toBe('Usuario eliminado');
      expect(displayName(mark, (key) => translate('en', key))).toBe('Deleted user');
      expect(hasProfile(mark)).toBe(false);
    }
  });
});
