import { describe, expect, it } from 'vitest';
import { hasMatingMaterial } from './material';
import { toFigurine } from './notation';

describe('hasMatingMaterial', () => {
  it('solo rey: no', () => {
    expect(hasMatingMaterial('4k3/8/8/8/8/8/8/4K2R w - - 0 1', 'black')).toBe(false);
  });

  it('rey y un caballo o un alfil: no', () => {
    expect(hasMatingMaterial('4k2n/8/8/8/8/8/8/4K2R w - - 0 1', 'black')).toBe(false);
    expect(hasMatingMaterial('4k2b/8/8/8/8/8/8/4K2R w - - 0 1', 'black')).toBe(false);
  });

  it('un peón, una torre o dos piezas menores: sí', () => {
    expect(hasMatingMaterial('4k3/8/8/8/8/8/P7/4K3 w - - 0 1', 'white')).toBe(true);
    expect(hasMatingMaterial('4k3/8/8/8/8/8/8/4K2R w - - 0 1', 'white')).toBe(true);
    expect(hasMatingMaterial('4k3/8/8/8/8/8/8/2B1KN2 w - - 0 1', 'white')).toBe(true);
  });
});

describe('toFigurine', () => {
  it('reemplaza la letra de la pieza', () => {
    expect(toFigurine('Nf3')).toBe('♘f3');
    expect(toFigurine('Qxe5+')).toBe('♕xe5+');
    expect(toFigurine('Rad1')).toBe('♖ad1');
    expect(toFigurine('Bb5')).toBe('♗b5');
    expect(toFigurine('Kg2')).toBe('♔g2');
  });

  it('también la pieza de coronación', () => {
    expect(toFigurine('e8=Q+')).toBe('e8=♕+');
    expect(toFigurine('exd8=N')).toBe('exd8=♘');
  });

  it('no toca peones ni enroques', () => {
    expect(toFigurine('e4')).toBe('e4');
    expect(toFigurine('exd5')).toBe('exd5');
    expect(toFigurine('O-O')).toBe('O-O');
    expect(toFigurine('O-O-O+')).toBe('O-O-O+');
  });
});
