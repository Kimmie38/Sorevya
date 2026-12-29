import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, contentBlocked, forbidden, notFound, parse, uuid } from "../lib/http.js";
import { isPremium } from "../lib/limits.js";
import { deleteFile } from "../lib/media.js";
import { fileAiReport, guard, moderateText, recordBlock, trackFlag } from "../lib/moderation.js";
import { notify } from "../lib/notify.js";
import { emit } from "../lib/realtime.js";
import { requireMember } from "../plugins/auth.js";
import { readUpload, saveImage } from "./media.js";
import { COUNTRY_MESSAGE, sameCountry } from "./messages.js";

/**
 * The Board: two areas where members advertise, each with Seeking / Offering.
 *   services – things people offer or need (photography, fitness, lessons …)
 *   casual   – casual connections (a coffee, a gig buddy, a night out …)
 * Every ad is checked by Sorevya AI: clean ads go live, borderline ones wait for a moderator, and anything selling
 * sex, escorting, scams or off-app payment is refused.
 */
export const CATEGORIES = {
  services: ["Photography", "Fitness & wellbeing", "Beauty & grooming", "Events & DJ", "Lessons & tutoring", "Home & repairs", "Creative & design", "Tech help", "Other"],
  casual: ["Coffee & drinks", "Activity partner", "Nights out", "Events & gigs", "Travel buddy", "Chat & friendship", "Dating", "Other"],
} as const;
const LIVE_LIMIT = { free: 2, premium: 10 };

const LISTING_COLS = `l.id, l.area, l.mode, l.category, l.title, l.body, l.city, l.price_text AS "priceText", l.media_id AS "mediaId",
  l.status, l.created_at AS "createdAt", l.expires_at AS "expiresAt", (l.promoted_until > now()) AS sponsored,
  l.author_id AS "authorId", (l.author_id = $1) AS mine,
  json_build_object('id', u.id, 'name', u.display_name, 'age', age_years(u.dob), 'verified', u.age_verified_at IS NOT NULL,
    'photoId', (SELECT m.id FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live' ORDER BY m.position LIMIT 1)) AS author,
  (SELECT count(*)::int FROM matches mt WHERE mt.listing_id = l.id) AS replies`;

const fields = z.object({
  area: z.enum(["services", "casual"]),
  mode: z.enum(["seeking", "offering"]),
  category: z.string().trim().max(40),
  title: z.string().trim().min(4).max(80),
  body: z.string().trim().min(10).max(1500),
  city: z.string().trim().max(60).nullable().optional(),
  priceText: z.string().trim().max(40).nullable().optional(),
});

async function checkAd(req: FastifyRequest, text: string, userId: string) {
  const v = await moderateText(text, "listing");
  if (v.action === "block") {
    await recordBlock(req, v, "listing", { userId, kind: "listing", excerpt: text });
    contentBlocked(v);
  }
  return v;
}

export async function boardRoutes(app: FastifyInstance) {
  app.get("/api/board/categories", async () => ({ categories: CATEGORIES }));

  app.get("/api/board", async (req) => {
    const me = requireMember(req);
    const q = parse(
      z.object({
        area: z.enum(["services", "casual"]).default("services"),
        mode: z.enum(["seeking", "offering"]).optional(),
        category: z.string().max(40).optional(),
        q: z.string().trim().max(60).optional(),
        offset: z.coerce.number().int().min(0).max(1000).default(0),
      }),
      req.query,
    );
    const listings = await many(
      `SELECT ${LISTING_COLS}
       FROM listings l JOIN users u ON u.id = l.author_id
       WHERE l.status = 'live' AND l.expires_at > now() AND u.status = 'active' AND NOT is_blocked(l.author_id, $1)
         AND l.country = (SELECT country FROM users WHERE id = $1)
         AND l.area = $2 AND ($3::text IS NULL OR l.mode = $3) AND ($4::text IS NULL OR l.category = $4)
         AND ($5::text IS NULL OR l.title ILIKE '%' || $5 || '%' OR l.body ILIKE '%' || $5 || '%' OR l.city ILIKE '%' || $5 || '%')
       ORDER BY (l.promoted_until > now()) DESC, l.created_at DESC
       LIMIT 30 OFFSET $6`,
      [me.id, q.area, q.mode ?? null, q.category ?? null, q.q || null, q.offset],
    );
    return { listings, nextOffset: listings.length === 30 ? q.offset + 30 : null };
  });

  app.get("/api/board/mine", async (req) => {
    const me = requireMember(req);
    const listings = await many(
      `SELECT ${LISTING_COLS}, l.moderation FROM listings l JOIN users u ON u.id = l.author_id
       WHERE l.author_id = $1 AND l.status <> 'removed' ORDER BY l.created_at DESC LIMIT 50`,
      [me.id],
    );
    return { listings, limit: isPremium(me.plan) ? LIVE_LIMIT.premium : LIVE_LIMIT.free };
  });

  app.get("/api/board/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const listing = await one(
      `SELECT ${LISTING_COLS} FROM listings l JOIN users u ON u.id = l.author_id
       WHERE l.id = $2 AND (l.author_id = $1 OR (l.status = 'live' AND l.expires_at > now() AND NOT is_blocked(l.author_id, $1)
         AND l.country = (SELECT country FROM users WHERE id = $1)))`,
      [me.id, id],
    );
    if (!listing) throw notFound("This ad isn't available");
    return { listing };
  });

  app.post("/api/board", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req, reply) => {
    const me = requireMember(req);
    const b = parse(fields, req.body);
    if (!(CATEGORIES[b.area] as readonly string[]).includes(b.category)) throw badRequest("category", "Choose a category from the list.");
    if (b.area === "casual" && b.priceText) throw badRequest("no_price", "Casual connection ads can't have a price.");
    const live = await one<{ n: number }>(`SELECT count(*)::int AS n FROM listings WHERE author_id = $1 AND status IN ('live', 'review') AND expires_at > now()`, [me.id]);
    const limit = isPremium(me.plan) ? LIVE_LIMIT.premium : LIVE_LIMIT.free;
    if ((live?.n ?? 0) >= limit) throw badRequest("ad_limit", isPremium(me.plan) ? `You can have ${limit} ads at once.` : `Free members can have ${limit} ads at once. Go Premium for up to ${LIVE_LIMIT.premium}.`);
    const v = await checkAd(req, `${b.title}\n${b.body}\n${b.priceText ?? ""}`, me.id);
    const listing = await one<{ id: string; status: string }>(
      `INSERT INTO listings (author_id, area, mode, category, title, body, city, country, price_text, status, moderation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id, status`,
      [me.id, b.area, b.mode, b.category, b.title, b.body, b.city ?? null, me.country, b.priceText ?? null, v.action === "flag" ? "review" : "live", JSON.stringify({ ai: v.action, categories: v.categories })],
    );
    if (v.action === "flag") {
      await fileAiReport(v, { userId: me.id, kind: "listing", id: listing!.id, excerpt: `${b.title}: ${b.body}` });
      trackFlag(req, v, "listing");
    }
    track(req, "board.posted", { area: b.area, mode: b.mode });
    return reply.status(201).send({
      id: listing!.id,
      status: listing!.status,
      message: listing!.status === "review" ? "Thanks! A moderator will check your ad shortly before it goes live." : "Your ad is live.",
    });
  });

  app.patch("/api/board/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const b = parse(fields.partial(), req.body);
    const cur = await one<{ title: string; body: string; price_text: string | null; area: "services" | "casual"; status: string }>(
      `SELECT title, body, price_text, area, status FROM listings WHERE id = $1 AND author_id = $2 AND status IN ('live', 'review')`,
      [id, me.id],
    );
    if (!cur) throw notFound();
    const area = b.area ?? cur.area;
    if (b.category && !(CATEGORIES[area] as readonly string[]).includes(b.category)) throw badRequest("category", "Choose a category from the list.");
    const v = await checkAd(req, `${b.title ?? cur.title}\n${b.body ?? cur.body}\n${b.priceText ?? cur.price_text ?? ""}`, me.id);
    const status = v.action === "flag" || cur.status === "review" ? "review" : "live";
    await exec(
      `UPDATE listings SET area = $3, mode = COALESCE($4, mode), category = COALESCE($5, category), title = COALESCE($6, title),
         body = COALESCE($7, body), city = CASE WHEN $8::boolean THEN $9 ELSE city END,
         price_text = CASE WHEN $10::boolean THEN $11 ELSE price_text END, status = $12
       WHERE id = $1 AND author_id = $2`,
      [id, me.id, area, b.mode ?? null, b.category ?? null, b.title ?? null, b.body ?? null, b.city !== undefined, b.city ?? null, b.priceText !== undefined, b.priceText ?? null, status],
    );
    if (v.action === "flag") {
      await fileAiReport(v, { userId: me.id, kind: "listing", id, excerpt: `${b.title ?? cur.title}: ${b.body ?? cur.body}` });
      trackFlag(req, v, "listing");
    }
    track(req, "board.edited");
    return { status };
  });

  /** One photo per ad. Photos on ads are checked by a moderator first. */
  app.post("/api/board/:id/photo", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const own = await one<{ media_id: string | null }>(`SELECT media_id FROM listings WHERE id = $1 AND author_id = $2 AND status IN ('live', 'review')`, [id, me.id]);
    if (!own) throw notFound();
    const { file } = await readUpload(req);
    const media = await saveImage(me.id, "listing", file);
    await exec(`UPDATE listings SET media_id = $2 WHERE id = $1`, [id, media.id]);
    if (own.media_id) {
      const old = await one<{ storage_key: string }>(`DELETE FROM media WHERE id = $1 RETURNING storage_key`, [own.media_id]);
      if (old) await deleteFile(old.storage_key).catch(() => {});
    }
    return { mediaId: media.id, status: media.status };
  });

  app.delete("/api/board/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const n = await exec(`UPDATE listings SET status = 'removed' WHERE id = $1 AND author_id = $2 AND status <> 'removed'`, [id, me.id]);
    if (!n) throw notFound();
    track(req, "board.removed");
    return { ok: true };
  });

  /** Reply to an ad: opens a chat with the person who posted it (same country only). */
  app.post("/api/board/:id/reply", { config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const { body } = parse(z.object({ body: z.string().trim().min(1).max(1000) }), req.body);
    const l = await one<{ author_id: string; title: string }>(
      `SELECT l.author_id, l.title FROM listings l JOIN users u ON u.id = l.author_id
       WHERE l.id = $2 AND l.status = 'live' AND l.expires_at > now() AND u.status = 'active' AND NOT is_blocked(l.author_id, $1)`,
      [me.id, id],
    );
    if (!l) throw notFound("This ad isn't available");
    if (l.author_id === me.id) throw badRequest("own_ad", "That's your own ad.");
    if (!(await sameCountry(me.id, l.author_id))) throw forbidden("other_country", COUNTRY_MESSAGE);
    await guard(req, body, "message", { userId: me.id, kind: "message" }, contentBlocked);
    const out = await tx(async (db) => {
      const mt = await one<{ id: string }>(
        `INSERT INTO matches (user_a, user_b, source, started_by, listing_id)
         VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), 'listing', $1, $3)
         ON CONFLICT (user_a, user_b) DO UPDATE SET unmatched_at = NULL,
           listing_id = CASE WHEN matches.source = 'listing' THEN EXCLUDED.listing_id ELSE matches.listing_id END
         RETURNING id`,
        [me.id, l.author_id, id],
        db,
      );
      await exec(`INSERT INTO messages (match_id, sender_id, kind, body) VALUES ($1, NULL, 'system', $2)`, [mt!.id, `About the ad "${l.title}"`], db);
      const message = await one(
        `INSERT INTO messages (match_id, sender_id, kind, body) VALUES ($1, $2, 'text', $3)
         RETURNING id, match_id AS "matchId", sender_id AS "senderId", kind, body, created_at AS "createdAt", read_at AS "readAt"`,
        [mt!.id, me.id, body],
        db,
      );
      return { matchId: mt!.id, message };
    });
    emit(l.author_id, { type: "message", matchId: out.matchId, message: out.message });
    await notify(l.author_id, "listing", `${me.displayName} replied to your ad "${l.title}"`, me.id, out.matchId);
    track(req, "board.replied");
    return reply.status(201).send(out);
  });
}
