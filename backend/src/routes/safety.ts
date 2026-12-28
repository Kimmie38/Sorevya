import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx, type Db } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, parse, uuid } from "../lib/http.js";
import { emit } from "../lib/realtime.js";
import { requireUser } from "../plugins/auth.js";

export const REPORT_REASONS = {
  fake: "Fake profile or scam",
  under_18: "Under 18",
  harassment: "Harassment or hate",
  explicit_public: "Nudity or sexual content",
  violence: "Threats or violent language",
  sexual_services: "Selling sex or escorting",
  money: "Asking for money or payment outside Sorevya",
  image_abuse: "Shared my image without consent",
  spam: "Spam or selling",
  other: "Something else",
} as const;
const URGENT = new Set(["under_18", "image_abuse", "violence"]);

/** Block: hides both people from each other, ends any match and stops photo sharing both ways. */
export async function blockUser(db: Db, me: string, them: string) {
  await exec(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [me, them], db);
  await exec(`UPDATE matches SET unmatched_at = now() WHERE id = match_between($1, $2)`, [me, them], db);
  await exec(
    `UPDATE photo_grants SET status = 'revoked', updated_at = now() WHERE (owner_id = $1 AND viewer_id = $2) OR (owner_id = $2 AND viewer_id = $1)`,
    [me, them],
    db,
  );
}

export async function safetyRoutes(app: FastifyInstance) {
  app.post("/api/blocks/:id", async (req) => {
    const me = requireUser(req);
    const id = uuid((req.params as { id: string }).id);
    if (id === me.id) throw badRequest("self", "You can't block yourself");
    await tx((db) => blockUser(db, me.id, id));
    track(req, "safety.blocked");
    emit(id, { type: "photo_grant", ownerId: me.id, status: "revoked" });
    return { ok: true };
  });

  app.delete("/api/blocks/:id", async (req) => {
    const me = requireUser(req);
    const id = uuid((req.params as { id: string }).id);
    await exec(`DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`, [me.id, id]);
    track(req, "safety.unblocked");
    return { ok: true };
  });

  app.get("/api/blocks", async (req) => {
    const me = requireUser(req);
    const blocks = await many(
      `SELECT b.blocked_id AS id, u.display_name AS name, b.created_at AS "createdAt"
       FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY b.created_at DESC`,
      [me.id],
    );
    return { blocks };
  });

  /** Report a member, message, photo, moment or comment. Image abuse and under-18 reports go to the front of the queue. */
  app.post("/api/reports", { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const me = requireUser(req);
    const b = parse(
      z.object({
        userId: z.string().uuid(),
        kind: z.enum(["profile", "message", "photo", "moment", "comment", "listing", "community", "community_message"]).default("profile"),
        targetId: z.string().uuid().optional(),
        reason: z.enum(Object.keys(REPORT_REASONS) as [keyof typeof REPORT_REASONS, ...(keyof typeof REPORT_REASONS)[]]),
        details: z.string().trim().max(1000).default(""),
        alsoBlock: z.boolean().default(false),
      }),
      req.body,
    );
    if (b.userId === me.id) throw badRequest("self", "You can't report yourself");
    const report = await tx(async (db) => {
      const r = await one<{ id: string }>(
        `INSERT INTO reports (reporter_id, target_user_id, target_kind, target_id, reason, details, urgent)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [me.id, b.userId, b.kind, b.targetId ?? null, b.reason, b.details, URGENT.has(b.reason)],
        db,
      );
      if (b.alsoBlock) await blockUser(db, me.id, b.userId);
      return r!;
    });
    track(req, "safety.reported", { reason: b.reason, urgent: URGENT.has(b.reason) });
    if (b.alsoBlock) track(req, "safety.blocked");
    return reply.status(201).send({ id: report.id, urgent: URGENT.has(b.reason) });
  });

  // ------------------------------------------------------------ notifications
  app.get("/api/notifications", async (req) => {
    const me = requireUser(req);
    const notifications = await many(
      `SELECT n.id, n.kind, n.actor_id AS "actorId", u.display_name AS "actorName", n.ref_id AS "refId", n.body,
              n.created_at AS "createdAt", n.read_at AS "readAt"
       FROM notifications n LEFT JOIN users u ON u.id = n.actor_id
       WHERE n.user_id = $1 AND (n.actor_id IS NULL OR NOT is_blocked(n.actor_id, $1))
       ORDER BY n.created_at DESC LIMIT 50`,
      [me.id],
    );
    const unread = await one<{ n: number }>(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL`, [me.id]);
    return { notifications, unread: unread?.n ?? 0 };
  });

  app.post("/api/notifications/read-all", async (req) => {
    const me = requireUser(req);
    await exec(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [me.id]);
    return { ok: true };
  });
}
