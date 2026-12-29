import { useI18n } from '../i18n';
import { firstMoveRemainingMs, formatClock } from './clockDisplay';
import type { Snapshot } from './useLiveGame';
import { useTick } from './useTick';

/** Cuenta regresiva del plazo de la primera jugada de blancas; no se muestra si no corresponde. */
export function FirstMoveNotice({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useI18n();
  const { view, offset, receivedAt } = snapshot;
  const active = view.status === 'started' && view.firstMoveDeadline !== null;
  const tick = useTick(active);
  const ms = firstMoveRemainingMs(view, Math.max(tick, receivedAt), offset);
  if (ms === null) return null;
  return (
    <p className="hint" data-testid="first-move-notice">
      {t('game.firstMove', { time: formatClock(ms) })}
    </p>
  );
}
