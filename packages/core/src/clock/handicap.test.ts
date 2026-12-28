import { describe, expect, it } from 'vitest';
import {
  declaredElo,
  DEFAULT_ELO,
  DEFAULT_HANDICAP,
  handicapDiscountPercent,
  startingTimes,
  TimeControlError,
  validateElo,
  validateHandicap,
  type ClockControl,
} from './index';

const MIN = 60_000;
const five: ClockControl = { kind: 'clock', baseMinutes: 5, incrementSeconds: 3 };

describe('startingTimes con valores por defecto (base 5 min)', () => {
  const cases: [number, number, number, number][] = [
    [2000, 1900, 5, 5],
    [2000, 1800, 4, 5],
    [2000, 1200, 1, 5],
    [2400, 1200, 1, 5],
  ];

  it.each(cases)('Elo %i y %i: %i y %i min', (high, low, highMin, lowMin) => {
    const asWhite = startingTimes(five, { white: high, black: low }, DEFAULT_HANDICAP);
    expect(asWhite).toEqual({ white: highMin * MIN, black: lowMin * MIN });
    const asBlack = startingTimes(five, { white: low, black: high }, DEFAULT_HANDICAP);
    expect(asBlack).toEqual({ white: lowMin * MIN, black: highMin * MIN });
  });

  it('sin handicap o con Elo igual, tiempos iguales', () => {
    expect(startingTimes(five, { white: 2400, black: 1200 }, null)).toEqual({
      white: 5 * MIN,
      black: 5 * MIN,
    });
    expect(startingTimes(five, { white: 1500, black: 1500 }, DEFAULT_HANDICAP)).toEqual({
      white: 5 * MIN,
      black: 5 * MIN,
    });
  });

  it('rechaza un control inválido o un Elo inválido', () => {
    expect(() =>
      startingTimes({ ...five, baseMinutes: 0 }, { white: 1200, black: 1200 }, null),
    ).toThrow(TimeControlError);
    expect(() => startingTimes(five, { white: 50, black: 1200 }, DEFAULT_HANDICAP)).toThrow(
      TimeControlError,
    );
  });
});

describe('handicapDiscountPercent', () => {
  it('escalones por piso', () => {
    expect(handicapDiscountPercent(1999, 1800, DEFAULT_HANDICAP)).toBe(0);
    expect(handicapDiscountPercent(2000, 1800, DEFAULT_HANDICAP)).toBe(20);
    expect(handicapDiscountPercent(1800, 2000, DEFAULT_HANDICAP)).toBe(20);
  });

  it('el tope de 80% vale con cualquier configuración', () => {
    const extreme = { percentPerStep: 100, eloPerStep: 1 };
    expect(handicapDiscountPercent(3500, 100, extreme)).toBe(80);
    expect(handicapDiscountPercent(3500, 100, DEFAULT_HANDICAP)).toBe(80);
    for (let diff = 0; diff <= 3400; diff += 37) {
      expect(handicapDiscountPercent(100 + diff, 100, extreme)).toBeLessThanOrEqual(80);
    }
    const t = startingTimes(five, { white: 3500, black: 100 }, extreme);
    expect(t.white).toBe(1 * MIN);
  });
});

describe('Elo declarado', () => {
  it('sin cargar vale 1200', () => {
    expect(DEFAULT_ELO).toBe(1200);
    expect(declaredElo(undefined, 'blitz')).toBe(1200);
    expect(declaredElo({ rapid: 1800 }, 'blitz')).toBe(1200);
    expect(declaredElo({ rapid: 1800 }, 'rapid')).toBe(1800);
  });

  it('valida el rango', () => {
    expect(validateElo(100)).toBe(100);
    expect(validateElo(3500)).toBe(3500);
    for (const bad of [99, 3501, 1200.5, NaN]) {
      expect(() => validateElo(bad)).toThrow(TimeControlError);
    }
    expect(() => declaredElo({ blitz: 10 }, 'blitz')).toThrow(TimeControlError);
  });
});

describe('validateHandicap', () => {
  it('acepta lo válido y rechaza lo inválido', () => {
    expect(validateHandicap(DEFAULT_HANDICAP)).toBe(DEFAULT_HANDICAP);
    for (const bad of [
      { percentPerStep: 0, eloPerStep: 200 },
      { percentPerStep: 101, eloPerStep: 200 },
      { percentPerStep: 20.5, eloPerStep: 200 },
      { percentPerStep: 20, eloPerStep: 0 },
      { percentPerStep: 20, eloPerStep: NaN },
    ]) {
      expect(() => validateHandicap(bad)).toThrow(TimeControlError);
    }
  });
});
