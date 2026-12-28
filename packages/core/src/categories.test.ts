import { describe, expect, it } from 'vitest';
import { categorizeClock } from './index';

describe('categorizeClock', () => {
  it('separa bala de blitz en 3 min', () => {
    expect(categorizeClock(179, 0)).toBe('bullet');
    expect(categorizeClock(180, 0)).toBe('blitz');
  });
  it('separa blitz de rápida en 8 min', () => {
    expect(categorizeClock(479, 0)).toBe('blitz');
    expect(categorizeClock(480, 0)).toBe('rapid');
  });
  it('separa rápida de clásica en 25 min', () => {
    expect(categorizeClock(1499, 0)).toBe('rapid');
    expect(categorizeClock(1500, 0)).toBe('classical');
  });
  it('suma 40 veces el incremento', () => {
    expect(categorizeClock(60, 2)).toBe('bullet'); // 140 s
    expect(categorizeClock(60, 3)).toBe('blitz'); // 180 s
    expect(categorizeClock(600, 10)).toBe('rapid'); // 1000 s
    expect(categorizeClock(900, 15)).toBe('classical'); // 1500 s
  });
});
