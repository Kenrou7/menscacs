import { describe, expect, it } from 'vitest';
import { lineThrough, selectNode, stepCursor, type Cursor } from './cursor';
import { playMove, ROOT_ID, treeFromGame } from './tree';

/** Partida e4 e5 Nf3 y la variante 1…c5 2.Nf3 d6 colgando de e4. */
function setup() {
  const game = treeFromGame([{ uci: 'e2e4' }, { uci: 'e7e5' }, { uci: 'g1f3' }]);
  const a = playMove(game, 'n1', 'c5');
  const b = playMove(a.tree, a.id, 'Nf3');
  const c = playMove(b.tree, b.id, 'd6');
  return { tree: c.tree, a: a.id, b: b.id, c: c.id };
}

describe('lineThrough', () => {
  it('sigue por la continuación principal hasta una hoja', () => {
    const { tree, a, b, c } = setup();
    expect(lineThrough(tree, 'n1')).toEqual([ROOT_ID, 'n1', 'n2', 'n3']);
    expect(lineThrough(tree, a)).toEqual([ROOT_ID, 'n1', a, b, c]);
  });
});

describe('selectNode', () => {
  it('mantiene la línea si el nodo está en ella', () => {
    const { tree, a, c } = setup();
    expect(selectNode(tree, { current: c, tip: c }, a)).toEqual({ current: a, tip: c });
  });

  it('cambia de línea si el nodo no está en la actual', () => {
    const { tree, c } = setup();
    expect(selectNode(tree, { current: c, tip: c }, 'n2')).toEqual({ current: 'n2', tip: 'n2' });
  });
});

describe('stepCursor', () => {
  it('recorre la partida y se frena en los extremos', () => {
    const { tree } = setup();
    let cursor: Cursor = { current: 'n3', tip: 'n3' };
    cursor = stepCursor(tree, cursor, 'next');
    expect(cursor.current).toBe('n3');
    cursor = stepCursor(tree, cursor, 'prev');
    expect(cursor.current).toBe('n2');
    expect(stepCursor(tree, cursor, 'start').current).toBe(ROOT_ID);
    expect(stepCursor(tree, { current: ROOT_ID, tip: 'n3' }, 'prev').current).toBe(ROOT_ID);
    expect(stepCursor(tree, cursor, 'end').current).toBe('n3');
  });

  it('en una variante, retroceder más allá del cruce y avanzar vuelve por la misma variante', () => {
    const { tree, a, b } = setup();
    let cursor: Cursor = { current: b, tip: b };
    cursor = stepCursor(tree, cursor, 'prev');
    expect(cursor.current).toBe(a);
    cursor = stepCursor(tree, cursor, 'prev');
    expect(cursor.current).toBe('n1');
    cursor = stepCursor(tree, cursor, 'next');
    expect(cursor.current).toBe(a);
    cursor = stepCursor(tree, cursor, 'next');
    expect(cursor.current).toBe(b);
  });

  it('inicio y fin van a los extremos de la línea actual', () => {
    const { tree, a, c } = setup();
    const cursor: Cursor = { current: a, tip: a };
    expect(stepCursor(tree, cursor, 'start').current).toBe(ROOT_ID);
    expect(stepCursor(tree, cursor, 'end').current).toBe(c);
  });
});
