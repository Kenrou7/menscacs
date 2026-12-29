import {
  ANALYSIS_MAX_BYTES,
  analysisBytes,
  restoreAnalysis,
  serializeAnalysis,
  treeFromGame,
  type LiveMove,
  type SavedAnalysis,
  type VariationTree,
} from '@menscacs/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { browserFetch } from '../session/api';
import { saveAnalysis } from './api';
import { ANALYSIS_SAVE_DELAY_MS, createAutosave, type Autosave, type SaveStatus, type Timers } from './autosave';

const browserTimers: Timers = {
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

export type AnalysisSaveStatus = SaveStatus | 'tooLarge';

/**
 * Árbol con el que se abre la revisión: la partida más lo guardado. Si lo guardado ya no cierra con
 * la partida se arranca de cero; el próximo cambio guardado lo reemplaza, porque no hay nada
 * rescatable y dejarlo trabado obligaría a borrarlo a mano.
 */
export function initialTree(moves: readonly LiveMove[], saved: SavedAnalysis | null): VariationTree {
  if (saved) {
    const restored = restoreAnalysis(moves, saved);
    if (restored.ok) return restored.tree;
    console.error('analysis: el análisis guardado no coincide con la partida', restored.reason);
  }
  return treeFromGame(moves);
}

/**
 * Guarda el árbol en el servidor, agrupando los cambios. `enabled` es falso sin cuenta o si no se
 * pudo traer lo guardado (para no pisarlo). El árbol con el que se abre la pantalla no se envía.
 */
export function useAnalysisSave(gameId: string, tree: VariationTree, enabled: boolean): AnalysisSaveStatus {
  const [status, setStatus] = useState<SaveStatus>('idle');
  const autosave = useRef<Autosave<SavedAnalysis> | null>(null);
  const opened = useRef(tree);
  const saved = useMemo(() => serializeAnalysis(tree), [tree]);
  const tooLarge = analysisBytes(saved) > ANALYSIS_MAX_BYTES;

  useEffect(() => {
    if (!enabled) return;
    const instance = createAutosave<SavedAnalysis>({
      delayMs: ANALYSIS_SAVE_DELAY_MS,
      timers: browserTimers,
      onStatus: setStatus,
      save: async (value, options) => (await saveAnalysis(browserFetch, gameId, value, options)).ok,
    });
    autosave.current = instance;
    const flush = (): void => instance.flush();
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') instance.flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      instance.dispose();
      autosave.current = null;
    };
  }, [gameId, enabled]);

  useEffect(() => {
    // Pasado el tope no se envía nada: lo último guardado sigue siendo el último que entraba.
    if (tree === opened.current || tooLarge) return;
    autosave.current?.change(saved);
  }, [tree, saved, tooLarge]);

  return !enabled ? 'idle' : tooLarge ? 'tooLarge' : status;
}
