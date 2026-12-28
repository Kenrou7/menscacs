import { describe, expect, it } from 'vitest';
import {
  createCorrespondence,
  expiredColor,
  isExpired,
  moveCorrespondence,
  MS_PER_DAY,
  startCorrespondence,
  TimeControlError,
} from './index';

const T0 = 5_000_000;

describe('correspondence', () => {
  it('valida los días', () => {
    expect(() => createCorrespondence(0)).toThrow(TimeControlError);
    expect(() => createCorrespondence(15)).toThrow(TimeControlError);
    expect(() => createCorrespondence(1.5)).toThrow(TimeControlError);
    expect(createCorrespondence(14).daysPerMove).toBe(14);
  });

  it('no vence antes de empezar', () => {
    expect(isExpired(createCorrespondence(3), T0 * 1000)).toBe(false);
  });

  it('vence exactamente en el plazo (now >= deadline)', () => {
    const s = startCorrespondence(createCorrespondence(2), 'white', T0);
    expect(s.deadline).toBe(T0 + 2 * MS_PER_DAY);
    expect(isExpired(s, T0 + 2 * MS_PER_DAY - 1)).toBe(false);
    expect(isExpired(s, T0 + 2 * MS_PER_DAY)).toBe(true);
    expect(expiredColor(s, T0 + 2 * MS_PER_DAY)).toBe('white');
    expect(expiredColor(s, T0)).toBeNull();
  });

  it('cada jugada renueva el plazo y pasa el turno', () => {
    const s0 = startCorrespondence(createCorrespondence(1), 'white', T0);
    const s1 = moveCorrespondence(s0, T0 + 1_000);
    expect(s1.toMove).toBe('black');
    expect(s1.deadline).toBe(T0 + 1_000 + MS_PER_DAY);
  });

  it('mover sin haber empezado lanza', () => {
    expect(() => moveCorrespondence(createCorrespondence(1), T0)).toThrow(TimeControlError);
  });

  it('es serializable', () => {
    const s = startCorrespondence(createCorrespondence(1), 'black', T0);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
