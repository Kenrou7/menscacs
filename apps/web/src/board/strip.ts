import { DEFAULT_ELO, type Color } from '@menscacs/core';
import type { Orientation } from './geometry';

export interface StripPlayer {
  username: string;
  /** Elo declarado de la categoría de la partida; sin cargar vale `DEFAULT_ELO`. */
  elo?: number;
  imageUrl?: string;
}

/** Colores de las dos franjas: el rival arriba y quien mira abajo; al girar el tablero se intercambian. */
export function stripColors(orientation: Orientation): { top: Color; bottom: Color } {
  return orientation === 'white' ? { top: 'black', bottom: 'white' } : { top: 'white', bottom: 'black' };
}

/** Qué mostrar en la franja: sin jugador no hay nombre (se usa el color) ni Elo. */
export function stripLabel(player: StripPlayer | undefined): { name: string | null; elo: number | null } {
  if (!player) return { name: null, elo: null };
  return { name: player.username, elo: player.elo ?? DEFAULT_ELO };
}
