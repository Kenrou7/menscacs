/** Identificador de un jugador dentro de un torneo (opaco para esta lógica). */
export type PlayerId = string;

export type TournamentSystem = 'round-robin' | 'swiss';

/** Resultado de una partida de torneo (el módulo `game` ya usa el nombre GameResult). */
export type GameResult = 'white' | 'black' | 'draw';

export type { Color } from '../game/types';

export interface Pairing {
  white: PlayerId;
  black: PlayerId;
}

/**
 * Una ronda emparejada. `bye` es el jugador sin rival: en suizo suma 1 punto
 * (punto libre) y en americano solo descansa y no suma.
 */
export interface RoundPairings {
  round: number;
  pairings: Pairing[];
  bye: PlayerId | null;
}

/** `result: null` = todavía sin resultado (en juego o sin jugar). */
export interface TournamentGame {
  round: number;
  white: PlayerId;
  black: PlayerId;
  result: GameResult | null;
}

export interface TournamentBye {
  round: number;
  player: PlayerId;
}

/** Corrección del organizador al resultado de una partida: queda anotada en el torneo. */
export interface ResultCorrection {
  gameId: string;
  round: number;
  white: PlayerId;
  black: PlayerId;
  from: GameResult;
  to: GameResult;
  /** Nombre de usuario del organizador. */
  by: string;
  at: number;
}
