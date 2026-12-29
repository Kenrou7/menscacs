import type { AuthErrorCode } from '@menscacs/core';
import { jsonNoStore } from './http';

const STATUS: Record<AuthErrorCode, number> = {
  invalid_body: 400,
  invalid_username: 400,
  invalid_elo: 400,
  invalid_preferences: 400,
  invalid_name: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  username_taken: 409,
  username_already_set: 409,
  google_disabled: 503,
  rate_limited: 429,
};

export function fail(error: AuthErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}

/** Origen público: la Pages Function reenvía la request original, así que coincide con el del navegador. */
export function originOf(request: Request): string {
  return new URL(request.url).origin;
}

/** Defensa CSRF extra a SameSite: si el navegador manda Origin, tiene que ser el propio. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin === null || origin === originOf(request);
}

export async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const text = await request.text();
  if (text === '') return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}
