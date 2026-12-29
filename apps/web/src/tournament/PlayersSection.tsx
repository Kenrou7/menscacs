import type { TournamentView } from '@menscacs/core';
import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';

interface PlayersSectionProps {
  tournament: TournamentView;
  /** Con esta función cada inscripto lleva su botón de sacar (con confirmación). */
  onRemove: ((username: string) => void) | undefined;
  busy: boolean;
}

/** Los inscriptos en el orden inicial, con su número de orden y su Elo. */
export function PlayersSection({ tournament, onRemove, busy }: PlayersSectionProps) {
  const { t } = useI18n();
  const [pending, setPending] = useState<string | null>(null);
  const { players, status, category } = tournament;
  return (
    <section className="card" aria-labelledby="tournament-players-title">
      <h2 id="tournament-players-title">{t('tournament.players.title')}</h2>
      <p className="hint">
        {status === 'started' || status === 'finished'
          ? t('tournament.players.helpStarted')
          : t('tournament.players.help', { category: t(`category.${category}`) })}
      </p>
      {players.length === 0 ? (
        <p>{t('tournament.players.empty')}</p>
      ) : (
        <ol className="tournament-players" data-testid="tournament-players">
          {players.map((player) => (
            <li key={player.username} className="tournament-player" data-testid="tournament-player">
              <Link to={`/player/${encodeURIComponent(player.username)}`}>{player.username}</Link>
              <span className="hint">{t('tournament.players.elo', { elo: player.elo })}</span>
              {onRemove && (
                <button
                  type="button"
                  className="button secondary tournament-remove"
                  disabled={busy}
                  aria-label={t('tournament.remove.aria', { name: player.username })}
                  onClick={() => setPending(player.username)}
                >
                  {t('tournament.remove')}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <ConfirmDialog
        open={pending !== null}
        title={t('tournament.remove.confirmTitle', { name: pending ?? '' })}
        body={t('tournament.remove.confirmBody', { name: pending ?? '' })}
        confirmLabel={t('tournament.remove.confirm')}
        cancelLabel={t('tournament.cancel')}
        onConfirm={() => {
          if (pending !== null) onRemove?.(pending);
          setPending(null);
        }}
        onCancel={() => setPending(null)}
      />
    </section>
  );
}
