import type { Deps, Env } from './env';
import { jsonNoStore } from './http';
import { fail } from './request';
import { clearSessionCookie, sessionUser } from './sessions';

/**
 * Borra los datos personales en un solo batch (transaccional). La fila de `users` se conserva sin mail,
 * identidad de Google ni nombre: las partidas y los torneos siguen apuntando a ella y se muestran como
 * "Usuario eliminado". Las inscripciones solo se sacan de los torneos que no empezaron.
 */
function deletionStatements(db: D1Database, userId: string, now: number): D1PreparedStatement[] {
  return [
    db.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(userId),
    db.prepare('DELETE FROM user_elo WHERE user_id = ?1').bind(userId),
    db.prepare('DELETE FROM user_preferences WHERE user_id = ?1').bind(userId),
    db.prepare('DELETE FROM analyses WHERE user_id = ?1').bind(userId),
    db
      .prepare(
        `DELETE FROM tournament_players WHERE user_id = ?1
           AND tournament_id IN (SELECT id FROM tournaments WHERE status IN ('registration', 'closed'))`,
      )
      .bind(userId),
    db
      .prepare(
        `UPDATE users SET google_sub = NULL, email = NULL, username = NULL, username_lower = NULL, deleted_at = ?2
         WHERE id = ?1 AND deleted_at IS NULL`,
      )
      .bind(userId, now),
  ];
}

/** `DELETE /api/account`: exige sesión (con o sin nombre elegido) y borra la cuenta. */
export async function deleteAccount(request: Request, env: Env, deps: Deps): Promise<Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  if (!user) return fail('unauthorized');
  await env.DB.batch(deletionStatements(env.DB, user.id, deps.now()));
  return jsonNoStore({ ok: true }, 200, [clearSessionCookie()]);
}
