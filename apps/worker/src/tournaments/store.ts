import {
  DEFAULT_ELO,
  TOURNAMENT_LIST_LIMIT,
  categoryOf,
  deletedUserName,
  type CreateTournamentRequest,
  type TournamentStatus,
} from '@menscacs/core';

/** Fila de `tournaments` con el organizador ya resuelto a su nombre. */
export interface TournamentRow {
  id: string;
  organizer_id: string;
  organizer_name: string;
  name: string;
  system: 'round-robin' | 'swiss';
  rounds: number;
  time_control: string;
  category: string;
  break_minutes: number;
  handicap: string | null;
  status: TournamentStatus;
  created_at: number;
  started_at: number | null;
}

export interface SummaryRow extends TournamentRow {
  player_count: number;
}

/** Un inscripto (`username` es la marca de cuenta eliminada si la borró). `elo` ya es el que corresponde: el congelado si empezó, si no el declarado actual. */
export interface PlayerRow {
  user_id: string;
  username: string;
  joined_at: number;
  seed: number | null;
  elo: number;
}

const TOURNAMENT_SELECT = `
  SELECT t.id, t.organizer_id, COALESCE(u.username, '${deletedUserName()}') AS organizer_name, t.name, t.system, t.rounds, t.time_control,
         t.category, t.break_minutes, t.handicap, t.status, t.created_at, t.started_at`;
const TOURNAMENT_FROM = 'FROM tournaments t JOIN users u ON u.id = t.organizer_id';

export async function insertTournament(
  db: D1Database,
  args: { id: string; organizerId: string; request: CreateTournamentRequest; now: number },
): Promise<void> {
  const { id, organizerId, request, now } = args;
  await db
    .prepare(
      `INSERT INTO tournaments (id, organizer_id, name, system, rounds, time_control, category, break_minutes, handicap, status, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'registration', ?10)`,
    )
    .bind(
      id,
      organizerId,
      request.name,
      request.system,
      request.rounds,
      JSON.stringify(request.timeControl),
      categoryOf(request.timeControl),
      request.breakMinutes,
      request.handicap === null ? null : JSON.stringify(request.handicap),
      now,
    )
    .run();
}

export function findTournament(db: D1Database, id: string): Promise<TournamentRow | null> {
  return db.prepare(`${TOURNAMENT_SELECT} ${TOURNAMENT_FROM} WHERE t.id = ?1`).bind(id).first<TournamentRow>();
}

/** Los no terminados, los más recientes primero. */
export async function listTournaments(db: D1Database): Promise<SummaryRow[]> {
  const { results } = await db
    .prepare(
      `${TOURNAMENT_SELECT},
         (SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id = t.id) AS player_count
       ${TOURNAMENT_FROM}
       WHERE t.status != 'finished'
       ORDER BY t.created_at DESC, t.id DESC LIMIT ?1`,
    )
    .bind(TOURNAMENT_LIST_LIMIT)
    .all<SummaryRow>();
  return results;
}

/**
 * Inscriptos en orden de inscripción. Antes de empezar el Elo es el declarado hoy para la categoría
 * (1200 si no lo cargó); después, el congelado al empezar.
 */
export async function loadPlayers(db: D1Database, tournament: TournamentRow): Promise<PlayerRow[]> {
  const { results } = await db
    .prepare(
      `SELECT p.user_id, u.username, p.joined_at, p.seed, COALESCE(p.elo, e.elo, ?3) AS elo
       FROM tournament_players p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN user_elo e ON e.user_id = p.user_id AND e.category = ?2
       WHERE p.tournament_id = ?1
       ORDER BY p.joined_at, p.user_id`,
    )
    .bind(tournament.id, tournament.category, DEFAULT_ELO)
    .all<Omit<PlayerRow, 'username'> & { username: string | null }>();
  // Una cuenta eliminada no tiene nombre: cada una lleva una marca numerada para no chocar con otra.
  return results.map((row, i) => ({ ...row, username: row.username ?? deletedUserName(i + 1) }));
}

/** Inscribe si la inscripción sigue abierta; devuelve si hubo cambio (si ya estaba o se cerró, no). */
export async function addPlayer(db: D1Database, tournamentId: string, userId: string, now: number): Promise<boolean> {
  const result = await db
    .prepare(
      `INSERT INTO tournament_players (tournament_id, user_id, joined_at)
       SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND status = 'registration')
       ON CONFLICT(tournament_id, user_id) DO NOTHING`,
    )
    .bind(tournamentId, userId, now)
    .run();
  return result.meta.changes > 0;
}

/** Saca a un inscripto mientras el torneo no empezó. */
export async function removePlayer(db: D1Database, tournamentId: string, userId: string): Promise<boolean> {
  const result = await db
    .prepare(
      `DELETE FROM tournament_players WHERE tournament_id = ?1 AND user_id = ?2
         AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND status IN ('registration', 'closed'))`,
    )
    .bind(tournamentId, userId)
    .run();
  return result.meta.changes > 0;
}

/** Pasa de un estado a otro solo si el torneo sigue en `from`; devuelve si hubo cambio. */
export async function changeStatus(
  db: D1Database,
  tournamentId: string,
  from: TournamentStatus,
  to: TournamentStatus,
): Promise<boolean> {
  const result = await db
    .prepare('UPDATE tournaments SET status = ?3 WHERE id = ?1 AND status = ?2')
    .bind(tournamentId, from, to)
    .run();
  return result.meta.changes > 0;
}

/** Cambia las rondas mientras el torneo no empezó. */
export async function changeRounds(db: D1Database, tournamentId: string, rounds: number): Promise<boolean> {
  const result = await db
    .prepare("UPDATE tournaments SET rounds = ?2 WHERE id = ?1 AND status IN ('registration', 'closed')")
    .bind(tournamentId, rounds)
    .run();
  return result.meta.changes > 0;
}

/**
 * Empieza el torneo y congela el orden inicial y el Elo de cada inscripto en un solo batch:
 * la primera sentencia pasa el estado y las demás solo se aplican si el torneo quedó empezado en `now`.
 * El estado solo cambia si los inscriptos siguen siendo los de `order` (misma cantidad): si alguien
 * se inscribió o se dio de baja entre la lectura y el batch, no empieza y nadie queda sin seed.
 * `order` son los ids de usuario ya ordenados (el índice es el seed). Devuelve si el torneo empezó.
 */
export async function startTournament(
  db: D1Database,
  tournamentId: string,
  order: readonly { userId: string; elo: number }[],
  now: number,
): Promise<boolean> {
  const statements = [
    db
      .prepare(
        `UPDATE tournaments SET status = 'started', started_at = ?2
         WHERE id = ?1 AND status IN ('registration', 'closed')
           AND (SELECT COUNT(*) FROM tournament_players WHERE tournament_id = ?1) = ?3`,
      )
      .bind(tournamentId, now, order.length),
    ...order.map((entry, seed) =>
      db
        .prepare(
          `UPDATE tournament_players SET seed = ?3, elo = ?4 WHERE tournament_id = ?1 AND user_id = ?2
             AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND status = 'started' AND started_at = ?5)`,
        )
        .bind(tournamentId, entry.userId, seed, entry.elo, now),
    ),
  ];
  const [first] = await db.batch(statements);
  return first !== undefined && first.meta.changes > 0;
}
