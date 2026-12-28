import { TIME_CATEGORIES, type TimeCategory } from '../categories';
import { DEFAULT_ELO, ELO_LIMITS, type DeclaredElo } from '../clock/handicap';

export type EloResult = { ok: true; value: DeclaredElo } | { ok: false; error: 'invalid_elo' };

export function isTimeCategory(key: string): key is TimeCategory {
  return (TIME_CATEGORIES as readonly string[]).includes(key);
}

export function isValidDeclaredElo(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= ELO_LIMITS.min && value <= ELO_LIMITS.max;
}

/** Acepta un objeto parcial categoría → entero en rango; rechaza todo lo demás. */
export function validateDeclaredElo(raw: unknown): EloResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'invalid_elo' };
  const value: DeclaredElo = {};
  for (const [key, elo] of Object.entries(raw)) {
    if (!isTimeCategory(key) || !isValidDeclaredElo(elo)) return { ok: false, error: 'invalid_elo' };
    value[key] = elo;
  }
  return { ok: true, value };
}

/** Completa con el Elo por defecto las categorías sin cargar. */
export function resolveDeclaredElo(partial: DeclaredElo = {}): Record<TimeCategory, number> {
  const resolved = {} as Record<TimeCategory, number>;
  for (const category of TIME_CATEGORIES) resolved[category] = partial[category] ?? DEFAULT_ELO;
  return resolved;
}
