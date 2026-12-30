import {
  CLOCK_PRESETS,
  DEFAULT_HANDICAP,
  TIME_CONTROL_LIMITS,
  parseCreateGameRequest,
  validateUsername,
  type CreateGameRequest,
  type HandicapConfig,
  type TimeControl,
} from '@menscacs/core';
import type { GameApiError } from '../game/api';
import type { MessageKey } from '../i18n';

export type ColorChoice = CreateGameRequest['color'];
export type FormField = 'base' | 'increment' | 'days' | 'percent' | 'elo' | 'opponent';
export type FormErrors = Partial<Record<FormField, MessageKey>>;

/** Cómo se invita: link (solo quien lo recibe), lista de partidas abiertas o desafío a un usuario. */
export type InviteChoice = 'link' | 'listed' | 'user';

/** Con reloj o por correspondencia (días por jugada, sin handicap). */
export type PlayMode = 'clock' | 'correspondence';

/** Días por jugada que se ofrecen a un toque por correspondencia. */
export const DAY_PRESETS: readonly number[] = [1, 2, 3, 5, 7, 14];

/** Los campos del ritmo; el formulario de partidas y el de torneos los comparten. */
export interface RhythmFields {
  mode: PlayMode;
  /** Días por jugada (texto, tal como se escribe); solo cuenta por correspondencia. */
  days: string;
  /** Posición en CLOCK_PRESETS; `null` es el ritmo personalizado. */
  preset: number | null;
  /** Campos del ritmo personalizado (texto, tal como se escribe). */
  base: string;
  increment: string;
}

/** Los campos del handicap, también compartidos. */
export interface HandicapFormFields {
  handicap: boolean;
  percent: string;
  elo: string;
}

export interface PlayFormState extends RhythmFields, HandicapFormFields {
  color: ColorChoice;
  invite: InviteChoice;
  /** Nombre del rival, tal como se escribe; solo cuenta con `invite: 'user'`. */
  opponent: string;
}

const DEFAULT_PRESET = CLOCK_PRESETS.findIndex((p) => p.baseMinutes === 5 && p.incrementSeconds === 0);

export const INITIAL_RHYTHM: RhythmFields = {
  mode: 'clock',
  days: '3',
  preset: DEFAULT_PRESET,
  base: '5',
  increment: '0',
};

export const INITIAL_HANDICAP: HandicapFormFields = {
  handicap: false,
  percent: String(DEFAULT_HANDICAP.percentPerStep),
  elo: String(DEFAULT_HANDICAP.eloPerStep),
};

export const INITIAL_FORM: PlayFormState = {
  ...INITIAL_RHYTHM,
  ...INITIAL_HANDICAP,
  color: 'random',
  invite: 'link',
  opponent: '',
};

/** Al elegir un ritmo habitual, los campos personalizados parten de él. */
export function selectPreset<T extends RhythmFields>(form: T, index: number): T {
  const preset = CLOCK_PRESETS[index];
  if (!preset) return form;
  return { ...form, preset: index, base: String(preset.baseMinutes), increment: String(preset.incrementSeconds) };
}

export const selectMode = <T extends RhythmFields>(form: T, mode: PlayMode): T => ({ ...form, mode });

export const selectDays = <T extends RhythmFields>(form: T, days: number): T => ({ ...form, days: String(days) });

export const selectCustom = <T extends RhythmFields>(form: T): T => ({ ...form, preset: null });

/** Solo enteros escritos con dígitos: "5", no "5.5", "1e1" ni " 5". */
export function wholeNumber(text: string): number | null {
  return /^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : null;
}

export function inRange(value: number | null, min: number, max: number): value is number {
  return value !== null && value >= min && value <= max;
}

const daysOf = (form: RhythmFields): number | null => {
  const days = wholeNumber(form.days);
  const { min, max } = TIME_CONTROL_LIMITS.daysPerMove;
  return inRange(days, min, max) ? days : null;
};

/** El ritmo elegido, o `null` si el personalizado todavía no es válido. */
export function selectedTimeControl(form: RhythmFields): TimeControl | null {
  if (form.mode === 'correspondence') {
    const days = daysOf(form);
    return days === null ? null : { kind: 'correspondence', daysPerMove: days };
  }
  if (form.preset !== null) {
    const preset = CLOCK_PRESETS[form.preset];
    return preset ? { kind: 'clock', ...preset } : null;
  }
  const base = wholeNumber(form.base);
  const increment = wholeNumber(form.increment);
  const { baseMinutes, incrementSeconds } = TIME_CONTROL_LIMITS;
  if (!inRange(base, baseMinutes.min, baseMinutes.max)) return null;
  if (!inRange(increment, incrementSeconds.min, incrementSeconds.max)) return null;
  return { kind: 'clock', baseMinutes: base, incrementSeconds: increment };
}

/** Errores del ritmo y del handicap por campo (los dos formularios los validan igual). */
export function rhythmErrors(form: RhythmFields & HandicapFormFields): FormErrors {
  const errors: FormErrors = {};
  if (form.mode === 'correspondence') {
    if (daysOf(form) === null) errors.days = 'play.error.days';
    return errors;
  }
  if (form.preset === null) {
    const { baseMinutes, incrementSeconds } = TIME_CONTROL_LIMITS;
    if (!inRange(wholeNumber(form.base), baseMinutes.min, baseMinutes.max)) errors.base = 'play.error.base';
    if (!inRange(wholeNumber(form.increment), incrementSeconds.min, incrementSeconds.max)) {
      errors.increment = 'play.error.increment';
    }
  }
  if (form.handicap) {
    if (!inRange(wholeNumber(form.percent), 1, 100)) errors.percent = 'play.error.percent';
    if (!inRange(wholeNumber(form.elo), 1, 999_999_999)) errors.elo = 'play.error.elo';
  }
  return errors;
}

/** El handicap tildado, o `null`; por correspondencia no hay, aunque haya quedado tildado antes de cambiar de modo. */
export function handicapOf(form: RhythmFields & HandicapFormFields): HandicapConfig | null {
  return form.handicap && form.mode === 'clock'
    ? { percentPerStep: Number(form.percent.trim()), eloPerStep: Number(form.elo.trim()) }
    : null;
}

function fieldErrors(form: PlayFormState): FormErrors {
  const errors = rhythmErrors(form);
  if (form.invite === 'user' && !validateUsername(form.opponent.trim()).ok) errors.opponent = 'play.error.opponent';
  return errors;
}

/** Mensaje para un error del servidor al crear la partida. */
export function createErrorKey(error: GameApiError): MessageKey {
  switch (error) {
    case 'unauthorized':
      return 'auth.error.unauthorized';
    case 'rate_limited':
      return 'play.error.rate_limited';
    case 'user_not_found':
      return 'play.error.user_not_found';
    case 'own_game':
      return 'play.error.own_game';
    case 'already_waiting':
      return 'play.error.already_waiting';
    case 'invalid_opponent':
      return 'play.error.opponent';
    default:
      return 'play.error.create';
  }
}

export type BuildResult = { ok: true; value: CreateGameRequest } | { ok: false; errors: FormErrors };

/** Arma el pedido con la misma validación del servidor; los errores se indican por campo. */
export function buildCreateRequest(form: PlayFormState): BuildResult {
  const errors = fieldErrors(form);
  const timeControl = selectedTimeControl(form);
  if (Object.keys(errors).length > 0 || !timeControl) return { ok: false, errors };
  const parsed = parseCreateGameRequest({
    timeControl,
    color: form.color,
    handicap: handicapOf(form),
    listed: form.invite === 'listed',
    ...(form.invite === 'user' ? { opponent: form.opponent.trim() } : {}),
  });
  return parsed.ok ? { ok: true, value: parsed.value } : { ok: false, errors };
}
