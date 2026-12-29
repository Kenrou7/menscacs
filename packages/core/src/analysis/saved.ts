import { ROOT_ID, restoreMove, treeFromGame, type VariationTree } from './tree';

/*
 * Formato con el que se guarda el análisis de un usuario. Solo lleva las jugadas de las variantes:
 * la partida real se rearma desde la partida misma, así el documento es chico y no puede contradecirla.
 */
export interface SavedMove {
  id: string;
  parent: string;
  uci: string;
}

export interface SavedAnalysis {
  version: 1;
  /** El contador de ids del árbol, para que no se reutilicen ids de variantes borradas. */
  nextId: number;
  /** Padres antes que hijos; el orden entre hermanos es el orden de las ramas. */
  moves: SavedMove[];
}

/** Tope del documento guardado (bytes de su JSON en UTF-8). */
export const ANALYSIS_MAX_BYTES = 32_768;

export type AnalysisErrorCode =
  | 'invalid_body'
  | 'invalid_analysis'
  | 'analysis_too_large'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'not_finished';

export type ParsedAnalysis = { ok: true; value: SavedAnalysis } | { ok: false; error: 'invalid_body' };
export type RestoredAnalysis = { ok: true; tree: VariationTree } | { ok: false; reason: string };

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const NODE_ID = /^n(\d+)$/;

/** Las jugadas que no son de la partida, en recorrido previo del árbol (cada padre antes que sus hijos). */
export function serializeAnalysis(tree: VariationTree): SavedAnalysis {
  const moves: SavedMove[] = [];
  const pending = [ROOT_ID];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    const current = tree.nodes[id];
    if (!current) throw new Error(`unknown node ${id}`);
    if (!current.inGame) moves.push({ id, parent: current.parent as string, uci: current.uci as string });
    // Al revés para que salga primero el primer hijo.
    for (let i = current.children.length - 1; i >= 0; i--) pending.push(current.children[i] as string);
  }
  return { version: 1, nextId: tree.nextId, moves };
}

/** Valida la forma de lo que llega de afuera; la legalidad de las jugadas la mira `restoreAnalysis`. */
export function parseSavedAnalysis(body: unknown): ParsedAnalysis {
  const invalid = { ok: false, error: 'invalid_body' } as const;
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return invalid;
  const { version, nextId, moves } = body as Record<string, unknown>;
  if (version !== 1 || typeof nextId !== 'number' || !Number.isSafeInteger(nextId) || nextId < 1) return invalid;
  if (!Array.isArray(moves)) return invalid;
  const parsed: SavedMove[] = [];
  for (const entry of moves as unknown[]) {
    if (typeof entry !== 'object' || entry === null) return invalid;
    const { id, parent, uci } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || typeof parent !== 'string' || typeof uci !== 'string' || !UCI.test(uci)) return invalid;
    parsed.push({ id, parent, uci });
  }
  return { ok: true, value: { version: 1, nextId, moves: parsed } };
}

/** Tamaño del documento tal como se guarda y se envía. */
export function analysisBytes(saved: SavedAnalysis): number {
  // Sin TextEncoder: el core no depende de librerías del navegador ni de Node.
  let bytes = 0;
  for (const char of JSON.stringify(saved)) {
    const code = char.codePointAt(0) as number;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/**
 * Rearma el árbol: la partida y encima las variantes guardadas, con sus ids. Si algo no cierra con
 * la partida (padre inexistente, jugada ilegal, id repetido…) no devuelve nada a medias.
 */
export function restoreAnalysis(gameMoves: readonly { uci: string }[], saved: SavedAnalysis): RestoredAnalysis {
  let tree = treeFromGame(gameMoves);
  if (saved.nextId < tree.nextId) return { ok: false, reason: 'nextId behind the game' };
  for (const move of saved.moves) {
    const number = NODE_ID.exec(move.id)?.[1];
    if (number === undefined || Number(number) >= saved.nextId) return { ok: false, reason: `bad id ${move.id}` };
    try {
      tree = restoreMove(tree, move.parent, move.id, move.uci);
    } catch (error) {
      return { ok: false, reason: `${move.id}: ${error instanceof Error ? error.message : String(error)}` };
    }
  }
  return { ok: true, tree: { ...tree, nextId: saved.nextId } };
}
