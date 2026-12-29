import { useI18n, type MessageKey } from '../i18n';
import { useTick } from '../game/useTick';
import { countdownMs, formatCountdown } from './liveDisplay';
import type { LiveSnapshot } from './useTournamentLive';

/** Cuenta regresiva hasta la ronda siguiente; `role="timer"` no anuncia cada segundo a los lectores de pantalla. */
export function Countdown({ snapshot, label }: { snapshot: LiveSnapshot; label: MessageKey }) {
  const { t } = useI18n();
  const { live, offset, receivedAt } = snapshot;
  const tick = useTick(live.phase === 'break', 250);
  const ms = countdownMs(live, Math.max(tick, receivedAt), offset);
  return (
    <p role="timer" className="tournament-countdown" data-testid="tournament-countdown">
      {t(label, { time: formatCountdown(ms) })}
    </p>
  );
}
