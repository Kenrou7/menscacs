import type { PlayerErrorCode, PlayerGamesPage, PlayerProfile } from '@menscacs/core';
import { request, type ApiResult, type FetchFn } from '../session/api';
import { gamesQuery, type HistoryFilters } from './history';

export type PlayerApiError = PlayerErrorCode | 'unexpected';

/** Perfil público de un jugador (se busca sin distinguir mayúsculas). */
export const fetchPlayer = (
  fetchFn: FetchFn,
  username: string,
): Promise<ApiResult<{ ok: true; player: PlayerProfile }, PlayerApiError>> =>
  request<{ ok: true; player: PlayerProfile }, PlayerErrorCode>(fetchFn, `/api/players/${encodeURIComponent(username)}`);

/** Una página de su historial, con los filtros ya aplicados. */
export const fetchPlayerGames = (
  fetchFn: FetchFn,
  username: string,
  filters: HistoryFilters,
  page: number,
): Promise<ApiResult<{ ok: true } & PlayerGamesPage, PlayerApiError>> =>
  request<{ ok: true } & PlayerGamesPage, PlayerErrorCode>(
    fetchFn,
    `/api/players/${encodeURIComponent(username)}/games${gamesQuery(filters, page)}`,
  );
