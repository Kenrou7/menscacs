import { TIME_CATEGORIES, type PlayerProfile } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { browserFetch } from '../session/api';
import { fetchPlayer } from './api';
import { HistorySection } from './HistorySection';
import './player.css';

type Load = { state: 'loading' } | { state: 'notFound' } | { state: 'error' } | { state: 'ready'; player: PlayerProfile };

function usePlayer(username: string): Load {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  useEffect(() => {
    let cancelled = false;
    void fetchPlayer(browserFetch, username).then((result) => {
      if (cancelled) return;
      if (result.ok) setLoad({ state: 'ready', player: result.value.player });
      else setLoad({ state: result.error === 'not_found' ? 'notFound' : 'error' });
    });
    return () => {
      cancelled = true;
    };
  }, [username]);
  return load;
}

function EloSection({ player }: { player: PlayerProfile }) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby="player-elo-title">
      <h2 id="player-elo-title">{t('player.elo.title')}</h2>
      <p className="hint">{t('player.elo.help')}</p>
      <dl className="player-elo">
        {TIME_CATEGORIES.map((category) => (
          <div key={category} className="player-elo-row" data-testid={`player-elo-${category}`}>
            <dt>{t(`category.${category}`)}</dt>
            <dd>
              {player.elo[category]}
              {player.declaredElo[category] === undefined && <span className="hint"> ({t('player.elo.unset')})</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Profile({ username }: { username: string }) {
  const { t } = useI18n();
  const load = usePlayer(username);
  if (load.state === 'notFound') {
    return (
      <>
        <h1>{t('player.notFound.title')}</h1>
        <p className="lead">{t('player.notFound.body')}</p>
        <Link to="/" className="button secondary">
          {t('nav.home')}
        </Link>
      </>
    );
  }
  if (load.state !== 'ready') {
    return (
      <>
        <h1>{username}</h1>
        {load.state === 'loading' ? (
          <p role="status">{t('player.loading')}</p>
        ) : (
          <p className="error" role="alert">
            {t('player.error')}
          </p>
        )}
      </>
    );
  }
  return (
    <>
      <h1>{load.player.username}</h1>
      <EloSection player={load.player} />
      <HistorySection username={load.player.username} />
    </>
  );
}

/** `/player/:username`: público; el `key` reinicia filtros y página al pasar de un jugador a otro. */
export function PlayerPage() {
  const username = matchRoute(usePathname()).params.username ?? '';
  return <Profile key={username} username={username} />;
}
