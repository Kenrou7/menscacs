import { randomToken, sha256Base64url } from './crypto';
import { parseCookies, serializeCookie } from './http';
import type { UserProfile } from './users';

export const SESSION_COOKIE = 'menscacs_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Set-Cookie que borra la cookie de sesión del navegador. */
export const clearSessionCookie = (): string => serializeCookie(SESSION_COOKIE, '', { maxAge: 0 });

/** Crea la sesión y devuelve el token; en D1 queda solo su hash. */
export async function createSession(db: D1Database, userId: string, now: number): Promise<string> {
  const token = randomToken(32);
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256Base64url(token), userId, now, now + SESSION_TTL_SECONDS * 1000)
    .run();
  return token;
}

export function sessionToken(request: Request): string | null {
  return parseCookies(request.headers.get('cookie'))[SESSION_COOKIE] ?? null;
}

/** El usuario dueño del token, o null si no existe o venció. */
export async function userForToken(db: D1Database, token: string, now: number): Promise<UserProfile | null> {
  return db
    .prepare(
      `SELECT u.id AS id, u.username AS username FROM sessions s
       JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(await sha256Base64url(token), now)
    .first<UserProfile>();
}

/** El usuario de la sesión de la cookie, o null si falta, no existe o venció. */
export async function sessionUser(db: D1Database, request: Request, now: number): Promise<UserProfile | null> {
  const token = sessionToken(request);
  return token ? userForToken(db, token, now) : null;
}

export async function deleteSession(db: D1Database, token: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256Base64url(token)).run();
}
