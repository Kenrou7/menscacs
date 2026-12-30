import { FILES, type Orientation } from './geometry';

export type KeyIntent = 'activate' | 'cancel';

// Pasos en pantalla: [derecha, abajo].
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export interface FocusOptions {
  /** La página usa ←/→/Inicio/Fin para recorrer jugadas: el tablero los deja pasar y mueve el foco en horizontal con Mayús+←/→. */
  historyKeys?: boolean;
  shift?: boolean;
}

/** ¿La tecla es una que la página se reserva para el historial? */
function reservedForHistory(key: string, shift: boolean): boolean {
  if (key === 'Home' || key === 'End') return true;
  return (key === 'ArrowLeft' || key === 'ArrowRight') && !shift;
}

/** Flechas en pantalla (↑ siempre sube), Inicio/Fin al borde de la fila. `null` si la tecla no navega. */
export function moveFocus(square: string, key: string, orientation: Orientation, options: FocusOptions = {}): string | null {
  if (options.historyKeys && reservedForHistory(key, options.shift ?? false)) return null;
  const flip = orientation === 'white' ? 1 : -1;
  let file = FILES.indexOf(square[0] as (typeof FILES)[number]);
  let rank = Number(square[1]) - 1;

  const step = ARROWS[key];
  if (step) {
    file += step[0] * flip;
    rank -= step[1] * flip;
  } else if (key === 'Home') {
    file = orientation === 'white' ? 0 : 7;
  } else if (key === 'End') {
    file = orientation === 'white' ? 7 : 0;
  } else {
    return null;
  }
  file = Math.min(7, Math.max(0, file));
  rank = Math.min(7, Math.max(0, rank));
  return `${FILES[file]}${rank + 1}`;
}

export function keyIntent(key: string): KeyIntent | null {
  if (key === 'Enter' || key === ' ') return 'activate';
  if (key === 'Escape') return 'cancel';
  return null;
}
