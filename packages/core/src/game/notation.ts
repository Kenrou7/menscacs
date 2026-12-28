const FIGURINES: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
};

/** Cambia la letra de la pieza (y la de la coronación) por su figura. */
export function toFigurine(san: string): string {
  const first = san.charAt(0);
  const lead = FIGURINES[first] ?? first;
  const rest = san.slice(1).replace(/=([QRBN])/, (_, p: string) => `=${FIGURINES[p] ?? p}`);
  return lead + rest;
}
