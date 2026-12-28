export const TIME_CATEGORIES = ['bullet', 'blitz', 'rapid', 'classical', 'correspondence'] as const;

export type TimeCategory = (typeof TIME_CATEGORIES)[number];

/** Categoría de una partida con reloj. Duración estimada = base + 40 × incremento (en segundos). */
export function categorizeClock(
  baseSeconds: number,
  incrementSeconds: number,
): Exclude<TimeCategory, 'correspondence'> {
  const estimated = baseSeconds + 40 * incrementSeconds;
  if (estimated < 3 * 60) return 'bullet';
  if (estimated < 8 * 60) return 'blitz';
  if (estimated < 25 * 60) return 'rapid';
  return 'classical';
}
