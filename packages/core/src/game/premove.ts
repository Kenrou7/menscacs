import type { Color, LegalMove, MoveInput, PromotionPiece } from './types';

type Step = readonly [number, number];

const FILES = 'abcdefgh';
const PROMOTIONS: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];
const KNIGHT: readonly Step[] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const DIAGONAL: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const STRAIGHT: readonly Step[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

interface Placed {
  type: string;
  color: Color;
}

/** Casilleros ocupados según la parte de piezas del FEN. */
function parseBoard(fen: string): Map<string, Placed> {
  const board = new Map<string, Placed>();
  (fen.split(' ')[0] ?? '').split('/').forEach((row, i) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
        continue;
      }
      const color: Color = ch === ch.toUpperCase() ? 'white' : 'black';
      board.set(`${FILES[file]}${8 - i}`, { type: ch.toLowerCase(), color });
      file += 1;
    }
  });
  return board;
}

const name = (file: number, rank: number): string => `${FILES[file]}${rank}`;
const inside = (file: number, rank: number): boolean => file >= 0 && file < 8 && rank >= 1 && rank <= 8;

/**
 * Jugadas anticipadas posibles de `color`: solo la geometría de cada pieza, sin mirar piezas
 * en el camino ni de quién es el turno (como en lichess). Se pueden apuntar casilleros propios
 * (por si ahí se recaptura) y los peones siempre pueden ir en diagonal.
 *
 * No hay SAN real: se usa `a-b` o, si el destino hoy tiene una pieza rival, `axb`, porque el
 * tablero marca capturas buscando `x` en el SAN.
 */
export function premoveCandidates(fen: string, color: Color): LegalMove[] {
  const board = parseBoard(fen);
  const rights = fen.split(' ')[2] ?? '-';
  const out: LegalMove[] = [];

  function add(from: string, to: string, promotion?: PromotionPiece): void {
    const target = board.get(to);
    const san = target && target.color !== color ? `${from}x${to}` : `${from}-${to}`;
    out.push(promotion ? { from, to, san, promotion } : { from, to, san });
  }

  function ray(f: number, r: number, dirs: readonly Step[], steps: number): void {
    for (const [df, dr] of dirs) {
      for (let k = 1; k <= steps; k++) {
        const tf = f + df * k;
        const tr = r + dr * k;
        if (!inside(tf, tr)) break;
        add(name(f, r), name(tf, tr));
      }
    }
  }

  function pawn(f: number, r: number): void {
    const dir = color === 'white' ? 1 : -1;
    const start = color === 'white' ? 2 : 7;
    const last = color === 'white' ? 8 : 1;
    const targets: Step[] = [
      [f, r + dir],
      [f - 1, r + dir],
      [f + 1, r + dir],
    ];
    if (r === start) targets.push([f, r + 2 * dir]);
    for (const [tf, tr] of targets) {
      if (!inside(tf, tr)) continue;
      if (tr === last) PROMOTIONS.forEach((p) => add(name(f, r), name(tf, tr), p));
      else add(name(f, r), name(tf, tr));
    }
  }

  function castling(from: string): void {
    const home = color === 'white' ? '1' : '8';
    if (from !== `e${home}`) return;
    if (rights.includes(color === 'white' ? 'K' : 'k')) add(from, `g${home}`);
    if (rights.includes(color === 'white' ? 'Q' : 'q')) add(from, `c${home}`);
  }

  for (const [square, piece] of board) {
    if (piece.color !== color) continue;
    const f = FILES.indexOf(square.charAt(0));
    const r = Number(square.charAt(1));
    switch (piece.type) {
      case 'p':
        pawn(f, r);
        break;
      case 'n':
        for (const [df, dr] of KNIGHT) if (inside(f + df, r + dr)) add(square, name(f + df, r + dr));
        break;
      case 'b':
        ray(f, r, DIAGONAL, 7);
        break;
      case 'r':
        ray(f, r, STRAIGHT, 7);
        break;
      case 'q':
        ray(f, r, [...DIAGONAL, ...STRAIGHT], 7);
        break;
      case 'k':
        ray(f, r, [...DIAGONAL, ...STRAIGHT], 1);
        castling(square);
        break;
    }
  }
  return out;
}

type MoveObject = Exclude<MoveInput, string>;

/** La jugada anticipada, si coincide exacto (origen, destino y coronación) con una legal; si no, `null`. */
export function resolvePremove(premove: MoveObject, legalMoves: readonly LegalMove[]): MoveObject | null {
  const ok = legalMoves.some((m) => m.from === premove.from && m.to === premove.to && m.promotion === premove.promotion);
  return ok ? premove : null;
}
