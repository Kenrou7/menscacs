import type { Color, DrawClaimReason, GameResult, LiveErrorCode, LiveGameView, ResultReason } from '@menscacs/core';
import type { MessageKey } from '../i18n';

/** Motivos que dan un ganador: una clave por color para no armar frases pegando pedazos. */
const WINS: Partial<Record<ResultReason, Record<Color, MessageKey>>> = {
  checkmate: { white: 'game.result.checkmate.white', black: 'game.result.checkmate.black' },
  resignation: { white: 'game.result.resignation.white', black: 'game.result.resignation.black' },
  timeout: { white: 'game.result.timeout.white', black: 'game.result.timeout.black' },
};

const DRAWS: Partial<Record<ResultReason, MessageKey>> = {
  stalemate: 'game.result.stalemate',
  insufficient_material: 'game.result.insufficient_material',
  fivefold_repetition: 'game.result.fivefold_repetition',
  seventy_five_moves: 'game.result.seventy_five_moves',
  threefold_repetition: 'game.result.threefold_repetition',
  fifty_moves: 'game.result.fifty_moves',
  agreement: 'game.result.agreement',
  timeout_vs_insufficient_material: 'game.result.timeout_vs_insufficient_material',
};

/** Texto del final de una partida terminada o anulada, con su resultado. */
export function endedKey(status: 'finished' | 'aborted', result: GameResult | null): MessageKey {
  if (status === 'aborted') return 'game.result.aborted';
  if (!result) return 'game.result.unknown';
  if (result.winner) return WINS[result.reason]?.[result.winner] ?? 'game.result.unknown';
  return DRAWS[result.reason] ?? 'game.result.unknown';
}

/** Texto del final de la partida; `null` mientras sigue. */
export function resultKey(view: LiveGameView): MessageKey | null {
  if (view.status !== 'aborted' && view.status !== 'finished') return null;
  return endedKey(view.status, view.result);
}

/** Línea de estado mientras se juega: espera, de quién es el turno o si te toca. */
export function statusKey(view: LiveGameView, mine: Color | null): MessageKey {
  if (view.status === 'waiting') return 'game.status.waiting';
  if (view.status === 'declined') return 'game.status.declined';
  if (view.status === 'cancelled') return 'game.status.cancelled';
  const ended = resultKey(view);
  if (ended) return ended;
  if (mine === view.turn) return 'game.status.yourTurn';
  return view.turn === 'white' ? 'game.status.whiteTurn' : 'game.status.blackTurn';
}

const CLAIM_KEYS: Record<DrawClaimReason, MessageKey> = {
  threefold_repetition: 'game.claim.threefold_repetition',
  fifty_moves: 'game.claim.fifty_moves',
};

export const claimKey = (reason: DrawClaimReason): MessageKey => CLAIM_KEYS[reason];

/** Mensaje breve para los errores que manda el servidor; los demás, uno genérico. */
export function errorKey(code: LiveErrorCode): MessageKey {
  switch (code) {
    case 'illegal_move':
      return 'game.error.illegal_move';
    case 'not_your_turn':
      return 'game.error.not_your_turn';
    case 'game_over':
      return 'game.error.game_over';
    case 'game_not_over':
      return 'game.error.game_not_over';
    default:
      return 'game.error.generic';
  }
}
