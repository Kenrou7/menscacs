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

/** Ritmos habituales con reloj que se ofrecen a un toque al crear una partida. */
export const CLOCK_PRESETS: readonly { baseMinutes: number; incrementSeconds: number }[] = [
  { baseMinutes: 1, incrementSeconds: 0 },
  { baseMinutes: 2, incrementSeconds: 1 },
  { baseMinutes: 3, incrementSeconds: 0 },
  { baseMinutes: 3, incrementSeconds: 2 },
  { baseMinutes: 5, incrementSeconds: 0 },
  { baseMinutes: 5, incrementSeconds: 3 },
  { baseMinutes: 10, incrementSeconds: 0 },
  { baseMinutes: 10, incrementSeconds: 5 },
  { baseMinutes: 15, incrementSeconds: 10 },
  { baseMinutes: 30, incrementSeconds: 0 },
  { baseMinutes: 30, incrementSeconds: 20 },
];

export function categoryOf(tc: TimeControl): TimeCategory {
  validateTimeControl(tc);
  if (tc.kind === 'correspondence') return 'correspondence';
  return categorizeClock(tc.baseMinutes * 60, tc.incrementSeconds);
}
