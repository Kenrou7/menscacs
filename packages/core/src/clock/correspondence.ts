import type { Color } from '../game/types';
import { TimeControlError } from './errors';
import { validateTimeControl } from './time-control';

export const MS_PER_DAY = 86_400_000;

/** Estado serializable del plazo por jugada. */
export interface CorrespondenceState {
  daysPerMove: number;
  /** Instante límite (ms epoch) de quien tiene el turno; null si no empezó. */
  deadline: number | null;
  toMove: Color;
}

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

export function createCorrespondence(daysPerMove: number): CorrespondenceState {
  validateTimeControl({ kind: 'correspondence', daysPerMove });
  return { daysPerMove, deadline: null, toMove: 'white' };
}

export function startCorrespondence(
  state: CorrespondenceState,
  color: Color,
  now: number,
): CorrespondenceState {
  return { ...state, toMove: color, deadline: now + state.daysPerMove * MS_PER_DAY };
}

/** Se jugó una jugada: el plazo se renueva completo para el rival. */
export function moveCorrespondence(state: CorrespondenceState, now: number): CorrespondenceState {
  if (state.deadline === null) throw new TimeControlError('clock_not_running');
  return startCorrespondence(state, other(state.toMove), now);
}

/** Vencido desde el instante exacto del plazo: `now >= deadline`. */
export function isExpired(state: CorrespondenceState, now: number): boolean {
  return state.deadline !== null && now >= state.deadline;
}

export function expiredColor(state: CorrespondenceState, now: number): Color | null {
  return isExpired(state, now) ? state.toMove : null;
}
