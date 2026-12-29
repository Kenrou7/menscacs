import type { TimeCategory } from '../categories';
import type { DeclaredElo } from '../clock/handicap';
import { isTimeCategory, isValidDeclaredElo, validateDeclaredElo } from './elo';
import { validatePreferences, type StoredPreferences } from './preferences';
import { validateUsername } from './username';

/** Lo que el servidor cuenta de la sesión. Nunca incluye el mail. */
export interface SessionInfo {
  user: {
    username: string | null;
    /** Elo resuelto: lo cargado o 1200. */
    elo: Record<TimeCategory, number>;
    /** Solo lo cargado, para distinguir "sin cargar" de un 1200 elegido. */
    declaredElo: DeclaredElo;
    preferences: StoredPreferences;
  } | null;
  googleEnabled: boolean;
  testLoginEnabled: boolean;
}

export type AuthErrorCode =
  | 'invalid_body'
  | 'invalid_username'
  | 'invalid_elo'
  | 'invalid_preferences'
  | 'invalid_name'
  | 'username_taken'
  | 'username_already_set'
  | 'unauthorized'
  | 'forbidden'
  | 'google_disabled'
  | 'rate_limited'
  | 'not_found';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: AuthErrorCode };

export interface UsernameRequest {
  username: string;
  elo: DeclaredElo;
}

/** `null` en una categoría borra el Elo cargado (vuelve a 1200). Lo que no viene no se toca. */
export interface SettingsRequest {
  elo?: Partial<Record<TimeCategory, number | null>>;
  preferences?: StoredPreferences;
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

export function parseSettingsRequest(body: unknown): ParseResult<SettingsRequest> {
  const record = asRecord(body);
  if (!record) return { ok: false, error: 'invalid_body' };
  const value: SettingsRequest = {};
  if (record.elo !== undefined) {
    const eloRecord = asRecord(record.elo);
    if (!eloRecord) return { ok: false, error: 'invalid_elo' };
    const elo: Partial<Record<TimeCategory, number | null>> = {};
    for (const [category, item] of Object.entries(eloRecord)) {
      if (!isTimeCategory(category) || (item !== null && !isValidDeclaredElo(item))) {
        return { ok: false, error: 'invalid_elo' };
      }
      elo[category] = item;
    }
    value.elo = elo;
  }
  if (record.preferences !== undefined) {
    const preferences = validatePreferences(record.preferences);
    if (!preferences.ok) return preferences;
    value.preferences = preferences.value;
  }
  return { ok: true, value };
}
