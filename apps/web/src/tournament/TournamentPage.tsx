import type { TournamentView } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { useSession } from '../session/useSession';
import { availableActions, type Viewer } from './display';
import { JoinPanel } from './JoinPanel';
import { OrganizerPanel } from './OrganizerPanel';
import { PlayersSection } from './PlayersSection';
import { ShareLink, TournamentInfo } from './TournamentInfo';
import { useActionRunner, useTournament } from './useTournament';
import './tournament.css';

/** Sin cuenta, con cuenta pero sin nombre, o lista para actuar (mientras carga la sesión no se ofrece nada). */
function useViewer(): Viewer {
  const session = useSession();
  if (session.status !== 'ready' || !session.info.user) return 'guest';
  return session.info.user.username ? 'member' : 'unnamed';
}

function Loaded({ tournament, replace }: { tournament: TournamentView; replace: (tournament: TournamentView) => void }) {
  const { t } = useI18n();
  const viewer = useViewer();
  const runner = useActionRunner(tournament.id, replace);
  const actions = availableActions(tournament, viewer);
  const onRemove = actions.canRemove ? (username: string) => void runner.run('remove', { username }) : undefined;
  return (
    <>
      <h1>{tournament.name}</h1>
      <TournamentInfo tournament={tournament} />
      {tournament.status !== 'started' && <ShareLink id={tournament.id} />}
      <JoinPanel tournament={tournament} actions={actions} viewer={viewer} runner={runner} />
      {runner.error && (
        <p role="alert" className="error">
          {t(runner.error)}
        </p>
      )}
      <PlayersSection tournament={tournament} busy={runner.busy} onRemove={onRemove} />
      {(actions.canStart || actions.canEditRounds || actions.canClose || actions.canOpen) && (
        <OrganizerPanel tournament={tournament} actions={actions} runner={runner} />
      )}
    </>
  );
}

/** `/tournaments/:id`: datos, inscriptos en orden y, para el organizador, los controles. */
export function TournamentPage() {
  const id = matchRoute(usePathname()).params.id ?? '';
  // El `key` reinicia la carga al pasar de un torneo a otro.
  return <TournamentById key={id} id={id} />;
}

function TournamentById({ id }: { id: string }) {
  const { t } = useI18n();
  const { load, replace } = useTournament(id);
  if (load.state === 'ready') return <Loaded tournament={load.tournament} replace={replace} />;
  if (load.state === 'loading') return <p role="status">{t('tournament.loading')}</p>;
  if (load.state === 'error') {
    return (
      <p role="alert" className="error">
        {t('tournament.loadError')}
      </p>
    );
  }
  return (
    <>
      <h1>{t('tournament.notFound.title')}</h1>
      <p className="lead">{t('tournament.notFound.body')}</p>
      <Link to="/tournaments" className="button secondary">
        {t('nav.tournaments')}
      </Link>
    </>
  );
}
