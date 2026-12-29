import { Game } from '../game/game';
import type { MoveInput } from '../game/types';

/*
 * Árbol de variantes como objeto plano (sin clases ni Map) para poder guardarlo tal cual como JSON.
 * Todas las operaciones son inmutables: devuelven un árbol nuevo y no tocan el que reciben.
 */
export interface TreeNode {
  /** `root` para la raíz; el resto sale de un contador (`n1`, `n2`…) para no depender del azar. */
  id: string;
  parent: string | null;
  /** `children[0]` es la continuación principal de este nodo. */
  children: string[];
  /** Jugada que llevó acá; `null` en la raíz. */
  uci: string | null;
  san: string | null;
  /** Posición tras la jugada (en la raíz, la inicial). */
  fen: string;
  /** Verdadero para la raíz y las jugadas de la partida real. */
  inGame: boolean;
}

export interface VariationTree {
  nodes: Record<string, TreeNode>;
  nextId: number;
}

export const ROOT_ID = 'root';

function node(tree: VariationTree, id: string): TreeNode {
  const found = tree.nodes[id];
  if (!found) throw new Error(`unknown node ${id}`);
  return found;
}

function uciInput(uci: string): MoveInput {
  const promotion = uci.length > 4 ? (uci.slice(4) as 'q' | 'r' | 'b' | 'n') : undefined;
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(promotion ? { promotion } : {}) };
}

function append(
  tree: VariationTree,
  parentId: string,
  child: Omit<TreeNode, 'id' | 'parent' | 'children'>,
): { tree: VariationTree; id: string } {
  const id = `n${tree.nextId}`;
  const parent = node(tree, parentId);
  return {
    id,
    tree: {
      nextId: tree.nextId + 1,
      nodes: {
        ...tree.nodes,
        [parentId]: { ...parent, children: [...parent.children, id] },
        [id]: { ...child, id, parent: parentId, children: [] },
      },
    },
  };
}

/** Árbol con la partida real como línea principal. Lanza `GameRuleError` si alguna jugada es ilegal. */
export function treeFromGame(moves: readonly { uci: string }[], startFen?: string): VariationTree {
  const game = new Game(startFen);
  let tree: VariationTree = {
    nextId: 1,
    nodes: { [ROOT_ID]: { id: ROOT_ID, parent: null, children: [], uci: null, san: null, fen: game.fen, inGame: true } },
  };
  let parentId = ROOT_ID;
  for (const { uci } of moves) {
    const record = game.move(uciInput(uci));
    const added = append(tree, parentId, { uci: record.uci, san: record.san, fen: record.fenAfter, inGame: true });
    tree = added.tree;
    parentId = added.id;
  }
  return tree;
}

/**
 * Juega `move` desde `fromId`. Si ya hay un hijo con esa jugada devuelve el mismo árbol y ese hijo
 * (no se duplica); si no, valida y agrega una rama. Lanza `GameRuleError` si es ilegal.
 */
export function playMove(tree: VariationTree, fromId: string, move: MoveInput): { tree: VariationTree; id: string } {
  const parent = node(tree, fromId);
  const record = Game.fromFen(parent.fen).move(move);
  const existing = parent.children.find((childId) => node(tree, childId).uci === record.uci);
  if (existing) return { tree, id: existing };
  return append(tree, fromId, { uci: record.uci, san: record.san, fen: record.fenAfter, inGame: false });
}

/** Raíz → `id`, ambos incluidos. */
export function pathTo(tree: VariationTree, id: string): string[] {
  const path: string[] = [];
  for (let current: string | null = id; current !== null; current = node(tree, current).parent) path.push(current);
  return path.reverse();
}

/**
 * Primera jugada de la rama a la que pertenece `id`: se sube mientras el nodo sea la continuación
 * principal de un padre que tampoco es de la partida. `null` si `id` es de la partida.
 */
export function variationStart(tree: VariationTree, id: string): string | null {
  let current = node(tree, id);
  if (current.inGame) return null;
  while (current.parent !== null) {
    const parent = node(tree, current.parent);
    if (parent.inGame || parent.children[0] !== current.id) break;
    current = parent;
  }
  return current.id;
}

/** Quita la rama de `id` (desde su primera jugada, con todo lo que cuelga) y devuelve el nodo del que salía. */
export function deleteVariation(tree: VariationTree, id: string): { tree: VariationTree; id: string } {
  const start = variationStart(tree, id);
  if (start === null) return { tree, id };
  const parentId = node(tree, start).parent as string;
  const doomed = new Set<string>();
  const pending = [start];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    doomed.add(next);
    pending.push(...node(tree, next).children);
  }
  const nodes: Record<string, TreeNode> = {};
  for (const [key, value] of Object.entries(tree.nodes)) if (!doomed.has(key)) nodes[key] = value;
  const parent = node(tree, parentId);
  nodes[parentId] = { ...parent, children: parent.children.filter((childId) => childId !== start) };
  return { tree: { ...tree, nodes }, id: parentId };
}

/** El ancestro (o el propio nodo) más cercano que es de la partida: a donde se vuelve con "Volver a la partida". */
export function gameAncestor(tree: VariationTree, id: string): string {
  let current = node(tree, id);
  while (!current.inGame && current.parent !== null) current = node(tree, current.parent);
  return current.id;
}
