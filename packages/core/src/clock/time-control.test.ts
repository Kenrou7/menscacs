import { describe, expect, it } from 'vitest';
import { CLOCK_PRESETS, categoryOf, TimeControlError, validateTimeControl, type TimeControl } from './index';

const clock = (baseMinutes: number, incrementSeconds = 0): TimeControl => ({
  kind: 'clock',
  baseMinutes,
  incrementSeconds,
});
const corr = (daysPerMove: number): TimeControl => ({ kind: 'correspondence', daysPerMove });

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof TimeControlError ? e.code : 'other';
  }
  return undefined;
}

describe('validateTimeControl', () => {
  it('acepta los bordes', () => {
    for (const tc of [clock(1, 0), clock(180, 30), corr(1), corr(14)]) {
      expect(validateTimeControl(tc)).toBe(tc);
    }
  });

  it('rechaza base fuera de rango, decimal o NaN', () => {
    for (const base of [0, 181, 2.5, NaN, Infinity, -1]) {
      expect(codeOf(() => validateTimeControl(clock(base)))).toBe('invalid_base');
    }
  });

  it('rechaza incremento fuera de rango, decimal o NaN', () => {
    for (const inc of [-1, 31, 0.5, NaN]) {
      expect(codeOf(() => validateTimeControl(clock(5, inc)))).toBe('invalid_increment');
    }
  });

  it('rechaza días fuera de rango, decimales o NaN', () => {
    for (const days of [0, 15, 1.5, NaN]) {
      expect(codeOf(() => validateTimeControl(corr(days)))).toBe('invalid_days');
    }
  });
});

describe('categoryOf', () => {
  it('categoriza partidas con reloj', () => {
    expect(categoryOf(clock(1))).toBe('bullet');
    expect(categoryOf(clock(3))).toBe('blitz');
    expect(categoryOf(clock(10))).toBe('rapid');
    expect(categoryOf(clock(15, 15))).toBe('classical');
    expect(categoryOf(clock(2, 2))).toBe('blitz');
  });

  it('correspondencia', () => {
    expect(categoryOf(corr(3))).toBe('correspondence');
  });

  it('valida antes de categorizar', () => {
    expect(codeOf(() => categoryOf(clock(0)))).toBe('invalid_base');
  });
});

describe('CLOCK_PRESETS', () => {
  it('todos son ritmos válidos y no se repiten', () => {
    for (const preset of CLOCK_PRESETS) validateTimeControl({ kind: 'clock', ...preset });
    const keys = CLOCK_PRESETS.map((p) => `${p.baseMinutes}+${p.incrementSeconds}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
