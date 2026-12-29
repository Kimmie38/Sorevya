import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx, type Db, pool } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, contentBlocked, forbidden, notFound, parse, uuid } from "../lib/http.js";
import { isPremium } from "../lib/limits.js";
import { checkOrBlock, guard, reportIfFlagged } from "../lib/moderation.js";
import { notify } from "../lib/notify.js";
import { emit } from "../lib/realtime.js";
import { requireMember } from "../plugins/auth.js";

/**
 * Communities: groups with a shared chat for more than two people. Members of a community live in the same country
 * (the same rule as chats). Owners and moderators run their group; Sorevya AI checks every message.
 */
export const TOPICS = ["Social", "Nights out", "Fitness", "Food & drink", "Music", "Books & film", "Travel", "Gaming", "LGBTQ+", "Couples", "Wellbeing", "Local"] as const;
const MAX_MEMBERS = 500;
const LIMITS = { create: { free: 1, premium: 5 }, join: { free: 10, premium: 50 } };

type Role = "owner" | "moderator" | "member";

const COMMUNITY_COLS = `c.id, c.name, c.description, c.topic, c.privacy, c.city, c.media_id AS "mediaId", c.created_at AS "createdAt",
  (SELECT count(*)::int FROM community_members x WHERE x.community_id = c.id AND x.status = 'member') AS members,
  cm.role AS "myRole", cm.status AS "myStatus",
  CASE WHEN cm.status = 'member' THEN (SELECT count(*)::int FROM community_messages m
     WHERE m.community_id = c.id AND m.deleted_at IS NULL AND m.created_at > cm.last_read_at AND m.sender_id IS DISTINCT FROM $1) END AS unread,
  (SELECT row_to_json(x) FROM (SELECT m.body, m.created_at AS "createdAt", u.display_name AS "senderName"
     FROM community_messages m LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.community_id = c.id AND m.deleted_at IS NULL AND cm.status = 'member' ORDER BY m.created_at DESC LIMIT 1) x) AS "lastMessage"`;

const MSG_COLS = `m.id, m.community_id AS "communityId", m.sender_id AS "senderId", u.display_name AS "senderName",
  (SELECT md.id FROM media md WHERE md.owner_id = u.id AND md.kind = 'profile' AND md.status = 'live' ORDER BY md.position LIMIT 1) AS "senderPhotoId",
  m.body, m.created_at AS "createdAt"`;

async function membership(communityId: string, userId: string, db: Db = pool) {
  return one<{ role: Role; status: string }>(`SELECT role, status FROM community_members WHERE community_id = $1 AND user_id = $2`, [communityId, userId], db);
}

async function requireMemberOf(communityId: string, userId: string) {
  const m = await membership(communityId, userId);
  if (!m || m.status !== "member") throw forbidden("not_member", "Join this community first.");
  return m;
}

async function broadcast(communityId: string, event: Parameters<typeof emit>[1]) {
  const members = await many<{ user_id: string }>(`SELECT user_id FROM community_members WHERE community_id = $1 AND status = 'member'`, [communityId]);
  for (const m of members) emit(m.user_id, event);
}

const VISIBLE = `c.status = 'active' AND c.country = (SELECT country FROM users WHERE id = $1)
  AND NOT EXISTS (SELECT 1 FROM community_members b WHERE b.community_id = c.id AND b.user_id = $1 AND b.status = 'banned')`;

export async function communityRoutes(app: FastifyInstance) {
  app.get("/api/communities", async (req) => {
    const me = requireMember(req);
    const q = parse(z.object({ q: z.string().trim().max(60).optional(), topic: z.string().max(40).optional() }), req.query);
    const [mine, discover] = await Promise.all([
      many(
        `SELECT ${COMMUNITY_COLS} FROM communities c JOIN community_members cm ON cm.community_id = c.id AND cm.user_id = $1
         WHERE c.status = 'active' AND cm.status IN ('member', 'requested')
         ORDER BY COALESCE((SELECT max(created_at) FROM community_messages m WHERE m.community_id = c.id), c.created_at) DESC`,
        [me.id],
      ),
      many(
        `SELECT ${COMMUNITY_COLS} FROM communities c LEFT JOIN community_members cm ON cm.community_id = c.id AND cm.user_id = $1
         WHERE ${VISIBLE} AND cm.user_id IS NULL
           AND ($2::text IS NULL OR c.name ILIKE '%' || $2 || '%' OR c.description ILIKE '%' || $2 || '%' OR c.city ILIKE '%' || $2 || '%')
           AND ($3::text IS NULL OR c.topic = $3)
         ORDER BY members DESC, c.created_at DESC LIMIT 40`,
        [me.id, q.q || null, q.topic ?? null],
      ),
    ]);
    return { mine, discover, topics: TOPICS };
  });

  app.post("/api/communities", { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } }, async (req, reply) => {
    const me = requireMember(req);
    const b = parse(
      z.object({
        name: z.string().trim().min(3).max(60),
        description: z.string().trim().max(600).default(""),
        topic: z.enum(TOPICS).default("Social"),
        privacy: z.enum(["public", "private"]).default("public"),
        city: z.string().trim().max(60).nullable().optional(),
      }),
      req.body,
    );
    const owned = await one<{ n: number }>(`SELECT count(*)::int AS n FROM communities WHERE owner_id = $1 AND status = 'active'`, [me.id]);
    const limit = isPremium(me.plan) ? LIMITS.create.premium : LIMITS.create.free;
    if ((owned?.n ?? 0) >= limit) throw badRequest("create_limit", isPremium(me.plan) ? `You can run ${limit} communities.` : `Free members can run ${limit} community. Go Premium to run up to ${LIMITS.create.premium}.`);
    await guard(req, `${b.name}\n${b.description}`, "community", { userId: me.id, kind: "community" }, contentBlocked);
    const c = await tx(async (db) => {
      const row = await one<{ id: string }>(
        `INSERT INTO communities (name, description, topic, privacy, country, city, owner_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [b.name, b.description, b.topic, b.privacy, me.country, b.city ?? null, me.id],
        db,
      );
      await exec(`INSERT INTO community_members (community_id, user_id, role) VALUES ($1, $2, 'owner')`, [row!.id, me.id], db);
      await exec(`INSERT INTO community_messages (community_id, sender_id, body) VALUES ($1, NULL, $2)`, [row!.id, `${me.displayName} started ${b.name}. Say hello!`], db);
      return row!;
    });
    track(req, "communities.created", { privacy: b.privacy });
    return reply.status(201).send({ id: c.id });
  });

  app.get("/api/communities/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const community = await one(
      `SELECT ${COMMUNITY_COLS}, c.owner_id AS "ownerId" FROM communities c LEFT JOIN community_members cm ON cm.community_id = c.id AND cm.user_id = $1
       WHERE c.id = $2 AND ${VISIBLE}`,
      [me.id, id],
    );
    if (!community) throw notFound("This community isn't available");
    return { community };
  });

  app.patch("/api/communities/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const m = await requireMemberOf(id, me.id);
    if (m.role !== "owner") throw forbidden("owner_only", "Only the owner can edit the community.");
    const b = parse(
      z.object({
        name: z.string().trim().min(3).max(60).optional(),
        description: z.string().trim().max(600).optional(),
        topic: z.enum(TOPICS).optional(),
        privacy: z.enum(["public", "private"]).optional(),
      }),
      req.body,
    );
    await guard(req, `${b.name ?? ""}\n${b.description ?? ""}`, "community", { userId: me.id, kind: "community", id }, contentBlocked);
    await exec(
      `UPDATE communities SET name = COALESCE($2, name), description = COALESCE($3, description), topic = COALESCE($4, topic), privacy = COALESCE($5, privacy) WHERE id = $1`,
      [id, b.name ?? null, b.description ?? null, b.topic ?? null, b.privacy ?? null],
    );
    track(req, "communities.edited");
    return { ok: true };
  });

  /** Join a public community, or ask to join a private one. */
  app.post("/api/communities/:id/join", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const c = await one<{ privacy: string; owner_id: string | null; name: string; members: number }>(
      `SELECT c.privacy, c.owner_id, c.name, (SELECT count(*)::int FROM community_members x WHERE x.community_id = c.id AND x.status = 'member') AS members
       FROM communities c WHERE c.id = $2 AND ${VISIBLE}`,
      [me.id, id],
    );
    if (!c) throw notFound("This community isn't available");
    if (c.members >= MAX_MEMBERS) throw badRequest("full", "This community is full.");
    const joined = await one<{ n: number }>(`SELECT count(*)::int AS n FROM community_members WHERE user_id = $1 AND status = 'member'`, [me.id]);
    const limit = isPremium(me.plan) ? LIMITS.join.premium : LIMITS.join.free;
    if ((joined?.n ?? 0) >= limit) throw badRequest("join_limit", `You can be in ${limit} communities at once.`);
    const status = c.privacy === "private" ? "requested" : "member";
    await exec(
      `INSERT INTO community_members (community_id, user_id, status) VALUES ($1, $2, $3)
       ON CONFLICT (community_id, user_id) DO UPDATE SET status = CASE WHEN community_members.status = 'banned' THEN 'banned' ELSE $3 END`,
      [id, me.id, status],
    );
    if (status === "requested" && c.owner_id) await notify(c.owner_id, "community", `${me.displayName} asked to join ${c.name}`, me.id, id);
    track(req, status === "member" ? "communities.joined" : "communities.requested");
    return { status };
  });

  /** Leave. An owner who leaves hands over to a moderator (or the longest-standing member); alone, the community closes. */
  app.post("/api/communities/:id/leave", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    let closed = false;
    await tx(async (db) => {
      const m = await membership(id, me.id, db);
      if (!m || m.status === "banned") throw notFound();
      await exec(`DELETE FROM community_members WHERE community_id = $1 AND user_id = $2`, [id, me.id], db);
      if (m.role !== "owner") return;
      const next = await one<{ user_id: string }>(
        `SELECT user_id FROM community_members WHERE community_id = $1 AND status = 'member' ORDER BY role = 'moderator' DESC, joined_at LIMIT 1`,
        [id],
        db,
      );
      if (!next) {
        await exec(`UPDATE communities SET status = 'removed' WHERE id = $1`, [id], db);
        closed = true;
      } else {
        await exec(`UPDATE community_members SET role = 'owner' WHERE community_id = $1 AND user_id = $2`, [id, next.user_id], db);
        await exec(`UPDATE communities SET owner_id = $2 WHERE id = $1`, [id, next.user_id], db);
      }
    });
    track(req, "communities.left");
    if (closed) track(req, "communities.closed");
    return { ok: true };
  });

  app.get("/api/communities/:id/members", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const m = await requireMemberOf(id, me.id);
    const members = await many(
      `SELECT cm.user_id AS id, u.display_name AS name, cm.role, cm.status, cm.joined_at AS "joinedAt",
              (SELECT md.id FROM media md WHERE md.owner_id = u.id AND md.kind = 'profile' AND md.status = 'live' ORDER BY md.position LIMIT 1) AS "photoId"
       FROM community_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.community_id = $1 AND u.status = 'active' AND (cm.status = 'member' OR $2::boolean)
       ORDER BY cm.status = 'requested' DESC, cm.role = 'owner' DESC, cm.role = 'moderator' DESC, cm.joined_at LIMIT 500`,
      [id, m.role !== "member"],
    );
    return { members };
  });

  /** Owners and moderators: approve requests, remove or ban people. Only the owner can make moderators. */
  app.post("/api/communities/:id/members/:userId", async (req) => {
    const me = requireMember(req);
    const p = req.params as { id: string; userId: string };
    const id = uuid(p.id);
    const target = uuid(p.userId);
    const { action } = parse(z.object({ action: z.enum(["approve", "remove", "ban", "make_moderator", "remove_moderator"]) }), req.body);
    const mine = await requireMemberOf(id, me.id);
    if (mine.role === "member") throw forbidden("mods_only", "Only the owner and moderators can do that.");
    if ((action === "make_moderator" || action === "remove_moderator") && mine.role !== "owner") throw forbidden("owner_only", "Only the owner can change moderators.");
    const theirs = await membership(id, target);
    if (!theirs) throw notFound();
    if (theirs.role === "owner" || (theirs.role === "moderator" && mine.role !== "owner")) throw forbidden("forbidden", "You can't change that person's membership.");
    let changed = 0;
    if (action === "approve") changed = await exec(`UPDATE community_members SET status = 'member', joined_at = now() WHERE community_id = $1 AND user_id = $2 AND status = 'requested'`, [id, target]);
    if (action === "remove") changed = await exec(`DELETE FROM community_members WHERE community_id = $1 AND user_id = $2`, [id, target]);
    if (action === "ban") changed = await exec(`UPDATE community_members SET status = 'banned', role = 'member' WHERE community_id = $1 AND user_id = $2`, [id, target]);
    if (action === "make_moderator") await exec(`UPDATE community_members SET role = 'moderator' WHERE community_id = $1 AND user_id = $2 AND status = 'member'`, [id, target]);
    if (action === "remove_moderator") await exec(`UPDATE community_members SET role = 'member' WHERE community_id = $1 AND user_id = $2`, [id, target]);
    // A request that's let in counts as that person joining.
    if (changed && action === "approve") track(req, "communities.joined", { approved: true }, target);
    if (changed && (action === "remove" || action === "ban")) track(req, "communities.member_removed", { banned: action === "ban" }, target);
    if (action === "approve") {
      const c = await one<{ name: string }>(`SELECT name FROM communities WHERE id = $1`, [id]);
      await notify(target, "community", `You're in! Welcome to ${c?.name ?? "the community"}`, me.id, id);
    }
    return { ok: true };
  });

  // ------------------------------------------------------------ group chat
  app.get("/api/communities/:id/messages", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const q = parse(z.object({ before: z.string().datetime().optional() }), req.query);
    await requireMemberOf(id, me.id);
    const rows = await many(
      `SELECT ${MSG_COLS} FROM community_messages m LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.community_id = $1 AND m.deleted_at IS NULL AND ($2::timestamptz IS NULL OR m.created_at < $2)
         AND (m.sender_id IS NULL OR NOT is_blocked(m.sender_id, $3))
       ORDER BY m.created_at DESC LIMIT 60`,
      [id, q.before ?? null, me.id],
    );
    return { messages: rows.reverse(), hasMore: rows.length === 60 };
  });

  app.post("/api/communities/:id/messages", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const { body } = parse(z.object({ body: z.string().trim().min(1).max(2000) }), req.body);
    await requireMemberOf(id, me.id);
    const v = await checkOrBlock(req, body, "group", me.id, "community_message", contentBlocked);
    const message = await one<{ id: string }>(
      `WITH m AS (INSERT INTO community_messages (community_id, sender_id, body) VALUES ($1, $2, $3) RETURNING *)
       SELECT ${MSG_COLS} FROM m LEFT JOIN users u ON u.id = m.sender_id`,
      [id, me.id, body],
    );
    await reportIfFlagged(req, v, "group", me.id, "community_message", message!.id, body);
    await exec(`UPDATE community_members SET last_read_at = now() WHERE community_id = $1 AND user_id = $2`, [id, me.id]);
    await broadcast(id, { type: "community_message", communityId: id, message });
    track(req, "communities.message");
    return reply.status(201).send({ message });
  });

  app.post("/api/communities/:id/read", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    await exec(`UPDATE community_members SET last_read_at = now() WHERE community_id = $1 AND user_id = $2`, [id, me.id]);
    return { ok: true };
  });

  /** Delete a message: your own, or anyone's if you moderate the community. */
  app.delete("/api/communities/:id/messages/:messageId", async (req) => {
    const me = requireMember(req);
    const p = req.params as { id: string; messageId: string };
    const id = uuid(p.id);
    const mid = uuid(p.messageId);
    const m = await requireMemberOf(id, me.id);
    const n = await exec(
      `UPDATE community_messages SET deleted_at = now(), body = '' WHERE id = $1 AND community_id = $2 AND deleted_at IS NULL AND (sender_id = $3 OR $4::boolean)`,
      [mid, id, me.id, m.role !== "member"],
    );
    if (!n) throw notFound();
    await broadcast(id, { type: "community_deleted", communityId: id, messageId: mid });
    track(req, "communities.message_removed");
    return { ok: true };
  });
}
