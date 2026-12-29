import { parseSettingsRequest, type SettingsRequest } from '@menscacs/core';
import { deleteAccount } from './account-delete';
import { flags, type Deps, type Env } from './env';
import { jsonNoStore } from './http';
import { fail, readJson, sameOrigin } from './request';
import { sessionUser } from './sessions';
import { buildSessionInfo } from './users';

/**
 * Todo el pedido va en un solo batch (transaccional). Lo que no viene no se toca: en las
 * preferencias el COALESCE conserva la columna existente cuando el valor nuevo es NULL.
 */
function settingsStatements(db: D1Database, userId: string, request: SettingsRequest, now: number): D1PreparedStatement[] {
  const statements = Object.entries(request.elo ?? {}).map(([category, elo]) =>
    elo === null || elo === undefined
      ? db.prepare('DELETE FROM user_elo WHERE user_id = ?1 AND category = ?2').bind(userId, category)
      : db
          .prepare(
            `INSERT INTO user_elo (user_id, category, elo) VALUES (?1, ?2, ?3)
             ON CONFLICT(user_id, category) DO UPDATE SET elo = excluded.elo`,
          )
          .bind(userId, category, elo),
  );
  const { theme, locale, sound } = request.preferences ?? {};
  if (theme !== undefined || locale !== undefined || sound !== undefined) {
    statements.push(
      db
        .prepare(
          `INSERT INTO user_preferences (user_id, theme, locale, sound, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT(user_id) DO UPDATE SET
             theme = COALESCE(excluded.theme, theme),
             locale = COALESCE(excluded.locale, locale),
             sound = COALESCE(excluded.sound, sound),
             updated_at = excluded.updated_at`,
        )
        .bind(userId, theme ?? null, locale ?? null, sound === undefined ? null : Number(sound), now),
    );
  }
  return statements;
}

async function saveSettings(request: Request, env: Env, deps: Deps): Promise<Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  if (!user) return fail('unauthorized');
  // Igual que el resto de la cuenta, hace falta haber elegido el nombre de usuario.
  if (!user.username) return fail('forbidden');
  const body = await readJson(request);
  const parsed = parseSettingsRequest(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  const statements = settingsStatements(env.DB, user.id, parsed.value, deps.now());
  if (statements.length > 0) await env.DB.batch(statements);
  return jsonNoStore(await buildSessionInfo(env.DB, user, flags(env)));
}

/** Rutas de `/api/account/*`; devuelve null si la ruta no es de este módulo. */
export async function handleAccount(request: Request, env: Env, deps: Deps): Promise<Response | null> {
  const route = `${request.method} ${new URL(request.url).pathname}`;
  if (route === 'POST /api/account/settings') {
    return sameOrigin(request) ? saveSettings(request, env, deps) : fail('forbidden');
  }
  if (route === 'DELETE /api/account') {
    return sameOrigin(request) ? deleteAccount(request, env, deps) : fail('forbidden');
  }
  return null;
}
