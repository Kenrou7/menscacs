import { validateUsername } from '../account/username';
import type { HandicapConfig } from '../clock/handicap';
import type { ClockControl } from '../clock/time-control';
import { asRecord, parseHandicap, parseTimeControl } from '../live/protocol';
import type { GameResult, TournamentSystem } from './types';

export const TOURNAMENT_NAME_LIMITS = { min: 3, max: 60 } as const;
export const TOURNAMENT_BREAK_LIMITS = { min: 0, max: 5 } as const;
export const SWISS_ROUNDS_LIMITS = { min: 1, max: 20 } as const;
/** Vueltas del americano: una o dos. */
export const ROUND_ROBIN_CYCLES_LIMITS = { min: 1, max: 2 } as const;
/** Tope de torneos que trae la lista pública. */
export const TOURNAMENT_LIST_LIMIT = 50;

export interface CreateTournamentRequest {
  name: string;
  system: TournamentSystem;
  /** Rondas en suizo (1 a 20) o vueltas en americano (1 o 2). */
  rounds: number;
  timeControl: ClockControl;
  breakMinutes: number;
  handicap: HandicapConfig | null;
}

export interface RoundsRequest {
  rounds: number;
}

export type TournamentParse<T> = { ok: true; value: T } | { ok: false; error: 'invalid_body' | 'invalid_tournament' };

const INVALID = { ok: false, error: 'invalid_tournament' } as const;
const INVALID_BODY = { ok: false, error: 'invalid_body' } as const;
// Sin caracteres de control (saltos de línea, tabulaciones, etc.).
// eslint-disable-next-line no-control-regex -- justamente se buscan los caracteres de control para rechazarlos
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function isSystem(value: unknown): value is TournamentSystem {
  return value === 'round-robin' || value === 'swiss';
}

function inRange(value: unknown, limits: { min: number; max: number }): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= limits.min && value <= limits.max;
}

/** El nombre recortado, o `null` si no es un texto de 3 a 60 caracteres sin caracteres de control. */
export function parseTournamentName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  const valid = name.length >= TOURNAMENT_NAME_LIMITS.min && name.length <= TOURNAMENT_NAME_LIMITS.max;
  return valid && !CONTROL_CHARS.test(name) ? name : null;
}

export const roundsLimits = (system: TournamentSystem): { min: number; max: number } =>
  system === 'swiss' ? SWISS_ROUNDS_LIMITS : ROUND_ROBIN_CYCLES_LIMITS;

export const isValidRounds = (system: TournamentSystem, rounds: unknown): rounds is number =>
  inRange(rounds, roundsLimits(system));

/**
 * Máximo de rondas de suizo sin repetir rival: con cantidad par, `jugadores - 1`;
 * con impar, `jugadores` (cada uno tiene un libre). Nunca menos de 1.
 */
export function maxSwissRounds(players: number): number {
  return Math.max(1, players % 2 === 0 ? players - 1 : players);
}

/** Rondas sugeridas para el suizo: techo(log2(inscriptos)), sin pasar el máximo posible. */
export function suggestedSwissRounds(players: number): number {
  if (players < 2) return 1;
  return Math.min(Math.max(1, Math.ceil(Math.log2(players))), maxSwissRounds(players));
}

export function parseCreateTournamentRequest(raw: unknown): TournamentParse<CreateTournamentRequest> {
  const record = asRecord(raw);
  if (!record) return INVALID_BODY;
  const name = parseTournamentName(record.name);
  const { system, rounds, breakMinutes } = record;
  if (name === null || !isSystem(system) || !isValidRounds(system, rounds)) return INVALID;
  if (!inRange(breakMinutes, TOURNAMENT_BREAK_LIMITS)) return INVALID;
  const timeControl = parseTimeControl(record.timeControl);
  // Un torneo se juega siempre con reloj: no hay correspondencia.
  if (!timeControl.ok || timeControl.value.kind !== 'clock') return INVALID;
  const handicap = parseHandicap(record.handicap);
  if (!handicap.ok) return INVALID;
  return { ok: true, value: { name, system, rounds, timeControl: timeControl.value, breakMinutes, handicap: handicap.value } };
}

export interface RemovePlayerRequest {
  username: string;
}

/** A quién saca el organizador, por nombre de usuario. */
export function parseRemovePlayerRequest(raw: unknown): TournamentParse<RemovePlayerRequest> {
  const record = asRecord(raw);
  if (!record) return INVALID_BODY;
  const username = validateUsername(record.username);
  return username.ok ? { ok: true, value: { username: username.value } } : INVALID;
}

export interface CorrectResultRequest {
  gameId: string;
  result: GameResult;
}

/** Largo máximo de un id de partida. */
const GAME_ID_MAX = 64;

/** Qué partida corrige el organizador y con qué resultado (visto desde las blancas). */
export function parseCorrectResultRequest(raw: unknown): TournamentParse<CorrectResultRequest> {
  const record = asRecord(raw);
  if (!record) return INVALID_BODY;
  const { gameId, result } = record;
  if (typeof gameId !== 'string' || gameId.length === 0 || gameId.length > GAME_ID_MAX) return INVALID_BODY;
  if (result !== 'white' && result !== 'black' && result !== 'draw') return INVALID_BODY;
  return { ok: true, value: { gameId, result } };
}

/** Cambio de rondas de un torneo que ya existe; el rango depende de su sistema. */
export function parseRoundsRequest(system: TournamentSystem, raw: unknown): TournamentParse<RoundsRequest> {
  const record = asRecord(raw);
  if (!record) return INVALID_BODY;
  return isValidRounds(system, record.rounds) ? { ok: true, value: { rounds: record.rounds } } : INVALID;
}
