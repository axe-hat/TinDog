import pg from "pg";
import { config } from "../config.js";
import { logger } from "../logger.js";

// int8 (COUNT(*), bigint ids) -> JS number. Safe up to 2^53, far beyond our ids.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: config.DATABASE_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  application_name: "tindog-api",
});

pool.on("error", (err) => logger.error({ err }, "idle postgres client error"));

export type Queryable = Pick<pg.PoolClient, "query">;

/** Run fn inside a transaction on a dedicated client; rolls back on any throw. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
