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
  | { state: 'ready'; tournament: TournamentView };

/** Carga el torneo una vez (sin polling) y deja reemplazarlo con lo que devuelve cada acción. */
export function useTournament(id: string): { load: TournamentLoad; replace: (tournament: TournamentView) => void } {
  const [load, setLoad] = useState<TournamentLoad>({ state: 'loading' });
  useEffect(() => {
    let cancelled = false;
    void fetchTournament(browserFetch, id).then((result) => {
      if (cancelled) return;
      if (result.ok) setLoad({ state: 'ready', tournament: result.value.tournament });
      else setLoad({ state: result.error === 'not_found' ? 'notFound' : 'error' });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  const replace = useCallback((tournament: TournamentView) => setLoad({ state: 'ready', tournament }), []);
  return { load, replace };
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
