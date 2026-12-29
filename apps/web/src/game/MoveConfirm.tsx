import { useI18n } from '../i18n';
import { announceMove } from '../board/announce';
import type { TentativeMove } from './tentative';

interface MoveConfirmProps {
  tentative: TentativeMove;
  disabled: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Por correspondencia, la jugada elegida espera acá hasta confirmarla o cancelarla. */
export function MoveConfirm({ tentative, disabled, onConfirm, onCancel }: MoveConfirmProps) {
  const { t } = useI18n();
  return (
    <div className="notice" role="group" aria-label={t('game.confirm.group')} data-testid="move-confirm">
      <p>{t('game.confirm.prompt', { move: announceMove(tentative.san, t) })}</p>
      <div className="actions">
        <button type="button" className="button" disabled={disabled} onClick={onConfirm} data-testid="move-confirm-send">
          {t('game.confirm.send')}
        </button>
        <button type="button" className="button secondary" onClick={onCancel} data-testid="move-confirm-cancel">
          {t('game.confirm.cancel')}
        </button>
      </div>
    </div>
  );
}
