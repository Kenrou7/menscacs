import { TimeControlError } from '../clock/errors';
import { validateHandicap, type HandicapConfig } from '../clock/handicap';
import { validateTimeControl, type TimeControl } from '../clock/time-control';
import { validateUsername } from '../account/username';
import type { PromotionPiece } from '../game/types';
import type { LiveAction, LiveErrorCode, LiveGameView } from './types';

export type LiveParse<T> = { ok: true; value: T } | { ok: false; error: LiveErrorCode };

/** Lo que manda el cliente por el WebSocket. */
export type ClientMessage = LiveAction;

export type ServerMessage = { type: 'state'; game: LiveGameView } | { type: 'error'; code: LiveErrorCode };

export interface CreateGameRequest {
  timeControl: TimeControl;
  color: 'white' | 'black' | 'random';
  handicap: HandicapConfig | null;
  /** Usuario desafiado por nombre; excluye `listed`. */
  opponent: string | null;
  /** Se publica en la lista de partidas abiertas; excluye `opponent`. */
  listed: boolean;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

const SQUARE = /^[a-h][1-8]$/;
const PROMOTIONS: readonly string[] = ['q', 'r', 'b', 'n'];
const INVALID_MESSAGE = { ok: false, error: 'invalid_message' } as const;

/** Acepta el texto JSON del WebSocket o un objeto ya leído. */
export function parseClientMessage(raw: unknown): LiveParse<ClientMessage> {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return INVALID_MESSAGE;
    }
  }
  const record = asRecord(value);
  if (!record) return INVALID_MESSAGE;
  switch (record.type) {
    case 'resign':
    case 'accept_draw':
    case 'decline_draw':
    case 'claim_draw':
      return { ok: true, value: { type: record.type } };
    case 'move': {
      const { from, to, promotion, offerDraw } = record;
      if (typeof from !== 'string' || !SQUARE.test(from)) return INVALID_MESSAGE;
      if (typeof to !== 'string' || !SQUARE.test(to)) return INVALID_MESSAGE;
      if (promotion !== undefined && (typeof promotion !== 'string' || !PROMOTIONS.includes(promotion))) {
        return INVALID_MESSAGE;
      }
      if (offerDraw !== undefined && typeof offerDraw !== 'boolean') return INVALID_MESSAGE;
      const move: Extract<ClientMessage, { type: 'move' }> = { type: 'move', from, to };
      if (promotion !== undefined) move.promotion = promotion as PromotionPiece;
      if (offerDraw !== undefined) move.offerDraw = offerDraw;
      return { ok: true, value: move };
    }
    default:
      return INVALID_MESSAGE;
  }
}

function timeControlCandidate(record: Record<string, unknown>): TimeControl | null {
  const { baseMinutes, incrementSeconds, daysPerMove } = record;
  if (record.kind === 'correspondence' && typeof daysPerMove === 'number') {
    return { kind: 'correspondence', daysPerMove };
  }
  if (record.kind === 'clock' && typeof baseMinutes === 'number' && typeof incrementSeconds === 'number') {
    return { kind: 'clock', baseMinutes, incrementSeconds };
  }
  return null;
}

export function parseTimeControl(value: unknown): LiveParse<TimeControl> {
  const record = asRecord(value);
  const candidate = record && timeControlCandidate(record);
  if (!candidate) return { ok: false, error: 'invalid_time_control' };
  try {
    return { ok: true, value: validateTimeControl(candidate) };
  } catch (error) {
    if (error instanceof TimeControlError) return { ok: false, error: 'invalid_time_control' };
    throw error;
  }
}

export function parseHandicap(value: unknown): LiveParse<HandicapConfig | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  const record = asRecord(value);
  if (!record || typeof record.percentPerStep !== 'number' || typeof record.eloPerStep !== 'number') {
    return { ok: false, error: 'invalid_handicap' };
  }
  try {
    return { ok: true, value: validateHandicap({ percentPerStep: record.percentPerStep, eloPerStep: record.eloPerStep }) };
  } catch (error) {
    if (error instanceof TimeControlError) return { ok: false, error: 'invalid_handicap' };
    throw error;
  }
}

export function parseCreateGameRequest(body: unknown): LiveParse<CreateGameRequest> {
  const record = asRecord(body);
  if (!record) return { ok: false, error: 'invalid_body' };
  const timeControl = parseTimeControl(record.timeControl);
  if (!timeControl.ok) return timeControl;
  const color = record.color ?? 'random';
  if (color !== 'white' && color !== 'black' && color !== 'random') return { ok: false, error: 'invalid_color' };
  const handicap = parseHandicap(record.handicap);
  if (!handicap.ok) return handicap;
  // Por correspondencia no hay handicap.
  if (timeControl.value.kind === 'correspondence' && handicap.value !== null) {
    return { ok: false, error: 'invalid_handicap' };
  }
  const listed = record.listed ?? false;
  if (typeof listed !== 'boolean') return { ok: false, error: 'invalid_body' };
  const base: Omit<CreateGameRequest, 'opponent' | 'listed'> = { timeControl: timeControl.value, color, handicap: handicap.value };
  if (record.opponent === undefined || record.opponent === null) {
    return { ok: true, value: { ...base, opponent: null, listed } };
  }
  // Un desafío es a una persona: no puede ser además una partida abierta.
  if (listed) return { ok: false, error: 'invalid_body' };
  const opponent = validateUsername(record.opponent);
  if (!opponent.ok) return { ok: false, error: 'invalid_opponent' };
  return { ok: true, value: { ...base, opponent: opponent.value, listed: false } };
}
