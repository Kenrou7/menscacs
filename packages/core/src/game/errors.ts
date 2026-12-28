export type GameRuleErrorCode =
  | 'illegal_move'
  | 'game_over'
  | 'no_draw_offer'
  | 'cannot_claim_draw'
  | 'own_draw_offer'
  | 'invalid_position';

export class GameRuleError extends Error {
  readonly code: GameRuleErrorCode;

  constructor(code: GameRuleErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'GameRuleError';
    this.code = code;
  }
}
