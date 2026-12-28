import type { LegalMove, PromotionPiece } from '@menscacs/core';

export interface MoveRequest {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export type InteractionState =
  | { kind: 'idle' }
  | { kind: 'selected'; from: string }
  | { kind: 'promoting'; from: string; to: string };

export type InteractionAction =
  | { type: 'tap'; square: string }
  | { type: 'dragStart'; square: string }
  | { type: 'drop'; square: string | null }
  | { type: 'choosePromotion'; piece: PromotionPiece }
  | { type: 'cancel' };

export interface InteractionContext {
  legalMoves: readonly LegalMove[];
  enabled: boolean;
}

export interface Transition {
  state: InteractionState;
  move?: MoveRequest;
}

export interface Target {
  square: string;
  capture: boolean;
}

export const IDLE: InteractionState = { kind: 'idle' };

const PROMOTION_ORDER: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];

const hasMovesFrom = (moves: readonly LegalMove[], square: string): boolean =>
  moves.some((m) => m.from === square);

const movesBetween = (moves: readonly LegalMove[], from: string, to: string): LegalMove[] =>
  moves.filter((m) => m.from === from && m.to === to);

/** Destino elegido: produce la jugada, o pide elegir pieza si corona. */
function resolve(from: string, to: string, candidates: readonly LegalMove[]): Transition {
  if (candidates.some((m) => m.promotion)) return { state: { kind: 'promoting', from, to } };
  return { state: IDLE, move: { from, to } };
}

function tap(state: InteractionState, square: string, legalMoves: readonly LegalMove[]): Transition {
  if (state.kind === 'promoting') return { state: { kind: 'selected', from: state.from } };
  if (state.kind === 'selected') {
    const candidates = movesBetween(legalMoves, state.from, square);
    if (candidates.length > 0) return resolve(state.from, square, candidates);
    if (state.from === square) return { state: IDLE };
  }
  return hasMovesFrom(legalMoves, square) ? { state: { kind: 'selected', from: square } } : { state: IDLE };
}

function drop(state: InteractionState, square: string | null, legalMoves: readonly LegalMove[]): Transition {
  if (state.kind === 'promoting') return { state };
  if (state.kind !== 'selected' || square === null) return { state: IDLE };
  // Soltar donde se agarró deja la pieza seleccionada, como un toque.
  if (square === state.from) return { state };
  const candidates = movesBetween(legalMoves, state.from, square);
  return candidates.length > 0 ? resolve(state.from, square, candidates) : { state: IDLE };
}

/** Máquina de selección: no sabe de dónde vienen las jugadas legales ni qué se hace con la jugada producida. */
export function transition(state: InteractionState, action: InteractionAction, ctx: InteractionContext): Transition {
  if (!ctx.enabled) return { state: IDLE };
  switch (action.type) {
    case 'tap':
      return tap(state, action.square, ctx.legalMoves);
    case 'dragStart':
      if (state.kind === 'promoting') return { state };
      return hasMovesFrom(ctx.legalMoves, action.square)
        ? { state: { kind: 'selected', from: action.square } }
        : { state: IDLE };
    case 'drop':
      return drop(state, action.square, ctx.legalMoves);
    case 'choosePromotion': {
      if (state.kind !== 'promoting') return { state };
      const allowed = movesBetween(ctx.legalMoves, state.from, state.to).some((m) => m.promotion === action.piece);
      if (!allowed) return { state };
      return { state: IDLE, move: { from: state.from, to: state.to, promotion: action.piece } };
    }
    case 'cancel':
      return state.kind === 'promoting' ? { state: { kind: 'selected', from: state.from } } : { state: IDLE };
  }
}

/** Destinos legales de la pieza seleccionada; captura si el SAN lleva `x` (incluye al paso). */
export function legalTargets(state: InteractionState, legalMoves: readonly LegalMove[]): Target[] {
  if (state.kind !== 'selected') return [];
  const targets = new Map<string, boolean>();
  for (const m of legalMoves) {
    if (m.from === state.from) targets.set(m.to, m.san.includes('x'));
  }
  return [...targets].map(([square, capture]) => ({ square, capture }));
}

/** Piezas a elegir al coronar, de mayor a menor valor. */
export function promotionChoices(state: InteractionState, legalMoves: readonly LegalMove[]): PromotionPiece[] {
  if (state.kind !== 'promoting') return [];
  const offered = new Set(movesBetween(legalMoves, state.from, state.to).map((m) => m.promotion));
  return PROMOTION_ORDER.filter((p) => offered.has(p));
}
