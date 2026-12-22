import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { verifyPassword } from "../lib/crypto.js";
import { badRequest, parse } from "../lib/http.js";
import { deleteFile } from "../lib/media.js";
import { deleteReview } from "../lib/vault.js";
import { disconnectUser } from "../lib/realtime.js";
import { sessionPayload } from "../lib/session.js";
import { clearSessionCookie, requireUser } from "../plugins/auth.js";

const tag = z.string().trim().min(1).max(40);

export async function meRoutes(app: FastifyInstance) {
  app.get("/api/me", async (req) => {
    const u = requireUser(req);
    const [session, profile, privacy, photos] = await Promise.all([
      sessionPayload(u.id),
      one(
        `SELECT bio, interests, looking_for AS "lookingFor", prompts, area, city, (lat IS NOT NULL) AS "hasLocation"
         FROM profiles WHERE user_id = $1`,
        [u.id],
      ),
      one(
        `SELECT location, show_online AS "showOnline", read_receipts AS "readReceipts", who_can_message AS "whoCanMessage",
                incognito, moments_audience AS moments
         FROM privacy WHERE user_id = $1`,
        [u.id],
      ),
      many(
        `SELECT id, (kind = 'private') AS private, status, position FROM media
         WHERE owner_id = $1 AND kind IN ('profile', 'private') AND status <> 'rejected' ORDER BY kind, position, created_at`,
        [u.id],
      ),
    ]);
    return { session, profile: { ...profile, photos }, privacy };
  });

  app.patch("/api/me/profile", async (req) => {
    const u = requireUser(req);
    const b = parse(
      z.object({
        displayName: z.string().trim().min(2).max(30).optional(),
        bio: z.string().trim().max(500).optional(),
        interests: z.array(tag).max(15).optional(),
        lookingFor: z.array(tag).max(5).optional(),
        prompts: z.array(z.object({ q: z.string().trim().min(1).max(80), a: z.string().trim().min(1).max(200) })).max(3).optional(),
        area: z.string().trim().max(60).nullable().optional(),
        city: z.string().trim().max(60).nullable().optional(),
        // From the browser's geolocation or a chosen town. Rounded to ~1 km before saving.
        location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable().optional(),
      }),
      req.body,
    );
    const round = (n: number) => Math.round(n * 100) / 100;
    await tx(async (db) => {
      if (b.displayName) await exec(`UPDATE users SET display_name = $2 WHERE id = $1`, [u.id, b.displayName], db);
      await exec(
        `UPDATE profiles SET
           bio = COALESCE($2, bio),
           interests = COALESCE($3, interests),
           looking_for = COALESCE($4, looking_for),
           prompts = COALESCE($5::jsonb, prompts),
           area = CASE WHEN $6::boolean THEN $7 ELSE area END,
           city = CASE WHEN $8::boolean THEN $9 ELSE city END,
           lat = CASE WHEN $10::boolean THEN $11 ELSE lat END,
           lng = CASE WHEN $10::boolean THEN $12 ELSE lng END,
           updated_at = now()
         WHERE user_id = $1`,
        [
          u.id,
          b.bio ?? null,
          b.interests ?? null,
          b.lookingFor ?? null,
          b.prompts ? JSON.stringify(b.prompts) : null,
          b.area !== undefined,
          b.area ?? null,
          b.city !== undefined,
          b.city ?? null,
          b.location !== undefined,
          b.location ? round(b.location.lat) : null,
          b.location ? round(b.location.lng) : null,
        ],
        db,
      );
    });
    track(req, "profile.updated");
    return { session: await sessionPayload(u.id) };
  });

  app.patch("/api/me/privacy", async (req) => {
    const u = requireUser(req);
    const b = parse(
      z.object({
        location: z.enum(["area", "approximate", "hidden"]).optional(),
        showOnline: z.boolean().optional(),
        readReceipts: z.boolean().optional(),
        whoCanMessage: z.enum(["verified", "connections"]).optional(),
        incognito: z.boolean().optional(),
        moments: z.enum(["everyone", "matches"]).optional(),
      }),
      req.body,
    );
    if (b.incognito && u.plan !== "premium") throw badRequest("premium_only", "Incognito is a Premium feature.");
    const privacy = await one(
      `UPDATE privacy SET
         location = COALESCE($2, location),
         show_online = COALESCE($3, show_online),
         read_receipts = COALESCE($4, read_receipts),
         who_can_message = COALESCE($5, who_can_message),
         incognito = COALESCE($6, incognito),
         moments_audience = COALESCE($7, moments_audience),
         reviewed_at = COALESCE(reviewed_at, now())
       WHERE user_id = $1
       RETURNING location, show_online AS "showOnline", read_receipts AS "readReceipts", who_can_message AS "whoCanMessage",
                 incognito, moments_audience AS moments`,
      [u.id, b.location ?? null, b.showOnline ?? null, b.readReceipts ?? null, b.whoCanMessage ?? null, b.incognito ?? null, b.moments ?? null],
    );
    track(req, "profile.privacy_updated");
    return { privacy, session: await sessionPayload(u.id) };
  });

  /** Download my data (UK GDPR right of access). */
  app.get("/api/me/export", { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } }, async (req, reply) => {
    const u = requireUser(req);
    const [account, profile, privacy, moments, comments, likesGiven, messages, blocks, reports, activity] = await Promise.all([
      one(`SELECT email, display_name, dob, created_at, email_verified_at, age_verified_at, age_method, plan, marketing_opt_in FROM users WHERE id = $1`, [u.id]),
      one(`SELECT bio, interests, looking_for, prompts, area, city FROM profiles WHERE user_id = $1`, [u.id]),
      one(`SELECT * FROM privacy WHERE user_id = $1`, [u.id]),
      many(`SELECT id, caption, audience, created_at FROM moments WHERE author_id = $1 AND deleted_at IS NULL`, [u.id]),
      many(`SELECT moment_id, body, created_at FROM moment_comments WHERE author_id = $1 AND deleted_at IS NULL`, [u.id]),
      many(`SELECT to_id, decision, created_at FROM swipes WHERE from_id = $1`, [u.id]),
      many(`SELECT match_id, kind, body, created_at FROM messages WHERE sender_id = $1 AND deleted_at IS NULL`, [u.id]),
      many(`SELECT blocked_id, created_at FROM blocks WHERE blocker_id = $1`, [u.id]),
      many(`SELECT target_kind, reason, status, created_at FROM reports WHERE reporter_id = $1`, [u.id]),
      many(`SELECT at, kind, country, detail FROM activity_events WHERE user_id = $1 ORDER BY id`, [u.id]),
    ]);
    track(req, "account.data_export");
    reply.header("Content-Disposition", 'attachment; filename="sorevya-my-data.json"');
    return { exportedAt: new Date().toISOString(), account, profile, privacy, moments, comments, likesGiven, messages, blocks, reports, activity };
  });

  /** Delete my account and everything in it (photos are removed from disk). */
  app.delete("/api/me", { config: { rateLimit: { max: 3, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const u = requireUser(req);
    const b = parse(z.object({ password: z.string().max(128).optional(), confirm: z.literal("DELETE") }), req.body ?? {});
    const row = await one<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE id = $1`, [u.id]);
    if (row?.password_hash && !(await verifyPassword(b.password ?? "", row.password_hash))) {
      throw badRequest("invalid_credentials", "Your password isn't right.");
    }
    const files = await many<{ storage_key: string }>(`SELECT storage_key FROM media WHERE owner_id = $1`, [u.id]);
    const reviews = await many<{ id: string }>(`SELECT id FROM age_checks WHERE user_id = $1 AND status = 'review'`, [u.id]);
    await exec(`DELETE FROM users WHERE id = $1`, [u.id]); // cascades to everything they own
    track(req, "account.deleted", {}, null);
    await Promise.all(files.map((f) => deleteFile(f.storage_key).catch(() => {})));
    await Promise.all(reviews.map((r) => deleteReview(r.id).catch((e) => req.log.error(e, "ID images not deleted"))));
    disconnectUser(u.id);
    clearSessionCookie(reply);
    return { ok: true };
  });
}
