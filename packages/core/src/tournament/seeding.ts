import { TournamentError } from './errors';
import type { PlayerId } from './types';

export interface SeedEntry {
  id: PlayerId;
  /** Elo declarado de la categoría del torneo (1200 si no cargó). */
  elo: number;
}

/**
 * Orden inicial: Elo descendente. Ante igualdad se respeta el orden de
 * entrada (el de inscripción); `Array.sort` es estable. Se fija al empezar.
 * Devuelve los ids; el índice es el "seed" (0 = cabeza de serie).
 */
export function seedPlayers(entries: readonly SeedEntry[]): PlayerId[] {
  const ids = new Set<PlayerId>();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new TournamentError('duplicate_player', entry.id);
    if (!Number.isFinite(entry.elo)) throw new TournamentError('invalid_elo', entry.id);
    ids.add(entry.id);
  }
  return [...entries].sort((a, b) => b.elo - a.elo).map((entry) => entry.id);
}
