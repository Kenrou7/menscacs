import type { AuthErrorCode, SessionInfo, SettingsRequest, UsernameRequest } from '@menscacs/core';

export type ApiError = AuthErrorCode | 'unexpected';
export type ApiResult<T> = { ok: true; value: T } | { ok: false; error: ApiError };

export type FetchFn = typeof fetch;

/** El `fetch` del navegador, tomado al usarlo (así los tests pueden reemplazarlo). */
export const browserFetch: FetchFn = (input, init) => fetch(input, init);

async function failure(response: Response): Promise<{ ok: false; error: ApiError }> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === 'string') return { ok: false, error: body.error as AuthErrorCode };
  } catch {
    // Cuerpo que no es JSON (por ejemplo una página de error del proxy): error genérico.
  }
  return { ok: false, error: 'unexpected' };
}

async function request<T>(fetchFn: FetchFn, path: string, init?: RequestInit): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetchFn(path, init);
  } catch {
    return { ok: false, error: 'unexpected' };
  }
  if (!response.ok) return failure(response);
  return { ok: true, value: (await response.json()) as T };
}

function post<T>(fetchFn: FetchFn, path: string, body?: unknown): Promise<ApiResult<T>> {
  return request<T>(fetchFn, path, {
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

export const testLogin = (fetchFn: FetchFn, name?: string): Promise<ApiResult<SessionInfo>> =>
  post<SessionInfo>(fetchFn, '/api/auth/test-login', name ? { name } : undefined);
