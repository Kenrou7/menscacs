import { describe, expect, it } from 'vitest';
import { mainRows, treeLines, type LineItem, type MainRow } from './lines';
import { playMove, ROOT_ID, treeFromGame } from './tree';

/** Texto plano de la lista: "1. e4 e5 (1… c5 2. Nf3) 2. Nf3". */
function render(items: LineItem[]): string {
  return items
    .map((item) => {
      if (item.kind === 'branches') return item.lines.map((line) => `(${render(line)})`).join(' ');
      const { moveNumber, color, showNumber, san } = item.move;
      return `${showNumber ? `${moveNumber}${color === 'white' ? '.' : '…'} ` : ''}${san}`;
    })
    .join(' ');
}

const game = () => treeFromGame([{ uci: 'e2e4' }, { uci: 'e7e5' }, { uci: 'g1f3' }]);

describe('treeLines', () => {
  it('numera solo las blancas en una partida sin ramas', () => {
    expect(render(treeLines(game()))).toBe('1. e4 e5 2. Nf3');
  });

  it('pone la rama tras la jugada alternativa y repite el número de las negras después', () => {
    const { tree } = playMove(game(), 'n1', 'c5');
    expect(render(treeLines(tree))).toBe('1. e4 e5 (1… c5) 2. Nf3');
  });

  it('numera con "1…" la jugada de negras que sigue a un bloque de ramas', () => {
    const { tree } = playMove(game(), ROOT_ID, 'd4');
    expect(render(treeLines(tree))).toBe('1. e4 (1. d4) 1… e5 2. Nf3');
  });

  it('una variante que empieza con jugada de negras lleva "1…" y sus continuaciones', () => {
    const first = playMove(game(), 'n1', 'c5');
    const { tree } = playMove(first.tree, first.id, 'Nf3');
    expect(render(treeLines(tree))).toBe('1. e4 e5 (1… c5 2. Nf3) 2. Nf3');
  });

  it('anida ramas dentro de ramas', () => {
    const first = playMove(game(), 'n1', 'c5');
    const second = playMove(first.tree, first.id, 'Nf3');
    const { tree } = playMove(second.tree, first.id, 'Nc3');
    expect(render(treeLines(tree))).toBe('1. e4 e5 (1… c5 2. Nf3 (2. Nc3)) 2. Nf3');
  });

  it('marca las jugadas de la partida y la media jugada de cada una', () => {
    const { tree, id } = playMove(game(), 'n1', 'c5');
    const items = treeLines(tree);
    const moves = items.flatMap((item) => (item.kind === 'move' ? [item.move] : item.lines.flat().flatMap((i) => (i.kind === 'move' ? [i.move] : []))));
    expect(moves.map((m) => [m.id, m.ply, m.inGame])).toEqual([
      ['n1', 1, true],
      ['n2', 2, true],
      [id, 2, false],
      ['n3', 3, true],
    ]);
  });

  it('no modifica el árbol recibido', () => {
    const tree = game();
    const snapshot = JSON.stringify(tree);
    treeLines(tree);
    expect(JSON.stringify(tree)).toBe(snapshot);
  });
});

/** Texto plano de las filas: "1. e4 e5 | 2. Nf3 …" con "…" en el lado vacío y "[2]" por cada bloque de ramas. */
function renderRows(rows: MainRow[]): string {
  return rows
    .map((row) =>
      row.kind === 'branches' ? `[${row.lines.length}]` : `${row.number}. ${row.white?.san ?? '…'} ${row.black?.san ?? '…'}`,
    )
    .join(' | ');
}

describe('mainRows', () => {
  it('agrupa la partida de a dos jugadas por fila, con la última fila a medias', () => {
    expect(renderRows(mainRows(treeLines(game())))).toBe('1. e4 e5 | 2. Nf3 …');
  });

  it('una rama tras la jugada de blancas corta la fila y las negras siguen en otra', () => {
    const { tree } = playMove(game(), ROOT_ID, 'd4');
    expect(renderRows(mainRows(treeLines(tree)))).toBe('1. e4 … | [1] | 1. … e5 | 2. Nf3 …');
  });

  it('una rama tras la jugada de negras va entre filas sin cortar ninguna', () => {
    const first = playMove(game(), 'n1', 'c5');
    const { tree } = playMove(first.tree, 'n1', 'e6');
    expect(renderRows(mainRows(treeLines(tree)))).toBe('1. e4 e5 | [2] | 2. Nf3 …');
  });

  it('deja las ramas anidadas dentro del bloque, sin aplanarlas', () => {
    const first = playMove(game(), 'n1', 'c5');
    const second = playMove(first.tree, first.id, 'Nf3');
    const { tree } = playMove(second.tree, first.id, 'Nc3');
    const block = mainRows(treeLines(tree))[1];
    expect(block?.kind === 'branches' && render(block.lines[0] ?? [])).toBe('1… c5 2. Nf3 (2. Nc3)');
  });

  it('sin jugadas no hay filas', () => {
    expect(mainRows([])).toEqual([]);
  });
});
