import { describe, expect, it } from 'vitest';
import { GameRuleError } from '../game/errors';
import { deleteVariation, gameAncestor, pathTo, playMove, ROOT_ID, treeFromGame, variationStart } from './tree';

const GAME = [{ uci: 'e2e4' }, { uci: 'e7e5' }, { uci: 'g1f3' }];

/** Raíz → e4 (n1) → e5 (n2) → Nf3 (n3). */
const base = () => treeFromGame(GAME);

describe('treeFromGame', () => {
  it('arma la línea de la partida con ids determinísticos', () => {
    const tree = base();
    expect(pathTo(tree, 'n3')).toEqual([ROOT_ID, 'n1', 'n2', 'n3']);
    expect(tree.nodes['n3']).toMatchObject({ san: 'Nf3', uci: 'g1f3', inGame: true, parent: 'n2' });
    expect(tree.nodes[ROOT_ID]).toMatchObject({ inGame: true, parent: null, uci: null });
    expect(tree.nextId).toBe(4);
  });

  it('lanza si una jugada es ilegal', () => {
    expect(() => treeFromGame([{ uci: 'e2e5' }])).toThrow(GameRuleError);
  });

  it('se puede serializar como JSON sin perder nada', () => {
    const tree = base();
    expect(JSON.parse(JSON.stringify(tree))).toEqual(tree);
  });
});

describe('playMove', () => {
  it('una jugada distinta crea una rama y deja la original', () => {
    const tree = base();
    const { tree: next, id } = playMove(tree, 'n1', { from: 'c7', to: 'c5' });
    expect(next.nodes['n1']?.children).toEqual(['n2', id]);
    expect(next.nodes[id]).toMatchObject({ san: 'c5', inGame: false, parent: 'n1' });
    expect(next.nodes['n2']?.inGame).toBe(true);
  });

  it('acepta SAN', () => {
    const { tree, id } = playMove(base(), 'n1', 'c5');
    expect(tree.nodes[id]?.uci).toBe('c7c5');
  });

  it('admite ramas dentro de ramas', () => {
    const first = playMove(base(), 'n1', { from: 'c7', to: 'c5' });
    const second = playMove(first.tree, first.id, { from: 'g1', to: 'f3' });
    const third = playMove(second.tree, first.id, { from: 'b1', to: 'c3' });
    expect(third.tree.nodes[first.id]?.children).toEqual([second.id, third.id]);
    expect(pathTo(third.tree, third.id)).toEqual([ROOT_ID, 'n1', first.id, third.id]);
  });

  it('repetir una jugada existente devuelve ese nodo y no duplica', () => {
    const tree = base();
    const same = playMove(tree, 'n1', { from: 'e7', to: 'e5' });
    expect(same.id).toBe('n2');
    expect(same.tree).toBe(tree);
    const branch = playMove(tree, 'n1', { from: 'c7', to: 'c5' });
    const again = playMove(branch.tree, 'n1', 'c5');
    expect(again.id).toBe(branch.id);
    expect(again.tree).toBe(branch.tree);
  });

  it('lanza con una jugada ilegal', () => {
    expect(() => playMove(base(), 'n1', { from: 'e2', to: 'e4' })).toThrow(GameRuleError);
  });

  it('no modifica el árbol recibido', () => {
    const tree = base();
    const snapshot = JSON.stringify(tree);
    playMove(tree, 'n1', { from: 'c7', to: 'c5' });
    expect(JSON.stringify(tree)).toBe(snapshot);
  });
});

describe('variationStart', () => {
  it('es null en la partida y la primera jugada de la rama en una variante', () => {
    const a = playMove(base(), 'n1', 'c5');
    const b = playMove(a.tree, a.id, 'Nf3');
    const c = playMove(b.tree, b.id, 'd6');
    expect(variationStart(c.tree, 'n2')).toBeNull();
    expect(variationStart(c.tree, c.id)).toBe(a.id);
    expect(variationStart(c.tree, b.id)).toBe(a.id);
  });

  it('una alternativa dentro de una variante empieza su propia rama', () => {
    const a = playMove(base(), 'n1', 'c5');
    const b = playMove(a.tree, a.id, 'Nf3');
    const alt = playMove(b.tree, a.id, 'Nc3');
    expect(variationStart(alt.tree, alt.id)).toBe(alt.id);
  });
});

describe('deleteVariation', () => {
  it('borra solo la subrama anidada', () => {
    const a = playMove(base(), 'n1', 'c5');
    const b = playMove(a.tree, a.id, 'Nf3');
    const alt = playMove(b.tree, a.id, 'Nc3');
    const result = deleteVariation(alt.tree, alt.id);
    expect(result.id).toBe(a.id);
    expect(result.tree.nodes[alt.id]).toBeUndefined();
    expect(result.tree.nodes[b.id]).toBeDefined();
    expect(result.tree.nodes[a.id]?.children).toEqual([b.id]);
  });

  it('desde el medio de una variante borra toda la variante con lo que cuelga', () => {
    const a = playMove(base(), 'n1', 'c5');
    const b = playMove(a.tree, a.id, 'Nf3');
    const c = playMove(b.tree, b.id, 'd6');
    const nested = playMove(c.tree, b.id, 'e6');
    const result = deleteVariation(nested.tree, b.id);
    expect(result.id).toBe('n1');
    for (const id of [a.id, b.id, c.id, nested.id]) expect(result.tree.nodes[id]).toBeUndefined();
    expect(result.tree.nodes['n1']?.children).toEqual(['n2']);
    expect(Object.keys(result.tree.nodes)).toHaveLength(4);
  });

  it('borrar una rama que salía del final de la partida deja la partida intacta', () => {
    const end = playMove(base(), 'n3', 'Nc6');
    const result = deleteVariation(end.tree, end.id);
    expect(result.id).toBe('n3');
    expect(result.tree.nodes['n3']?.children).toEqual([]);
  });

  it('en un nodo de la partida no hace nada', () => {
    const tree = base();
    const result = deleteVariation(tree, 'n2');
    expect(result.tree).toBe(tree);
    expect(result.id).toBe('n2');
  });

  it('no modifica el árbol recibido', () => {
    const a = playMove(base(), 'n1', 'c5');
    const snapshot = JSON.stringify(a.tree);
    deleteVariation(a.tree, a.id);
    expect(JSON.stringify(a.tree)).toBe(snapshot);
  });
});

describe('gameAncestor', () => {
  it('devuelve el nodo mismo en la partida y el cruce en una variante', () => {
    const a = playMove(base(), 'n1', 'c5');
    const b = playMove(a.tree, a.id, 'Nf3');
    expect(gameAncestor(b.tree, 'n2')).toBe('n2');
    expect(gameAncestor(b.tree, b.id)).toBe('n1');
    expect(gameAncestor(b.tree, ROOT_ID)).toBe(ROOT_ID);
  });
});
