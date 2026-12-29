import type { TournamentView } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { loginPath, onboardingPath } from '../session/returnTo';
import { tournamentPath, type TournamentActions, type Viewer } from './display';
import type { ActionRunner } from './useTournament';

interface JoinPanelProps {
  tournament: TournamentView;
  actions: TournamentActions;
  viewer: Viewer;
  runner: ActionRunner;
}

/** Inscribirse o darse de baja; sin cuenta, el aviso para ingresar volviendo a este torneo. */
export function JoinPanel({ tournament, actions, viewer, runner }: JoinPanelProps) {
  const { t } = useI18n();
  const here = tournamentPath(tournament.id);
  return (
    <section className="card" aria-label={t('tournament.players.title')} data-testid="join-panel">
      {tournament.status === 'started' && <p role="status">{t('tournament.started')}</p>}
      {tournament.status === 'finished' && <p role="status">{t('tournament.finished')}</p>}
      {tournament.viewer.joined && <p>{t('tournament.joined')}</p>}
      {actions.registrationClosed && <p>{t('tournament.registrationClosed')}</p>}
      {actions.needsAccount && (
        <>
          <p>{t(viewer === 'guest' ? 'tournament.needLogin' : 'tournament.needName')}</p>
          <div className="actions">
            <Link to={viewer === 'guest' ? loginPath(here) : onboardingPath(here)} className="button">
              {t(viewer === 'guest' ? 'nav.login' : 'nav.chooseName')}
            </Link>
          </div>
        </>
      )}
      {(actions.canJoin || actions.canLeave) && (
        <div className="actions">
          {actions.canJoin && (
            <button type="button" className="button" disabled={runner.busy} onClick={() => void runner.run('join')}>
              {t('tournament.join')}
            </button>
          )}
          {actions.canLeave && (
            <button type="button" className="button secondary" disabled={runner.busy} onClick={() => void runner.run('leave')}>
              {t('tournament.leave')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
