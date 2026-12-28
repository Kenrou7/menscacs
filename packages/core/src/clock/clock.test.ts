import { describe, expect, it } from 'vitest';
import {
  createClock,
  flaggedColor,
  msUntilFlag,
  pressClock,
  remainingMs,
  startClock,
  stopClock,
  TimeControlError,
} from './index';

const T0 = 1_000_000;
const fresh = () => createClock({ whiteMs: 60_000, blackMs: 30_000, incrementMs: 2_000 });

describe('clock', () => {
  it('no corre hasta arrancar', () => {
    const c = fresh();
    expect(remainingMs(c, 'white', T0 + 10_000)).toBe(60_000);
    expect(flaggedColor(c, T0)).toBeNull();
    expect(msUntilFlag(c, T0)).toBeNull();
  });

  it('descuenta lo transcurrido solo a quien corre', () => {
    const c = startClock(fresh(), 'white', T0);
    expect(remainingMs(c, 'white', T0 + 5_000)).toBe(55_000);
    expect(remainingMs(c, 'black', T0 + 5_000)).toBe(30_000);
    expect(msUntilFlag(c, T0 + 5_000)).toBe(55_000);
  });

  it('al presionar suma incremento y pasa el turno', () => {
    const c = pressClock(startClock(fresh(), 'white', T0), T0 + 5_000);
    expect(c.running).toBe('black');
    expect(remainingMs(c, 'white', T0 + 99_000)).toBe(57_000);
    expect(remainingMs(c, 'black', T0 + 8_000)).toBe(27_000);
  });

  it('detecta la caída de bandera y nunca devuelve negativo', () => {
    const c = startClock(fresh(), 'black', T0);
    expect(flaggedColor(c, T0 + 29_999)).toBeNull();
    expect(flaggedColor(c, T0 + 30_000)).toBe('black');
    expect(remainingMs(c, 'black', T0 + 90_000)).toBe(0);
    expect(msUntilFlag(c, T0 + 90_000)).toBe(0);
  });

  it('presionar con el tiempo agotado no suma incremento', () => {
    const c = pressClock(startClock(fresh(), 'black', T0), T0 + 40_000);
    expect(c.remainingMs.black).toBe(0);
  });

  it('presionar sin reloj corriendo lanza', () => {
    expect(() => pressClock(fresh(), T0)).toThrow(TimeControlError);
  });

  it('no se puede arrancar dos veces', () => {
    expect(() => startClock(startClock(fresh(), 'white', T0), 'black', T0)).toThrow(
      TimeControlError,
    );
  });

  it('stopClock congela', () => {
    const c = stopClock(startClock(fresh(), 'white', T0), T0 + 4_000);
    expect(c.running).toBeNull();
    expect(remainingMs(c, 'white', T0 + 50_000)).toBe(56_000);
    expect(stopClock(c, T0 + 60_000)).toEqual(c);
  });

  it('un reloj que retrocede no devuelve tiempo', () => {
    const c = startClock(fresh(), 'white', T0);
    expect(remainingMs(c, 'white', T0 - 5_000)).toBe(60_000);
  });

  it('es serializable', () => {
    const c = pressClock(startClock(fresh(), 'white', T0), T0 + 1_000);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });

  it('rechaza tiempos inválidos', () => {
    expect(() => createClock({ whiteMs: NaN, blackMs: 1, incrementMs: 0 })).toThrow(
      TimeControlError,
    );
    expect(() => createClock({ whiteMs: 1, blackMs: 1, incrementMs: -1 })).toThrow(
      TimeControlError,
    );
  });
});
