import type { TournamentView } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { useSession } from '../session/useSession';
import { availableActions, hasStarted, type Viewer } from './display';
import { CorrectionsSection } from './CorrectionsSection';
import { CrosstableSection } from './CrosstableSection';
import { JoinPanel } from './JoinPanel';
import { newerSnapshot } from './liveDisplay';
import { LiveSection } from './LiveSection';
import { OrganizerPanel } from './OrganizerPanel';
import { PlayersSection } from './PlayersSection';
import { RoundsSection } from './RoundsSection';
import { StandingsSection } from './StandingsSection';
import { ShareLink, TournamentInfo } from './TournamentInfo';
import { useFollowGame } from './useFollowGame';
import { useActionRunner, useTournament } from './useTournament';
import { snapshotOf, useTournamentLive } from './useTournamentLive';
import './tournament.css';

/** Sin cuenta, con cuenta pero sin nombre, o lista para actuar (mientras carga la sesión no se ofrece nada). */
function useViewer(): Viewer {
  const session = useSession();
  if (session.status !== 'ready' || !session.info.user) return 'guest';
  return session.info.user.username ? 'member' : 'unnamed';
}

interface LoadedProps {
  tournament: TournamentView;
  receivedAt: number;
  replace: (tournament: TournamentView) => void;
  reload: () => void;
}

function Loaded({ tournament, receivedAt, replace, reload }: LoadedProps) {
  const { t } = useI18n();
  const viewer = useViewer();
  const runner = useActionRunner(tournament.id, replace);
  const actions = availableActions(tournament, viewer);
  const onRemove = actions.canRemove ? (username: string) => void runner.run('remove', { username }) : undefined;

  // El WebSocket también sirve antes de empezar: así quien espera se entera del comienzo sin recargar.
  const socket = useTournamentLive(tournament.id);
  const started = hasStarted(tournament.status);
  useEffect(() => {
    if (socket.snapshot && !started) reload();
  }, [socket.snapshot, started, reload]);
  const snapshot = newerSnapshot(socket.snapshot, snapshotOf(tournament.live, receivedAt));

  // La partida que ya tenía al abrir la página no lo saca de acá; una nueva sí.
  const [knownGame] = useState(() => tournament.live?.viewer.currentGameId ?? null);
  useFollowGame(socket.snapshot?.live.viewer.currentGameId ?? null, knownGame);

  return (
    <>
      <h1>{tournament.name}</h1>
      <TournamentInfo tournament={tournament} />
      {!started && <ShareLink id={tournament.id} />}
      <JoinPanel tournament={tournament} actions={actions} viewer={viewer} runner={runner} />
      {runner.error && (
        <p role="alert" className="error">
          {t(runner.error)}
        </p>
      )}
      {snapshot && <LiveSection tournament={tournament} snapshot={snapshot} runner={runner} />}
      {snapshot && <StandingsSection standings={snapshot.live.standings} system={tournament.system} />}
      {snapshot?.live.crosstable && <CrosstableSection crosstable={snapshot.live.crosstable} standings={snapshot.live.standings} />}
      {snapshot && <RoundsSection rounds={snapshot.live.rounds} runner={tournament.viewer.isOrganizer ? runner : null} />}
      {snapshot && <CorrectionsSection corrections={snapshot.live.corrections} />}
      <PlayersSection tournament={tournament} busy={runner.busy} onRemove={onRemove} />
      {(actions.canStart || actions.canEditRounds || actions.canClose || actions.canOpen) && (
        <OrganizerPanel tournament={tournament} actions={actions} runner={runner} />
      )}
    </>
  );
}

/** `/tournaments/:id`: datos, el torneo en vivo (rondas y posiciones), inscriptos y, para el organizador, los controles. */
export function TournamentPage() {
  const id = matchRoute(usePathname()).params.id ?? '';
  // El `key` reinicia la carga al pasar de un torneo a otro.
  return <TournamentById key={id} id={id} />;
}

function TournamentById({ id }: { id: string }) {
  const { t } = useI18n();
  const { load, replace, reload } = useTournament(id);
  if (load.state === 'ready') {
    return <Loaded tournament={load.tournament} receivedAt={load.receivedAt} replace={replace} reload={reload} />;
  }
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
