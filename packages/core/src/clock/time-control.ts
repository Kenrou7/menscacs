import { categorizeClock, type TimeCategory } from '../categories';
import { TimeControlError } from './errors';

export type ClockControl = { kind: 'clock'; baseMinutes: number; incrementSeconds: number };
export type CorrespondenceControl = { kind: 'correspondence'; daysPerMove: number };
export type TimeControl = ClockControl | CorrespondenceControl;

export const TIME_CONTROL_LIMITS = {
  baseMinutes: { min: 1, max: 180 },
  incrementSeconds: { min: 0, max: 30 },
  daysPerMove: { min: 1, max: 14 },
} as const;

function inRange(value: number, limits: { min: number; max: number }): boolean {
  return Number.isInteger(value) && value >= limits.min && value <= limits.max;
}

/** Devuelve el mismo control si es válido; si no, lanza TimeControlError. */
export function validateTimeControl<T extends TimeControl>(tc: T): T {
  if (tc.kind === 'correspondence') {
    if (!inRange(tc.daysPerMove, TIME_CONTROL_LIMITS.daysPerMove)) {
      throw new TimeControlError('invalid_days', `Días por jugada inválidos: ${tc.daysPerMove}`);
    }
    return tc;
  }
  if (!inRange(tc.baseMinutes, TIME_CONTROL_LIMITS.baseMinutes)) {
    throw new TimeControlError('invalid_base', `Tiempo base inválido: ${tc.baseMinutes}`);
  }
  if (!inRange(tc.incrementSeconds, TIME_CONTROL_LIMITS.incrementSeconds)) {
    throw new TimeControlError('invalid_increment', `Incremento inválido: ${tc.incrementSeconds}`);
  }
  return tc;
}

export function categoryOf(tc: TimeControl): TimeCategory {
  validateTimeControl(tc);
  if (tc.kind === 'correspondence') return 'correspondence';
  return categorizeClock(tc.baseMinutes * 60, tc.incrementSeconds);
}
