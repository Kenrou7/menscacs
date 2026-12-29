/**
 * De estos ids de usuario, los de cuentas eliminadas. Las salas (Durable Objects) guardan el nombre con el
 * que empezó cada partida o torneo; esta consulta, una por carga de página o conexión, permite ocultarlo.
 */
export async function deletedAmong(db: D1Database, userIds: readonly string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const marks = userIds.map((_, i) => `?${i + 1}`).join(', ');
  const { results } = await db
    .prepare(`SELECT id FROM users WHERE deleted_at IS NOT NULL AND id IN (${marks})`)
    .bind(...userIds)
    .all<{ id: string }>();
  return new Set(results.map((row) => row.id));
}

/** Si el organizador del torneo borró su cuenta (las correcciones guardan su nombre de cuando las hizo). */
export async function organizerDeleted(db: D1Database, tournamentId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS gone FROM tournaments t JOIN users u ON u.id = t.organizer_id
       WHERE t.id = ?1 AND u.deleted_at IS NOT NULL`,
    )
    .bind(tournamentId)
    .first<{ gone: number }>();
  return row !== null;
}
