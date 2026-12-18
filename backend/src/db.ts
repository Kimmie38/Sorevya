import pg, { type PoolClient } from "pg";
import { config } from "./config.js";

export const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 10 });

export type Db = Pick<PoolClient, "query">;

/** Rows of a query. */
export async function many<T = Record<string, unknown>>(text: string, params: unknown[] = [], db: Db = pool): Promise<T[]> {
  const r = await db.query(text, params);
  return r.rows as T[];
}

/** First row or null. */
export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = [], db: Db = pool): Promise<T | null> {
  const r = await db.query(text, params);
  return (r.rows[0] as T) ?? null;
}

/** Run a statement, return affected row count. */
export async function exec(text: string, params: unknown[] = [], db: Db = pool): Promise<number> {
  const r = await db.query(text, params);
  return r.rowCount ?? 0;
}

/** Run fn inside a transaction. */
export async function tx<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
