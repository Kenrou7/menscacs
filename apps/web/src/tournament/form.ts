import {
  ROUND_ROBIN_CYCLES_LIMITS,
  SWISS_ROUNDS_LIMITS,
  TOURNAMENT_BREAK_LIMITS,
  isValidRounds,
  parseCreateTournamentRequest,
  parseTournamentName,
  suggestedSwissRounds,
  type CreateTournamentRequest,
  type TournamentSystem,
} from '@menscacs/core';
import type { MessageKey } from '../i18n';
import {
  INITIAL_HANDICAP,
  INITIAL_RHYTHM,
  handicapOf,
  rhythmErrors,
  selectedTimeControl,
  wholeNumber,
  type FormErrors,
  type HandicapFormFields,
  type RhythmFields,
} from '../play/form';
import type { TournamentApiError } from './api';

export type TournamentFormField = 'name' | 'rounds';
export type TournamentFormErrors = FormErrors & Partial<Record<TournamentFormField, MessageKey>>;

/** El torneo es siempre con reloj: `mode` queda en `clock` y la pantalla no ofrece correspondencia. */
export interface TournamentFormState extends RhythmFields, HandicapFormFields {
  name: string;
  system: TournamentSystem;
  /** Rondas (suizo) o vueltas (americano), tal como se escriben. */
  rounds: string;
  breakMinutes: string;
}

/** Cantidad de jugadores del ejemplo de la pista de rondas ("3 rondas para 8 jugadores"). */
export const SUGGESTION_EXAMPLE_PLAYERS = 8;

/** Rondas con las que parte cada sistema: una vuelta, o la sugerencia del ejemplo. */
export const defaultRounds = (system: TournamentSystem): number =>
  system === 'swiss' ? suggestedSwissRounds(SUGGESTION_EXAMPLE_PLAYERS) : ROUND_ROBIN_CYCLES_LIMITS.min;

export const INITIAL_TOURNAMENT_FORM: TournamentFormState = {
  ...INITIAL_RHYTHM,
  ...INITIAL_HANDICAP,
  name: '',
  system: 'swiss',
  rounds: String(defaultRounds('swiss')),
  breakMinutes: '1',
};

/** Al cambiar de sistema el número de rondas vuelve al que le corresponde. */
export const selectSystem = (form: TournamentFormState, system: TournamentSystem): TournamentFormState =>
  system === form.system ? form : { ...form, system, rounds: String(defaultRounds(system)) };

/** Los descansos que se ofrecen: de 0 a 5 minutos. */
export const BREAK_OPTIONS: readonly number[] = Array.from(
  { length: TOURNAMENT_BREAK_LIMITS.max - TOURNAMENT_BREAK_LIMITS.min + 1 },
  (_, index) => TOURNAMENT_BREAK_LIMITS.min + index,
);

/** Las vueltas del americano que se ofrecen. */
export const CYCLE_OPTIONS: readonly number[] = [ROUND_ROBIN_CYCLES_LIMITS.min, ROUND_ROBIN_CYCLES_LIMITS.max];

export const roundsRangeOf = (system: TournamentSystem): { min: number; max: number } =>
  system === 'swiss' ? SWISS_ROUNDS_LIMITS : ROUND_ROBIN_CYCLES_LIMITS;

function fieldErrors(form: TournamentFormState): TournamentFormErrors {
  const errors: TournamentFormErrors = { ...rhythmErrors(form) };
  if (parseTournamentName(form.name) === null) errors.name = 'tournamentNew.error.name';
  if (!isValidRounds(form.system, wholeNumber(form.rounds))) errors.rounds = 'tournamentNew.error.rounds';
  return errors;
}

export type BuildResult = { ok: true; value: CreateTournamentRequest } | { ok: false; errors: TournamentFormErrors };

/** Arma el pedido con la misma validación del servidor; los errores se indican por campo. */
export function buildCreateTournamentRequest(form: TournamentFormState): BuildResult {
  const errors = fieldErrors(form);
  const timeControl = selectedTimeControl(form);
  if (Object.keys(errors).length > 0 || !timeControl) return { ok: false, errors };
  const parsed = parseCreateTournamentRequest({
    name: form.name,
    system: form.system,
    rounds: wholeNumber(form.rounds),
    timeControl,
    breakMinutes: Number(form.breakMinutes),
    handicap: handicapOf(form),
  });
  return parsed.ok ? { ok: true, value: parsed.value } : { ok: false, errors };
}

/** Mensaje para un error de la API de torneos, en cualquier pantalla. */
export function tournamentErrorKey(error: TournamentApiError): MessageKey {
  return `tournament.error.${error}`;
}
