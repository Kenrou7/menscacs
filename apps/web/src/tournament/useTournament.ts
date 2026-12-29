import type { TournamentView } from '@menscacs/core';
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '../i18n';
import { browserFetch } from '../session/api';
import { fetchTournament, runTournamentAction, type TournamentAction } from './api';
import { tournamentErrorKey } from './form';

export type TournamentLoad =
  | { state: 'loading' }
  | { state: 'notFound' }
  | { state: 'error' }
  /** `receivedAt` es la hora local en que llegó: con ella se estima la hora del servidor. */
  | { state: 'ready'; tournament: TournamentView; receivedAt: number };

export interface TournamentHandle {
  load: TournamentLoad;
  replace: (tournament: TournamentView) => void;
  /** Vuelve a pedir el torneo (cuando el WebSocket avisa que empezó). */
  reload: () => void;
}

/** Carga el torneo (sin polling) y deja reemplazarlo con lo que devuelve cada acción. */
export function useTournament(id: string): TournamentHandle {
  const [load, setLoad] = useState<TournamentLoad>({ state: 'loading' });
  const fetchInto = useCallback(
    (isCancelled: () => boolean) =>
      fetchTournament(browserFetch, id).then((result) => {
        if (isCancelled()) return;
        if (result.ok) setLoad({ state: 'ready', tournament: result.value.tournament, receivedAt: Date.now() });
        else setLoad({ state: result.error === 'not_found' ? 'notFound' : 'error' });
      }),
    [id],
  );
  useEffect(() => {
    let cancelled = false;
    void fetchInto(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [fetchInto]);
  const replace = useCallback(
    (tournament: TournamentView) => setLoad({ state: 'ready', tournament, receivedAt: Date.now() }),
    [],
  );
  const reload = useCallback(() => void fetchInto(() => false), [fetchInto]);
  return { load, replace, reload };
}

export interface ActionRunner {
  busy: boolean;
  /** El mensaje del último error de la API, hasta la próxima acción. */
  error: MessageKey | null;
  /** Corre la acción; devuelve si salió bien. */
  run: (action: TournamentAction, body?: unknown) => Promise<boolean>;
}

/** Corre acciones sobre el torneo de a una, con su estado de espera y de error. */
export function useActionRunner(id: string, replace: (tournament: TournamentView) => void): ActionRunner {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const run = useCallback(
    async (action: TournamentAction, body?: unknown): Promise<boolean> => {
      setBusy(true);
      setError(null);
      const result = await runTournamentAction(browserFetch, id, action, body);
      setBusy(false);
      if (!result.ok) {
        setError(tournamentErrorKey(result.error));
        return false;
      }
      replace(result.value.tournament);
      return true;
    },
    [id, replace],
  );
  return { busy, error, run };
}
