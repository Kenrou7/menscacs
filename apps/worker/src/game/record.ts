import type { LiveGameState, TimeCategory } from '@menscacs/core';

/** Elo declarado de cada usuario en la categoría; el que falta no figura (vale el Elo por defecto). */
export async function declaredElos(
  db: D1Database,
  userIds: string[],
  category: TimeCategory,
): Promise<Record<string, number>> {
  if (userIds.length === 0) return {};
  const marks = userIds.map((_, i) => `?${i + 2}`).join(', ');
  const { results } = await db
    .prepare(`SELECT user_id, elo FROM user_elo WHERE category = ?1 AND user_id IN (${marks})`)
    .bind(category, ...userIds)
    .all<{ user_id: string; elo: number }>();
  return Object.fromEntries(results.map((row) => [row.user_id, row.elo]));
}

/** Registra la partida terminada o anulada. Idempotente: el mismo id nunca se duplica. */
export async function recordGame(db: D1Database, state: LiveGameState): Promise<void> {
  const { white, black } = state.players;
  if (!white || !black || !state.startingMs || state.startedAt === null || state.endedAt === null) {
    throw new Error(`recordGame: la partida ${state.id} no empezó o no terminó`);
  }
  const moves = state.moves.map(({ san, uci, clockMs, spentMs }) => ({ san, uci, clockMs, spentMs }));
  await db
    .prepare(
      `INSERT INTO games (id, white_id, black_id, category, time_control, handicap, white_elo, black_elo,
         white_start_ms, black_start_ms, status, winner, reason, moves, created_at, started_at, ended_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
       ON CONFLICT(id) DO NOTHING`,
    )
    .bind(
      state.id,
      white.userId,
      black.userId,
      state.category,
      JSON.stringify(state.timeControl),
      state.handicap ? JSON.stringify(state.handicap) : null,
      white.elo,
      black.elo,
      state.startingMs.white,
      state.startingMs.black,
      state.status,
      state.result?.winner ?? null,
      state.result?.reason ?? 'no_first_move',
      JSON.stringify(moves),
      state.createdAt,
      state.startedAt,
      state.endedAt,
    )
    .run();
}
