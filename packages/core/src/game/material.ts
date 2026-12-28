import { Chess } from 'chess.js';
import type { Color } from './types';

/**
 * (supuesto) Un color no tiene material para dar mate si solo conserva el rey,
 * o el rey con exactamente un caballo o un alfil. Todo lo demás cuenta como material.
 */
export function hasMatingMaterial(fen: string, color: Color): boolean {
  const code = color === 'white' ? 'w' : 'b';
  const pieces = new Chess(fen)
    .board()
    .flat()
    .filter((p) => p !== null && p.color === code && p.type !== 'k');
  if (pieces.length === 0) return false;
  if (pieces.length === 1) {
    const type = pieces[0]?.type;
    return !(type === 'n' || type === 'b');
  }
  return true;
}
