import { pathTo, type VariationTree } from './tree';

/*
 * Dónde se está parado: `current` es la jugada mostrada y `tip` fija la línea por la que se camina.
 * Así, tras retroceder más allá de un cruce dentro de una variante, → vuelve por esa misma variante.
 */
export interface Cursor {
  current: string;
  tip: string;
}

export type CursorIntent = 'start' | 'prev' | 'next' | 'end';

/** Camino desde la raíz hasta `tip`, y de ahí por la continuación principal hasta una hoja. */
export function lineThrough(tree: VariationTree, tip: string): string[] {
  const line = pathTo(tree, tip);
  for (let id = tree.nodes[tip]?.children[0]; id !== undefined; id = tree.nodes[id]?.children[0]) line.push(id);
  return line;
}

/** Salta a `id`. La línea se conserva si `id` está en ella; si no, pasa a ser la de `id`. */
export function selectNode(tree: VariationTree, cursor: Cursor, id: string): Cursor {
  return { current: id, tip: lineThrough(tree, cursor.tip).includes(id) ? cursor.tip : id };
}

/** Un paso por la línea actual; en los extremos se queda donde está. */
export function stepCursor(tree: VariationTree, cursor: Cursor, intent: CursorIntent): Cursor {
  const line = lineThrough(tree, cursor.tip);
  const index = line.indexOf(cursor.current);
  const target = {
    start: 0,
    end: line.length - 1,
    prev: Math.max(0, index - 1),
    next: Math.min(line.length - 1, index + 1),
  }[intent];
  return { ...cursor, current: line[target] as string };
}
