import type { LiveGameView } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { colorOf } from '../game/actions';
import { fetchGame } from '../game/api';
import { useI18n } from '../i18n';
import { usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { browserFetch } from '../session/api';
import { useSession } from '../session/useSession';
import { AnalysisScreen } from './AnalysisScreen';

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

function AnalysisLoader({ id }: { id: string }) {
  const { t } = useI18n();
  const session = useSession();
  const load = useGame(id);
  const username = session.status === 'ready' ? (session.info.user?.username ?? null) : null;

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
  if (load.state === 'loading' || session.status === 'loading') {
    return (
      <>
        <h1>{t('page.analysis.title')}</h1>
        <p role="status">{t('analysis.loading')}</p>
      </>
    );
  }
  if (load.view.status !== 'finished') {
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
  return <AnalysisScreen view={load.view} mine={colorOf(load.view, username)} />;
}

/** `/game/:id/analysis`: el `key` reinicia todo el estado al pasar de una partida a otra. */
export function AnalysisPage() {
  const id = matchRoute(usePathname()).params.id ?? '';
  return <AnalysisLoader key={id} id={id} />;
}
