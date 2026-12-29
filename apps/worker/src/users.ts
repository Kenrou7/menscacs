import {
  isTimeCategory,
  normalizeUsername,
  resolveDeclaredElo,
  validatePreferences,
  type DeclaredElo,
  type SessionInfo,
  type StoredPreferences,
} from '@menscacs/core';
import { randomToken } from './crypto';

export interface UserProfile {
  id: string;
  username: string | null;
}

export type ClaimResult = 'ok' | 'taken' | 'already_set';

const USERNAME_UNIQUE = /UNIQUE constraint failed: users\.username_lower/;

/** D1 y SQLite informan la violación de unicidad solo en el texto del error. */
function isUsernameTaken(error: unknown): boolean {
  return error instanceof Error && USERNAME_UNIQUE.test(error.message);
}

/** Busca por nombre sin distinguir mayúsculas; solo hay nombre si ya eligió uno. */
export async function findUserByUsername(db: D1Database, username: string): Promise<{ id: string; username: string } | null> {
  return db
    .prepare('SELECT id, username FROM users WHERE username_lower = ?1')
    .bind(normalizeUsername(username))
    .first<{ id: string; username: string }>();
}

/** Alta o ingreso por la cuenta de Google; seguro ante dos ingresos simultáneos. */
export async function upsertGoogleUser(
  db: D1Database,
  identity: { sub: string; email: string | null },
  now: number,
): Promise<string> {
  const row = await db
    .prepare(
      `INSERT INTO users (id, google_sub, email, created_at) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email
       RETURNING id`,
    )
    .bind(randomToken(16), identity.sub, identity.email, now)
    .first<{ id: string }>();
  if (!row) throw new Error('upsertGoogleUser: la base no devolvió el usuario');
  return row.id;
}

/** Usuario de prueba sin cuenta de Google. Con `name` válido y libre ya queda con ese nombre. */
export async function createTestUser(db: D1Database, name: string | null, now: number): Promise<string> {
  const id = randomToken(16);
  if (name !== null) {
    const result = await db
      .prepare(
        `INSERT INTO users (id, username, username_lower, created_at)
         SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM users WHERE username_lower = ?3)`,
      )
      .bind(id, name, normalizeUsername(name), now)
      .run();
    if (result.meta.changes > 0) return id;
  }
  await db.prepare('INSERT INTO users (id, created_at) VALUES (?1, ?2)').bind(id, now).run();
  return id;
}

/**
 * Fija el nombre y el Elo en un solo batch (transaccional). El UPDATE condicional hace
 * atómico el "no se cambia"; la unicidad la garantiza el índice, no una lectura previa.
 */
export async function claimUsername(
  db: D1Database,
  userId: string,
  username: string,
  elo: DeclaredElo,
): Promise<ClaimResult> {
  const lower = normalizeUsername(username);
  const statements = [
    db
      .prepare('UPDATE users SET username = ?1, username_lower = ?2 WHERE id = ?3 AND username IS NULL')
      .bind(username, lower, userId),
    ...Object.entries(elo).map(([category, value]) =>
      db
        .prepare(
          `INSERT OR REPLACE INTO user_elo (user_id, category, elo)
           SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1 AND username_lower = ?4)`,
        )
        .bind(userId, category, value, lower),
    ),
  ];
  try {
    const [update] = await db.batch(statements);
    return update && update.meta.changes > 0 ? 'ok' : 'already_set';
  } catch (error) {
    if (isUsernameTaken(error)) return 'taken';
    throw error;
  }
}

export async function loadEloMap(db: D1Database, userId: string): Promise<DeclaredElo> {
  const { results } = await db
    .prepare('SELECT category, elo FROM user_elo WHERE user_id = ?1')
    .bind(userId)
    .all<{ category: string; elo: number }>();
  const elo: DeclaredElo = {};
  for (const row of results) if (isTimeCategory(row.category)) elo[row.category] = row.elo;
  return elo;
}

/** Solo lo que el usuario guardó; las columnas en NULL no aparecen. */
export async function loadPreferences(db: D1Database, userId: string): Promise<StoredPreferences> {
  const row = await db
    .prepare('SELECT theme, locale, sound FROM user_preferences WHERE user_id = ?1')
    .bind(userId)
    .first<{ theme: string | null; locale: string | null; sound: number | null }>();
  if (!row) return {};
  // Los valores pasaron por validatePreferences al guardarse; se revalidan por si la fila se tocó a mano.
  const parsed = validatePreferences({
    ...(row.theme === null ? {} : { theme: row.theme }),
    ...(row.locale === null ? {} : { locale: row.locale }),
    ...(row.sound === null ? {} : { sound: row.sound === 1 }),
  });
  return parsed.ok ? parsed.value : {};
}

/** La respuesta pública de sesión: sin mail ni ids internos. */
export async function buildSessionInfo(
  db: D1Database,
  user: UserProfile | null,
  flags: { googleEnabled: boolean; testLoginEnabled: boolean },
): Promise<SessionInfo> {
  if (!user) return { user: null, ...flags };
  const declaredElo = await loadEloMap(db, user.id);
  const preferences = await loadPreferences(db, user.id);
  return { user: { username: user.username, elo: resolveDeclaredElo(declaredElo), declaredElo, preferences }, ...flags };
}
