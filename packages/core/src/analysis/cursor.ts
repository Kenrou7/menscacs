import { ROOT_ID, type VariationTree } from './tree';

export type CursorIntent = 'start' | 'prev' | 'next' | 'end';

/** Sigue la continuación principal (la primera) desde `id` hasta una hoja. */
function toLeaf(tree: VariationTree, id: string): string {
  let current = id;
  for (let next = tree.nodes[current]?.children[0]; next !== undefined; next = tree.nodes[current]?.children[0]) {
    current = next;
  }
  return current;
}

/*
 * Un paso desde la jugada `current`; en los extremos se queda donde está. → va siempre por la continuación
 * principal: en un cruce con la partida, la partida; las variantes se eligen con `enterVariation`.
 */
export function stepCursor(tree: VariationTree, current: string, intent: CursorIntent): string {
  const node = tree.nodes[current];
  switch (intent) {
    case 'start':
      return ROOT_ID;
    case 'prev':
      return node?.parent ?? current;
    case 'next':
      return node?.children[0] ?? current;
    case 'end':
      return toLeaf(tree, current);
  }
}

/** La `n`-ésima variante que sale de `current` (la 1 es la primera alternativa a la jugada siguiente), o `null` si no existe. */
export function enterVariation(tree: VariationTree, current: string, n: number): string | null {
  return tree.nodes[current]?.children[n] ?? null;
}
