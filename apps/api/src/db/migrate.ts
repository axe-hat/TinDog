import { pool } from "./pool.js";
import { migrations } from "./migrations/index.js";
import { logger } from "../logger.js";

// Arbitrary constant: every instance that boots at once waits on this lock, so
// exactly one of them applies pending migrations.
const MIGRATION_LOCK_ID = 7_734_225;

export async function migrate(): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id         text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ id: string }>("SELECT id FROM schema_migrations");
    const applied = new Set(rows.map((r) => r.id));
    const ran: string[] = [];

    for (const m of migrations) {
      if (applied.has(m.id)) continue;
      await client.query("BEGIN");
      try {
        await client.query(m.sql);
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
        await client.query("COMMIT");
        ran.push(m.id);
        logger.info({ migration: m.id }, "applied migration");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
    return ran;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]).catch(() => undefined);
    client.release();
  }
}
