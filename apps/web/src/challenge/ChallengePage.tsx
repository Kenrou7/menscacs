import { useEffect } from 'react';
import type { LiveGameView } from '@menscacs/core';
import { Link } from '../components/Link';
import { colorOf } from '../game/actions';
import { useLiveGame } from '../game/useLiveGame';
import { useI18n } from '../i18n';
import { navigate, usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { useSession } from '../session/useSession';
import { GuestView } from './GuestView';
import { HostView } from './HostView';

function Message({ title, body, watch }: { title: string; body: string; watch?: { to: string; label: string } }) {
  return (
    <>
      <h1>{title}</h1>
      <p className="lead">{body}</p>
      {watch && (
        <div className="actions">
          <Link to={watch.to} className="button">
            {watch.label}
          </Link>
        </div>
      )}
    </>
  );
}

/** Estados de una invitación que todavía no es una partida: esperando, rechazada o cancelada. */
const PRE_GAME: readonly LiveGameView['status'][] = ['waiting', 'declined', 'cancelled'];

function LiveChallenge({ id }: { id: string }) {
  const { t } = useI18n();
  const session = useSession();
  const live = useLiveGame(id);
  const user = session.status === 'ready' ? session.info.user : null;
  const view = live.snapshot?.view ?? null;
  const mine = view ? colorOf(view, user?.username ?? null) : null;
  const started = view !== null && !PRE_GAME.includes(view.status);

  // Quien juega la partida (creador al llegar el rival, o invitado que aceptó) pasa a la pantalla de juego.
  // `force`: la pantalla de espera del creador frena la navegación interna, pero esta no es una salida.
  useEffect(() => {
    if (started && mine !== null) navigate(`/game/${encodeURIComponent(id)}`, { force: true });
  }, [started, mine, id]);

  if (live.notFound) return <Message title={t('challenge.notFound.title')} body={t('challenge.notFound.body')} />;
  if (!view || session.status === 'loading' || (started && mine !== null)) {
    return (
      <>
        <h1>{t('page.challenge.title')}</h1>
        <p role="status">{t('challenge.loading')}</p>
      </>
    );
  }
  if (view.status === 'declined') {
    return (
      <Message
        title={t('challenge.declined.title')}
        body={t('challenge.declined.body', { name: view.invitee ?? '' })}
      />
    );
  }
  if (view.status === 'cancelled') {
    return <Message title={t('challenge.cancelled.title')} body={t('challenge.cancelled.body')} />;
  }
  if (started) {
    const watch = { to: `/game/${encodeURIComponent(id)}`, label: t('challenge.taken.watch') };
    return <Message title={t('challenge.taken.title')} body={t('challenge.taken.body')} watch={watch} />;
  }
  return mine === null ? <GuestView view={view} user={user} /> : <HostView view={view} />;
}

/** `/challenge/:id`: el link de invitación; el creador lo comparte y el invitado lo acepta. */
export function ChallengePage() {
  const id = matchRoute(usePathname()).params.id ?? '';
  return <LiveChallenge key={id} id={id} />;
}
