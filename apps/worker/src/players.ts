import {
  deletedUserName,
  outcomeFor,
  parsePlayerGamesQuery,
  PLAYER_GAMES_PAGE_SIZE,
  resolveDeclaredElo,
  type Color,
  type PlayerErrorCode,
  type PlayerGameEntry,
  type PlayerGamesPage,
  type PlayerGamesQuery,
  type TimeCategory,
  type TimeControl,
} from '@menscacs/core';
import type { Env } from './env';
import { jsonNoStore } from './http';
import { findUserByUsername, loadEloMap } from './users';

const STATUS: Record<PlayerErrorCode, number> = { invalid_query: 400, not_found: 404 };

const ROUTE = /^\/api\/players\/([^/]+)(\/games)?$/;

/** Una partida del jugador `?1`, con los filtros `?4` (categoría) y `?5` (resultado) opcionales. */
const GAMES_SQL = `
  SELECT g.id, g.white_id, g.category, g.time_control, g.white_elo, g.black_elo, g.status, g.winner, g.reason,
         json_array_length(g.moves) AS move_count, g.ended_at, w.username AS white_name, b.username AS black_name
  FROM games g
  JOIN users w ON w.id = g.white_id
  JOIN users b ON b.id = g.black_id
  WHERE (g.white_id = ?1 OR g.black_id = ?1)
    AND (?4 IS NULL OR g.category = ?4)
    AND (?5 IS NULL
      OR (?5 = 'win' AND ((g.white_id = ?1 AND g.winner = 'white') OR (g.black_id = ?1 AND g.winner = 'black')))
      OR (?5 = 'loss' AND ((g.white_id = ?1 AND g.winner = 'black') OR (g.black_id = ?1 AND g.winner = 'white')))
      OR (?5 = 'draw' AND g.status = 'finished' AND g.winner IS NULL)
      OR (?5 = 'aborted' AND g.status = 'aborted'))
  ORDER BY g.ended_at DESC, g.id DESC
  LIMIT ?2 OFFSET ?3`;

interface GameRow {
  id: string;
  white_id: string;
  category: TimeCategory;
  time_control: string;
  white_elo: number;
  black_elo: number;
  status: 'finished' | 'aborted';
  winner: Color | null;
  reason: string | null;
  move_count: number;
  ended_at: number;
  /** NULL si la cuenta se eliminó. */
  white_name: string | null;
  black_name: string | null;
}

function fail(error: PlayerErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}

function toEntry(row: GameRow, userId: string): PlayerGameEntry {
  const color: Color = row.white_id === userId ? 'white' : 'black';
  const mine = color === 'white';
  return {
    id: row.id,
    color,
    opponent: mine
      ? { username: row.black_name ?? deletedUserName(), elo: row.black_elo }
      : { username: row.white_name ?? deletedUserName(), elo: row.white_elo },
    elo: mine ? row.white_elo : row.black_elo,
    category: row.category,
    timeControl: JSON.parse(row.time_control) as TimeControl,
    status: row.status,
    winner: row.winner,
    reason: row.reason,
    outcome: outcomeFor(color, row.status, row.winner),
    moveCount: row.move_count,
    endedAt: row.ended_at,
  };
}

async function loadGames(db: D1Database, userId: string, query: PlayerGamesQuery): Promise<PlayerGamesPage> {
  const offset = (query.page - 1) * PLAYER_GAMES_PAGE_SIZE;
  const { results } = await db
    .prepare(GAMES_SQL)
    // Se pide una de más para saber si hay otra página sin contar todo.
    .bind(userId, PLAYER_GAMES_PAGE_SIZE + 1, offset, query.category, query.result)
    .all<GameRow>();
  const games = results.slice(0, PLAYER_GAMES_PAGE_SIZE).map((row) => toEntry(row, userId));
  return { games, page: query.page, hasMore: results.length > PLAYER_GAMES_PAGE_SIZE };
}

function decodeName(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/** `GET /api/players/:username` y `/games`; públicos. Devuelve null si la ruta no es de este módulo. */
export async function handlePlayers(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const match = ROUTE.exec(url.pathname);
  if (!match || request.method !== 'GET') return null;
  const name = decodeName(match[1] ?? '');
  const user = name === null ? null : await findUserByUsername(env.DB, name);
  if (!user) return fail('not_found');
  if (match[2] === undefined) {
    const declaredElo = await loadEloMap(env.DB, user.id);
    return jsonNoStore({ ok: true, player: { username: user.username, elo: resolveDeclaredElo(declaredElo), declaredElo } });
  }
  const query = parsePlayerGamesQuery(url.searchParams);
  if (!query.ok) return fail(query.error);
  return jsonNoStore({ ok: true, ...(await loadGames(env.DB, user.id, query.value)) });
}
