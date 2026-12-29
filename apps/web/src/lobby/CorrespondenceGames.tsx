import type { MyCorrespondenceGame } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { formatDuration, msUntil } from '../game/deadline';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { useLobby } from './LobbyProvider';
import './lobby.css';

/** Los minutos son la unidad más fina que se muestra: alcanza con redibujar cada medio minuto. */
const NOW_INTERVAL_MS = 30_000;

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function CorrespondenceGame({ game, now }: { game: MyCorrespondenceGame; now: number }) {
  const { t } = useI18n();
  const opponent = displayName(game.opponent, t);
  return (
    <li className="open-game" data-testid="correspondence-game" data-my-turn={game.myTurn}>
      <div className="open-game-info">
        <span className="open-game-player">{t('correspondence.versus', { name: opponent })}</span>
        <span className={game.myTurn ? 'turn-tag turn-tag-mine' : 'turn-tag'} data-testid="correspondence-turn">
          {t(game.myTurn ? 'correspondence.yourTurn' : 'correspondence.theirTurn')}
        </span>
        <span>{t('correspondence.remaining', { time: formatDuration(msUntil(game.deadline, now, 0)) })}</span>
      </div>
      <Link
        to={`/game/${encodeURIComponent(game.gameId)}`}
        className={game.myTurn ? 'button' : 'button secondary'}
        aria-label={t('correspondence.openAria', { name: opponent })}
      >
        {t('correspondence.open')}
      </Link>
    </li>
  );
}

/** Tus partidas por correspondencia, con las que te tocan primero; sin cuenta o sin partidas no se muestra. */
export function CorrespondenceGames() {
  const { t } = useI18n();
  const { correspondence } = useLobby();
  const now = useNow(NOW_INTERVAL_MS);
  if (correspondence.length === 0) return null;
  return (
    <section className="card" aria-labelledby="correspondence-title">
      <h2 id="correspondence-title">{t('correspondence.title')}</h2>
      <ul className="open-games">
        {correspondence.map((game) => (
          <CorrespondenceGame key={game.gameId} game={game} now={now} />
        ))}
      </ul>
    </section>
  );
}
