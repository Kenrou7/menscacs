import { useRef, useState, type PointerEvent, type RefObject } from 'react';
import { pointToSquare, type Orientation } from './geometry';

/** Píxeles que hay que mover el puntero para que un toque pase a ser arrastre. */
const DRAG_THRESHOLD = 5;

export interface DragState {
  square: string;
  dx: number;
  dy: number;
}

interface Press {
  pointerId: number;
  square: string;
  x: number;
  y: number;
}

interface Options {
  boardRef: RefObject<HTMLElement | null>;
  orientation: Orientation;
  enabled: boolean;
  canDrag: (square: string) => boolean;
  onTap: (square: string) => void;
  onDragStart: (square: string) => void;
  onDrop: (square: string | null) => void;
}

/**
 * Toque y arrastre con Pointer Events (nada de drag & drop de HTML5). El tablero
 * lleva `touch-action: none` para que la página no se desplace mientras se arrastra.
 */
export function usePointerDrag(options: Options) {
  const { boardRef, orientation, enabled, canDrag, onTap, onDragStart, onDrop } = options;
  const press = useRef<Press | null>(null);
  const dragging = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  function squareAt(e: PointerEvent): string | null {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return pointToSquare(e.clientX - rect.left, e.clientY - rect.top, rect.width, orientation);
  }

  function reset(): void {
    press.current = null;
    dragging.current = false;
    setDrag(null);
  }

  function onPointerDown(e: PointerEvent<HTMLElement>): void {
    if (!enabled || press.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const square = squareAt(e);
    if (!square) return;
    press.current = { pointerId: e.pointerId, square, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLElement>): void {
    const start = press.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!dragging.current) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD || !canDrag(start.square)) return;
      dragging.current = true;
      onDragStart(start.square);
    }
    setDrag({ square: start.square, dx, dy });
  }

  function onPointerUp(e: PointerEvent<HTMLElement>): void {
    const start = press.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const square = squareAt(e);
    if (dragging.current) onDrop(square);
    else if (square) onTap(square);
    reset();
  }

  function onPointerCancel(e: PointerEvent<HTMLElement>): void {
    if (press.current?.pointerId === e.pointerId) reset();
  }

  return { drag, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}
