import type { TimeCategory } from '../categories';
import type { ClockState } from '../clock/clock';
import type { HandicapConfig } from '../clock/handicap';
import type { CorrespondenceState } from '../clock/correspondence';
import type { TimeControl } from '../clock/time-control';
import type { Color, DrawClaimReason, GameResult, PromotionPiece } from '../game/types';

/** Plazo para la primera jugada de blancas en partidas sueltas con reloj. */
export const FIRST_MOVE_TIMEOUT_MS = 30_000;

/**
 * `declined`: el desafiado rechazó antes de empezar. `cancelled`: el creador retiró la partida antes
 * de empezar. Los dos solo salen de `waiting` y nunca se registran en D1 (no hubo dos jugadores).
 */
export type LiveStatus = 'waiting' | 'started' | 'finished' | 'aborted' | 'declined' | 'cancelled';

export type LiveErrorCode =
  // Protocolo y pedidos
  | 'invalid_message'
  | 'invalid_body'
  | 'invalid_time_control'
  | 'invalid_color'
  | 'invalid_handicap'
  | 'invalid_opponent'
  // Acceso
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'upgrade_required'
  | 'rate_limited'
  | 'user_not_found'
  // Estado de la partida
  | 'already_exists'
  | 'own_game'
  | 'game_full'
  | 'not_invited'
  | 'declined'
  | 'cancelled'
  | 'already_waiting'
  | 'not_a_player'
  | 'not_started'
  | 'game_over'
  | 'game_not_over'
  // Reglas
  | 'not_your_turn'
  | 'illegal_move'
  | 'no_draw_offer'
  | 'own_draw_offer'
  | 'cannot_claim_draw';

export interface LivePlayer {
  userId: string;
  username: string;
  /** Elo de la categoría; se fija al empezar la partida. */
  elo: number;
}

export interface LiveInvitee {
  userId: string;
  username: string;
}

export interface LiveTournamentRef {
  id: string;
  round: number;
}

export interface LiveMove {
  san: string;
  uci: string;
  offeredDraw: boolean;
  /** Lo que le queda a quien movió, ya con el incremento. */
  clockMs: number;
  /** Tiempo que tardó en mover. */
  spentMs: number;
}

/** JSON plano: se guarda tal cual en el storage del Durable Object. */
export interface LiveGameState {
  id: string;
  status: LiveStatus;
  timeControl: TimeControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  players: { white: LivePlayer | null; black: LivePlayer | null };
  /** Desafiado por nombre: solo esa persona puede aceptar. Ausente en partidas guardadas antes = null. */
  invitee?: LiveInvitee | null;
  /** Publicada en la lista de partidas abiertas. Ausente en partidas guardadas antes = false. */
  listed?: boolean;
  startingMs: { white: number; black: number } | null;
  clock: ClockState | null;
  /** Plazo por jugada de las partidas por correspondencia empezadas. Ausente = null. */
  correspondence?: CorrespondenceState | null;
  moves: LiveMove[];
  drawOffer: Color | null;
  firstMoveDeadline: number | null;
  /** Instante en que le tocó mover a quien tiene el turno (para medir el tiempo de cada jugada). */
  turnStartedAt: number;
  result: GameResult | null;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  /** Ya quedó registrada en D1. */
  recorded: boolean;
  /** Torneo y ronda a los que pertenece: sin revancha ni anulación por primera jugada. Ausente = null. */
  tournament?: LiveTournamentRef | null;
  /** Partida de revancha ya armada (la de cualquiera de los dos). Ausente = null. */
  rematch?: string | null;
}

export type LiveActionResult =
  | { ok: true; state: LiveGameState }
  // El estado viene aunque haya error: antes de validar se pudo vencer el plazo o el reloj.
  | { ok: false; error: LiveErrorCode; state: LiveGameState };

export type LiveAction =
  | { type: 'move'; from: string; to: string; promotion?: PromotionPiece; offerDraw?: boolean }
  | { type: 'resign' }
  | { type: 'accept_draw' }
  | { type: 'decline_draw' }
  | { type: 'claim_draw' };

/** Lo que se muestra de una partida: nunca incluye ids de usuario. */
export interface LiveGameView {
  id: string;
  status: LiveStatus;
  timeControl: TimeControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  players: {
    white: { username: string; elo: number } | null;
    black: { username: string; elo: number } | null;
  };
  /** Usuario desafiado (solo el nombre); null si la partida es abierta o por link. */
  invitee: string | null;
  /** Publicada en la lista de partidas abiertas (no es por link ni desafío). */
  listed: boolean;
  startingMs: { white: number; black: number } | null;
  moves: LiveMove[];
  fen: string;
  turn: Color;
  isCheck: boolean;
  clock: { whiteMs: number; blackMs: number; running: Color | null } | null;
  serverNow: number;
  /** Instante límite de quien tiene el turno; solo en correspondencia empezada. */
  deadline: number | null;
  firstMoveDeadline: number | null;
  drawOffer: Color | null;
  claimableDraw: DrawClaimReason | null;
  result: GameResult | null;
  endedAt: number | null;
  /** Torneo al que pertenece; null si es una partida suelta. */
  tournament: LiveTournamentRef | null;
}
