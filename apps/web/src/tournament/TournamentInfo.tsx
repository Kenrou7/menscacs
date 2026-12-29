import type { TournamentView } from '@menscacs/core';
import { useState } from 'react';
import { copyText } from '../components/clipboard';
import { Link } from '../components/Link';
import { useI18n, type MessageKey } from '../i18n';
import { rhythmLabel } from '../play/rhythm';
import { tournamentLink } from './display';
import { breakLabel, roundsLabel } from './labels';

/** Sistema, rondas o vueltas, ritmo, descanso, handicap, organizador y estado. */
export function TournamentInfo({ tournament }: { tournament: TournamentView }) {
  const { t } = useI18n();
  const { handicap } = tournament;
  const roundsKey = tournament.system === 'swiss' ? 'tournament.info.rounds' : 'tournament.info.cycles';
  return (
    <section className="card" aria-labelledby="tournament-info-title">
      <h2 id="tournament-info-title">{t('tournament.info.title')}</h2>
      <dl className="summary">
        <dt>{t('tournament.info.system')}</dt>
        <dd>{t(`tournament.system.${tournament.system}`)}</dd>
        <dt>{t(roundsKey)}</dt>
        <dd data-testid="tournament-rounds">{roundsLabel(tournament.system, tournament.rounds, t)}</dd>
        <dt>{t('tournament.info.rhythm')}</dt>
        <dd>
          {t('challenge.summary.rhythmValue', {
            label: rhythmLabel(tournament.timeControl, t),
            category: t(`category.${tournament.category}`),
          })}
        </dd>
        <dt>{t('tournament.info.break')}</dt>
        <dd>{breakLabel(tournament.breakMinutes, t)}</dd>
        <dt>{t('tournament.info.handicap')}</dt>
        <dd>
          {handicap
            ? t('challenge.summary.handicapValue', { percent: handicap.percentPerStep, elo: handicap.eloPerStep })
            : t('challenge.summary.handicapOff')}
        </dd>
        <dt>{t('tournament.info.organizer')}</dt>
        <dd>
          <Link to={`/player/${encodeURIComponent(tournament.organizer.username)}`}>{tournament.organizer.username}</Link>
        </dd>
        <dt>{t('tournament.info.status')}</dt>
        <dd data-testid="tournament-status">{t(`tournament.status.${tournament.status}`)}</dd>
      </dl>
    </section>
  );
}

/** El link del torneo para compartir, con botón para copiarlo. */
export function ShareLink({ id }: { id: string }) {
  const { t } = useI18n();
  const [copy, setCopy] = useState<MessageKey | null>(null);
  const link = tournamentLink(window.location.origin, id);
  return (
    <section className="card" aria-labelledby="tournament-share-title">
      <h2 id="tournament-share-title">{t('tournament.share.title')}</h2>
      <div className="field">
        <label htmlFor="tournament-link">{t('tournament.share.label')}</label>
        <div className="field-row">
          <input id="tournament-link" type="text" readOnly value={link} onFocus={(event) => event.target.select()} />
          <button
            type="button"
            className="button secondary"
            onClick={() => void copyText(link).then((ok) => setCopy(ok ? 'challenge.copied' : 'challenge.copyFailed'))}
          >
            {t('challenge.copy')}
          </button>
        </div>
      </div>
      <p role="status" className="hint">
        {copy ? t(copy) : ''}
      </p>
    </section>
  );
}
