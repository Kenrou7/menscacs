import type { LiveEntry } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { rhythmLabel } from '../play/rhythm';
import { recentLiveFirst } from './entries';
import { useLobby } from './LobbyProvider';
import './lobby.css';

function LiveGame({ entry }: { entry: LiveEntry }) {
  const { t } = useI18n();
  const whiteName = displayName(entry.white.username, t);
  const blackName = displayName(entry.black.username, t);
  const white = t('lobby.entry.player', { name: whiteName, elo: entry.white.elo });
  const black = t('lobby.entry.player', { name: blackName, elo: entry.black.elo });
  return (
    <li className="open-game" data-testid="live-game">
      <div className="open-game-info">
        <span className="open-game-player">{t('live.entry.players', { white, black })}</span>
        <span>{t('lobby.entry.rhythm', { label: rhythmLabel(entry.timeControl, t), category: t(`category.${entry.category}`) })}</span>
        {entry.handicap && <span>{t('lobby.entry.handicap')}</span>}
      </div>
      <Link
        to={`/game/${encodeURIComponent(entry.gameId)}`}
        className="button secondary"
        aria-label={t('live.entry.watchAria', { white: whiteName, black: blackName })}
      >
        {t('live.entry.watch')}
      </Link>
    </li>
  );
}

/** Partidas en curso: se ven sin cuenta y entran y salen sin recargar. */
export function LiveGames() {
  const { t } = useI18n();
  const { live } = useLobby();
  return (
    <section className="card" aria-labelledby="live-games-title">
      <h2 id="live-games-title">{t('live.title')}</h2>
      {live.length === 0 ? (
        <p className="hint">{t('live.empty')}</p>
      ) : (
        <ul className="open-games">
          {recentLiveFirst(live).map((entry) => (
            <LiveGame key={entry.gameId} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}
