import { isTimeCategory, PLAYER_OUTCOMES, type Locale, type PlayerGameEntry, type PlayerOutcome, type ResultReason, type TimeCategory } from '@menscacs/core';
import { endedKey } from '../game/status';
import type { MessageKey } from '../i18n';

/** Filtros del historial; la cadena vacía es "todos". */
export interface HistoryFilters {
  result: PlayerOutcome | '';
  category: TimeCategory | '';
}

export const NO_FILTERS: HistoryFilters = { result: '', category: '' };

export const hasFilters = (filters: HistoryFilters): boolean => filters.result !== '' || filters.category !== '';

export const RESULT_OPTIONS: readonly PlayerOutcome[] = PLAYER_OUTCOMES;

/** Query de `/api/players/:username/games`; lo que está en "todos" no se manda. */
export function gamesQuery(filters: HistoryFilters, page: number): string {
  const params = new URLSearchParams({ page: String(page) });
  if (filters.result !== '') params.set('result', filters.result);
  if (filters.category !== '') params.set('category', filters.category);
  return `?${params.toString()}`;
}

/** Valor de un `<select>` de resultado: `''` si no es uno conocido. */
export const parseResultOption = (value: string): HistoryFilters['result'] =>
  (PLAYER_OUTCOMES as readonly string[]).includes(value) ? (value as PlayerOutcome) : '';

export const parseCategoryOption = (value: string): HistoryFilters['category'] => (isTimeCategory(value) ? value : '');

const OUTCOME_KEYS: Record<PlayerOutcome, MessageKey> = {
  win: 'player.outcome.win',
  loss: 'player.outcome.loss',
  draw: 'player.outcome.draw',
  aborted: 'player.outcome.aborted',
};

const FILTER_KEYS: Record<PlayerOutcome, MessageKey> = {
  win: 'player.filter.win',
  loss: 'player.filter.loss',
  draw: 'player.filter.draw',
  aborted: 'player.filter.aborted',
};

/** Texto de la opción del filtro de resultado (en plural: "Ganadas"). */
export const filterKey = (outcome: PlayerOutcome): MessageKey => FILTER_KEYS[outcome];

export const outcomeKey =(outcome: PlayerOutcome): MessageKey => OUTCOME_KEYS[outcome];

/** El motivo de la partida con las mismas frases que muestra la partida misma. */
export function reasonKey(entry: PlayerGameEntry): MessageKey {
  const result = entry.status === 'finished' ? { winner: entry.winner, reason: entry.reason as ResultReason } : null;
  return endedKey(entry.status, result);
}

/** Fecha y hora cortas en el idioma de la interfaz. */
export function formatEndedAt(ms: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
}
