import { Game, GameRuleError } from '@menscacs/core';
import type { MoveRequest } from '../board/interaction';

/** Una jugada por correspondencia elegida pero todavía no enviada: se confirma o se cancela. */
export interface TentativeMove {
  move: MoveRequest;
  /** Posición real sobre la que se eligió: si cambia, la jugada tentativa ya no vale. */
  baseFen: string;
  /** Posición que queda si se confirma. */
  fen: string;
  lastMove: { from: string; to: string };
  check: boolean;
  san: string;
}

/** La posición con la jugada hecha, o `null` si no es legal sobre `baseFen`. */
export function tentativeMove(baseFen: string, move: MoveRequest): TentativeMove | null {
  const game = Game.fromFen(baseFen);
  try {
    const record = game.move(move);
    return {
      move,
      baseFen,
      fen: game.fen,
      lastMove: { from: move.from, to: move.to },
      check: game.isCheck,
      san: record.san,
    };
  } catch (error) {
    if (error instanceof GameRuleError) return null;
    throw error;
  }
}

/** La jugada tentativa sigue valiendo solo mientras la posición real sea la misma sobre la que se eligió. */
export const stillValid = (tentative: TentativeMove | null, fen: string): TentativeMove | null =>
  tentative && tentative.baseFen === fen ? tentative : null;
