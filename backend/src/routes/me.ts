import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { verifyPassword } from "../lib/crypto.js";
import { badRequest, contentBlocked, parse } from "../lib/http.js";
import { guard } from "../lib/moderation.js";
import { deleteFile } from "../lib/media.js";
import { deleteReview } from "../lib/vault.js";
import { disconnectUser } from "../lib/realtime.js";
import { sessionPayload } from "../lib/session.js";
import { clearSessionCookie, requireUser } from "../plugins/auth.js";
import { isPremium } from "../lib/limits.js";

const tag = z.string().trim().min(1).max(40);

const PRIVACY_COLS = `location, show_online AS "showOnline", read_receipts AS "readReceipts", who_can_message AS "whoCanMessage",
  incognito, moments_audience AS moments, profile_visibility AS visibility, show_in_search AS "showInSearch",
  notify_email AS "notifyEmail", notify_inapp AS "notifyInApp", notify_push AS "notifyPush", push_previews AS "pushPreviews"`;

export const GENDERS = ["woman", "man", "non_binary", "trans_woman", "trans_man", "other", "prefer_not"] as const;
export const ORIENTATIONS = ["straight", "gay", "lesbian", "bisexual", "pansexual", "queer", "asexual", "questioning", "prefer_not"] as const;
export const RELATIONSHIP_STATUSES = ["single", "in_relationship", "married", "open_relationship", "separated", "divorced", "widowed", "its_complicated", "prefer_not"] as const;
export const CONNECTION_TYPES = ["Friendship", "Dating", "Romantic relationship", "Social networking", "Couple connections", "Lifestyle networking", "Consensual non-monogamy"] as const;

export async function meRoutes(app: FastifyInstance) {
  app.get("/api/me", async (req) => {
    const u = requireUser(req);
    const [session, profile, privacy, photos] = await Promise.all([
      sessionPayload(u.id),
      one(
        `SELECT bio, interests, looking_for AS "lookingFor", prompts, area, city, (lat IS NOT NULL) AS "hasLocation",
                gender, relationship_status AS "relationshipStatus", languages, orientation, show_orientation AS "showOrientation",
                (orientation_consent_at IS NOT NULL) AS "orientationConsent", interested_in AS "interestedIn",
                age_min AS "ageMin", age_max AS "ageMax", max_km AS "maxKm", connection_types AS "connectionTypes",
                relationship_prefs AS "relationshipPrefs"
         FROM profiles WHERE user_id = $1`,
        [u.id],
      ),
      one(
        `SELECT ${PRIVACY_COLS} FROM privacy WHERE user_id = $1`,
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
        gender: z.enum(GENDERS).nullable().optional(),
        relationshipStatus: z.enum(RELATIONSHIP_STATUSES).nullable().optional(),
        languages: z.array(tag).max(10).optional(),
        /** Special-category data: only saved when orientationConsent is true in the same request (or given before). */
        orientation: z.enum(ORIENTATIONS).nullable().optional(),
        orientationConsent: z.boolean().optional(),
        showOrientation: z.boolean().optional(),
        interestedIn: z.array(z.enum(["singles", "couples", "groups"])).min(1).max(3).optional(),
        ageMin: z.number().int().min(18).max(99).optional(),
        ageMax: z.number().int().min(18).max(99).optional(),
        maxKm: z.number().int().min(1).max(100).optional(),
        connectionTypes: z.array(z.enum(CONNECTION_TYPES)).max(7).optional(),
        relationshipPrefs: z.array(tag).max(8).optional(),
      }),
      req.body,
    );
    if (b.ageMin && b.ageMax && b.ageMin > b.ageMax) throw badRequest("age_range", "The youngest age can't be above the oldest.");
    for (const text of [b.bio, ...(b.prompts ?? []).map((p) => `${p.q} ${p.a}`), b.displayName].filter(Boolean) as string[])
      await guard(req, text, "profile", { userId: u.id, kind: "profile", id: u.id }, contentBlocked);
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
      await exec(
        `UPDATE profiles SET
           gender = CASE WHEN $2::boolean THEN $3 ELSE gender END,
           relationship_status = CASE WHEN $4::boolean THEN $5 ELSE relationship_status END,
           languages = COALESCE($6, languages),
           interested_in = COALESCE($7, interested_in),
           age_min = COALESCE($8, age_min),
           age_max = COALESCE($9, age_max),
           max_km = COALESCE($10, max_km),
           connection_types = COALESCE($11, connection_types),
           relationship_prefs = COALESCE($12, relationship_prefs),
           show_orientation = COALESCE($13, show_orientation)
         WHERE user_id = $1`,
        [
          u.id,
          b.gender !== undefined,
          b.gender ?? null,
          b.relationshipStatus !== undefined,
          b.relationshipStatus ?? null,
          b.languages ?? null,
          b.interestedIn ?? null,
          b.ageMin ?? null,
          b.ageMax ?? null,
          b.maxKm ?? null,
          b.connectionTypes ?? null,
          b.relationshipPrefs ?? null,
          b.showOrientation ?? null,
        ],
        db,
      );
      // Orientation: withdrawing consent deletes it; saving it needs consent.
      if (b.orientationConsent === false || b.orientation === null)
        await exec(`UPDATE profiles SET orientation = NULL, orientation_consent_at = NULL, show_orientation = false WHERE user_id = $1`, [u.id], db);
      else if (b.orientation) {
        const ok = b.orientationConsent || (await one(`SELECT 1 FROM profiles WHERE user_id = $1 AND orientation_consent_at IS NOT NULL`, [u.id], db));
        if (!ok) throw badRequest("consent_needed", "Please tick the consent box to save your sexual orientation.");
        await exec(`UPDATE profiles SET orientation = $2, orientation_consent_at = COALESCE(orientation_consent_at, now()) WHERE user_id = $1`, [u.id, b.orientation], db);
      }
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
        visibility: z.enum(["everyone", "members", "restricted"]).optional(),
        showInSearch: z.boolean().optional(),
        notifyEmail: z.boolean().optional(),
        notifyInApp: z.boolean().optional(),
        notifyPush: z.boolean().optional(),
        pushPreviews: z.boolean().optional(),
      }),
      req.body,
    );
    if (b.incognito && !isPremium(u.plan)) throw badRequest("premium_only", "Incognito is a Premium feature.");
    const privacy = await one(
      `UPDATE privacy SET
         location = COALESCE($2, location),
         show_online = COALESCE($3, show_online),
         read_receipts = COALESCE($4, read_receipts),
         who_can_message = COALESCE($5, who_can_message),
         incognito = COALESCE($6, incognito),
         moments_audience = COALESCE($7, moments_audience),
         profile_visibility = COALESCE($8, profile_visibility),
         show_in_search = COALESCE($9, show_in_search),
         notify_email = COALESCE($10, notify_email),
         notify_inapp = COALESCE($11, notify_inapp),
         notify_push = COALESCE($12, notify_push),
         push_previews = COALESCE($13, push_previews),
         reviewed_at = COALESCE(reviewed_at, now())
       WHERE user_id = $1
       RETURNING ${PRIVACY_COLS}`,
      [
        u.id,
        b.location ?? null,
        b.showOnline ?? null,
        b.readReceipts ?? null,
        b.whoCanMessage ?? null,
        b.incognito ?? null,
        b.moments ?? null,
        b.visibility ?? null,
        b.showInSearch ?? null,
        b.notifyEmail ?? null,
        b.notifyInApp ?? null,
        b.notifyPush ?? null,
        b.pushPreviews ?? null,
      ],
    );
    track(req, "profile.privacy_updated");
    return { privacy, session: await sessionPayload(u.id) };
  });

  /**
   * The set-up screens after sign-up. Account type, display name and city are required (registration document,
   * stages 3 and 4); everything else can be skipped and filled in later from the profile.
   */
  app.post("/api/me/account-type", async (req) => {
    const u = requireUser(req);
    const { type } = parse(z.object({ type: z.enum(["single", "couple", "group"]) }), req.body);
    const linked = await one(`SELECT 1 FROM shared_profile_members WHERE user_id = $1 AND status = 'active'`, [u.id]);
    if (linked && type === "single") throw badRequest("linked", "Leave your shared profile first.");
    await exec(`UPDATE users SET account_type = $2 WHERE id = $1`, [u.id, type]);
    return { session: await sessionPayload(u.id) };
  });

  app.post("/api/me/setup-done", async (req) => {
    const u = requireUser(req);
    const r = await one<{ city: string | null; display_name: string }>(
      `SELECT p.city, u.display_name FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`,
      [u.id],
    );
    if (!r?.city) throw badRequest("city_required", "Please add your city or town.");
    await exec(`UPDATE users SET onboarded_at = COALESCE(onboarded_at, now()) WHERE id = $1`, [u.id]);
    await exec(`UPDATE privacy SET reviewed_at = COALESCE(reviewed_at, now()) WHERE user_id = $1`, [u.id]);
    track(req, "account.setup_done");
    return { session: await sessionPayload(u.id) };
  });

  /** Daily limit on paid chats (credits). Members can lower it any time; raising it waits a day. */
  app.patch("/api/me/spend-cap", async (req) => {
    const u = requireUser(req);
    const { credits } = parse(z.object({ credits: z.number().int().min(0).max(5000) }), req.body);
    const cur = await one<{ cap: number }>(`SELECT spend_cap_credits AS cap FROM users WHERE id = $1`, [u.id]);
    if (cur && credits > cur.cap) {
      const spentRecently = await one(`SELECT 1 FROM credit_ledger WHERE user_id = $1 AND reason = 'chat_hold' AND created_at > now() - interval '1 day'`, [u.id]);
      if (spentRecently) throw badRequest("cap_cooldown", "You can raise your limit 24 hours after your last paid chat.");
    }
    await exec(`UPDATE users SET spend_cap_credits = $2 WHERE id = $1`, [u.id, credits]);
    if (credits !== cur?.cap) track(req, "payments.cap_changed", { up: credits > (cur?.cap ?? 0) });
    return { ok: true, credits };
  });

  /** Download my data (UK GDPR right of access). */
  app.get("/api/me/export", { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } }, async (req, reply) => {
    const u = requireUser(req);
    const [account, profile, privacy, moments, comments, likesGiven, messages, blocks, reports, activity] = await Promise.all([
      one(`SELECT email, first_name, display_name, dob, country, account_type, created_at, email_verified_at, age_verified_at, age_method, plan, premium_until, marketing_opt_in FROM users WHERE id = $1`, [u.id]),
      one(`SELECT bio, interests, looking_for, prompts, area, city, gender, relationship_status, languages, orientation, orientation_consent_at, interested_in, age_min, age_max, max_km, connection_types, relationship_prefs FROM profiles WHERE user_id = $1`, [u.id]),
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
