import { useState } from 'react';
import { DEFAULT_ELO, type LiveGameView, type SessionInfo } from '@menscacs/core';
import { Link } from '../components/Link';
import { declineGame, joinGame, type GameApiError } from '../game/api';
import { useI18n, type MessageKey } from '../i18n';
import { navigate } from '../router/navigation';
import { browserFetch } from '../session/api';
import { loginPath, onboardingPath } from '../session/returnTo';
import { SummaryList } from './SummaryList';
import { inviteRole, summarizeInvite } from './summary';

const ACCEPT_ERRORS: Partial<Record<GameApiError, MessageKey>> = {
  game_full: 'challenge.error.game_full',
  not_invited: 'challenge.error.not_invited',
  declined: 'challenge.error.declined',
  cancelled: 'challenge.error.cancelled',
};

/** Qué falta para poder aceptar: ingresar, elegir nombre o nada. */
type Gate = 'login' | 'name' | 'ready';

function gateOf(user: SessionInfo['user']): Gate {
  if (!user) return 'login';
  return user.username ? 'ready' : 'name';
}

/** Vista de quien recibe la invitación: ve ritmo, color y tiempos antes de aceptar. */
export function GuestView({ view, user }: { view: LiveGameView; user: SessionInfo['user'] }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const gate = gateOf(user);
  const guestElo = user?.elo[view.category] ?? DEFAULT_ELO;
  const summary = summarizeInvite(view, guestElo);
  if (!summary) return null;
  const role = inviteRole(view, user?.username ?? null);
  // Con cuenta y nombre, un desafío ajeno no se puede aceptar; sin cuenta puede ser para quien va a ingresar.
  const blocked = role === 'other' && Boolean(user?.username);
  const next = `/challenge/${encodeURIComponent(view.id)}`;
  // Sin cuenta se calcula con el Elo por defecto: si hay handicap, los tiempos pueden cambiar al ingresar.
  const approximate = user === null && view.handicap !== null;

  async function accept(): Promise<void> {
    setBusy(true);
    setFailure(null);
    const result = await joinGame(browserFetch, view.id);
    setBusy(false);
    if (!result.ok) return setFailure(ACCEPT_ERRORS[result.error] ?? 'challenge.error.generic');
    navigate(`/game/${encodeURIComponent(view.id)}`);
  }

  async function decline(): Promise<void> {
    setBusy(true);
    setFailure(null);
    const result = await declineGame(browserFetch, view.id);
    setBusy(false);
    // Si sale bien, el estado "rechazado" llega por la conexión de la partida y cambia la pantalla.
    if (!result.ok) setFailure('challenge.declineFailed');
  }

  return (
    <>
      <h1>{t(view.invitee ? 'challenge.guest.titleChallenged' : 'challenge.guest.title')}</h1>
      <section className="card">
        <SummaryList
          timeControl={summary.timeControl}
          category={summary.category}
          color={summary.guestColor}
          handicap={summary.handicap}
          creator={summary.creator}
          times={summary.times && { you: summary.times.guest, creator: summary.times.creator }}
        />
        {approximate && <p className="hint">{t('challenge.summary.eloNote')}</p>}
        {role === 'other' && <p>{t('challenge.invitedOnly', { name: view.invitee ?? '' })}</p>}
        {gate === 'name' && <p>{t('challenge.needName')}</p>}
        {failure && (
          <p role="alert" className="error">
            {t(failure)}
          </p>
        )}
        <div className="actions">
          {gate === 'login' && (
            <Link to={loginPath(next)} className="button">
              {t('challenge.loginToAccept')}
            </Link>
          )}
          {gate === 'name' && (
            <Link to={onboardingPath(next)} className="button">
              {t('nav.chooseName')}
            </Link>
          )}
          {gate === 'ready' && !blocked && (
            <button type="button" className="button" disabled={busy} onClick={() => void accept()}>
              {busy ? t('challenge.accepting') : t('challenge.accept')}
            </button>
          )}
          {gate === 'ready' && role === 'invitee' && (
            <button type="button" className="button secondary" disabled={busy} onClick={() => void decline()}>
              {t('challenge.decline')}
            </button>
          )}
        </div>
      </section>
    </>
  );
}
