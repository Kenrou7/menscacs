import type { TournamentSummary } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { rhythmLabel } from '../play/rhythm';
import { browserFetch } from '../session/api';
import { fetchTournaments } from './api';
import { tournamentPath } from './display';
import { playersLabel } from './labels';
import './tournament.css';

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; tournaments: TournamentSummary[] };

function useTournaments(): Load {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  useEffect(() => {
    let cancelled = false;
    void fetchTournaments(browserFetch).then((result) => {
      if (cancelled) return;
      setLoad(result.ok ? { state: 'ready', tournaments: result.value.tournaments } : { state: 'error' });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return load;
}

function TournamentItem({ tournament }: { tournament: TournamentSummary }) {
  const { t } = useI18n();
  return (
    <li className="tournament-item" data-testid="tournament-item">
      <div>
        <Link to={tournamentPath(tournament.id)} className="tournament-name">
          {tournament.name}
        </Link>
        <p className="hint">
          {t(`tournament.system.${tournament.system}`)} · {rhythmLabel(tournament.timeControl, t)} ·{' '}
          {t(`category.${tournament.category}`)}
        </p>
        <p className="hint">{t('tournaments.item.by', { name: displayName(tournament.organizer, t) })}</p>
      </div>
      <div className="tournament-item-state">
        <strong>{t(`tournament.status.${tournament.status}`)}</strong>
        <span className="hint">{playersLabel(tournament.playerCount, t)}</span>
      </div>
    </li>
  );
}

function TournamentList({ load }: { load: Load }) {
  const { t } = useI18n();
  if (load.state === 'loading') return <p role="status">{t('tournaments.loading')}</p>;
  if (load.state === 'error') {
    return (
      <p role="alert" className="error">
        {t('tournaments.error')}
      </p>
    );
  }
  if (load.tournaments.length === 0) return <p className="hint">{t('tournaments.empty')}</p>;
  return (
    <ul className="tournament-list" aria-label={t('tournaments.list')}>
      {load.tournaments.map((tournament) => (
        <TournamentItem key={tournament.id} tournament={tournament} />
      ))}
    </ul>
  );
}

/** `/tournaments`: la lista pública de torneos, visible sin cuenta. */
export function TournamentsPage() {
  const { t } = useI18n();
  const load = useTournaments();
  return (
    <>
      <h1>{t('page.tournaments.title')}</h1>
      <p className="lead">{t('tournaments.intro')}</p>
      <div className="actions">
        <Link to="/tournaments/new" className="button">
          {t('tournaments.create')}
        </Link>
      </div>
      <section className="card">
        <TournamentList load={load} />
      </section>
    </>
  );
}
