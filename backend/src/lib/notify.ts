import { one, type Db, pool } from "../db.js";
import { sendPush } from "./push.js";
import { emit, isConnected } from "./realtime.js";

/** Store a notification and push it live. */
export async function notify(userId: string, kind: string, body: string, actorId: string | null = null, refId: string | null = null, db: Db = pool) {
  const n = await one(
    `INSERT INTO notifications (user_id, kind, actor_id, ref_id, body)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, kind, actor_id AS "actorId", ref_id AS "refId", body, created_at AS "createdAt", read_at AS "readAt"`,
    [userId, kind, actorId, refId, body],
    db,
  );
  emit(userId, { type: "notification", notification: n });
  // Phone/desktop push only when they don't have Sorevya open right now.
  if (!isConnected(userId)) sendPush(userId, kind, body, actorId).catch(() => {});
  return n;
}
