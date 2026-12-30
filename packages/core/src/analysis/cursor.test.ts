import { describe, expect, it } from 'vitest';
import { enterVariation, stepCursor } from './cursor';
import { playMove, ROOT_ID, treeFromGame } from './tree';

/** Partida e4 e5 Nf3 y la variante 1…c5 2.Nf3 d6 colgando de e4 (n1). */
function setup() {
  const game = treeFromGame([{ uci: 'e2e4' }, { uci: 'e7e5' }, { uci: 'g1f3' }]);
  const a = playMove(game, 'n1', 'c5');
  const b = playMove(a.tree, a.id, 'Nf3');
  const c = playMove(b.tree, b.id, 'd6');
  return { tree: c.tree, a: a.id, b: b.id, c: c.id };
}

describe('stepCursor', () => {
  it('recorre la partida y se frena en los extremos', () => {
    const { tree } = setup();
    expect(stepCursor(tree, 'n3', 'next')).toBe('n3');
    expect(stepCursor(tree, 'n3', 'prev')).toBe('n2');
    expect(stepCursor(tree, ROOT_ID, 'prev')).toBe(ROOT_ID);
    expect(stepCursor(tree, 'n3', 'start')).toBe(ROOT_ID);
    expect(stepCursor(tree, 'n2', 'end')).toBe('n3');
  });

  it('en un cruce, → va por la partida aunque se venga de una variante', () => {
    const { tree, a } = setup();
    const back = stepCursor(tree, a, 'prev');
    expect(back).toBe('n1');
    expect(stepCursor(tree, back, 'next')).toBe('n2');
  });

  it('dentro de una variante, → sigue la continuación principal de esa variante', () => {
    const { tree, a, b, c } = setup();
    const sub = playMove(tree, a, 'Nc3');
    expect(stepCursor(sub.tree, a, 'next')).toBe(b);
    expect(stepCursor(sub.tree, b, 'next')).toBe(c);
  });

  it('retroceder sale de la variante hacia el cruce', () => {
    const { tree, a, b } = setup();
    expect(stepCursor(tree, b, 'prev')).toBe(a);
    expect(stepCursor(tree, a, 'prev')).toBe('n1');
  });

  it('el fin de una variante es su última jugada y el de la partida, la última real', () => {
    const { tree, a, c } = setup();
    expect(stepCursor(tree, a, 'end')).toBe(c);
    expect(stepCursor(tree, ROOT_ID, 'end')).toBe('n3');
  });
});

describe('enterVariation', () => {
  it('1 entra en la primera alternativa a la jugada siguiente', () => {
    const { tree, a } = setup();
    expect(enterVariation(tree, 'n1', 1)).toBe(a);
  });

  it('elige entre varias variantes por su número', () => {
    const { tree, a } = setup();
    const second = playMove(tree, 'n1', 'e6');
    expect(enterVariation(second.tree, 'n1', 1)).toBe(a);
    expect(enterVariation(second.tree, 'n1', 2)).toBe(second.id);
  });

  it('entra en la subvariante desde dentro de una variante', () => {
    const { tree, a, b } = setup();
    const sub = playMove(tree, a, 'Nc3');
    expect(enterVariation(sub.tree, a, 1)).toBe(sub.id);
    expect(enterVariation(sub.tree, a, 0)).toBe(b);
  });

  it('devuelve null si no existe esa variante o no hay jugada siguiente', () => {
    const { tree, c } = setup();
    expect(enterVariation(tree, 'n1', 2)).toBeNull();
    expect(enterVariation(tree, 'n2', 1)).toBeNull();
    expect(enterVariation(tree, c, 1)).toBeNull();
  });
});
