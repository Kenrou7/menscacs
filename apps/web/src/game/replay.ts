import { Game, type LiveMove, type PromotionPiece } from '@menscacs/core';

/** Una posición de la partida: la 0 es la inicial y la `n`, la que queda tras la jugada `n`. */
export interface Position {
  fen: string;
  /** UCI de la jugada que llevó acá; `null` en la inicial. */
  uci: string | null;
  lastMove?: { from: string; to: string };
  check: boolean;
}

function startPosition(): Position {
  return { fen: new Game().fen, uci: null, check: false };
}

function playUci(game: Game, uci: string): void {
  const promotion = uci.length > 4 ? (uci.slice(4) as PromotionPiece) : undefined;
  game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(promotion ? { promotion } : {}) });
}

/**
 * Posiciones de la partida a partir de sus jugadas. Reutiliza las ya calculadas mientras coincidan,
 * así cada jugada nueva cuesta una sola jugada de chess.js y no toda la partida.
 */
export function extendPositions(previous: readonly Position[], moves: readonly LiveMove[]): Position[] {
  let keep = 1;
  while (keep <= moves.length && keep < previous.length && previous[keep]?.uci === moves[keep - 1]?.uci) keep++;
  const positions = previous.slice(0, Math.min(keep, previous.length));
  if (positions.length === 0) positions.push(startPosition());
  const game = Game.fromFen((positions.at(-1) as Position).fen);
  for (let i = positions.length - 1; i < moves.length; i++) {
    const move = moves[i] as LiveMove;
    playUci(game, move.uci);
    positions.push({
      fen: game.fen,
      uci: move.uci,
      lastMove: { from: move.uci.slice(0, 2), to: move.uci.slice(2, 4) },
      check: game.isCheck,
    });
  }
  return positions;
}

/*
 * Qué posición se está mirando: `null` = la actual de la partida (en vivo); un número = esa posición
 * (0 es la inicial). Si llega una jugada mientras se repasa, el número no cambia: se sigue donde se estaba.
 */
export type Viewing = number | null;

/** Un índice en o más allá de la última posición es "en vivo". */
function normalize(index: number, total: number): Viewing {
  const clamped = Math.max(0, index);
  return clamped >= total ? null : clamped;
}

export const viewIndex = (viewing: Viewing, total: number): number => viewing ?? total;

export const goTo = (index: number, total: number): Viewing => normalize(index, total);
export const goStart = (total: number): Viewing => normalize(0, total);
export const goEnd = (): Viewing => null;
export const goPrev = (viewing: Viewing, total: number): Viewing => normalize(viewIndex(viewing, total) - 1, total);
export const goNext = (viewing: Viewing, total: number): Viewing => normalize(viewIndex(viewing, total) + 1, total);

export type ReplayIntent = 'start' | 'prev' | 'next' | 'end';

const KEY_INTENTS: Record<string, ReplayIntent> = {
  Home: 'start',
  ArrowLeft: 'prev',
  ArrowRight: 'next',
  End: 'end',
};

/** Atajo de teclado; se ignora con modificadores y cuando el foco está en algo que ya usa esas teclas. */
export function replayIntent(key: string, ignoredTarget: boolean, modified: boolean): ReplayIntent | null {
  if (ignoredTarget || modified) return null;
  return KEY_INTENTS[key] ?? null;
}

export function applyIntent(intent: ReplayIntent, viewing: Viewing, total: number): Viewing {
  switch (intent) {
    case 'start':
      return goStart(total);
    case 'prev':
      return goPrev(viewing, total);
    case 'next':
      return goNext(viewing, total);
    case 'end':
      return goEnd();
  }
}
