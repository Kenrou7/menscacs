import { describe, expect, it } from 'vitest';
import { DEFAULT_ELO } from '../clock/handicap';
import { resolveDeclaredElo, validateDeclaredElo } from './elo';

const invalid = { ok: false, error: 'invalid_elo' };

describe('validateDeclaredElo', () => {
  it('acepta un objeto vacío o parcial', () => {
    expect(validateDeclaredElo({})).toEqual({ ok: true, value: {} });
    expect(validateDeclaredElo({ blitz: 1500, rapid: 100 })).toEqual({ ok: true, value: { blitz: 1500, rapid: 100 } });
  });
  it('acepta los extremos 100 y 3500', () => {
    expect(validateDeclaredElo({ bullet: 100, classical: 3500 }).ok).toBe(true);
  });
  it.each([99, 3501, 1200.5, -1, Number.NaN, Infinity, '1500', null])('rechaza el valor %j', (value) => {
    expect(validateDeclaredElo({ blitz: value })).toEqual(invalid);
  });
  it('rechaza categorías desconocidas y lo que no es un objeto', () => {
    expect(validateDeclaredElo({ ultrabullet: 1500 })).toEqual(invalid);
    for (const raw of [null, undefined, 5, 'x', [1200]]) expect(validateDeclaredElo(raw)).toEqual(invalid);
  });
});

describe('resolveDeclaredElo', () => {
  it('sin cargar vale 1200 en todas', () => {
    expect(DEFAULT_ELO).toBe(1200);
    expect(resolveDeclaredElo()).toEqual({
      bullet: 1200,
      blitz: 1200,
      rapid: 1200,
      classical: 1200,
      correspondence: 1200,
    });
  });
  it('conserva lo cargado y completa el resto', () => {
    expect(resolveDeclaredElo({ blitz: 1800 })).toMatchObject({ blitz: 1800, rapid: 1200 });
  });
});
