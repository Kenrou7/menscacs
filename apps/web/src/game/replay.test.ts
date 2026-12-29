import type { LiveMove } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { applyIntent, extendPositions, goEnd, goNext, goPrev, goStart, goTo, replayIntent, viewIndex } from './replay';

const move = (san: string, uci: string): LiveMove => ({ san, uci, offeredDraw: false, clockMs: 0, spentMs: 0 });
const FOOL = [move('f3', 'f2f3'), move('e5', 'e7e5'), move('g4', 'g2g4'), move('Qh4#', 'd8h4')];

describe('extendPositions', () => {
  it('sin jugadas queda la posición inicial', () => {
    const positions = extendPositions([], []);
    expect(positions).toHaveLength(1);
    expect(positions[0]?.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).toBe(true);
  });
  it('arma una posición por jugada con la última jugada y el jaque', () => {
    const positions = extendPositions([], FOOL);
    expect(positions).toHaveLength(5);
    expect(positions[1]?.lastMove).toEqual({ from: 'f2', to: 'f3' });
    expect(positions[1]?.check).toBe(false);
    expect(positions[4]?.check).toBe(true);
    expect(positions[4]?.lastMove).toEqual({ from: 'd8', to: 'h4' });
  });
  it('reutiliza lo calculado y agrega solo lo nuevo', () => {
    const first = extendPositions([], FOOL.slice(0, 2));
    const next = extendPositions(first, FOOL);
    expect(next).toHaveLength(5);
    expect(next[1]).toBe(first[1]);
    expect(next[2]).toBe(first[2]);
    expect(next.map((p) => p.fen)).toEqual(extendPositions([], FOOL).map((p) => p.fen));
  });
  it('si las jugadas difieren, recalcula desde la diferencia', () => {
    const before = extendPositions([], FOOL);
    const other = extendPositions(before, [FOOL[0] as LiveMove, move('d5', 'd7d5')]);
    expect(other).toHaveLength(3);
    expect(other[2]?.uci).toBe('d7d5');
  });
  it('entiende la coronación', () => {
    const moves = [
      move('a4', 'a2a4'),
      move('b5', 'b7b5'),
      move('axb5', 'a4b5'),
      move('a6', 'a7a6'),
      move('bxa6', 'b5a6'),
      move('Nc6', 'b8c6'),
      move('a7', 'a6a7'),
      move('Nb8', 'c6b8'),
      move('axb8=Q', 'a7b8q'),
    ];
    const positions = extendPositions([], moves);
    expect(positions.at(-1)?.fen.startsWith('rQ')).toBe(true);
  });
});

describe('navegación del repaso', () => {
  it('en vivo equivale a la última posición', () => {
    expect(viewIndex(null, 4)).toBe(4);
    expect(viewIndex(2, 4)).toBe(2);
  });
  it('inicio y fin', () => {
    expect(goStart(4)).toBe(0);
    expect(goStart(0)).toBeNull();
    expect(goEnd()).toBeNull();
  });
  it('anterior baja de a una y se frena en el inicio', () => {
    expect(goPrev(null, 4)).toBe(3);
    expect(goPrev(3, 4)).toBe(2);
    expect(goPrev(0, 4)).toBe(0);
    expect(goPrev(null, 0)).toBeNull();
  });
  it('siguiente sube y al llegar a la última vuelve a en vivo', () => {
    expect(goNext(0, 4)).toBe(1);
    expect(goNext(3, 4)).toBeNull();
    expect(goNext(null, 4)).toBeNull();
  });
  it('ir a una posición; la última o más allá es en vivo', () => {
    expect(goTo(2, 4)).toBe(2);
    expect(goTo(4, 4)).toBeNull();
    expect(goTo(9, 4)).toBeNull();
    expect(goTo(-3, 4)).toBe(0);
  });
  it('si llega una jugada mientras se repasa, se queda donde estaba', () => {
    const viewing = goTo(1, 4);
    expect(viewIndex(viewing, 5)).toBe(1);
    expect(goNext(viewing, 5)).toBe(2);
  });
  it('applyIntent aplica cada intención', () => {
    expect(applyIntent('start', null, 4)).toBe(0);
    expect(applyIntent('prev', null, 4)).toBe(3);
    expect(applyIntent('next', 1, 4)).toBe(2);
    expect(applyIntent('end', 1, 4)).toBeNull();
  });
});

describe('replayIntent', () => {
  it('traduce las teclas', () => {
    expect(replayIntent('ArrowLeft', false, false)).toBe('prev');
    expect(replayIntent('ArrowRight', false, false)).toBe('next');
    expect(replayIntent('Home', false, false)).toBe('start');
    expect(replayIntent('End', false, false)).toBe('end');
    expect(replayIntent('a', false, false)).toBeNull();
  });
  it('se ignora en campos, en el tablero y con modificadores', () => {
    expect(replayIntent('ArrowLeft', true, false)).toBeNull();
    expect(replayIntent('ArrowLeft', false, true)).toBeNull();
  });
});
