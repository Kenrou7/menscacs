import type { AnalysisErrorCode, SavedAnalysis } from '@menscacs/core';
import { request, type ApiResult, type FetchFn } from '../session/api';

export type AnalysisApiError = AnalysisErrorCode | 'unexpected';

const path = (id: string): string => `/api/games/${encodeURIComponent(id)}/analysis`;

/** Lo que guardó quien está en sesión para esta partida; `null` si no guardó nada. */
export const fetchAnalysis = (
  fetchFn: FetchFn,
  id: string,
): Promise<ApiResult<{ ok: true; analysis: SavedAnalysis | null }, AnalysisApiError>> =>
  request<{ ok: true; analysis: SavedAnalysis | null }, AnalysisErrorCode>(fetchFn, path(id));

/** `keepalive` deja que el envío termine aunque la página se esté cerrando. */
export const saveAnalysis = (
  fetchFn: FetchFn,
  id: string,
  saved: SavedAnalysis,
  options: { keepalive?: boolean } = {},
): Promise<ApiResult<{ ok: true }, AnalysisApiError>> =>
  request<{ ok: true }, AnalysisErrorCode>(fetchFn, path(id), {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(saved),
    keepalive: options.keepalive ?? false,
  });
