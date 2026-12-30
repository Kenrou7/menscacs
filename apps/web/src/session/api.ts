import type { AuthErrorCode, SessionInfo, SettingsRequest, UsernameRequest } from '@menscacs/core';

export type ApiError = AuthErrorCode | 'unexpected';
/**
 * `E` es el conjunto de códigos de error del servidor (siempre incluye `unexpected`).
 * `gameId` acompaña a algunos errores de partidas (`already_waiting`): la partida a la que remiten.
 */
export type ApiResult<T, E extends string = ApiError> =
  | { ok: true; value: T }
  | { ok: false; error: E; gameId?: string };

export type FetchFn = typeof fetch;

/** El `fetch` del navegador, tomado al usarlo (así los tests pueden reemplazarlo). */
export const browserFetch: FetchFn = (input, init) => fetch(input, init);

async function failure<E extends string>(response: Response): Promise<ApiResult<never, E | 'unexpected'>> {
  try {
    const body = (await response.json()) as { error?: unknown; gameId?: unknown };
    if (typeof body.error === 'string') {
      const gameId = typeof body.gameId === 'string' ? { gameId: body.gameId } : {};
      return { ok: false, error: body.error as E, ...gameId };
    }
  } catch {
    // Cuerpo que no es JSON (por ejemplo una página de error del proxy): error genérico.
  }
  return { ok: false, error: 'unexpected' };
}

export async function request<T, E extends string = ApiError>(
  fetchFn: FetchFn,
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T, E | 'unexpected'>> {
  let response: Response;
  try {
    response = await fetchFn(path, init);
  } catch {
    return { ok: false, error: 'unexpected' };
  }
  if (!response.ok) return failure(response);
  return { ok: true, value: (await response.json()) as T };
}

export function post<T, E extends string = ApiError>(
  fetchFn: FetchFn,
  path: string,
  body?: unknown,
): Promise<ApiResult<T, E | 'unexpected'>> {
  return request<T, E>(fetchFn, path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const fetchSession = (fetchFn: FetchFn): Promise<ApiResult<SessionInfo>> =>
  request<SessionInfo>(fetchFn, '/api/auth/me');

export const chooseUsername = (fetchFn: FetchFn, body: UsernameRequest): Promise<ApiResult<SessionInfo>> =>
  post<SessionInfo>(fetchFn, '/api/auth/username', body);

export const saveSettings = (fetchFn: FetchFn, body: SettingsRequest): Promise<ApiResult<SessionInfo>> =>
  post<SessionInfo>(fetchFn, '/api/account/settings', body);

export const logout = (fetchFn: FetchFn): Promise<ApiResult<{ ok: true }>> =>
  post<{ ok: true }>(fetchFn, '/api/auth/logout');

/** Borra la cuenta y sus datos personales; no se puede deshacer. */
export const deleteAccount = (fetchFn: FetchFn): Promise<ApiResult<{ ok: true }>> =>
  request<{ ok: true }>(fetchFn, '/api/account', { method: 'DELETE' });

export const testLogin = (fetchFn: FetchFn, name?: string): Promise<ApiResult<SessionInfo>> =>
  post<SessionInfo>(fetchFn, '/api/auth/test-login', name ? { name } : undefined);
