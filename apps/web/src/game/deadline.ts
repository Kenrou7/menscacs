import type { LiveGameView } from '@menscacs/core';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Cuánto falta, a minutos: `2 d 5 h`, `5 h 12 min`, `12 min` y `< 1 min`. Se trunca (nunca se
 * muestra más tiempo del que queda) y nunca es negativo. Las unidades son iguales en español e inglés.
 */
export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms);
  const days = Math.floor(safe / DAY_MS);
  const hours = Math.floor((safe % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((safe % HOUR_MS) / MINUTE_MS);
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes} min`;
  return minutes > 0 ? `${minutes} min` : '< 1 min';
}

/** Lo que le falta a un instante límite (ms epoch del servidor) visto desde la hora local; nunca baja de 0. */
export function msUntil(deadline: number, localNow: number, offset: number): number {
  return Math.max(0, deadline - (localNow + offset));
}

/** Lo que falta para que venza el plazo de quien tiene el turno; `null` si la partida no tiene plazo por jugada. */
export function deadlineRemainingMs(view: LiveGameView, localNow: number, offset: number): number | null {
  if (view.status !== 'started' || view.deadline === null) return null;
  return msUntil(view.deadline, localNow, offset);
}
