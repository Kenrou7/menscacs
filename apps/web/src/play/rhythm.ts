import type { TimeControl } from '@menscacs/core';
import type { MessageKey, TranslateParams } from '../i18n';

type Translate = (key: MessageKey, params?: TranslateParams) => string;

/** `5+3`: minutos base y segundos de incremento. */
export const clockLabel = (tc: { baseMinutes: number; incrementSeconds: number }): string =>
  `${tc.baseMinutes}+${tc.incrementSeconds}`;

/** El ritmo como se muestra: `5+3` con reloj y "3 días por jugada" por correspondencia. */
export function rhythmLabel(tc: TimeControl, t: Translate): string {
  if (tc.kind === 'clock') return clockLabel(tc);
  return t(tc.daysPerMove === 1 ? 'rhythm.day' : 'rhythm.days', { count: tc.daysPerMove });
}
