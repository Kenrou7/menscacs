import type { TimeCategory } from '../categories';
import type { HandicapConfig } from '../clock/handicap';
import type { ClockControl } from '../clock/time-control';
import type { GameResult as MatchResult, TournamentSystem } from './types';

/**
 * `registration`: abierta; `closed`: cerrada por el organizador (se puede reabrir); `started`: ya empezó;
 * `finished`: se jugaron todas las rondas.
 */
export type TournamentStatus = 'registration' | 'closed' | 'started' | 'finished';

/** Errores de la API de torneos (no confundir con `TournamentError`, que es de la lógica de emparejamientos). */
export type TournamentApiErrorCode =
  | 'invalid_body'
  | 'invalid_tournament'
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'not_found'
  | 'registration_closed'
  | 'already_started'
  | 'already_joined'
  | 'not_joined'
  | 'not_enough_players'
  | 'too_many_rounds'
  | 'not_started'
  | 'already_finished'
  | 'already_withdrawn'
  /** Corregir solo sirve con la partida terminada. */
  | 'game_in_progress'
  | 'upgrade_required'
  /** Los inscriptos cambiaron mientras se empezaba: se puede reintentar. */
  | 'conflict';

export interface TournamentPlayerView {
  username: string;
  /** Elo declarado de la categoría del torneo (el congelado, una vez empezado). */
  elo: number;
}

/** `rounds` son rondas en suizo y vueltas en americano. */
export interface TournamentSummary {
  id: string;
  name: string;
  system: TournamentSystem;
  rounds: number;
  timeControl: ClockControl;
  category: TimeCategory;
  status: TournamentStatus;
  organizer: string;
  playerCount: number;
  createdAt: number;
}

/** Nunca incluye ids de usuario ni mails. `players` ya viene en el orden inicial. */
export interface TournamentView {
  id: string;
  name: string;
  system: TournamentSystem;
  rounds: number;
  timeControl: ClockControl;
  category: TimeCategory;
  breakMinutes: number;
  handicap: HandicapConfig | null;
  status: TournamentStatus;
  organizer: { username: string };
  players: TournamentPlayerView[];
  createdAt: number;
  startedAt: number | null;
  viewer: { isOrganizer: boolean; joined: boolean };
  /** El torneo en juego; null mientras no empezó. */
  live: TournamentLiveView | null;
}

/** Partida de una ronda con los nombres de usuario (nunca ids); `result` desde el lado de las blancas. */
export interface TournamentLiveGame {
  gameId: string;
  white: string;
  black: string;
  result: MatchResult | null;
  /** El organizador corrigió el resultado. */
  corrected: boolean;
}

export interface TournamentLiveRound {
  round: number;
  startedAt: number;
  games: TournamentLiveGame[];
  bye: string | null;
}

export interface TournamentLiveStanding {
  rank: number;
  username: string;
  points: number;
  played: number;
  /** Retirado: no se lo empareja más (suizo) o no se juegan sus partidas futuras (americano). */
  withdrawn: boolean;
  /** Retirado americano con menos de la mitad jugada: sus partidas no cuentan. */
  annulled: boolean;
  tiebreaks: { headToHead?: number; sonnebornBerger: number; buchholz?: number };
}

/** Un resultado del cuadro de cruces, desde el lado del jugador de la fila. `gameId` null = por retiro. */
export interface TournamentCrossCell {
  score: 1 | 0.5 | 0;
  gameId: string | null;
}

/** Cuadro de cruces del americano: filas y columnas en el orden de la tabla; `null` = la diagonal, `[]` = sin jugar. */
export interface TournamentCrosstable {
  players: string[];
  cells: (TournamentCrossCell[] | null)[][];
}

export interface TournamentLiveCorrection {
  round: number;
  white: string;
  black: string;
  from: MatchResult;
  to: MatchResult;
  by: string;
  at: number;
}

/** Lo que se ve del torneo empezado. Sin ids de usuario. */
export interface TournamentLiveView {
  phase: 'playing' | 'break' | 'finished';
  /** Última ronda lanzada (0 si ninguna). */
  round: number;
  totalRounds: number;
  /** Fin del descanso; null fuera del descanso. */
  nextRoundAt: number | null;
  finishedAt: number | null;
  serverNow: number;
  rounds: TournamentLiveRound[];
  standings: TournamentLiveStanding[];
  /** Solo en americano. */
  crosstable: TournamentCrosstable | null;
  /** De la más vieja a la más nueva. */
  corrections: TournamentLiveCorrection[];
  viewer: {
    /** Su partida sin terminar de la ronda en curso; null si no tiene. */
    currentGameId: string | null;
    withdrawn: boolean;
  };
}

/** Lo que el servidor manda por el WebSocket del torneo. */
export type TournamentServerMessage =
  | { type: 'state'; live: TournamentLiveView }
  | { type: 'error'; code: TournamentApiErrorCode };
