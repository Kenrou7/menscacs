import type { Color } from '../game/types';
import { TimeControlError } from './errors';

/** Estado serializable (JSON) del reloj. `now` siempre se inyecta, en ms epoch. */
export interface ClockState {
  remainingMs: Record<Color, number>;
  incrementMs: number;
  running: Color | null;
  /** Instante en que arrancó el tramo actual de `running`. */
  since: number | null;
}

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

function assertMs(value: number, what: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new TimeControlError('invalid_time', `${what} inválido: ${value}`);
  }
}

export function createClock(params: {
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
}): ClockState {
  assertMs(params.whiteMs, 'Tiempo de blancas');
  assertMs(params.blackMs, 'Tiempo de negras');
  assertMs(params.incrementMs, 'Incremento');
  return {
    remainingMs: { white: params.whiteMs, black: params.blackMs },
    incrementMs: params.incrementMs,
    running: null,
    since: null,
  };
}

function elapsed(state: ClockState, now: number): number {
  if (state.since === null) return 0;
  // Un reloj que va para atrás no devuelve tiempo.
  return Math.max(0, now - state.since);
}

export function startClock(state: ClockState, color: Color, now: number): ClockState {
  if (state.running !== null) {
    throw new TimeControlError('clock_already_running');
  }
  return { ...state, running: color, since: now };
}

export function remainingMs(state: ClockState, color: Color, now: number): number {
  const base = state.remainingMs[color];
  if (state.running !== color) return base;
  return Math.max(0, base - elapsed(state, now));
}

/**
 * Cierra la jugada de quien tiene el reloj: descuenta lo gastado, suma el
 * incremento y pasa el turno. Si ya se había quedado sin tiempo no suma
 * incremento y queda en 0: quien llama debe consultar `flaggedColor` antes
 * de presionar para decidir el resultado.
 */
export function pressClock(state: ClockState, now: number): ClockState {
  const mover = state.running;
  if (mover === null) throw new TimeControlError('clock_not_running');
  const left = remainingMs(state, mover, now);
  const next = left > 0 ? left + state.incrementMs : 0;
  return {
    ...state,
    remainingMs: { ...state.remainingMs, [mover]: next },
    running: other(mover),
    since: now,
  };
}

/** Congela el reloj (fin de la partida). */
export function stopClock(state: ClockState, now: number): ClockState {
  const mover = state.running;
  if (mover === null) return state;
  return {
    ...state,
    remainingMs: { ...state.remainingMs, [mover]: remainingMs(state, mover, now) },
    running: null,
    since: null,
  };
}

export function flaggedColor(state: ClockState, now: number): Color | null {
  if (state.running === null) return null;
  return remainingMs(state, state.running, now) <= 0 ? state.running : null;
}

/** Ms hasta la caída de bandera de quien corre (para la alarma); null si está detenido. */
export function msUntilFlag(state: ClockState, now: number): number | null {
  if (state.running === null) return null;
  return remainingMs(state, state.running, now);
}
