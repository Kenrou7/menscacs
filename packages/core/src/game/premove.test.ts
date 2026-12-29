import { describe, expect, it } from 'vitest';
import { Game } from './game';
import { premoveCandidates, resolvePremove } from './premove';

const targets = (fen: string, color: 'white' | 'black', from: string): string[] =>
  premoveCandidates(fen, color)
    .filter((m) => m.from === from)
    .map((m) => m.to)
    .sort();

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('premoveCandidates', () => {
  it('las torres atraviesan piezas en el camino y llegan al borde', () => {
    expect(targets(START, 'white', 'a1')).toEqual([
      'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1',
    ]);
  });

  it('permite apuntar a casilleros propios', () => {
    expect(targets(START, 'white', 'b1')).toContain('d2');
  });

  it('el alfil recorre sus diagonales completas desde una esquina', () => {
    expect(targets('8/8/8/8/8/8/8/B7 w - - 0 1', 'white', 'a1')).toEqual(['b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8']);
  });

  it('el caballo en el borde no se sale del tablero', () => {
    expect(targets('8/8/8/8/8/8/8/N7 w - - 0 1', 'white', 'a1')).toEqual(['b3', 'c2']);
  });

  it('el peón avanza dos solo desde su casilla inicial y siempre puede ir en diagonal', () => {
    expect(targets(START, 'white', 'e2')).toEqual(['d3', 'e3', 'e4', 'f3']);
    expect(targets('8/8/8/8/8/4P3/8/8 w - - 0 1', 'white', 'e3')).toEqual(['d4', 'e4', 'f4']);
    expect(targets(START, 'black', 'e7')).toEqual(['d6', 'e5', 'e6', 'f6']);
  });

  it('el peón del borde solo tiene una diagonal', () => {
    expect(targets(START, 'white', 'a2')).toEqual(['a3', 'a4', 'b3']);
  });

  it('coronar da las cuatro piezas, en ambos colores', () => {
    const white = premoveCandidates('8/4P3/8/8/8/8/8/8 w - - 0 1', 'white').filter((m) => m.to === 'e8');
    expect(white.map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
    const black = premoveCandidates('8/8/8/8/8/8/3p4/8 b - - 0 1', 'black').filter((m) => m.to === 'd1');
    expect(black.map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
  });

  it('el enroque aparece solo con el derecho y el rey en su casilla', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R b Kq - 0 1';
    expect(targets(fen, 'white', 'e1')).toContain('g1');
    expect(targets(fen, 'white', 'e1')).not.toContain('c1');
    expect(targets(fen, 'black', 'e8')).toContain('c8');
    expect(targets(fen, 'black', 'e8')).not.toContain('g8');
    expect(targets('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'white', 'e1')).toEqual(['d1', 'd2', 'e2', 'f1', 'f2']);
    // Rey fuera de su casilla: sin enroque aunque el FEN diga que hay derecho.
    expect(targets('4k3/8/8/8/8/8/8/R2K3R w KQ - 0 1', 'white', 'd1')).not.toContain('b1');
  });

  it('solo trae piezas del color pedido y nunca el casillero de origen', () => {
    const all = premoveCandidates(START, 'black');
    expect(all.every((m) => m.from[1] === '8' || m.from[1] === '7')).toBe(true);
    expect(all.some((m) => m.from === m.to)).toBe(false);
  });

  it('marca como captura (x en el SAN) solo si hoy hay una pieza rival', () => {
    const quiet = premoveCandidates(START, 'black').find((m) => m.from === 'e7' && m.to === 'e5');
    expect(quiet?.san).toBe('e7-e5');
    const capture = premoveCandidates(START, 'white').find((m) => m.from === 'a1' && m.to === 'a7');
    expect(capture?.san).toBe('a1xa7');
  });
});

describe('resolvePremove', () => {
  const game = Game.fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  it('devuelve la jugada si es legal', () => {
    expect(resolvePremove({ from: 'e1', to: 'e2' }, game.legalMoves())).toEqual({ from: 'e1', to: 'e2' });
  });
  it('exige la misma coronación', () => {
    const moves = Game.fromFen('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1').legalMoves();
    expect(resolvePremove({ from: 'e7', to: 'e8', promotion: 'q' }, moves)).not.toBeNull();
    expect(resolvePremove({ from: 'e7', to: 'e8' }, moves)).toBeNull();
  });
  it('devuelve null si ya no es legal', () => {
    expect(resolvePremove({ from: 'e1', to: 'e5' }, game.legalMoves())).toBeNull();
  });
});
