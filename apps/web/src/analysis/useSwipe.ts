import type { PointerEvent } from 'react';
import { useRef } from 'react';
import { applyIntent, type Viewing } from '../game/replay';
import { swipeIntent } from './swipe';

/**
 * Gesto horizontal con el dedo o el lápiz sobre el tablero: izquierda avanza, derecha retrocede.
 * El mouse queda afuera: ahí se usan los botones y el teclado. Devuelve los eventos para el contenedor.
 */
export function useSwipe(viewing: Viewing, total: number, onViewing: (viewing: Viewing) => void) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);

  return {
    onPointerDown(event: PointerEvent): void {
      if (event.pointerType === 'mouse') return;
      start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerUp(event: PointerEvent): void {
      const from = start.current;
      start.current = null;
      if (!from || from.id !== event.pointerId) return;
      const intent = swipeIntent(event.clientX - from.x, event.clientY - from.y);
      if (intent) onViewing(applyIntent(intent, viewing, total));
    },
    onPointerCancel(): void {
      start.current = null;
    },
  };
}
