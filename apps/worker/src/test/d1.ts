import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/*
 * Adaptador mínimo de D1 sobre SQLite real (node:sqlite), solo para tests.
 * Cubre lo que usa el Worker: prepare/bind/first/all/run y batch transaccional.
 */

const MIGRATIONS_DIR = join(import.meta.dirname, '..', '..', 'migrations');

interface RunMeta {
  changes: number;
}

class FakeStatement {
  private params: SQLInputValue[] = [];

  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string,
  ) {}

  bind(...params: SQLInputValue[]): this {
    this.params = params;
    return this;
  }

  async first<T>(): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params);
    return row ? ({ ...row } as T) : null;
  }

  async all<T>(): Promise<{ results: T[]; success: true; meta: RunMeta }> {
    const rows = this.db.prepare(this.sql).all(...this.params);
    return { results: rows.map((row) => ({ ...row }) as T), success: true, meta: { changes: 0 } };
  }

  async run(): Promise<{ success: true; meta: RunMeta }> {
    return { success: true, meta: this.runSync() };
  }

  runSync(): RunMeta {
    const result = this.db.prepare(this.sql).run(...this.params);
    return { changes: Number(result.changes) };
  }
}

class FakeD1 {
  constructor(private readonly db: DatabaseSync) {}

  prepare(sql: string): FakeStatement {
    return new FakeStatement(this.db, sql);
  }

  /** Como en D1, el batch es una transacción: si algo falla, no queda nada. */
  async batch(statements: FakeStatement[]): Promise<{ success: true; meta: RunMeta }[]> {
    this.db.exec('BEGIN');
    try {
      const results = statements.map((statement) => ({ success: true as const, meta: statement.runSync() }));
      this.db.exec('COMMIT');
      return results;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}

export interface TestDb {
  d1: D1Database;
  sqlite: DatabaseSync;
}

/** Base en memoria con todas las migraciones aplicadas en orden. */
export function createTestDb(): TestDb {
  const sqlite = new DatabaseSync(':memory:');
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  for (const file of files) sqlite.exec(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
  return { d1: new FakeD1(sqlite) as unknown as D1Database, sqlite };
}
