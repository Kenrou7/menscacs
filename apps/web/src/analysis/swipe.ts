import type { ReplayIntent } from '../game/replay';

/** Recorrido mínimo, en píxeles, para que un gesto cuente. */
export const SWIPE_MIN_PX = 40;

/**
 * Qué hace un deslizamiento: a la izquierda avanza, a la derecha retrocede. Tiene que ser claramente
 * horizontal (el doble que vertical) para no confundirlo con un desplazamiento de la página.
 */
export function swipeIntent(dx: number, dy: number): Extract<ReplayIntent, 'prev' | 'next'> | null {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= 2 * Math.abs(dy)) return null;
  return dx < 0 ? 'next' : 'prev';
}
