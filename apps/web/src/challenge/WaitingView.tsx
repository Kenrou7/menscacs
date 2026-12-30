import { useEffect, useState } from 'react';
import type { LiveGameView } from '@menscacs/core';
import { Board } from '../board/Board';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { cancelGame } from '../game/api';
import { useI18n } from '../i18n';
import { blockNavigation, navigate } from '../router/navigation';
import { browserFetch } from '../session/api';
import { SummaryList } from './SummaryList';
import { creatorOf } from './summary';

/** Sin reaccionar: el tablero de la espera es solo para mirar. */
const NO_MOVES: never[] = [];
const ignoreMove = (): void => undefined;

/**
 * Avisa antes de perder lo que se espera: frena los links internos y el atrás/adelante (`onLeave`
 * recibe el destino) y le pide al navegador que confirme al cerrar o recargar. Si igual se va,
 * el lobby retira la partida solo a los pocos segundos. Sin `enabled` no hace nada.
 */
function useLeaveGuard(enabled: boolean, onLeave: (to: string) => void): void {
  useEffect(() => {
    if (!enabled) return;
    const release = blockNavigation(onLeave);
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      release();
      window.removeEventListener('beforeunload', warn);
    };
  }, [enabled, onLeave]);
}

/**
 * Espera de quien creó una partida abierta o un desafío: el tablero esperando rival y un botón para
 * cancelar. Con reloj, irse de la página pide confirmar y cancela la partida; por correspondencia la
 * partida sigue esperando (dura 14 días), así que irse no la toca.
 */
export function WaitingView({ view }: { view: LiveGameView }) {
  const { t } = useI18n();
  const host = creatorOf(view);
  const withClock = view.timeControl.kind === 'clock';
  // Destino que quedó frenado y espera la confirmación; null si no se está yendo.
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useLeaveGuard(withClock, setLeavingTo);

  async function cancelAndGo(to: string): Promise<void> {
    setBusy(true);
    setFailed(false);
    const result = await cancelGame(browserFetch, view.id);
    setBusy(false);
    if (!result.ok) {
      setLeavingTo(null);
      return setFailed(true);
    }
    navigate(to, { force: true });
  }

  if (!host) return null;
  return (
    <>
      <h1>
        {view.invitee ? t('challenge.waiting.titleInvitee', { name: view.invitee }) : t('challenge.waiting.titleOpen')}
      </h1>
      <Board
        fen={view.fen}
        orientation={host.color}
        legalMoves={NO_MOVES}
        interactive={false}
        onMove={ignoreMove}
      />
      <section className="card">
        <p role="status">{view.invitee ? t('challenge.host.waitingInvitee', { name: view.invitee }) : t('challenge.host.waiting')}</p>
        <SummaryList timeControl={view.timeControl} category={view.category} color={host.color} handicap={view.handicap} />
        {!withClock && <p className="hint">{t('challenge.waiting.correspondenceNote')}</p>}
        {failed && (
          <p role="alert" className="error">
            {t('challenge.waiting.cancelFailed')}
          </p>
        )}
        <div className="actions">
          <button type="button" className="button secondary" disabled={busy} onClick={() => void cancelAndGo('/play')}>
            {busy ? t('challenge.waiting.cancelling') : t('challenge.waiting.cancel')}
          </button>
        </div>
      </section>
      <ConfirmDialog
        open={leavingTo !== null}
        title={t('challenge.waiting.leave.title')}
        body={t('challenge.waiting.leave.body')}
        confirmLabel={t('challenge.waiting.leave.confirm')}
        cancelLabel={t('challenge.waiting.leave.stay')}
        onConfirm={() => leavingTo !== null && void cancelAndGo(leavingTo)}
        onCancel={() => setLeavingTo(null)}
      />
    </>
  );
}
