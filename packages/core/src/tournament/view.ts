import type { TimeCategory } from '../categories';
import type { HandicapConfig } from '../clock/handicap';
import type { ClockControl } from '../clock/time-control';
import type { TournamentSystem } from './types';

/** `registration`: abierta; `closed`: cerrada por el organizador (se puede reabrir); `started`: ya empezó. */
export type TournamentStatus = 'registration' | 'closed' | 'started';

/** Errores de la API de torneos (no confundir con `TournamentError`, que es de la lógica de emparejamientos). */
export type TournamentApiErrorCode =
  | 'invalid_body'
  | 'invalid_tournament'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'registration_closed'
  | 'already_started'
  | 'already_joined'
  | 'not_joined'
  | 'not_enough_players'
  | 'too_many_rounds'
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
}
