import type { ClientMessage } from '@menscacs/core';
import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useI18n } from '../i18n';
import type { GameControls } from './actions';
import { claimKey } from './status';

interface GameActionsProps {
  controls: GameControls;
  offerDraw: boolean;
  onOfferDraw: (offer: boolean) => void;
  send: (message: ClientMessage) => void;
}

/** Abandonar (con confirmación), responder o reclamar tablas y ofrecerlas junto con la próxima jugada. */
export function GameActions({ controls, offerDraw, onOfferDraw, send }: GameActionsProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);

  if (!controls.canResign) return null;

  return (
    <section className="game-actions">
      {controls.incomingDraw && (
        <div className="notice" role="group" aria-labelledby="draw-offer-text" data-testid="draw-offer">
          <p id="draw-offer-text">{t('game.draw.incoming')}</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => send({ type: 'accept_draw' })}>
              {t('game.draw.accept')}
            </button>
            <button type="button" className="button secondary" onClick={() => send({ type: 'decline_draw' })}>
              {t('game.draw.decline')}
            </button>
          </div>
        </div>
      )}
      {controls.outgoingDraw && <p className="hint">{t('game.draw.outgoing')}</p>}
      {controls.claim && (
        <button type="button" className="button secondary" onClick={() => send({ type: 'claim_draw' })}>
          {t('game.draw.claim', { reason: t(claimKey(controls.claim)) })}
        </button>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={offerDraw}
          disabled={!controls.canOfferWithMove}
          onChange={(event) => onOfferDraw(event.target.checked)}
        />
        {t('game.draw.offerWithMove')}
      </label>
      <button type="button" className="button secondary" onClick={() => setConfirming(true)}>
        {t('game.resign')}
      </button>
      <ConfirmDialog
        open={confirming}
        title={t('game.resign.title')}
        body={t('game.resign.body')}
        confirmLabel={t('game.resign.confirm')}
        cancelLabel={t('game.resign.cancel')}
        onConfirm={() => {
          setConfirming(false);
          send({ type: 'resign' });
        }}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
