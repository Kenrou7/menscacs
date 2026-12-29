import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Piece, PieceType } from './geometry';
import { pieceSrc } from './PieceIcon';

const TYPES: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];
const PIECES: Piece[] = (['white', 'black'] as const).flatMap((color) => TYPES.map((type) => ({ color, type })));

const publicFile = (path: string): string => readFileSync(new URL(`../../public${path}`, import.meta.url), 'utf8');

/** Token `--nombre: #hex` del tema claro (las piezas no cambian con el tema). */
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`).exec(css);
  if (!m?.[1]) throw new Error(`Falta el token ${name}`);
  return m[1];
};
const hex6 = (color: string): string => (color.length === 4 ? `#${[...color.slice(1)].map((c) => c + c).join('')}` : color);

describe('piezas Cburnett servidas por la app', () => {
  it('cada pieza apunta a su archivo de public/pieces', () => {
    expect(pieceSrc({ color: 'white', type: 'k' })).toBe('/pieces/wK.svg');
    expect(pieceSrc({ color: 'black', type: 'n' })).toBe('/pieces/bN.svg');
  });

  it.each(PIECES.map((p) => [pieceSrc(p), p] as const))('%s es un SVG 45×45 con su aviso de licencia', (src) => {
    const svg = publicFile(src);
    expect(svg).toContain('viewBox="0 0 45 45"');
    expect(svg).toContain('Cburnett');
    expect(svg).toContain('BSD');
  });

  it('el aviso de licencia está junto a las piezas', () => {
    const license = publicFile('/pieces/LICENSE.md');
    expect(license).toContain('3-clause BSD');
    expect(license).toContain('Cburnett');
  });

  it('las blancas son blancas con contorno negro y las negras, negras: coinciden con los tokens del test de contraste', () => {
    const colors = (src: string, attr: 'fill' | 'stroke'): Set<string> =>
      new Set(
        [...publicFile(src).matchAll(new RegExp(`${attr}(?:="|:)(#[0-9a-fA-F]{3,6})`, 'g'))].map((m) =>
          hex6((m[1] ?? '').toLowerCase()),
        ),
      );
    expect(colors('/pieces/wP.svg', 'fill')).toEqual(new Set([token('piece-white')]));
    expect(colors('/pieces/wP.svg', 'stroke')).toEqual(new Set([token('piece-white-line')]));
    expect(colors('/pieces/bP.svg', 'fill')).toEqual(new Set([token('piece-black')]));
    expect(colors('/pieces/bB.svg', 'stroke')).toContain(token('piece-black-line'));
  });
});
