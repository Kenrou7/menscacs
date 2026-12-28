import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

describe('contrastRatio', () => {
  it('negro sobre blanco es 21', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
  it('un color contra sí mismo es 1', () => {
    expect(contrastRatio('#1d4ed8', '#1d4ed8')).toBeCloseTo(1, 5);
  });
  it('es simétrica', () => {
    expect(contrastRatio('#123456', '#fedcba')).toBeCloseTo(contrastRatio('#fedcba', '#123456'), 10);
  });
});

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

/** Tokens de color `--nombre: #hex` del bloque cuyo selector contiene `selector`. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`Falta el bloque ${selector}`);
  const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

describe.each([
  ['claro', 'html[data-theme="light"]'],
  ['oscuro', 'html[data-theme="dark"]'],
])('contraste AA del tema %s', (_name, selector) => {
  const c = tokens(selector);
  const ratio = (a: string, b: string): number => {
    if (!c[a] || !c[b]) throw new Error(`Falta el token ${a} o ${b}`);
    return contrastRatio(c[a], c[b]);
  };

  it.each([
    ['fg', 'bg'],
    ['fg', 'surface'],
    ['muted', 'bg'],
    ['muted', 'surface'],
    ['accent', 'bg'],
    ['accent', 'surface'],
    ['accent-fg', 'accent'],
    ['sq-light-fg', 'sq-light'],
    ['sq-dark-fg', 'sq-dark'],
  ])('texto %s sobre %s llega a 4.5', (a, b) => {
    expect(ratio(a, b)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['focus', 'bg'],
    ['focus', 'surface'],
    ['border-strong', 'bg'],
    ['piece-white', 'sq-dark'],
    ['piece-black', 'sq-dark'],
    ['piece-black', 'sq-light'],
    ['piece-white-line', 'sq-light'],
    ['piece-white-line', 'sq-dark'],
    ['board-hint', 'sq-light'],
    ['board-hint', 'sq-dark'],
    ['board-check', 'board-check-gap'],
  ])('elemento %s sobre %s llega a 3', (a, b) => {
    expect(ratio(a, b)).toBeGreaterThanOrEqual(3);
  });
});
