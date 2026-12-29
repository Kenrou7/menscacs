import type { Color } from '@menscacs/core';
import { useI18n } from '../i18n';
import { formatClock, isLowTime, remainingMs } from './clockDisplay';
import type { Snapshot } from './useLiveGame';
import { useTick } from './useTick';

interface GameClockProps {
  snapshot: Snapshot;
  color: Color;
}

/** Reloj de un color. El que corre se marca con una flecha y un borde grueso, no solo con color. */
export function GameClock({ snapshot, color }: GameClockProps) {
  const { t } = useI18n();
  const { view, offset, receivedAt } = snapshot;
  const running = view.status === 'started' && view.clock?.running === color;
  const tick = useTick(running);
  // Nunca antes del instante en que llegó el estado: evita un salto cuando el reloj pasa a correr.
  const ms = remainingMs(view, color, Math.max(tick, receivedAt), offset);
  const name = t(color === 'white' ? 'player.white' : 'player.black');
  return (
    <span
      className="game-clock"
      role="timer"
      aria-label={t(running ? 'game.clock.labelRunning' : 'game.clock.label', { color: name })}
      data-testid={`clock-${color}`}
      data-running={running}
      data-low={isLowTime(ms)}
    >
      {formatClock(ms)}
    </span>
  );
}
