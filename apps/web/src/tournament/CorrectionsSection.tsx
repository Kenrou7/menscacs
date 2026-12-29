import type { TournamentLiveCorrection } from '@menscacs/core';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { formatCorrectionTime } from './crossDisplay';
import { resultLabel } from './liveDisplay';

/** Qué se corrigió, quién y cuándo; la más nueva primero. Solo aparece si hubo alguna. */
export function CorrectionsSection({ corrections }: { corrections: TournamentLiveCorrection[] }) {
  const { t, locale } = useI18n();
  if (corrections.length === 0) return null;
  return (
    <section className="card" aria-labelledby="tournament-corrections-title" data-testid="tournament-corrections">
      <h2 id="tournament-corrections-title">{t('tournament.corrections.title')}</h2>
      <ul className="tournament-corrections">
        {[...corrections].reverse().map((c) => (
          <li key={`${c.at}-${c.round}-${c.white}-${c.black}-${c.to}`} data-testid="correction-item">
            {t('tournament.corrections.line', {
              round: c.round,
              white: displayName(c.white, t),
              black: displayName(c.black, t),
              from: resultLabel(c.from) ?? '',
              to: resultLabel(c.to) ?? '',
              by: displayName(c.by, t),
              when: formatCorrectionTime(c.at, locale),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}
