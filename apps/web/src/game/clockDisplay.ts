import type { Color, LiveGameView } from '@menscacs/core';

/** Por debajo de esto el reloj muestra décimas. */
export const LOW_TIME_MS = 10_000;

/** `m:ss`; con menos de 10 s, `s.d`. Se trunca (nunca se muestra más tiempo del que queda) y nunca es negativo. */
export function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < LOW_TIME_MS) return (Math.floor(safe / 100) / 10).toFixed(1);
  const seconds = Math.floor(safe / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const isLowTime = (ms: number): boolean => ms < LOW_TIME_MS;

/**
 * Diferencia entre la hora del servidor y la local, medida al recibir cada estado.
 * Con ella se estima la hora del servidor sin depender de que los relojes de los dos lados coincidan.
 */
export function clockOffset(serverNow: number, localNow: number): number {
  return serverNow - localNow;
}

const baseMs = (view: LiveGameView): number => view.timeControl.baseMinutes * 60_000;

/** Lo que le queda a un color; solo descuenta al reloj que corre y nunca baja de 0. */
export function remainingMs(view: LiveGameView, color: Color, localNow: number, offset: number): number {
  if (!view.clock) return view.startingMs?.[color] ?? baseMs(view);
  const stored = color === 'white' ? view.clock.whiteMs : view.clock.blackMs;
  const elapsed = view.clock.running === color ? localNow + offset - view.serverNow : 0;
  return Math.max(0, stored - Math.max(0, elapsed));
}

/** Lo que falta para que venza el plazo de la primera jugada; `null` si no corresponde. */
export function firstMoveRemainingMs(view: LiveGameView, localNow: number, offset: number): number | null {
  if (view.status !== 'started' || view.firstMoveDeadline === null) return null;
  return Math.max(0, view.firstMoveDeadline - (localNow + offset));
}
