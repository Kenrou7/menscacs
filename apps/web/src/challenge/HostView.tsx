import { useState } from 'react';
import type { LiveGameView } from '@menscacs/core';
import { copyText } from '../components/clipboard';
import { useI18n, type MessageKey } from '../i18n';
import { SummaryList } from './SummaryList';
import { creatorOf } from './summary';
import { WaitingView } from './WaitingView';

/**
 * Vista del creador mientras espera rival. Las abiertas y los desafíos por nombre van a la pantalla
 * de espera; la partida por link muestra el link para compartir y el resumen.
 */
export function HostView({ view }: { view: LiveGameView }) {
  return view.listed || view.invitee ? <WaitingView view={view} /> : <LinkView view={view} />;
}

function LinkView({ view }: { view: LiveGameView }) {
  const { t } = useI18n();
  const [copy, setCopy] = useState<MessageKey | null>(null);
  const host = creatorOf(view);
  const link = `${window.location.origin}/challenge/${encodeURIComponent(view.id)}`;

  async function copyLink(): Promise<void> {
    setCopy((await copyText(link)) ? 'challenge.copied' : 'challenge.copyFailed');
  }

  return (
    <>
      <h1>{t('challenge.host.title')}</h1>
      <section className="card">
        <p>{view.invitee ? t('challenge.host.inviteeShare', { name: view.invitee }) : t('challenge.host.share')}</p>
        <div className="field">
          <label htmlFor="invite-link">{t('challenge.host.linkLabel')}</label>
          <div className="field-row">
            <input id="invite-link" type="text" readOnly value={link} onFocus={(event) => event.target.select()} />
            <button type="button" className="button secondary" onClick={() => void copyLink()}>
              {t('challenge.copy')}
            </button>
          </div>
        </div>
        <p role="status" className="hint">
          {copy ? t(copy) : ''}
        </p>
        {host && (
          <SummaryList timeControl={view.timeControl} category={view.category} color={host.color} handicap={view.handicap} />
        )}
        <p>{view.invitee ? t('challenge.host.waitingInvitee', { name: view.invitee }) : t('challenge.host.waiting')}</p>
      </section>
    </>
  );
}
