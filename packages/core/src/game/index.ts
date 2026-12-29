export { Game } from './game';
export { GameRuleError } from './errors';
export type { GameRuleErrorCode } from './errors';
export { hasMatingMaterial } from './material';
export { toFigurine } from './notation';
export { premoveCandidates, resolvePremove } from './premove';
export type {
  Color,
  DrawClaimReason,
  GameResult,
  LegalMove,
  MoveInput,
  MoveRecord,
  PromotionPiece,
  ResultReason,
} from './types';
