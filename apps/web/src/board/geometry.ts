import type { Color } from '@menscacs/core';

export type Orientation = 'white' | 'black';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface Piece {
  color: Color;
  type: PieceType;
}

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

const PIECE_TYPES: readonly string[] = ['p', 'n', 'b', 'r', 'q', 'k'];

/** Las 8 filas del tablero tal como se pintan (de arriba a abajo), cada una de izquierda a derecha. */
export function paintRows(orientation: Orientation): string[][] {
  const ranks = orientation === 'white' ? [...RANKS].reverse() : [...RANKS];
  const files = orientation === 'white' ? [...FILES] : [...FILES].reverse();
  return ranks.map((rank) => files.map((file) => `${file}${rank}`));
}

/** Las 64 casillas en orden de pintado. */
export function squaresInPaintOrder(orientation: Orientation): string[] {
  return paintRows(orientation).flat();
}

/** Letra de columna: solo la llevan las casillas de la fila de abajo. */
export function fileLabel(square: string, orientation: Orientation): string | null {
  return square[1] === (orientation === 'white' ? '1' : '8') ? (square[0] ?? null) : null;
}

/** Número de fila: solo lo llevan las casillas de la columna izquierda. */
export function rankLabel(square: string, orientation: Orientation): string | null {
  return square[0] === (orientation === 'white' ? 'a' : 'h') ? (square[1] ?? null) : null;
}

/** a1 es oscura. */
export function isDarkSquare(square: string): boolean {
  const file = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rank = Number(square[1]) - 1;
  return (file + rank) % 2 === 0;
}

/** Código de la pieza para los atributos y los tests: `wP`, `bK`… */
export function pieceCode(piece: Piece): string {
  return `${piece.color === 'white' ? 'w' : 'b'}${piece.type.toUpperCase()}`;
}

/** Casilla → pieza, a partir de la primera parte del FEN. */
export function parseFen(fen: string): Map<string, Piece> {
  const pieces = new Map<string, Piece>();
  const rows = (fen.split(' ')[0] ?? '').split('/');
  rows.forEach((row, rowIndex) => {
    let file = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const type = ch.toLowerCase();
      if (PIECE_TYPES.includes(type) && file < 8 && rowIndex < 8) {
        pieces.set(`${FILES[file]}${8 - rowIndex}`, {
          color: ch === ch.toUpperCase() ? 'white' : 'black',
          type: type as PieceType,
        });
      }
      file += 1;
    }
  });
  return pieces;
}

export function fenTurn(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'black' : 'white';
}

export function findKing(pieces: ReadonlyMap<string, Piece>, color: Color): string | null {
  for (const [square, piece] of pieces) {
    if (piece.type === 'k' && piece.color === color) return square;
  }
  return null;
}

/** Punto relativo al tablero (de lado `size`) → casilla; `null` si cae afuera. */
export function pointToSquare(x: number, y: number, size: number, orientation: Orientation): string | null {
  if (!(size > 0) || x < 0 || y < 0 || x >= size || y >= size) return null;
  const col = Math.floor((x / size) * 8);
  const row = Math.floor((y / size) * 8);
  return paintRows(orientation)[row]?.[col] ?? null;
}
