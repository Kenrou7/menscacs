import type { LiveGameView, SavedAnalysis } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { canAnalyze, colorOf } from '../game/actions';
import { fetchGame } from '../game/api';
import { useI18n } from '../i18n';
import { usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { browserFetch } from '../session/api';
import { useSession } from '../session/useSession';
import { fetchAnalysis } from './api';
import { AnalysisScreen } from './AnalysisScreen';
import type { StorageMode } from './SaveStatus';

type Load = { state: 'loading' } | { state: 'notFound' } | { state: 'error' } | { state: 'ready'; view: LiveGameView };

function useGame(id: string): Load {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  useEffect(() => {
    let cancelled = false;
    void fetchGame(browserFetch, id).then((result) => {
      if (cancelled) return;
      if (result.ok) setLoad({ state: 'ready', view: result.value.game });
      else setLoad({ state: result.error === 'not_found' ? 'notFound' : 'error' });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  return load;
}

type SavedLoad = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; saved: SavedAnalysis | null };

/** Lo que guardó quien está en sesión; sin `enabled` (sin cuenta) no se pide nada. */
function useSavedAnalysis(id: string, enabled: boolean): SavedLoad {
  const [load, setLoad] = useState<SavedLoad>({ state: 'loading' });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchAnalysis(browserFetch, id).then((result) => {
      if (cancelled) return;
      setLoad(result.ok ? { state: 'ready', saved: result.value.analysis } : { state: 'failed' });
    });
    return () => {
      cancelled = true;
    };
  }, [id, enabled]);
  return load;
}

function AnalysisLoader({ id }: { id: string }) {
  const { t } = useI18n();
  const session = useSession();
  const load = useGame(id);
  const username = session.status === 'ready' ? (session.info.user?.username ?? null) : null;
  // Lo guardado y el guardado solo existen para partidas terminadas (las únicas que están en D1).
  const finished = load.state === 'ready' && load.view.status === 'finished';
  const saved = useSavedAnalysis(id, username !== null && finished);

  if (load.state === 'notFound') {
    return (
      <>
        <h1>{t('game.notFound.title')}</h1>
        <p className="lead">{t('game.notFound.body')}</p>
        <Link to="/" className="button secondary">
          {t('nav.home')}
        </Link>
      </>
    );
  }
  if (load.state === 'error') {
    return (
      <>
        <h1>{t('page.analysis.title')}</h1>
        <p className="error" role="alert">
          {t('game.error.generic')}
        </p>
      </>
    );
  }
  // Se espera a la sesión para saber de qué lado se juega y no girar el tablero después.
  if (load.state === 'loading' || session.status === 'loading' || (username !== null && finished && saved.state === 'loading')) {
    return (
      <>
        <h1>{t('page.analysis.title')}</h1>
        <p role="status">{t('analysis.loading')}</p>
      </>
    );
  }
  if (!canAnalyze(load.view)) {
    return (
      <>
        <h1>{t('page.analysis.title')}</h1>
        <p className="lead" data-testid="analysis-unavailable">
          {t('analysis.unavailable')}
        </p>
        <Link to={`/game/${encodeURIComponent(id)}`} className="button secondary">
          {t('analysis.unavailable.link')}
        </Link>
      </>
    );
  }
  return (
    <AnalysisScreen
      view={load.view}
      mine={colorOf(load.view, username)}
      saved={saved.state === 'ready' ? saved.saved : null}
      storage={storageMode(finished, username, saved)}
    />
  );
}

/**
 * Dónde queda lo que se analice. Una partida en curso no se guarda en la cuenta (nada de lo que se
 * mueva ahí se envía a la partida); si no se pudo traer lo guardado no se guarda nada, para no pisarlo.
 */
function storageMode(finished: boolean, username: string | null, saved: SavedLoad): StorageMode {
  if (!finished) return 'ongoing';
  if (username === null) return 'memory';
  return saved.state === 'failed' ? 'unavailable' : 'account';
}

/** `/game/:id/analysis`: el `key` reinicia todo el estado al pasar de una partida a otra. */
export function AnalysisPage() {
  const id = matchRoute(usePathname()).params.id ?? '';
  return <AnalysisLoader key={id} id={id} />;
}
