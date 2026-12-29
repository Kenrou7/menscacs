import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_MAX_BYTES,
  analysisBytes,
  parseSavedAnalysis,
  restoreAnalysis,
  serializeAnalysis,
  type SavedAnalysis,
} from './saved';
import { deleteVariation, playMove, treeFromGame, type VariationTree } from './tree';

const GAME = [{ uci: 'e2e4' }, { uci: 'e7e5' }, { uci: 'g1f3' }, { uci: 'b8c6' }];

const move = (from: string, to: string) => ({ from, to });

/** Árbol con ramas anidadas, una rama que cuelga de la raíz y otra de una jugada de la partida. */
function richTree(): VariationTree {
  let tree = treeFromGame(GAME);
  const d4 = playMove(tree, 'n2', move('d2', 'd4'));
  const d5 = playMove(d4.tree, d4.id, move('d7', 'd5'));
  tree = playMove(d5.tree, d4.id, move('e5', 'd4')).tree;
  tree = playMove(tree, d5.id, move('e4', 'd5')).tree;
  tree = playMove(tree, 'root', move('d2', 'd4')).tree;
  tree = playMove(tree, 'n4', move('f1', 'c4')).tree;
  return tree;
}

const throughJson = (saved: SavedAnalysis): SavedAnalysis => JSON.parse(JSON.stringify(saved)) as SavedAnalysis;

describe('serializeAnalysis y restoreAnalysis', () => {
  it('un análisis sin variantes queda vacío y se restaura como la partida sola', () => {
    const tree = treeFromGame(GAME);
    const saved = serializeAnalysis(tree);
    expect(saved).toEqual({ version: 1, nextId: 5, moves: [] });
    expect(restoreAnalysis(GAME, saved)).toEqual({ ok: true, tree });
  });

  it('guarda solo las jugadas de las variantes, padres antes que hijos', () => {
    const saved = serializeAnalysis(richTree());
    expect(saved.moves).toHaveLength(6);
    const seen = new Set(['root', 'n1', 'n2', 'n3', 'n4']);
    for (const saveMove of saved.moves) {
      expect(seen.has(saveMove.parent)).toBe(true);
      seen.add(saveMove.id);
    }
  });

  it('ida y vuelta por JSON deja el mismo árbol, con el orden de las ramas', () => {
    const tree = richTree();
    const parsed = parseSavedAnalysis(throughJson(serializeAnalysis(tree)));
    if (!parsed.ok) throw new Error('no parsea');
    expect(restoreAnalysis(GAME, parsed.value)).toEqual({ ok: true, tree });
  });

  it('conserva el contador aunque haya ids salteados por una variante borrada', () => {
    const tree = deleteVariation(richTree(), 'n5').tree;
    const saved = serializeAnalysis(tree);
    expect(saved.nextId).toBe(tree.nextId);
    expect(restoreAnalysis(GAME, throughJson(saved))).toEqual({ ok: true, tree });
  });
});

describe('restoreAnalysis rechaza lo que no cierra con la partida', () => {
  const withMoves = (...moves: SavedAnalysis['moves']): SavedAnalysis => ({ version: 1, nextId: 7, moves });
  const d4 = { id: 'n5', parent: 'n2', uci: 'd2d4' };

  it('acepta el caso base', () => {
    expect(restoreAnalysis(GAME, withMoves(d4)).ok).toBe(true);
  });

  it.each([
    ['padre inexistente', withMoves({ ...d4, parent: 'n99' })],
    ['id repetido', withMoves(d4, { ...d4, uci: 'd2d3' })],
    ['id que ya es de la partida', withMoves({ id: 'n2', parent: 'n1', uci: 'd7d5' })],
    ['id con otro formato', withMoves({ ...d4, id: 'x5' })],
    ['id fuera del contador', withMoves({ ...d4, id: 'n7' })],
    ['jugada ilegal', withMoves({ ...d4, uci: 'a1a5' })],
    ['promoción donde no corresponde', withMoves({ ...d4, uci: 'd2d4q' })],
    ['jugada repetida de la partida', withMoves({ ...d4, uci: 'e7e5' })],
    ['jugada repetida entre variantes', withMoves(d4, { ...d4, id: 'n6' })],
    ['hijo antes que el padre', withMoves({ id: 'n6', parent: 'n5', uci: 'd7d5' }, d4)],
    ['contador atrasado respecto de la partida', { version: 1, nextId: 3, moves: [] }],
  ] satisfies [string, SavedAnalysis][])('%s', (_name, saved) => {
    expect(restoreAnalysis(GAME, saved).ok).toBe(false);
  });
});

describe('parseSavedAnalysis', () => {
  const valid = { version: 1, nextId: 6, moves: [{ id: 'n5', parent: 'n2', uci: 'd2d4' }] };

  it('acepta un documento bien formado y descarta campos de más', () => {
    const parsed = parseSavedAnalysis({ ...valid, extra: 1, moves: [{ ...valid.moves[0], extra: 2 }] });
    expect(parsed).toEqual({ ok: true, value: valid });
  });

  it.each([
    ['no es objeto', null],
    ['es una lista', []],
    ['otra versión', { ...valid, version: 2 }],
    ['nextId no entero', { ...valid, nextId: 1.5 }],
    ['nextId en cero', { ...valid, nextId: 0 }],
    ['moves no es lista', { ...valid, moves: {} }],
    ['jugada que no es objeto', { ...valid, moves: ['d2d4'] }],
    ['uci mal formada', { ...valid, moves: [{ id: 'n5', parent: 'n2', uci: 'd2d9' }] }],
    ['falta el padre', { ...valid, moves: [{ id: 'n5', uci: 'd2d4' }] }],
  ])('rechaza: %s', (_name, body) => {
    expect(parseSavedAnalysis(body)).toEqual({ ok: false, error: 'invalid_body' });
  });
});

describe('analysisBytes', () => {
  it('cuenta los bytes del JSON', () => {
    const saved: SavedAnalysis = { version: 1, nextId: 1, moves: [] };
    expect(analysisBytes(saved)).toBe(JSON.stringify(saved).length);
  });

  it('coincide con los bytes UTF-8 reales', () => {
    const empty = analysisBytes({ version: 1, nextId: 1, moves: [] });
    // ñ = 2 bytes, € = 3, 😀 = 4: valen 9 bytes en total aunque ocupen 4 unidades de JS.
    const saved = { version: 1, nextId: 1, moves: [], note: 'ñ€😀' } as unknown as SavedAnalysis;
    expect(analysisBytes(saved)).toBe(empty + ',"note":""'.length + 9);
  });

  it('el tope deja lugar de sobra para unas cuantas variantes', () => {
    expect(analysisBytes(serializeAnalysis(richTree()))).toBeLessThan(ANALYSIS_MAX_BYTES / 10);
  });
});
