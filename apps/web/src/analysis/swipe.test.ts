import { describe, expect, it } from 'vitest';
import { swipeIntent } from './swipe';

describe('swipeIntent', () => {
  it('a la izquierda avanza y a la derecha retrocede', () => {
    expect(swipeIntent(-60, 0)).toBe('next');
    expect(swipeIntent(60, 5)).toBe('prev');
  });

  it('con menos de 40 px no hace nada', () => {
    expect(swipeIntent(39, 0)).toBeNull();
    expect(swipeIntent(-10, 0)).toBeNull();
    expect(swipeIntent(-40, 0)).toBe('next');
  });

  it('un gesto muy vertical se ignora', () => {
    expect(swipeIntent(60, 40)).toBeNull();
    expect(swipeIntent(-60, -30)).toBeNull();
    expect(swipeIntent(-61, -30)).toBe('next');
  });
});
