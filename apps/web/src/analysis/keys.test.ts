import { describe, expect, it } from 'vitest';
import { variationNumber } from './keys';

describe('variationNumber', () => {
  it('los dígitos del 1 al 9 dan su número', () => {
    for (let n = 1; n <= 9; n++) expect(variationNumber(String(n), false)).toBe(n);
  });
  it('el 0, las demás teclas y los dígitos con modificadores no cuentan', () => {
    expect(variationNumber('0', false)).toBeNull();
    expect(variationNumber('10', false)).toBeNull();
    expect(variationNumber('a', false)).toBeNull();
    expect(variationNumber('ArrowRight', false)).toBeNull();
    expect(variationNumber('1', true)).toBeNull();
  });
});
