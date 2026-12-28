import { one, type Db, pool } from "../db.js";

/** UK calendar day, so limits reset at midnight in London. */
const TODAY = `(now() AT TIME ZONE 'Europe/London')::date`;

/** How many of `kind` this member has used today. */
export async function usedToday(userId: string, kind: string, db: Db = pool) {
  const r = await one<{ used: number }>(`SELECT used FROM usage_counters WHERE user_id = $1 AND day = ${TODAY} AND kind = $2`, [userId, kind], db);
  return r?.used ?? 0;
}

/**
 * Take one from today's allowance. Returns how many are left, or null if there were none left (nothing is taken then).
 * Atomic, so two quick requests can't both take the last one.
 */
export async function takeOne(userId: string, kind: string, limit: number, db: Db = pool): Promise<number | null> {
  const r = await one<{ used: number }>(
    `INSERT INTO usage_counters (user_id, day, kind, used) VALUES ($1, ${TODAY}, $2, 1)
     ON CONFLICT (user_id, day, kind) DO UPDATE SET used = usage_counters.used + 1 WHERE usage_counters.used < $3
     RETURNING used`,
    [userId, kind, limit],
    db,
  );
  if (!r || r.used > limit) return null;
  return limit - r.used;
}

export const isPremium = (plan: string) => plan === "premium" || plan === "premium_shared";
