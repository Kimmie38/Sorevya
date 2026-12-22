import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { notFound, parse, uuid } from "../lib/http.js";
import { MEMBER_COLS, MEMBER_FROM, MEMBER_VISIBLE, type MemberCard } from "../lib/members.js";
import { notify } from "../lib/notify.js";
import { emit } from "../lib/realtime.js";
import { matchScore } from "../lib/score.js";
import { requireMember } from "../plugins/auth.js";

export async function matchRoutes(app: FastifyInstance) {
  /** Find your match: people you haven't decided on yet, best match first. */
  app.get("/api/match/deck", async (req) => {
    const me = requireMember(req);
    const q = parse(z.object({ lookingFor: z.string().max(40).optional() }), req.query);
    const mine = await one<{ interests: string[]; looking_for: string[] }>(`SELECT interests, looking_for FROM profiles WHERE user_id = $1`, [me.id]);
    const rows = await many<MemberCard>(
      `SELECT ${MEMBER_COLS}
       ${MEMBER_FROM}
       WHERE ${MEMBER_VISIBLE}
         AND NOT EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = $1 AND s.to_id = u.id)
         AND match_between(u.id, $1) IS NULL
         AND ($2::text IS NULL OR $2 = ANY (p.looking_for))
       ORDER BY u.last_active_at DESC
       LIMIT 200`,
      [me.id, q.lookingFor ?? null],
    );
    const deck = rows
      .map((m) => ({
        ...m,
        score: matchScore({ interests: m.interests, looking_for: m.lookingFor, miles: m.miles, verified: m.verified, online: m.online }, mine ?? { interests: [], looking_for: [] }),
        sharedInterests: m.interests.filter((i) => mine?.interests.includes(i)),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 50);
    return { deck };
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
         ON CONFLICT (user_a, user_b) DO UPDATE SET unmatched_at = NULL, created_at = CASE WHEN matches.unmatched_at IS NULL THEN matches.created_at ELSE now() END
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
    return me.plan === "premium" ? { count: members.length, members } : { count: members.length, members: [] };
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
