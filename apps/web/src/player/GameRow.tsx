import type { PlayerGameEntry } from '@menscacs/core';
import { Link } from '../components/Link';
import { PlayerLink } from '../components/PlayerLink';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { rhythmLabel } from '../play/rhythm';
import { formatEndedAt, outcomeKey, reasonKey } from './history';

/** Una partida del historial, vista desde el jugador del perfil. Nada depende solo del color. */
export function GameRow({ entry }: { entry: PlayerGameEntry }) {
  const { t, locale } = useI18n();
  const outcome = t(outcomeKey(entry.outcome));
  const opponent = displayName(entry.opponent.username, t);
  return (
    <li className="history-game" data-testid="player-game" data-outcome={entry.outcome}>
      <div className="history-game-info">
        <p className="history-game-result">
          <strong>{outcome}</strong> · {t(reasonKey(entry))}
        </p>
        <p>
          {t('player.game.versus')} <PlayerLink username={entry.opponent.username} />{' '}
          {t('player.game.opponentElo', { elo: entry.opponent.elo })} · {t(entry.color === 'white' ? 'player.game.white' : 'player.game.black')}
        </p>
        <p className="hint">
          {rhythmLabel(entry.timeControl, t)} · {t(`category.${entry.category}`)} · {t('player.game.moves', { count: entry.moveCount })} ·{' '}
          {formatEndedAt(entry.endedAt, locale)}
        </p>
      </div>
      <Link
        to={`/game/${encodeURIComponent(entry.id)}`}
        className="button secondary"
        aria-label={t('player.game.viewAria', { opponent, outcome })}
      >
        {t('player.game.view')}
      </Link>
    </li>
  );
}
