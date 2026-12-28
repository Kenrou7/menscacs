export type Color = 'white' | 'black';

export type ResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient_material'
  | 'fivefold_repetition'
  | 'seventy_five_moves'
  | 'threefold_repetition'
  | 'fifty_moves'
  | 'agreement'
  | 'resignation'
  | 'timeout'
  | 'timeout_vs_insufficient_material';

export interface GameResult {
  winner: Color | null;
  reason: ResultReason;
}

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

/** Un objeto con origen y destino, o la jugada en SAN. */
export type MoveInput = { from: string; to: string; promotion?: PromotionPiece } | string;

export interface MoveRecord {
  san: string;
  uci: string;
  color: Color;
  fenAfter: string;
}

export interface LegalMove {
  from: string;
  to: string;
  san: string;
  promotion?: PromotionPiece;
}

export type DrawClaimReason = 'threefold_repetition' | 'fifty_moves';
