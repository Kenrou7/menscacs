import { describe, expect, it } from 'vitest';
import { buildEloChanges, eloInputsFrom, hasEloChanges } from './form';

describe('eloInputsFrom', () => {
  it('muestra lo cargado y deja vacío el resto', () => {
    expect(eloInputsFrom({ blitz: 1500 })).toEqual({ blitz: '1500' });
  });
});

describe('buildEloChanges', () => {
  it('sin cambios no manda nada', () => {
    const result = buildEloChanges({ blitz: 1500 }, { blitz: '1500', rapid: '' });
    expect(result).toEqual({ ok: true, value: { elo: {} } });
    expect(result.ok && hasEloChanges(result.value)).toBe(false);
  });
  it('manda solo lo que cambió', () => {
    expect(buildEloChanges({ blitz: 1500, rapid: 1400 }, { blitz: '1600', rapid: '1400', bullet: '900' })).toEqual({
      ok: true,
      value: { elo: { blitz: 1600, bullet: 900 } },
    });
  });
  it('un campo vacío en una categoría cargada la borra', () => {
    const result = buildEloChanges({ blitz: 1500 }, { blitz: '  ' });
    expect(result).toEqual({ ok: true, value: { elo: { blitz: null } } });
    expect(result.ok && hasEloChanges(result.value)).toBe(true);
  });
  it.each(['99', '3501', '1200.5', 'abc'])('rechaza el Elo %s', (text) => {
    expect(buildEloChanges({}, { blitz: text })).toEqual({ ok: false, error: 'invalid_elo' });
  });
});
