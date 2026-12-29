import type { TournamentSystem } from '@menscacs/core';
import type { MessageKey, TranslateParams } from '../i18n';

type Translate = (key: MessageKey, params?: TranslateParams) => string;

/** "3 rondas" en suizo y "2 vueltas" en americano (el singular lleva su propio texto). */
export function roundsLabel(system: TournamentSystem, rounds: number, t: Translate): string {
  const unit = system === 'swiss' ? 'rounds' : 'cycles';
  return t(`tournament.${unit}.${rounds === 1 ? 'one' : 'many'}`, { count: rounds });
}

export const playersLabel = (count: number, t: Translate): string =>
  t(count === 1 ? 'tournament.players.one' : 'tournament.players.many', { count });

/** "Sin descanso" o "2 min". */
export const breakLabel = (minutes: number, t: Translate): string =>
  minutes === 0 ? t('tournament.break.none') : t('tournament.break.minutes', { count: minutes });
