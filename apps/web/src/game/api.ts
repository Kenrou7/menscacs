import type { CreateGameRequest, LiveErrorCode, LiveGameView } from '@menscacs/core';
import { post, request, type ApiResult, type FetchFn } from '../session/api';

export type GameApiError = LiveErrorCode | 'unexpected';
export type GameReply = { ok: true; id: string; game: LiveGameView };

/**
 * Crea una partida; el servidor devuelve el id para armar el link de invitación. Con `already_waiting`
 * el error trae `gameId`: el desafío con reloj que ya estaba esperando.
 */
export const createGame = (fetchFn: FetchFn, body: CreateGameRequest): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, '/api/games', body);

/** El desafiado rechaza el desafío. */
export const declineGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}/decline`);

/** El creador retira su partida mientras espera rival. */
export const cancelGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}/cancel`);

/** Acepta una invitación: solo una persona lo logra. */
export const joinGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}/join`);

/** Revancha de una partida terminada: devuelve la partida nueva, o la que ya armó el rival. */
export const rematchGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  post<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}/rematch`);

/** Una partida por su id, en el estado en que está (también las terminadas, para revisarlas). */
export const fetchGame = (fetchFn: FetchFn, id: string): Promise<ApiResult<GameReply, GameApiError>> =>
  request<GameReply, LiveErrorCode>(fetchFn, `/api/games/${encodeURIComponent(id)}`);
