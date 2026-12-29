import type { CreateTournamentRequest, TournamentApiErrorCode, TournamentSummary, TournamentView } from '@menscacs/core';
import { post, request, type ApiResult, type FetchFn } from '../session/api';

export type TournamentApiError = TournamentApiErrorCode | 'unexpected';
type Result<T> = Promise<ApiResult<T, TournamentApiError>>;

/** Acciones sobre un torneo que ya existe; todas devuelven el torneo actualizado. */
export type TournamentAction =
  | 'join'
  | 'leave'
  | 'close'
  | 'open'
  | 'remove'
  | 'rounds'
  | 'start'
  | 'withdraw'
  | 'correct';

export const fetchTournaments = (fetchFn: FetchFn): Result<{ ok: true; tournaments: TournamentSummary[] }> =>
  request<{ ok: true; tournaments: TournamentSummary[] }, TournamentApiErrorCode>(fetchFn, '/api/tournaments');

export const fetchTournament = (fetchFn: FetchFn, id: string): Result<{ ok: true; tournament: TournamentView }> =>
  request<{ ok: true; tournament: TournamentView }, TournamentApiErrorCode>(
    fetchFn,
    `/api/tournaments/${encodeURIComponent(id)}`,
  );

export const createTournament = (
  fetchFn: FetchFn,
  body: CreateTournamentRequest,
): Result<{ ok: true; id: string; tournament: TournamentView }> =>
  post<{ ok: true; id: string; tournament: TournamentView }, TournamentApiErrorCode>(fetchFn, '/api/tournaments', body);

export const runTournamentAction = (
  fetchFn: FetchFn,
  id: string,
  action: TournamentAction,
  body?: unknown,
): Result<{ ok: true; tournament: TournamentView }> =>
  post<{ ok: true; tournament: TournamentView }, TournamentApiErrorCode>(
    fetchFn,
    `/api/tournaments/${encodeURIComponent(id)}/${action}`,
    body,
  );
