import { Game } from '../game/game';
import type { Color, PromotionPiece } from '../game/types';
import type { LiveGameState } from './types';

export const opposite = (color: Color): Color => (color === 'white' ? 'black' : 'white');

export function colorOf(state: LiveGameState, userId: string | null): Color | null {
  if (userId === null) return null;
  if (state.players.white?.userId === userId) return 'white';
  if (state.players.black?.userId === userId) return 'black';
  return null;
}

/** Rehace la partida jugada por jugada: así repeticiones y regla de las 50 jugadas salen exactas. */
export function replay(state: LiveGameState): Game {
  const game = new Game();
  for (const move of state.moves) {
    const from = move.uci.slice(0, 2);
    const to = move.uci.slice(2, 4);
    const promotion = move.uci.length > 4 ? (move.uci[4] as PromotionPiece) : undefined;
    game.move(promotion ? { from, to, promotion } : { from, to }, { offerDraw: move.offeredDraw });
  }
  // Una oferta rechazada no deja rastro en las jugadas: el estado manda.
  const offer = game.drawOffer;
  if (state.drawOffer === null && offer !== null) game.declineDraw(opposite(offer));
  return game;
}
