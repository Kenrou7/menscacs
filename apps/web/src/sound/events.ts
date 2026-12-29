import type { LiveGameView } from '@menscacs/core';

export type SoundKind = 'move' | 'capture' | 'check' | 'lowTime' | 'end';

const isOver = (view: LiveGameView): boolean => view.status === 'finished' || view.status === 'aborted';

/** Sonido de una jugada según su SAN: jaque (o mate) antes que captura, y captura antes que jugada común. */
function moveSound(san: string): SoundKind {
  if (san.endsWith('+') || san.endsWith('#')) return 'check';
  return san.includes('x') ? 'capture' : 'move';
}

/**
 * Qué suena al pasar de un estado de la partida al siguiente, o `null` si nada.
 * Sin estado anterior (primera carga o reconexión) no suena: no son hechos nuevos.
 * Si en el mismo cambio hay jugada y final, gana el final.
 */
export function soundForUpdate(prev: LiveGameView | null, next: LiveGameView): SoundKind | null {
  if (prev === null) return null;
  if (!isOver(prev) && isOver(next)) return 'end';
  const last = next.moves.at(-1);
  if (last && next.moves.length > prev.moves.length) return moveSound(last.san);
  return null;
}

const LOW_TIME_MAX_MS = 20_000;
const LOW_TIME_MIN_MS = 5_000;

/**
 * Umbral de poco tiempo *(supuesto)*: el 10% de la base, entre 5 y 20 s
 * (así en 1+0 avisa a los 6 s y en una partida larga, a los 20 s).
 */
export function lowTimeThresholdMs(baseMs: number): number {
  return Math.max(LOW_TIME_MIN_MS, Math.min(LOW_TIME_MAX_MS, baseMs * 0.1));
}

/** El reloj cruzó el umbral hacia abajo; sin lectura anterior no hay cruce. */
export function crossedLowTime(prevMs: number | null, nextMs: number, thresholdMs: number): boolean {
  return prevMs !== null && prevMs > thresholdMs && nextMs <= thresholdMs;
}
