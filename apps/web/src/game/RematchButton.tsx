import { useState } from 'react';
import { useI18n } from '../i18n';
import { navigate } from '../router/navigation';
import { browserFetch } from '../session/api';
import { rematchPath } from './actions';
import { rematchGame } from './api';

/** Pide la revancha; el servidor devuelve la partida nueva (o la que ya armó el rival) y se va a ella. */
export function RematchButton({ gameId }: { gameId: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function rematch(): Promise<void> {
    setBusy(true);
    setFailed(false);
    const result = await rematchGame(browserFetch, gameId);
    setBusy(false);
    if (!result.ok) return setFailed(true);
    navigate(rematchPath(result.value.game));
  }

  return (
    <>
      <button type="button" className="button" disabled={busy} data-testid="rematch-button" onClick={() => void rematch()}>
        {t('game.rematch')}
      </button>
      {failed && (
        <p role="alert" className="error" data-testid="rematch-error">
          {t('game.rematch.error')}
        </p>
      )}
    </>
  );
}
