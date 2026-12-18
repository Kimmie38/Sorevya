import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { many, one } from "../db.js";
import { notFound, parse, uuid } from "../lib/http.js";
import { MEMBER_COLS, MEMBER_FROM, MEMBER_MILES, MEMBER_VISIBLE, MOMENT_COLS, MOMENT_VISIBLE, type MemberCard } from "../lib/members.js";
import { requireMember } from "../plugins/auth.js";

export async function memberRoutes(app: FastifyInstance) {
  /** Grid of members with filters. */
  app.get("/api/discover", async (req) => {
    const me = requireMember(req);
    const q = parse(
      z.object({
        minAge: z.coerce.number().int().min(18).max(99).optional(),
        maxAge: z.coerce.number().int().min(18).max(99).optional(),
        maxMiles: z.coerce.number().int().min(1).max(500).optional(),
        online: z.enum(["true", "false"]).optional(),
        interest: z.string().max(40).optional(),
        lookingFor: z.string().max(40).optional(),
        q: z.string().trim().max(40).optional(),
        offset: z.coerce.number().int().min(0).max(1000).default(0),
      }),
      req.query,
    );
    const members = await many<MemberCard>(
      `SELECT ${MEMBER_COLS}
       ${MEMBER_FROM}
       WHERE ${MEMBER_VISIBLE}
         AND ($2::int IS NULL OR age_years(u.dob) >= $2)
         AND ($3::int IS NULL OR age_years(u.dob) <= $3)
         AND ($4::int IS NULL OR ${MEMBER_MILES} <= $4)
         AND (NOT $5::boolean OR (pv.show_online AND u.last_active_at > now() - interval '5 minutes'))
         AND ($6::text IS NULL OR $6 = ANY (p.interests))
         AND ($7::text IS NULL OR $7 = ANY (p.looking_for))
         AND ($8::text IS NULL OR u.display_name ILIKE '%' || $8 || '%')
       ORDER BY (pv.show_online AND u.last_active_at > now() - interval '5 minutes') DESC, u.last_active_at DESC
       LIMIT 30 OFFSET $9`,
      [me.id, q.minAge ?? null, q.maxAge ?? null, q.maxMiles ?? null, q.online === "true", q.interest ?? null, q.lookingFor ?? null, q.q || null, q.offset],
    );
    return { members, nextOffset: members.length === 30 ? q.offset + 30 : null };
  });

  /** One member's profile. */
  app.get("/api/members/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const member = await one<MemberCard>(`SELECT ${MEMBER_COLS} ${MEMBER_FROM} WHERE u.id = $2 AND ${MEMBER_VISIBLE}`, [me.id, id]);
    if (!member) throw notFound("This profile isn't available");
    const photos = await many<{ id: string }>(
      `SELECT id FROM media WHERE owner_id = $1 AND kind = 'profile' AND status = 'live' ORDER BY position, created_at`,
      [id],
    );
    const grant = await one<{ status: string }>(`SELECT status FROM photo_grants WHERE owner_id = $1 AND viewer_id = $2`, [id, me.id]);
    return { member: { ...member, photoIds: photos.map((p) => p.id), privateAccess: grant?.status ?? "none" } };
  });

  /** Their moments: 'matches only' ones come back locked (no media id) unless you're matched. */
  app.get("/api/members/:id/moments", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const visible = await one(`SELECT 1 ${MEMBER_FROM} WHERE u.id = $2 AND ${MEMBER_VISIBLE}`, [me.id, id]);
    if (!visible) throw notFound();
    const rows = await many<{ id: string; audience: string; locked: boolean; mediaId: string | null; caption: string; createdAt: string }>(
      `SELECT mo.id, mo.audience, mo.created_at AS "createdAt",
              (mo.audience = 'matches' AND match_between(mo.author_id, $1) IS NULL) AS locked,
              CASE WHEN mo.audience = 'everyone' OR match_between(mo.author_id, $1) IS NOT NULL THEN mo.media_id END AS "mediaId",
              CASE WHEN mo.audience = 'everyone' OR match_between(mo.author_id, $1) IS NOT NULL THEN mo.caption ELSE '' END AS caption
       FROM moments mo JOIN media m ON m.id = mo.media_id
       WHERE mo.author_id = $2 AND mo.deleted_at IS NULL AND m.status = 'live'
       ORDER BY mo.created_at DESC LIMIT 60`,
      [me.id, id],
    );
    return { moments: rows };
  });

  /** A single moment with full details (used when opening one from a profile). */
  app.get("/api/moments/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const moment = await one(`SELECT ${MOMENT_COLS} FROM moments mo WHERE mo.id = $2 AND ${MOMENT_VISIBLE}`, [me.id, id]);
    if (!moment) throw notFound();
    return { moment };
  });
}
