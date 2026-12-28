import { Chess } from 'chess.js';
import type { Move, Square } from 'chess.js';
import { GameRuleError } from './errors';
import { hasMatingMaterial } from './material';
import type {
  Color,
  DrawClaimReason,
  GameResult,
  LegalMove,
  MoveInput,
  MoveRecord,
  PromotionPiece,
} from './types';

const toColor = (c: 'w' | 'b'): Color => (c === 'w' ? 'white' : 'black');
const opposite = (c: Color): Color => (c === 'white' ? 'black' : 'white');

function halfmoveClock(fen: string): number {
  return Number(fen.split(' ')[4]);
}

function toLegal(m: Move): LegalMove {
  const legal: LegalMove = { from: m.from, to: m.to, san: m.san };
  if (m.promotion) legal.promotion = m.promotion as PromotionPiece;
  return legal;
}

export class Game {
  private readonly chess: Chess;
  private readonly moves: MoveRecord[] = [];
  private readonly positions = new Map<string, number>();
  private outcome: GameResult | null = null;
  private offeredBy: Color | null = null;

  /** Con `fen` arranca desde esa posición (pruebas y análisis); el reloj de media jugada sale del FEN. */
  constructor(fen?: string) {
    try {
      this.chess = fen === undefined ? new Chess() : new Chess(fen);
    } catch {
      throw new GameRuleError('invalid_position');
    }
    this.countPosition();
    this.checkAutomaticEnd(null);
  }

  static fromFen(fen: string): Game {
    return new Game(fen);
  }

  static fromMoves(moves: MoveInput[]): Game {
    const game = new Game();
    for (const m of moves) game.move(m);
    return game;
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): Color {
    return toColor(this.chess.turn());
  }

  get history(): readonly MoveRecord[] {
    return this.moves;
  }

  get result(): GameResult | null {
    return this.outcome;
  }

  get drawOffer(): Color | null {
    return this.offeredBy;
  }

  get isCheck(): boolean {
    return this.chess.isCheck();
  }

  legalMoves(): LegalMove[] {
    return this.chess.moves({ verbose: true }).map(toLegal);
  }

  legalMovesFrom(square: string): LegalMove[] {
    return this.chess.moves({ verbose: true, square: square as Square }).map(toLegal);
  }

  move(input: MoveInput, opts: { offerDraw?: boolean } = {}): MoveRecord {
    this.assertRunning();
    const mover = this.turn;
    let made: Move;
    try {
      made = this.chess.move(input);
    } catch {
      throw new GameRuleError('illegal_move');
    }
    const record: MoveRecord = {
      san: made.san,
      uci: made.from + made.to + (made.promotion ?? ''),
      color: mover,
      fenAfter: this.chess.fen(),
    };
    this.moves.push(record);
    // La oferta vence cuando mueve quien no la hizo.
    if (this.offeredBy !== null && this.offeredBy !== mover) this.offeredBy = null;
    if (opts.offerDraw) this.offeredBy = mover;
    this.countPosition();
    this.checkAutomaticEnd(mover);
    return record;
  }

  claimableDraw(): DrawClaimReason | null {
    if (this.outcome) return null;
    if (this.positionCount() >= 3) return 'threefold_repetition';
    if (halfmoveClock(this.fen) >= 100) return 'fifty_moves';
    return null;
  }

  /** (supuesto) Cualquiera de los dos puede reclamar si la condición vale en la posición actual. */
  claimDraw(by: Color): GameResult {
    void by;
    this.assertRunning();
    const reason = this.claimableDraw();
    if (!reason) throw new GameRuleError('cannot_claim_draw');
    return this.finish(null, reason);
  }

  acceptDraw(by: Color): GameResult {
    this.assertOfferToAnswer(by);
    return this.finish(null, 'agreement');
  }

  declineDraw(by: Color): void {
    this.assertOfferToAnswer(by);
    this.offeredBy = null;
  }

  resign(by: Color): GameResult {
    this.assertRunning();
    return this.finish(opposite(by), 'resignation');
  }

  flagFall(color: Color): GameResult {
    this.assertRunning();
    const winner = opposite(color);
    if (!hasMatingMaterial(this.fen, winner)) {
      return this.finish(null, 'timeout_vs_insufficient_material');
    }
    return this.finish(winner, 'timeout');
  }

  private assertRunning(): void {
    if (this.outcome) throw new GameRuleError('game_over');
  }

  private assertOfferToAnswer(by: Color): void {
    this.assertRunning();
    if (this.offeredBy === null) throw new GameRuleError('no_draw_offer');
    if (this.offeredBy === by) throw new GameRuleError('own_draw_offer');
  }

  private finish(winner: Color | null, reason: GameResult['reason']): GameResult {
    this.outcome = { winner, reason };
    this.offeredBy = null;
    return this.outcome;
  }

  // Se normaliza la casilla al paso para no depender de si chess.js la informa
  // solo cuando la captura es legal.
  private positionKey(): string {
    const [placement, turn, castling, ep] = this.fen.split(' ');
    const epSquare = ep !== undefined && ep !== '-' && this.epCaptureExists(ep) ? ep : '-';
    return [placement, turn, castling, epSquare].join(' ');
  }

  private epCaptureExists(square: string): boolean {
    return this.chess.moves({ verbose: true }).some((m) => m.isEnPassant() && m.to === square);
  }

  private countPosition(): void {
    const key = this.positionKey();
    this.positions.set(key, (this.positions.get(key) ?? 0) + 1);
  }

  private positionCount(): number {
    return this.positions.get(this.positionKey()) ?? 0;
  }

  private checkAutomaticEnd(mover: Color | null): void {
    if (this.chess.isCheckmate()) {
      this.finish(mover ?? opposite(this.turn), 'checkmate');
    } else if (this.chess.isStalemate()) {
      this.finish(null, 'stalemate');
    } else if (this.chess.isInsufficientMaterial()) {
      this.finish(null, 'insufficient_material');
    } else if (this.positionCount() >= 5) {
      this.finish(null, 'fivefold_repetition');
    } else if (halfmoveClock(this.fen) >= 150) {
      this.finish(null, 'seventy_five_moves');
    }
  }
}
