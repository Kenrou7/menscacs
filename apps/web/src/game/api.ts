import type { CreateGameRequest, LiveErrorCode, LiveGameView } from '@menscacs/core';
import { post, type ApiResult, type FetchFn } from '../session/api';

export type GameApiError = LiveErrorCode | 'unexpected';
export type GameReply = { ok: true; id: string; game: LiveGameView };

/** Crea una partida con reloj; el servidor devuelve el id para armar el link de invitación. */
export const createGame = (fetchFn: FetchFn, body: CreateGameRequest): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, '/api/games', body);

/** El desafiado rechaza el desafío. */
export const declineGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}/decline`);

/** Acepta una invitación: solo una persona lo logra. */
export const joinGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}/join`);
