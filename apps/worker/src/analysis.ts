import {
  ANALYSIS_MAX_BYTES,
  analysisBytes,
  parseSavedAnalysis,
  restoreAnalysis,
  type AnalysisErrorCode,
  type SavedAnalysis,
} from '@menscacs/core';
import type { Deps, Env } from './env';
import { jsonNoStore } from './http';
import { readJson, sameOrigin } from './request';
import { sessionUser } from './sessions';

const STATUS: Record<AnalysisErrorCode, number> = {
  invalid_body: 400,
  invalid_analysis: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  not_finished: 409,
  analysis_too_large: 413,
};

const ROUTE = /^\/api\/games\/([A-Za-z0-9_-]{8,32})\/analysis$/;

function fail(error: AnalysisErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}

/** Sesión con nombre de usuario elegido, como en el resto de las acciones de cuenta. */
async function ownerOf(request: Request, env: Env, deps: Deps): Promise<string | Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  if (!user) return fail('unauthorized');
  return user.username ? user.id : fail('forbidden');
}

async function loadAnalysis(userId: string, gameId: string, env: Env): Promise<Response> {
  const row = await env.DB.prepare('SELECT data FROM analyses WHERE user_id = ?1 AND game_id = ?2')
    .bind(userId, gameId)
    .first<{ data: string }>();
  // Solo se lee la fila de quien pregunta: lo de otros usuarios nunca llega acá.
  return jsonNoStore({ ok: true, analysis: row ? (JSON.parse(row.data) as SavedAnalysis) : null });
}

async function saveAnalysis(userId: string, gameId: string, request: Request, env: Env, deps: Deps): Promise<Response> {
  const body = await readJson(request);
  const parsed = parseSavedAnalysis(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  const saved = parsed.value;
  if (analysisBytes(saved) > ANALYSIS_MAX_BYTES) return fail('analysis_too_large');
  const game = await env.DB.prepare('SELECT status, moves FROM games WHERE id = ?1')
    .bind(gameId)
    .first<{ status: string; moves: string }>();
  if (!game) return fail('not_found');
  if (game.status !== 'finished') return fail('not_finished');
  if (!restoreAnalysis(JSON.parse(game.moves) as { uci: string }[], saved).ok) return fail('invalid_analysis');
  // Sin variantes no hay nada que guardar: se borra la fila en vez de dejar un documento vacío.
  const statement =
    saved.moves.length === 0
      ? env.DB.prepare('DELETE FROM analyses WHERE user_id = ?1 AND game_id = ?2').bind(userId, gameId)
      : env.DB.prepare(
          `INSERT INTO analyses (user_id, game_id, data, updated_at) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT(user_id, game_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        ).bind(userId, gameId, JSON.stringify(saved), deps.now());
  await statement.run();
  return jsonNoStore({ ok: true });
}

/** `GET` y `PUT /api/games/:id/analysis`; devuelve null si la ruta no es de este módulo. */
export async function handleAnalysis(request: Request, env: Env, deps: Deps): Promise<Response | null> {
  const gameId = ROUTE.exec(new URL(request.url).pathname)?.[1];
  if (gameId === undefined || (request.method !== 'GET' && request.method !== 'PUT')) return null;
  if (request.method === 'PUT' && !sameOrigin(request)) return fail('forbidden');
  const owner = await ownerOf(request, env, deps);
  if (owner instanceof Response) return owner;
  return request.method === 'GET' ? loadAnalysis(owner, gameId, env) : saveAnalysis(owner, gameId, request, env, deps);
}
