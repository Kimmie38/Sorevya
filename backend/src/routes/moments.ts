import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, contentBlocked, notFound, parse, uuid } from "../lib/http.js";
import { guard } from "../lib/moderation.js";
import { deleteFile } from "../lib/media.js";
import { MEMBER_COLS, MEMBER_FROM, MEMBER_VISIBLE, MOMENT_COLS, MOMENT_VISIBLE, type MemberCard } from "../lib/members.js";
import { notify } from "../lib/notify.js";
import { requireMember } from "../plugins/auth.js";
import { readUpload, saveImage } from "./media.js";

type MomentRow = {
  id: string;
  authorId: string;
  mediaId: string;
  status: string;
  caption: string;
  audience: "everyone" | "matches";
  createdAt: string;
  likes: number;
  liked: boolean;
  commentCount: number;
};

const COMMENT_COLS = `c.id, c.moment_id AS "momentId", c.author_id AS "authorId", u.display_name AS "authorName", c.body, c.created_at AS "createdAt"`;

/** Attach author cards and the latest comments to a list of moments. */
async function hydrate(viewerId: string, rows: MomentRow[]) {
  if (!rows.length) return [];
  const authorIds = [...new Set(rows.map((r) => r.authorId).filter((id) => id !== viewerId))];
  const ids = rows.map((r) => r.id);
  const [authors, comments] = await Promise.all([
    many<MemberCard>(`SELECT ${MEMBER_COLS} ${MEMBER_FROM} WHERE u.id = ANY ($2::uuid[])`, [viewerId, authorIds]),
    many<{ momentId: string }>(
      `SELECT * FROM (
         SELECT ${COMMENT_COLS}, row_number() OVER (PARTITION BY c.moment_id ORDER BY c.created_at DESC) AS rn
         FROM moment_comments c JOIN users u ON u.id = c.author_id
         WHERE c.moment_id = ANY ($1::uuid[]) AND c.deleted_at IS NULL AND NOT is_blocked(c.author_id, $2)
       ) x WHERE rn <= 2 ORDER BY "createdAt"`,
      [ids, viewerId],
    ),
  ]);
  const byId = new Map(authors.map((a) => [a.id, a]));
  return rows.map((r) => ({
    ...r,
    mine: r.authorId === viewerId,
    author: r.authorId === viewerId ? null : (byId.get(r.authorId) ?? null),
    comments: comments.filter((c) => c.momentId === r.id).map(({ rn: _rn, ...c }: Record<string, unknown>) => c),
  }));
}

async function visibleMoment(viewerId: string, id: string) {
  const m = await one<MomentRow>(`SELECT ${MOMENT_COLS} FROM moments mo WHERE mo.id = $2 AND ${MOMENT_VISIBLE}`, [viewerId, id]);
  if (!m) throw notFound("This moment isn't available");
  return m;
}

export async function momentRoutes(app: FastifyInstance) {
  /** Home feed: newest moments you're allowed to see. tab=matches → only from people you've matched with. */
  app.get("/api/feed", async (req) => {
    const me = requireMember(req);
    const q = parse(z.object({ tab: z.enum(["all", "matches"]).default("all"), before: z.string().datetime().optional() }), req.query);
    const rows = await many<MomentRow>(
      `SELECT ${MOMENT_COLS}
       FROM moments mo
       WHERE ${MOMENT_VISIBLE}
         AND (mo.author_id = $1 OR EXISTS (SELECT 1 ${MEMBER_FROM} WHERE u.id = mo.author_id AND ${MEMBER_VISIBLE}))
         AND ($2 = 'all' OR mo.author_id = $1 OR match_between(mo.author_id, $1) IS NOT NULL)
         AND ($3::timestamptz IS NULL OR mo.created_at < $3)
       ORDER BY mo.created_at DESC
       LIMIT 20`,
      [me.id, q.tab, q.before ?? null],
    );
    const moments = await hydrate(me.id, rows);
    return { moments, nextBefore: rows.length === 20 ? rows[rows.length - 1].createdAt : null };
  });

  /** Share a moment: multipart with `file`, `caption`, `audience` (everyone | matches). */
  app.post("/api/moments", { config: { rateLimit: { max: 15, timeWindow: "1 hour" } } }, async (req, reply) => {
    const me = requireMember(req);
    const { file, fields } = await readUpload(req);
    const f = parse(
      z.object({ caption: z.string().trim().max(280).default(""), audience: z.enum(["everyone", "matches"]).optional() }),
      fields,
    );
    const audience =
      f.audience ?? (await one<{ a: "everyone" | "matches" }>(`SELECT moments_audience AS a FROM privacy WHERE user_id = $1`, [me.id]))?.a ?? "everyone";
    if (f.caption) await guard(req, f.caption, "caption", { userId: me.id, kind: "moment" }, contentBlocked);
    const media = await saveImage(me.id, "moment", file);
    const row = await one<{ id: string }>(`INSERT INTO moments (author_id, media_id, caption, audience) VALUES ($1, $2, $3, $4) RETURNING id`, [
      me.id,
      media.id,
      f.caption,
      audience,
    ]);
    track(req, "moments.posted", { audience });
    const [moment] = await hydrate(me.id, [await visibleMoment(me.id, row!.id)]);
    return reply.status(201).send({ moment });
  });

  app.patch("/api/moments/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const b = parse(z.object({ audience: z.enum(["everyone", "matches"]).optional(), caption: z.string().trim().max(280).optional() }), req.body);
    if (b.caption) await guard(req, b.caption, "caption", { userId: me.id, kind: "moment", id }, contentBlocked);
    const n = await exec(
      `UPDATE moments SET audience = COALESCE($3, audience), caption = COALESCE($4, caption) WHERE id = $1 AND author_id = $2 AND deleted_at IS NULL`,
      [id, me.id, b.audience ?? null, b.caption ?? null],
    );
    if (!n) throw notFound();
    return { ok: true };
  });

  app.delete("/api/moments/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const row = await one<{ storage_key: string }>(
      // Deleting the photo cascades to the moment, its likes and comments.
      `DELETE FROM media WHERE id = (SELECT media_id FROM moments WHERE id = $1 AND author_id = $2 AND deleted_at IS NULL) RETURNING storage_key`,
      [id, me.id],
    );
    if (!row) throw notFound();
    await deleteFile(row.storage_key);
    track(req, "moments.removed");
    return { ok: true };
  });

  // ------------------------------------------------------------ likes
  app.post("/api/moments/:id/like", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const m = await visibleMoment(me.id, id);
    const added = await exec(`INSERT INTO moment_likes (moment_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, me.id]);
    if (added) track(req, "moments.liked");
    if (added && m.authorId !== me.id) await notify(m.authorId, "moment_like", `${me.displayName} liked your moment`, me.id, id);
    return { liked: true, likes: m.likes + added };
  });

  app.delete("/api/moments/:id/like", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const m = await visibleMoment(me.id, id);
    const removed = await exec(`DELETE FROM moment_likes WHERE moment_id = $1 AND user_id = $2`, [id, me.id]);
    return { liked: false, likes: Math.max(0, m.likes - removed) };
  });

  // ------------------------------------------------------------ comments
  app.get("/api/moments/:id/comments", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    await visibleMoment(me.id, id);
    const comments = await many(
      `SELECT ${COMMENT_COLS} FROM moment_comments c JOIN users u ON u.id = c.author_id
       WHERE c.moment_id = $1 AND c.deleted_at IS NULL AND NOT is_blocked(c.author_id, $2)
       ORDER BY c.created_at LIMIT 200`,
      [id, me.id],
    );
    return { comments };
  });

  app.post("/api/moments/:id/comments", { config: { rateLimit: { max: 30, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const { body } = parse(z.object({ body: z.string().trim().min(1).max(300) }), req.body);
    const m = await visibleMoment(me.id, id);
    await guard(req, body, "comment", { userId: me.id, kind: "comment" }, contentBlocked);
    const comment = await one(
      `WITH c AS (INSERT INTO moment_comments (moment_id, author_id, body) VALUES ($1, $2, $3) RETURNING *)
       SELECT ${COMMENT_COLS} FROM c JOIN users u ON u.id = c.author_id`,
      [id, me.id, body],
    );
    track(req, "moments.commented");
    if (m.authorId !== me.id) await notify(m.authorId, "moment_comment", `${me.displayName} commented: ${body.slice(0, 60)}`, me.id, id);
    return reply.status(201).send({ comment });
  });

  /** Delete your own comment, or any comment on your moment. */
  app.delete("/api/comments/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const n = await exec(
      `UPDATE moment_comments c SET deleted_at = now()
       WHERE c.id = $1 AND c.deleted_at IS NULL
         AND (c.author_id = $2 OR EXISTS (SELECT 1 FROM moments mo WHERE mo.id = c.moment_id AND mo.author_id = $2))`,
      [id, me.id],
    );
    if (!n) throw badRequest("not_allowed", "You can't delete that comment");
    return { ok: true };
  });
}
