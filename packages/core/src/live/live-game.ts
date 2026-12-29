import { createClock, flaggedColor, msUntilFlag, pressClock, startClock, stopClock } from '../clock/clock';
import { TimeControlError } from '../clock/errors';
import { DEFAULT_ELO, startingTimes, validateHandicap, type HandicapConfig } from '../clock/handicap';
import { categoryOf, validateTimeControl, type ClockControl } from '../clock/time-control';
import { GameRuleError } from '../game/errors';
import type { Game } from '../game/game';
import type { Color, GameResult } from '../game/types';
import { colorOf, replay } from './replay';
import {
  FIRST_MOVE_TIMEOUT_MS,
  type LiveAction,
  type LiveActionResult,
  type LiveErrorCode,
  type LiveGameState,
  type LiveInvitee,
} from './types';

export function createLiveGame(params: {
  id: string;
  timeControl: ClockControl;
  handicap: HandicapConfig | null;
  creator: { userId: string; username: string; elo?: number };
  creatorColor: Color;
  invitee?: LiveInvitee | null;
  now: number;
}): LiveGameState {
  if (params.timeControl.kind !== 'clock') {
    throw new TimeControlError('invalid_base', 'Solo hay partidas con reloj');
  }
  validateTimeControl(params.timeControl);
  if (params.handicap !== null) validateHandicap(params.handicap);
  const { userId, username, elo = DEFAULT_ELO } = params.creator;
  const creator = { userId, username, elo };
  return {
    id: params.id,
    status: 'waiting',
    timeControl: params.timeControl,
    category: categoryOf(params.timeControl),
    handicap: params.handicap,
    players: {
      white: params.creatorColor === 'white' ? creator : null,
      black: params.creatorColor === 'black' ? creator : null,
    },
    invitee: params.invitee ?? null,
    startingMs: null,
    clock: null,
    moves: [],
    drawOffer: null,
    firstMoveDeadline: null,
    turnStartedAt: params.now,
    result: null,
    createdAt: params.now,
    startedAt: null,
    endedAt: null,
    recorded: false,
  };
}

/** `elos` va por id de usuario; el que falta juega con el Elo por defecto. */
export function joinLiveGame(
  state: LiveGameState,
  joiner: { userId: string; username: string },
  elos: Record<string, number>,
  now: number,
): LiveActionResult {
  const creator = state.players.white ?? state.players.black;
  if (creator?.userId === joiner.userId) return { ok: false, error: 'own_game', state };
  if (state.status === 'declined') return { ok: false, error: 'declined', state };
  if (state.status !== 'waiting' || !creator) return { ok: false, error: 'game_full', state };
  if (state.invitee && state.invitee.userId !== joiner.userId) return { ok: false, error: 'not_invited', state };
  const eloOf = (userId: string): number => elos[userId] ?? DEFAULT_ELO;
  const white = state.players.white ?? { ...joiner, elo: 0 };
  const black = state.players.black ?? { ...joiner, elo: 0 };
  const players = {
    white: { ...white, elo: eloOf(white.userId) },
    black: { ...black, elo: eloOf(black.userId) },
  };
  const startingMs = startingTimes(
    state.timeControl,
    { white: players.white.elo, black: players.black.elo },
    state.handicap,
  );
  return {
    ok: true,
    state: {
      ...state,
      status: 'started',
      players,
      startingMs,
      clock: createClock({
        whiteMs: startingMs.white,
        blackMs: startingMs.black,
        incrementMs: state.timeControl.incrementSeconds * 1000,
      }),
      firstMoveDeadline: now + FIRST_MOVE_TIMEOUT_MS,
      turnStartedAt: now,
      startedAt: now,
    },
  };
}

/** El desafiado rechaza: solo él y solo mientras la partida espera. */
export function declineLiveGame(state: LiveGameState, userId: string): LiveActionResult {
  if (!state.invitee || state.invitee.userId !== userId) return { ok: false, error: 'not_invited', state };
  if (state.status === 'declined') return { ok: true, state };
  if (state.status !== 'waiting') return { ok: false, error: 'game_full', state };
  return { ok: true, state: { ...state, status: 'declined' } };
}

function finish(state: LiveGameState, result: GameResult, now: number): LiveGameState {
  return {
    ...state,
    status: 'finished',
    result,
    drawOffer: null,
    firstMoveDeadline: null,
    clock: state.clock ? stopClock(state.clock, now) : null,
    endedAt: now,
  };
}

/** Aplica lo que el paso del tiempo ya decidió: partida anulada o bandera caída. */
export function settle(state: LiveGameState, now: number): { state: LiveGameState; changed: boolean } {
  if (state.status !== 'started' || !state.clock) return { state, changed: false };
  if (state.moves.length === 0) {
    const deadline = state.firstMoveDeadline;
    if (deadline === null || now < deadline) return { state, changed: false };
    return {
      state: { ...state, status: 'aborted', firstMoveDeadline: null, endedAt: deadline },
      changed: true,
    };
  }
  const flagged = flaggedColor(state.clock, now);
  if (flagged === null || state.clock.since === null) return { state, changed: false };
  // La bandera cayó cuando se agotó el tiempo, no cuando alguien se dio cuenta.
  const flagAt = Math.min(now, state.clock.since + state.clock.remainingMs[flagged]);
  return { state: finish(state, replay(state).flagFall(flagged), flagAt), changed: true };
}

const RULE_ERRORS: readonly string[] = [
  'illegal_move',
  'game_over',
  'no_draw_offer',
  'own_draw_offer',
  'cannot_claim_draw',
];

function ruleError(error: unknown): LiveErrorCode {
  if (error instanceof GameRuleError && RULE_ERRORS.includes(error.code)) return error.code as LiveErrorCode;
  throw error;
}

function applyMove(
  state: LiveGameState,
  game: Game,
  color: Color,
  action: Extract<LiveAction, { type: 'move' }>,
  now: number,
): LiveGameState {
  if (!state.clock) throw new Error('applyMove: la partida empezada no tiene reloj');
  const input = action.promotion
    ? { from: action.from, to: action.to, promotion: action.promotion }
    : { from: action.from, to: action.to };
  const offerDraw = action.offerDraw === true;
  const record = game.move(input, { offerDraw });
  // La primera jugada de blancas va sin reloj; el de negras corre desde que se hace.
  const clock = state.moves.length === 0 ? startClock(state.clock, 'black', now) : pressClock(state.clock, now);
  const next: LiveGameState = {
    ...state,
    clock,
    moves: [
      ...state.moves,
      {
        san: record.san,
        uci: record.uci,
        offeredDraw: offerDraw,
        clockMs: clock.remainingMs[color],
        spentMs: Math.max(0, now - state.turnStartedAt),
      },
    ],
    drawOffer: game.drawOffer,
    firstMoveDeadline: null,
    turnStartedAt: now,
  };
  return game.result ? finish(next, game.result, now) : next;
}

/**
 * Primero aplica lo que el tiempo ya decidió. Si la acción se rechaza, el `state` devuelto
 * igual es el ya asentado y quien llama tiene que guardarlo.
 */
export function applyAction(
  initial: LiveGameState,
  userId: string | null,
  action: LiveAction,
  now: number,
): LiveActionResult {
  const { state } = settle(initial, now);
  const reject = (error: LiveErrorCode): LiveActionResult => ({ ok: false, error, state });
  const color = colorOf(state, userId);
  if (color === null) return reject('not_a_player');
  if (state.status === 'waiting') return reject('not_started');
  if (state.status !== 'started') return reject('game_over');
  const game = replay(state);
  try {
    switch (action.type) {
      case 'move':
        if (game.turn !== color) return reject('not_your_turn');
        return { ok: true, state: applyMove(state, game, color, action, now) };
      case 'resign':
        return { ok: true, state: finish(state, game.resign(color), now) };
      case 'accept_draw':
        return { ok: true, state: finish(state, game.acceptDraw(color), now) };
      case 'claim_draw':
        return { ok: true, state: finish(state, game.claimDraw(color), now) };
      case 'decline_draw':
        game.declineDraw(color);
        return { ok: true, state: { ...state, drawOffer: null } };
    }
  } catch (error) {
    return reject(ruleError(error));
  }
}

/** Instante en que hay que despertar al servidor; null si no hay nada pendiente. */
export function nextDeadline(state: LiveGameState, now: number): number | null {
  if (state.status !== 'started') return null;
  if (state.firstMoveDeadline !== null) return state.firstMoveDeadline;
  if (!state.clock) return null;
  const left = msUntilFlag(state.clock, now);
  return left === null ? null : now + left;
}
