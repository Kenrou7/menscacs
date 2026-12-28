import { describe, expect, it } from 'vitest';
import { findForbidden } from './check-name.mjs';

const w = ['mens', 'a'].join('');
const cap = w[0].toUpperCase() + w.slice(1);
const jedrez = 'jedrez';

describe('findForbidden', () => {
  it('falla con la palabra suelta en minúscula, mayúscula y mezcla', () => {
    expect(findForbidden(`hola ${w} chau`)).toHaveLength(1);
    expect(findForbidden(`hola ${w.toUpperCase()} chau`)).toHaveLength(1);
    expect(findForbidden(`hola ${cap} chau`)).toHaveLength(1);
    expect(findForbidden(`hola ${w[0]}${w.slice(1).toUpperCase()} chau`)).toHaveLength(1);
  });
  it('falla pegada a la palabra de ajedrez', () => {
    expect(findForbidden(`${w}${jedrez}`)).toHaveLength(1);
    expect(findForbidden(`${cap}${jedrez.toUpperCase()}`)).toHaveLength(1);
  });
  it('falla en rutas y con guiones bajos', () => {
    expect(findForbidden(`/x/${w}/y`)).toHaveLength(1);
    expect(findForbidden(`a_${w}_b`)).toHaveLength(1);
    expect(findForbidden(`a-${w}-b`)).toHaveLength(1);
  });
  it('informa línea y columna', () => {
    expect(findForbidden(`ok\n  ${w}`)).toEqual([{ line: 2, column: 3, match: w }]);
  });
  it('deja pasar palabras que la contienen por dentro', () => {
    for (const ok of ['mensaje', 'Menscacs', 'dimensa', `${w}s`, `x${w}`, `${w}1`, 'mensajes']) {
      expect(findForbidden(ok)).toEqual([]);
    }
  });
});
