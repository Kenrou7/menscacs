import { describe, expect, it } from 'vitest';
import { safeReturnPath } from './index';

describe('safeReturnPath', () => {
  it('acepta rutas internas, con query y hash', () => {
    for (const path of ['/', '/play', '/challenge/abc123', '/game/x?a=1&b=2', '/tournaments#top']) {
      expect(safeReturnPath(path)).toBe(path);
    }
  });

  it('rechaza lo que no es string o está vacío', () => {
    for (const value of [undefined, null, 42, {}, ['/play'], '']) expect(safeReturnPath(value)).toBeNull();
  });

  it('rechaza rutas externas y variantes de open redirect', () => {
    const bad = [
      'https://evil.example',
      'http:evil.example',
      'javascript:alert(1)',
      '//evil.example',
      '///evil.example',
      '/\\evil.example',
      '\\\\evil.example',
      '/\\/evil.example',
      'evil.example',
      'play',
      '/%2fevil.example',
      '/%5Cevil.example',
      '/a\nb',
      '/a\tb',
      '/a\u0000b',
      '/a b',
      '/ñ',
      '/' + 'a'.repeat(200),
    ];
    for (const path of bad) expect(safeReturnPath(path), path).toBeNull();
  });

  it('acepta el largo máximo', () => {
    const path = '/' + 'a'.repeat(199);
    expect(safeReturnPath(path)).toBe(path);
  });
});
