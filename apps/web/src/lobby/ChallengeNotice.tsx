import type { PublicLobbyEntry } from '@menscacs/core';
import { useState } from 'react';
import { Link } from '../components/Link';
import { declineGame } from '../game/api';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { rhythmLabel } from '../play/rhythm';
import { matchRoute } from '../router/routes';
import { browserFetch } from '../session/api';
import { useLobby } from './LobbyProvider';
import './lobby.css';

function Challenge({ entry }: { entry: PublicLobbyEntry }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function decline(): Promise<void> {
    setBusy(true);
    setFailed(false);
    const result = await declineGame(browserFetch, entry.gameId);
    // Si sale bien el aviso desaparece solo: el lobby avisa que el desafío ya no está.
    if (!result.ok) setFailed(true);
    setBusy(false);
  }

  return (
    <li className="challenge-notice" data-testid="challenge-notice">
      <p>
        {t('notice.challenge', {
          name: displayName(entry.creator.username, t),
          label: rhythmLabel(entry.timeControl, t),
          category: t(`category.${entry.category}`),
        })}
      </p>
      {failed && (
        <p role="alert" className="error">
          {t('notice.declineFailed')}
        </p>
      )}
      <div className="actions">
        <Link to={`/challenge/${encodeURIComponent(entry.gameId)}`} className="button">
          {t('notice.view')}
        </Link>
        <button type="button" className="button secondary" disabled={busy} onClick={() => void decline()}>
          {t('notice.decline')}
        </button>
      </div>
    </li>
  );
}

/** Desafíos recibidos, en cualquier página; en la propia pantalla del desafío ya se ve el detalle. */
export function ChallengeNotice({ pathname }: { pathname: string }) {
  const { t } = useI18n();
  const { incoming } = useLobby();
  const route = matchRoute(pathname);
  const pending = incoming.filter((entry) => !(route.name === 'challenge' && route.params.id === entry.gameId));

  // La región existe siempre para que los lectores de pantalla anuncien lo que aparece.
  return (
    <div aria-live="polite" className="notice-region">
      {pending.length > 0 && (
        <ul className="notice-list" aria-label={t('notice.region')}>
          {pending.map((entry) => (
            <Challenge key={entry.gameId} entry={entry} />
          ))}
        </ul>
      )}
    </div>
  );
}
