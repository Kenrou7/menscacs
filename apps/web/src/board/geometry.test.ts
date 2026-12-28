import { describe, expect, it } from 'vitest';
import {
  fenTurn,
  fileLabel,
  findKing,
  isDarkSquare,
  paintRows,
  parseFen,
  pieceCode,
  pointToSquare,
  rankLabel,
  squaresInPaintOrder,
} from './geometry';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('orden de pintado', () => {
  it('con blancas abajo empieza en a8 y termina en h1', () => {
    const squares = squaresInPaintOrder('white');
    expect(squares).toHaveLength(64);
    expect(squares[0]).toBe('a8');
    expect(squares[7]).toBe('h8');
    expect(squares[63]).toBe('h1');
  });
  it('con negras abajo empieza en h1 y termina en a8', () => {
    const squares = squaresInPaintOrder('black');
    expect(squares[0]).toBe('h1');
    expect(squares[7]).toBe('a1');
    expect(squares[63]).toBe('a8');
  });
  it('no repite casillas en ninguna orientación', () => {
    expect(new Set(squaresInPaintOrder('white')).size).toBe(64);
    expect(new Set(squaresInPaintOrder('black')).size).toBe(64);
  });
});

describe('coordenadas', () => {
  const labelled = (o: 'white' | 'black') => {
    const squares = squaresInPaintOrder(o);
    return {
      files: squares.filter((s) => fileLabel(s, o)).map((s) => fileLabel(s, o)),
      ranks: squares.filter((s) => rankLabel(s, o)).map((s) => rankLabel(s, o)),
    };
  };
  it('con blancas abajo: a-h en la fila de abajo y 8-1 en la columna izquierda', () => {
    expect(labelled('white')).toEqual({
      files: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
      ranks: ['8', '7', '6', '5', '4', '3', '2', '1'],
    });
  });
  it('con negras abajo: h-a abajo y 1-8 a la izquierda', () => {
    expect(labelled('black')).toEqual({
      files: ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'],
      ranks: ['1', '2', '3', '4', '5', '6', '7', '8'],
    });
  });
  it('la esquina de abajo a la izquierda lleva las dos etiquetas', () => {
    expect([fileLabel('a1', 'white'), rankLabel('a1', 'white')]).toEqual(['a', '1']);
    expect([fileLabel('h8', 'black'), rankLabel('h8', 'black')]).toEqual(['h', '8']);
  });
  it('una casilla del medio no lleva etiquetas', () => {
    expect(fileLabel('e4', 'white')).toBeNull();
    expect(rankLabel('e4', 'black')).toBeNull();
  });
});

describe('color de casilla', () => {
  it('a1 es oscura y h1 clara', () => {
    expect(isDarkSquare('a1')).toBe(true);
    expect(isDarkSquare('h1')).toBe(false);
    expect(isDarkSquare('a8')).toBe(false);
    expect(isDarkSquare('h8')).toBe(true);
  });
});

describe('FEN', () => {
  it('lee la posición inicial', () => {
    const pieces = parseFen(START);
    expect(pieces.size).toBe(32);
    expect(pieces.get('e1')).toEqual({ color: 'white', type: 'k' });
    expect(pieces.get('d8')).toEqual({ color: 'black', type: 'q' });
    expect(pieces.get('e4')).toBeUndefined();
    expect(pieceCode(pieces.get('a2')!)).toBe('wP');
    expect(pieceCode(pieces.get('g8')!)).toBe('bN');
  });
  it('respeta los huecos', () => {
    const pieces = parseFen('4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1');
    expect([...pieces.keys()].sort()).toEqual(['d5', 'e1', 'e4', 'e8']);
    expect(fenTurn('4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1')).toBe('black');
    expect(fenTurn(START)).toBe('white');
  });
  it('encuentra al rey', () => {
    const pieces = parseFen(START);
    expect(findKing(pieces, 'white')).toBe('e1');
    expect(findKing(pieces, 'black')).toBe('e8');
    expect(findKing(new Map(), 'white')).toBeNull();
  });
});

describe('punto a casilla', () => {
  it('con blancas abajo, arriba a la izquierda es a8 y abajo a la derecha h1', () => {
    expect(pointToSquare(1, 1, 800, 'white')).toBe('a8');
    expect(pointToSquare(799, 799, 800, 'white')).toBe('h1');
    expect(pointToSquare(450, 450, 800, 'white')).toBe('e4');
  });
  it('con negras abajo, arriba a la izquierda es h1 y abajo a la derecha a8', () => {
    expect(pointToSquare(1, 1, 800, 'black')).toBe('h1');
    expect(pointToSquare(799, 799, 800, 'black')).toBe('a8');
    expect(pointToSquare(450, 450, 800, 'black')).toBe('d5');
  });
  it('es coherente con el orden de pintado', () => {
    const rows = paintRows('black');
    expect(pointToSquare(150, 250, 800, 'black')).toBe(rows[2]?.[1]);
  });
  it('devuelve null afuera del tablero o con tamaño inválido', () => {
    expect(pointToSquare(-1, 10, 800, 'white')).toBeNull();
    expect(pointToSquare(10, 800, 800, 'white')).toBeNull();
    expect(pointToSquare(10, 10, 0, 'white')).toBeNull();
  });
});
