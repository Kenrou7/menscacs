import type { MatchResult, TournamentCrossCell } from '@menscacs/core';
import type { Locale, MessageKey } from '../i18n';
import { formatPoints } from './liveDisplay';

/** Resultados que puede elegir el organizador, en el orden en que se muestran. */
export const CORRECTION_CHOICES: readonly MatchResult[] = ['white', 'draw', 'black'];

/** Lo que obtuvo quien está en la fila, dicho con palabras. */
export function crossOutcomeKey(score: TournamentCrossCell['score']): MessageKey {
  if (score === 1) return 'tournament.cross.outcome.win';
  return score === 0.5 ? 'tournament.cross.outcome.draw' : 'tournament.cross.outcome.loss';
}

/** Lo que se ve en la celda: `1`, `½` o `0`, y un asterisco si se dio por retiro, sin partida. */
export function crossCellText(cell: TournamentCrossCell): string {
  return `${formatPoints(cell.score)}${cell.gameId === null ? '*' : ''}`;
}

/** La frase que leen los lectores de pantalla; las de retiro no tienen partida que ver. */
export const crossCellAriaKey = (cell: TournamentCrossCell): MessageKey =>
  cell.gameId === null ? 'tournament.cross.cell.forfeit' : 'tournament.cross.cell.aria';

/** Fecha y hora cortas de una corrección, en el idioma de la interfaz. */
export function formatCorrectionTime(ms: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms));
}
