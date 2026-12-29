import type { Color } from '@menscacs/core';
import { useI18n } from '../i18n';
import { deadlineRemainingMs, formatDuration } from './deadline';
import type { Snapshot } from './useLiveGame';
import { useTick } from './useTick';

/** Los minutos son la unidad más fina que se muestra: no hace falta redibujar cada décima. */
const TICK_MS = 15_000;

interface GameDeadlineProps {
  snapshot: Snapshot;
  color: Color;
}

/** En lugar del reloj: cuánto le queda del plazo a quien tiene el turno; el otro no muestra nada. */
export function GameDeadline({ snapshot, color }: GameDeadlineProps) {
  const { t } = useI18n();
  const { view, offset, receivedAt } = snapshot;
  const active = view.status === 'started' && view.turn === color && view.deadline !== null;
  const tick = useTick(active, TICK_MS);
  if (!active) return null;
  const ms = deadlineRemainingMs(view, Math.max(tick, receivedAt), offset);
  if (ms === null) return null;
  return (
    <span className="game-clock" data-testid={`deadline-${color}`} data-running={true}>
      <span className="visually-hidden">{t('game.deadline.label')} </span>
      {formatDuration(ms)}
    </span>
  );
}
