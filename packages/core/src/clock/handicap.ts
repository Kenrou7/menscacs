import type { TimeCategory } from '../categories';
import { TimeControlError } from './errors';
import { validateTimeControl, type ClockControl } from './time-control';

export const DEFAULT_ELO = 1200;
export const ELO_LIMITS = { min: 100, max: 3500 } as const;
/** Tope del descuento: vale siempre, con cualquier configuración. */
export const MAX_HANDICAP_DISCOUNT_PERCENT = 80;

export interface HandicapConfig {
  percentPerStep: number;
  eloPerStep: number;
}

export const DEFAULT_HANDICAP: HandicapConfig = { percentPerStep: 20, eloPerStep: 200 };

/** Elo declarado por categoría; lo que falta vale DEFAULT_ELO. */
export type DeclaredElo = Partial<Record<TimeCategory, number>>;

export function validateElo(elo: number): number {
  if (!Number.isInteger(elo) || elo < ELO_LIMITS.min || elo > ELO_LIMITS.max) {
    throw new TimeControlError('invalid_elo', `Elo inválido: ${elo}`);
  }
  return elo;
}

export function declaredElo(ratings: DeclaredElo | undefined, category: TimeCategory): number {
  const value = ratings?.[category];
  return value === undefined ? DEFAULT_ELO : validateElo(value);
}

export function validateHandicap(config: HandicapConfig): HandicapConfig {
  const { percentPerStep, eloPerStep } = config;
  if (!Number.isInteger(percentPerStep) || percentPerStep < 1 || percentPerStep > 100) {
    throw new TimeControlError(
      'invalid_handicap',
      `Porcentaje por escalón inválido: ${percentPerStep}`,
    );
  }
  if (!Number.isInteger(eloPerStep) || eloPerStep < 1) {
    throw new TimeControlError('invalid_handicap', `Puntos por escalón inválidos: ${eloPerStep}`);
  }
  return config;
}

/** Descuento (entero, 0 a 80) que recibe el de más Elo. */
export function handicapDiscountPercent(
  eloA: number,
  eloB: number,
  config: HandicapConfig,
): number {
  validateElo(eloA);
  validateElo(eloB);
  validateHandicap(config);
  const steps = Math.floor(Math.abs(eloA - eloB) / config.eloPerStep);
  return Math.min(MAX_HANDICAP_DISCOUNT_PERCENT, steps * config.percentPerStep);
}

/** Tiempos iniciales en ms. Con `handicap` null los dos juegan con la base completa. */
export function startingTimes(
  tc: ClockControl,
  elo: { white: number; black: number },
  handicap: HandicapConfig | null,
): { white: number; black: number } {
  validateTimeControl(tc);
  const baseMs = tc.baseMinutes * 60_000;
  const times = { white: baseMs, black: baseMs };
  if (handicap === null) return times;
  const discount = handicapDiscountPercent(elo.white, elo.black, handicap);
  const reduced = Math.round((baseMs * (100 - discount)) / 100);
  if (elo.white > elo.black) times.white = reduced;
  else if (elo.black > elo.white) times.black = reduced;
  return times;
}
