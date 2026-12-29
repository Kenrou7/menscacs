import { createClock, startClock } from '../clock/clock';
import { startingTimes, type HandicapConfig } from '../clock/handicap';
import { categoryOf, validateTimeControl, type ClockControl } from '../clock/time-control';
import type { LiveGameState, LivePlayer, LiveTournamentRef } from './types';

export interface TournamentGameParams {
  id: string;
  timeControl: ClockControl;
  handicap: HandicapConfig | null;
  /** El Elo es el congelado al empezar el torneo. */
  white: LivePlayer;
  black: LivePlayer;
  tournament: LiveTournamentRef;
  now: number;
}

/**
 * Partida de una ronda: nace empezada y el reloj de blancas corre desde `now` (inicio de la ronda).
 * No hay plazo de primera jugada: quien no se presenta pierde por tiempo.
 */
export function createTournamentGame(params: TournamentGameParams): LiveGameState {
  const { id, handicap, white, black, tournament, now } = params;
  const timeControl = validateTimeControl(params.timeControl);
  const startingMs = startingTimes(timeControl, { white: white.elo, black: black.elo }, handicap);
  const clock = createClock({
    whiteMs: startingMs.white,
    blackMs: startingMs.black,
    incrementMs: timeControl.incrementSeconds * 1000,
  });
  return {
    id,
    status: 'started',
    timeControl,
    category: categoryOf(timeControl),
    handicap,
    players: { white, black },
    invitee: null,
    startingMs,
    clock: startClock(clock, 'white', now),
    moves: [],
    drawOffer: null,
    firstMoveDeadline: null,
    turnStartedAt: now,
    result: null,
    createdAt: now,
    startedAt: now,
    endedAt: null,
    recorded: false,
    tournament,
  };
}
