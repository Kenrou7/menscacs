import type { Color, HandicapConfig, TimeCategory } from '@menscacs/core';
import { formatClock } from '../game/clockDisplay';
import { useI18n } from '../i18n';

interface SummaryListProps {
  label: string;
  category: TimeCategory;
  color: Color;
  handicap: HandicapConfig | null;
  /** Quién invita: solo lo ve el invitado. */
  creator?: { username: string; elo: number };
  /** Tiempo inicial de cada uno, en ms: solo lo ve el invitado. */
  times?: { you: number; creator: number };
}

/** Lo que se acordó para la partida: ritmo, color, tiempos y handicap. */
export function SummaryList({ label, category, color, handicap, creator, times }: SummaryListProps) {
  const { t } = useI18n();
  return (
    <dl className="summary">
      <dt>{t('challenge.summary.rhythm')}</dt>
      <dd>{t('challenge.summary.rhythmValue', { label, category: t(`category.${category}`) })}</dd>
      {creator && (
        <>
          <dt>{t('challenge.summary.creator')}</dt>
          <dd>{t('challenge.summary.creatorValue', { name: creator.username, elo: creator.elo })}</dd>
        </>
      )}
      <dt>{t('challenge.summary.yourColor')}</dt>
      <dd>{t(`play.color.${color}`)}</dd>
      {times && creator && (
        <>
          <dt>{t('challenge.summary.yourTime')}</dt>
          <dd data-testid="time-you">{formatClock(times.you)}</dd>
          <dt>{t('challenge.summary.creatorTime', { name: creator.username })}</dt>
          <dd data-testid="time-creator">{formatClock(times.creator)}</dd>
        </>
      )}
      <dt>{t('challenge.summary.handicap')}</dt>
      <dd>
        {handicap
          ? t('challenge.summary.handicapValue', { percent: handicap.percentPerStep, elo: handicap.eloPerStep })
          : t('challenge.summary.handicapOff')}
      </dd>
    </dl>
  );
}
