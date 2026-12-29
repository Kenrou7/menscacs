import {
  CLOCK_PRESETS,
  DEFAULT_HANDICAP,
  TIME_CONTROL_LIMITS,
  parseCreateGameRequest,
  type ClockControl,
  type CreateGameRequest,
} from '@menscacs/core';
import type { MessageKey } from '../i18n';

export type ColorChoice = CreateGameRequest['color'];
export type FormField = 'base' | 'increment' | 'percent' | 'elo';
export type FormErrors = Partial<Record<FormField, MessageKey>>;

export interface PlayFormState {
  /** Posición en CLOCK_PRESETS; `null` es el ritmo personalizado. */
  preset: number | null;
  /** Campos del ritmo personalizado (texto, tal como se escribe). */
  base: string;
  increment: string;
  color: ColorChoice;
  handicap: boolean;
  percent: string;
  elo: string;
}

const DEFAULT_PRESET = CLOCK_PRESETS.findIndex((p) => p.baseMinutes === 5 && p.incrementSeconds === 0);

export const INITIAL_FORM: PlayFormState = {
  preset: DEFAULT_PRESET,
  base: '5',
  increment: '0',
  color: 'random',
  handicap: false,
  percent: String(DEFAULT_HANDICAP.percentPerStep),
  elo: String(DEFAULT_HANDICAP.eloPerStep),
};

/** `5+3`: minutos base y segundos de incremento. */
export const clockLabel = (tc: { baseMinutes: number; incrementSeconds: number }): string =>
  `${tc.baseMinutes}+${tc.incrementSeconds}`;

/** Al elegir un ritmo habitual, los campos personalizados parten de él. */
export function selectPreset(form: PlayFormState, index: number): PlayFormState {
  const preset = CLOCK_PRESETS[index];
  if (!preset) return form;
  return { ...form, preset: index, base: String(preset.baseMinutes), increment: String(preset.incrementSeconds) };
}

export const selectCustom = (form: PlayFormState): PlayFormState => ({ ...form, preset: null });

/** Solo enteros escritos con dígitos: "5", no "5.5", "1e1" ni " 5". */
function wholeNumber(text: string): number | null {
  return /^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : null;
}

function inRange(value: number | null, min: number, max: number): value is number {
  return value !== null && value >= min && value <= max;
}

/** El ritmo elegido, o `null` si el personalizado todavía no es válido. */
export function selectedTimeControl(form: PlayFormState): ClockControl | null {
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

function fieldErrors(form: PlayFormState): FormErrors {
  const errors: FormErrors = {};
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

export type BuildResult = { ok: true; value: CreateGameRequest } | { ok: false; errors: FormErrors };

/** Arma el pedido con la misma validación del servidor; los errores se indican por campo. */
export function buildCreateRequest(form: PlayFormState): BuildResult {
  const errors = fieldErrors(form);
  const timeControl = selectedTimeControl(form);
  if (Object.keys(errors).length > 0 || !timeControl) return { ok: false, errors };
  const handicap = form.handicap
    ? { percentPerStep: Number(form.percent.trim()), eloPerStep: Number(form.elo.trim()) }
    : null;
  const parsed = parseCreateGameRequest({ timeControl, color: form.color, handicap });
  return parsed.ok ? { ok: true, value: parsed.value } : { ok: false, errors };
}
