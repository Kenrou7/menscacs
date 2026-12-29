import type { Color } from '../game/types';
import { ROOT_ID, type TreeNode, type VariationTree } from './tree';

export interface MoveToken {
  id: string;
  san: string;
  moveNumber: number;
  color: Color;
  inGame: boolean;
  /** Se escribe el número ("3." o "3…"): jugadas blancas, primera de cada línea y la que sigue a un bloque de ramas. */
  showNumber: boolean;
  /** Medias jugadas desde la raíz. */
  ply: number;
}

export type LineItem = { kind: 'move'; move: MoveToken } | { kind: 'branches'; lines: LineItem[][] };

function token(tree: VariationTree, child: TreeNode, ply: number, showNumber: boolean): MoveToken {
  const [, turn, , , , fullmove] = (tree.nodes[child.parent as string] as TreeNode).fen.split(' ');
  const color: Color = turn === 'b' ? 'black' : 'white';
  return {
    id: child.id,
    san: child.san as string,
    moveNumber: Number(fullmove),
    color,
    inGame: child.inGame,
    showNumber: showNumber || color === 'white',
    ply,
  };
}

/** Recorre la continuación principal desde `startId`; las alternativas de cada paso van en un bloque `branches`. */
function walk(tree: VariationTree, startId: string, startPly: number, numberFirst: boolean): LineItem[] {
  const items: LineItem[] = [];
  let current = tree.nodes[startId] as TreeNode;
  let ply = startPly;
  let needNumber = numberFirst;
  while (current.children.length > 0) {
    const main = tree.nodes[current.children[0] as string] as TreeNode;
    ply += 1;
    items.push({ kind: 'move', move: token(tree, main, ply, needNumber) });
    needNumber = false;
    const alternatives = current.children.slice(1);
    if (alternatives.length > 0) {
      const at = ply;
      items.push({
        kind: 'branches',
        lines: alternatives.map((id) => [
          { kind: 'move' as const, move: token(tree, tree.nodes[id] as TreeNode, at, true) },
          ...walk(tree, id, at, false),
        ]),
      });
      needNumber = true;
    }
    current = main;
  }
  return items;
}

/** Modelo de la lista de jugadas: la línea principal con sus ramas intercaladas, listo para pintar. */
export function treeLines(tree: VariationTree): LineItem[] {
  return walk(tree, ROOT_ID, 0, true);
}
