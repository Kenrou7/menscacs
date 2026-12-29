import type { TimeCategory } from '../categories';
import type { DeclaredElo } from '../clock/handicap';
import type { ClockControl } from '../clock/time-control';
import type { Color } from '../game/types';
import { isTimeCategory } from '../account/elo';

export const PLAYER_GAMES_PAGE_SIZE = 20;
/** Tope de la página pedida: evita OFFSET enormes con un número inventado. */
export const PLAYER_GAMES_MAX_PAGE = 10_000;

export const PLAYER_OUTCOMES = ['win', 'loss', 'draw', 'aborted'] as const;
export type PlayerOutcome = (typeof PLAYER_OUTCOMES)[number];

export type PlayerErrorCode = 'invalid_query' | 'not_found';

/** Perfil público: solo el nombre y el Elo declarado; nunca el mail ni ids internos. */
export interface PlayerProfile {
  username: string;
  /** Elo resuelto: lo cargado o 1200. */
  elo: Record<TimeCategory, number>;
  /** Solo lo cargado, para distinguir "sin cargar" de un 1200 elegido. */
  declaredElo: DeclaredElo;
}

export interface PlayerGameEntry {
  id: string;
  /** Color con que jugó el dueño del perfil. */
  color: Color;
  opponent: { username: string; elo: number };
  /** Elo del dueño del perfil al empezar la partida. */
  elo: number;
  category: TimeCategory;
  timeControl: ClockControl;
  status: 'finished' | 'aborted';
  winner: Color | null;
  reason: string | null;
  outcome: PlayerOutcome;
  moveCount: number;
  endedAt: number;
}

export interface PlayerGamesPage {
  games: PlayerGameEntry[];
  page: number;
  hasMore: boolean;
}

export interface PlayerGamesQuery {
  page: number;
  result: PlayerOutcome | null;
  category: TimeCategory | null;
}

export type PlayerGamesQueryResult = { ok: true; value: PlayerGamesQuery } | { ok: false; error: 'invalid_query' };

/** Resultado de una partida desde el punto de vista de quien jugó con `color`. */
export function outcomeFor(color: Color, status: 'finished' | 'aborted', winner: Color | null): PlayerOutcome {
  if (status === 'aborted') return 'aborted';
  if (winner === null) return 'draw';
  return winner === color ? 'win' : 'loss';
}

const isOutcome = (value: string): value is PlayerOutcome => (PLAYER_OUTCOMES as readonly string[]).includes(value);

function parsePage(raw: string | null): number | null {
  if (raw === null || raw === '') return 1;
  if (!/^\d+$/.test(raw)) return null;
  const page = Number(raw);
  return page >= 1 && page <= PLAYER_GAMES_MAX_PAGE ? page : null;
}

/** Un valor ausente o vacío es "sin filtro"; uno desconocido (`undefined`) es error. */
function parseFilter<T extends string>(raw: string | null, valid: (value: string) => value is T): T | null | undefined {
  if (raw === null || raw === '') return null;
  return valid(raw) ? raw : undefined;
}

/** Acepta cualquier `URLSearchParams`: el core no depende de DOM ni de Node. */
export function parsePlayerGamesQuery(params: { get(name: string): string | null }): PlayerGamesQueryResult {
  const page = parsePage(params.get('page'));
  const result = parseFilter(params.get('result'), isOutcome);
  const category = parseFilter(params.get('category'), isTimeCategory);
  if (page === null || result === undefined || category === undefined) return { ok: false, error: 'invalid_query' };
  return { ok: true, value: { page, result, category } };
}
