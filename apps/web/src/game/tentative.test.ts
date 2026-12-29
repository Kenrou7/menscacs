import { Game } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { stillValid, tentativeMove } from './tentative';

const START = new Game().fen;

describe('tentativeMove', () => {
  it('muestra la posición con la jugada hecha y marca el origen y el destino', () => {
    const tentative = tentativeMove(START, { from: 'e2', to: 'e4' });
    expect(tentative).toMatchObject({
      move: { from: 'e2', to: 'e4' },
      baseFen: START,
      lastMove: { from: 'e2', to: 'e4' },
      san: 'e4',
      check: false,
    });
    expect(tentative?.fen).toContain('4P3');
    expect(tentative?.fen).not.toBe(START);
  });

  it('no toca la posición real', () => {
    tentativeMove(START, { from: 'e2', to: 'e4' });
    expect(new Game().fen).toBe(START);
  });

  it('una jugada ilegal no es tentativa', () => {
    expect(tentativeMove(START, { from: 'e2', to: 'e5' })).toBeNull();
  });

  it('marca el jaque y conserva la coronación', () => {
    const check = tentativeMove('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', { from: 'e2', to: 'e7' });
    expect(check?.check).toBe(true);
    const promotion = tentativeMove('8/P6k/8/8/8/8/8/K7 w - - 0 1', { from: 'a7', to: 'a8', promotion: 'n' });
    expect(promotion?.san).toBe('a8=N');
  });
});

describe('stillValid', () => {
  it('vale mientras la posición real no cambie', () => {
    const tentative = tentativeMove(START, { from: 'e2', to: 'e4' });
    expect(stillValid(tentative, START)).toBe(tentative);
    expect(stillValid(tentative, tentative?.fen ?? '')).toBeNull();
    expect(stillValid(null, START)).toBeNull();
  });
});
