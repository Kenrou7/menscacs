import { useState } from 'react';
import type { LiveGameView } from '@menscacs/core';
import { useI18n, type MessageKey } from '../i18n';
import { SummaryList } from './SummaryList';
import { creatorOf } from './summary';
import { clockLabel } from '../play/form';

/** Pega el texto en el portapapeles; `false` si el navegador no lo permite. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Vista del creador: el link para compartir y el resumen mientras espera rival. */
export function HostView({ view }: { view: LiveGameView }) {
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
          <SummaryList label={clockLabel(view.timeControl)} category={view.category} color={host.color} handicap={view.handicap} />
        )}
        <p>{view.invitee ? t('challenge.host.waitingInvitee', { name: view.invitee }) : t('challenge.host.waiting')}</p>
      </section>
    </>
  );
}
