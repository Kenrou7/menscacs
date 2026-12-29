import type { PublicLobbyEntry } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { rhythmLabel } from '../play/rhythm';
import { canAccept, guestColorOf, newestFirst } from './entries';
import { useLobby } from './LobbyProvider';
import './lobby.css';

function OpenGame({ entry }: { entry: PublicLobbyEntry }) {
  const { t } = useI18n();
  const creator = displayName(entry.creator.username, t);
  return (
    <li className="open-game" data-testid="open-game">
      <div className="open-game-info">
        <span className="open-game-player">
          {t('lobby.entry.player', { name: creator, elo: entry.creator.elo })}
        </span>
        <span>{t('lobby.entry.rhythm', { label: rhythmLabel(entry.timeControl, t), category: t(`category.${entry.category}`) })}</span>
        <span>{t('lobby.entry.yourColor', { color: t(`play.color.${guestColorOf(entry)}`) })}</span>
        {entry.handicap && <span>{t('lobby.entry.handicap')}</span>}
      </div>
      {canAccept(entry) ? (
        <Link
          to={`/challenge/${encodeURIComponent(entry.gameId)}`}
          className="button"
          aria-label={t('lobby.entry.playAgainst', { name: creator })}
        >
          {t('lobby.entry.play')}
        </Link>
      ) : (
        <span className="open-game-tag">{t('lobby.entry.mine')}</span>
      )}
    </li>
  );
}

/** Lista en vivo de partidas abiertas: se ve sin cuenta y se actualiza sin recargar. */
export function OpenGames() {
  const { t } = useI18n();
  const { open, status } = useLobby();
  return (
    <section className="card" aria-labelledby="open-games-title">
      <h2 id="open-games-title">{t('lobby.title')}</h2>
      {status === 'reconnecting' && <p className="hint">{t('lobby.reconnecting')}</p>}
      {open.length === 0 ? (
        <p className="hint">{t('lobby.empty')}</p>
      ) : (
        <ul className="open-games">
          {newestFirst(open).map((entry) => (
            <OpenGame key={entry.gameId} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}
