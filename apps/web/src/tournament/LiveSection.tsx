import type { TournamentView } from '@menscacs/core';
import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { Countdown } from './Countdown';
import { canWithdraw } from './liveDisplay';
import type { ActionRunner } from './useTournament';
import type { LiveSnapshot } from './useTournamentLive';

interface LiveSectionProps {
  tournament: TournamentView;
  snapshot: LiveSnapshot;
  runner: ActionRunner;
}

/** Ronda en curso, cuenta regresiva del descanso, acceso a la propia partida y retiro. */
export function LiveSection({ tournament, snapshot, runner }: LiveSectionProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const { live } = snapshot;
  const myGame = live.viewer.currentGameId;
  return (
    <section className="card" aria-labelledby="tournament-live-title" data-testid="tournament-live">
      <h2 id="tournament-live-title">{t('tournament.live.title')}</h2>
      <p data-testid="tournament-round">{t('tournament.live.round', { round: live.round, total: live.totalRounds })}</p>
      <p role="status" data-testid="tournament-phase">
        {t(`tournament.live.phase.${live.phase}`)}
      </p>
      {live.phase === 'break' && <Countdown snapshot={snapshot} label="tournament.live.countdown" />}
      {live.viewer.withdrawn && <p>{t('tournament.live.withdrawn')}</p>}
      <div className="actions">
        {myGame !== null && (
          <Link to={`/game/${encodeURIComponent(myGame)}`} className="button" data-testid="my-game-link">
            {t('tournament.live.myGame')}
          </Link>
        )}
        {canWithdraw(tournament.viewer.joined, live) && (
          <button
            type="button"
            className="button secondary"
            disabled={runner.busy}
            data-testid="withdraw-button"
            onClick={() => setConfirming(true)}
          >
            {t('tournament.live.withdraw')}
          </button>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('tournament.live.withdraw.confirmTitle')}
        body={t('tournament.live.withdraw.confirmBody')}
        confirmLabel={t('tournament.live.withdraw.confirm')}
        cancelLabel={t('tournament.cancel')}
        onConfirm={() => {
          setConfirming(false);
          void runner.run('withdraw');
        }}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
