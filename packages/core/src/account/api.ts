import type { TimeCategory } from '../categories';
import type { DeclaredElo } from '../clock/handicap';
import { validateDeclaredElo } from './elo';
import { validateUsername } from './username';

/** Lo que el servidor cuenta de la sesión. Nunca incluye el mail. */
export interface SessionInfo {
  user: { username: string | null; elo: Record<TimeCategory, number> } | null;
  googleEnabled: boolean;
  testLoginEnabled: boolean;
}

export type AuthErrorCode =
  | 'invalid_body'
  | 'invalid_username'
  | 'invalid_elo'
  | 'invalid_name'
  | 'username_taken'
  | 'username_already_set'
  | 'unauthorized'
  | 'forbidden'
  | 'google_disabled'
  | 'not_found';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: AuthErrorCode };

export interface UsernameRequest {
  username: string;
  elo: DeclaredElo;
}

export interface TestLoginRequest {
  name?: string;
}

function asRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export function parseUsernameRequest(body: unknown): ParseResult<UsernameRequest> {
  const record = asRecord(body);
  if (!record) return { ok: false, error: 'invalid_body' };
  const username = validateUsername(record.username);
  if (!username.ok) return username;
  if (record.elo === undefined) return { ok: true, value: { username: username.value, elo: {} } };
  const elo = validateDeclaredElo(record.elo);
  if (!elo.ok) return elo;
  return { ok: true, value: { username: username.value, elo: elo.value } };
}

/** El cuerpo puede faltar; si trae `name`, tiene que ser texto (después se valida como nombre). */
export function parseTestLoginRequest(body: unknown): ParseResult<TestLoginRequest> {
  if (body === undefined || body === null) return { ok: true, value: {} };
  const record = asRecord(body);
  if (!record) return { ok: false, error: 'invalid_body' };
  if (record.name === undefined) return { ok: true, value: {} };
  if (typeof record.name !== 'string') return { ok: false, error: 'invalid_name' };
  return { ok: true, value: { name: record.name } };
}
