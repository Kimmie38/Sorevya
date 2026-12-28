import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { notFound, parse, uuid } from "../lib/http.js";
import { config } from "../config.js";
import { suggest, type Seeker } from "../lib/matching.js";
import { MEMBER_COLS, MEMBER_FROM, MEMBER_LISTED, MEMBER_VISIBLE, type MemberCard } from "../lib/members.js";
import { notify } from "../lib/notify.js";
import { emit } from "../lib/realtime.js";
import { requireMember } from "../plugins/auth.js";
import { isPremium } from "../lib/limits.js";

type Prefs = Omit<Seeker, "age"> & { age: number; km: number | null };

/** Candidates near the viewer, scored by lib/matching (null scores — people who don't fit — are dropped). */
async function scoredCandidates(meId: string, o: { where: string; lookingFor: string | null; limit: number }) {
  const PREFS = (a: string, u: string) => `json_build_object(
      'accountType', ${u}.account_type, 'age', age_years(${u}.dob), 'gender', ${a}.gender,
      'orientation', CASE WHEN ${a}.orientation_consent_at IS NOT NULL THEN ${a}.orientation END,
      'interestedIn', ${a}.interested_in, 'ageMin', ${a}.age_min, 'ageMax', ${a}.age_max, 'interests', ${a}.interests,
      'lookingFor', ${a}.looking_for, 'connectionTypes', ${a}.connection_types, 'languages', ${a}.languages)`;
  const mine = await one<{ prefs: Seeker; maxKm: number }>(
    `SELECT ${PREFS("p", "u")} AS prefs, p.max_km AS "maxKm" FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`,
    [meId],
  );
  if (!mine) return [];
  const radius = Math.min(config.MATCH_RADIUS_KM, mine.maxKm);
  const rows = await many<MemberCard & { prefs: Prefs; km: number | null }>(
    `SELECT ${MEMBER_COLS}, ${PREFS("p", "u")} AS prefs, (miles_between(p.lat, p.lng, mp.lat, mp.lng) * 1.609)::float AS km
     ${MEMBER_FROM}
     WHERE ${MEMBER_VISIBLE} AND ${MEMBER_LISTED} AND ${o.where}
       AND ($2::text IS NULL OR $2 = ANY (p.looking_for))
       AND (p.lat IS NULL OR mp.lat IS NULL OR miles_between(p.lat, p.lng, mp.lat, mp.lng) * 1.609 <= $3)
     ORDER BY u.last_active_at DESC
     LIMIT 300`,
    [meId, o.lookingFor, radius],
  );
  return rows
    .map(({ prefs, km, ...m }) => {
      const s = suggest(mine.prefs, { ...prefs, km, verified: m.verified, online: m.online, sponsored: m.sponsored }, radius);
      return s && { ...m, score: s.score, reasons: s.reasons, sharedInterests: m.interests.filter((i) => mine.prefs.interests.includes(i)) };
    })
    .filter((m): m is NonNullable<typeof m> => !!m)
    // Sponsored profiles get a lift, but someone who doesn't fit is never shown just because they paid.
    .sort((a, b) => b.score + (b.sponsored ? 15 : 0) - (a.score + (a.sponsored ? 15 : 0)))
    .slice(0, o.limit);
}

export async function matchRoutes(app: FastifyInstance) {
  /** Find your match: people you haven't decided on yet, best fit first (within your distance, up to 100 km). */
  app.get("/api/match/deck", async (req) => {
    const me = requireMember(req);
    const q = parse(z.object({ lookingFor: z.string().max(40).optional() }), req.query);
    const deck = await scoredCandidates(me.id, {
      where: `NOT EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = $1 AND s.to_id = u.id) AND match_between(u.id, $1) IS NULL`,
      lookingFor: q.lookingFor ?? null,
      limit: 50,
    });
    return { deck };
  });

  /** Sorevya AI suggestions: the best fits near you, each with the reasons it was suggested. */
  app.get("/api/match/suggestions", async (req) => {
    const me = requireMember(req);
    const suggestions = await scoredCandidates(me.id, {
      where: `match_between(u.id, $1) IS NULL AND NOT EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = $1 AND s.to_id = u.id AND s.decision = 'pass')`,
      lookingFor: null,
      limit: 12,
    });
    track(req, "matching.suggestions");
    return { suggestions, radiusKm: config.MATCH_RADIUS_KM };
  });

  /** Swipe up = like, down = pass. Two likes = a match (and a conversation). */
  app.post("/api/match/:id", { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const { decision } = parse(z.object({ decision: z.enum(["like", "pass"]) }), req.body);
    const target = await one(`SELECT 1 ${MEMBER_FROM} WHERE u.id = $2 AND ${MEMBER_VISIBLE}`, [me.id, id]);
    if (!target) throw notFound("This profile isn't available");

    const result = await tx(async (db) => {
      await exec(
        `INSERT INTO swipes (from_id, to_id, decision) VALUES ($1, $2, $3)
         ON CONFLICT (from_id, to_id) DO UPDATE SET decision = $3, created_at = now()`,
        [me.id, id, decision],
        db,
      );
      if (decision === "pass") return { matched: false as const, matchId: null };
      const likedBack = await one(`SELECT 1 FROM swipes WHERE from_id = $1 AND to_id = $2 AND decision = 'like'`, [id, me.id], db);
      if (!likedBack) {
        await notify(id, "like", "Someone new likes you. Swipe to find out who!", null, null, db);
        return { matched: false as const, matchId: null };
      }
      const m = await one<{ id: string; created: boolean }>(
        `INSERT INTO matches (user_a, user_b) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid))
         ON CONFLICT (user_a, user_b) DO UPDATE SET unmatched_at = NULL, source = 'match',
           created_at = CASE WHEN matches.unmatched_at IS NULL THEN matches.created_at ELSE now() END
         RETURNING id, (xmax = 0) AS created`,
        [me.id, id],
        db,
      );
      await exec(`INSERT INTO messages (match_id, sender_id, kind, body) VALUES ($1, NULL, 'system', 'You matched! Say hello 👋')`, [m!.id], db);
      await notify(id, "match", `It's a match with ${me.displayName}!`, me.id, m!.id, db);
      await notify(me.id, "match", "It's a match!", id, m!.id, db);
      return { matched: true as const, matchId: m!.id };
    });

    track(req, decision === "like" ? "matching.like" : "matching.pass");
    if (result.matched) {
      track(req, "matching.match");
      const [forThem, forMe] = await Promise.all([
        one(`SELECT ${MEMBER_COLS} ${MEMBER_FROM} WHERE u.id = $2`, [id, me.id]),
        one(`SELECT ${MEMBER_COLS} ${MEMBER_FROM} WHERE u.id = $2`, [me.id, id]),
      ]);
      emit(id, { type: "match", matchId: result.matchId!, member: forThem });
      return { ...result, member: forMe };
    }
    return result;
  });

  /** People who liked you that you haven't answered yet ("requests"). */
  app.get("/api/likes/incoming", async (req) => {
    const me = requireMember(req);
    const members = await many<MemberCard>(
      `SELECT ${MEMBER_COLS}
       ${MEMBER_FROM}
       JOIN swipes s ON s.from_id = u.id AND s.to_id = $1 AND s.decision = 'like'
       WHERE ${MEMBER_VISIBLE}
         AND NOT EXISTS (SELECT 1 FROM swipes mine WHERE mine.from_id = $1 AND mine.to_id = u.id)
       ORDER BY s.created_at DESC LIMIT 100`,
      [me.id],
    );
    // Free plan sees how many; Premium sees who.
    return isPremium(me.plan) ? { count: members.length, members } : { count: members.length, members: [] };
  });

  /** Unmatch: ends the conversation and stops any private-photo sharing both ways. */
  app.delete("/api/matches/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const other = await tx(async (db) => {
      const m = await one<{ other: string }>(
        `UPDATE matches SET unmatched_at = now()
         WHERE id = $1 AND (user_a = $2 OR user_b = $2) AND unmatched_at IS NULL
         RETURNING CASE WHEN user_a = $2 THEN user_b ELSE user_a END AS other`,
        [id, me.id],
        db,
      );
      if (!m) throw notFound();
      await exec(
        `UPDATE photo_grants SET status = 'revoked', updated_at = now()
         WHERE (owner_id = $1 AND viewer_id = $2) OR (owner_id = $2 AND viewer_id = $1)`,
        [me.id, m.other],
        db,
      );
      await exec(`UPDATE swipes SET decision = 'pass' WHERE from_id = $1 AND to_id = $2`, [me.id, m.other], db);
      return m.other;
    });
    track(req, "matching.unmatch");
    emit(other, { type: "photo_grant", ownerId: me.id, status: "revoked" });
    return { ok: true };
  });

  /** "Start over" on the deck: forget your passes (likes stay). */
  app.delete("/api/match/passes", async (req) => {
    const me = requireMember(req);
    const n = await exec(`DELETE FROM swipes WHERE from_id = $1 AND decision = 'pass'`, [me.id]);
    return { cleared: n };
  });
}
