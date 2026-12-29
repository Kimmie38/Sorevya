import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, tx, type Db, pool } from "../db.js";
import { track } from "../lib/activity.js";
import { contentBlocked, forbidden, limitReached, notFound, parse, uuid } from "../lib/http.js";
import { fileAiReport, moderateText, recordBlock, trackFlag } from "../lib/moderation.js";
import { creditBalance, settleOnReply, spentToday } from "../lib/payments.js";
import { MEMBER_COLS, MEMBER_FROM, type MemberCard } from "../lib/members.js";
import { notify } from "../lib/notify.js";
import { addSocket, emit, isConnected } from "../lib/realtime.js";
import { requireMember } from "../plugins/auth.js";

const MESSAGE_COLS = `m.id, m.match_id AS "matchId", m.sender_id AS "senderId", m.kind, m.body, m.created_at AS "createdAt", m.credits, m.settled`;

type Convo = { other: string; source: "match" | "listing" | "host"; startedBy: string | null };

/** A conversation you're part of (or 404). */
async function convo(matchId: string, userId: string, db: Db = pool) {
  const row = await one<Convo>(
    `SELECT CASE WHEN user_a = $2 THEN user_b ELSE user_a END AS other, source, started_by AS "startedBy"
     FROM matches
     WHERE id = $1 AND (user_a = $2 OR user_b = $2) AND unmatched_at IS NULL AND NOT is_blocked(user_a, user_b)`,
    [matchId, userId],
    db,
  );
  if (!row) throw notFound("This conversation isn't available");
  return row;
}
const otherIn = async (matchId: string, userId: string, db: Db = pool) => (await convo(matchId, userId, db)).other;

/** Only members who live in the same country can message each other. */
export async function sameCountry(a: string, b: string, db: Db = pool) {
  const r = await one<{ same: boolean }>(`SELECT (SELECT country FROM users WHERE id = $1) = (SELECT country FROM users WHERE id = $2) AS same`, [a, b], db);
  return !!r?.same;
}
export const COUNTRY_MESSAGE = "You can only chat with members who live in the same country as you.";

export async function messageRoutes(app: FastifyInstance) {
  /** Inbox: one row per match with the latest message and unread count. */
  app.get("/api/conversations", async (req) => {
    const me = requireMember(req);
    const rows = await many<{ matchId: string; otherId: string; lastMessage: unknown; unread: number; updatedAt: string }>(
      `SELECT mt.id AS "matchId",
              CASE WHEN mt.user_a = $1 THEN mt.user_b ELSE mt.user_a END AS "otherId",
              (SELECT row_to_json(x) FROM (SELECT ${MESSAGE_COLS} FROM messages m WHERE m.match_id = mt.id AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 1) x) AS "lastMessage",
              (SELECT count(*)::int FROM messages m WHERE m.match_id = mt.id AND m.sender_id IS DISTINCT FROM $1 AND m.sender_id IS NOT NULL AND m.read_at IS NULL) AS unread,
              COALESCE((SELECT max(m.created_at) FROM messages m WHERE m.match_id = mt.id), mt.created_at) AS "updatedAt",
              mt.source, mt.started_by AS "startedBy", mt.listing_id AS "listingId",
              (SELECT title FROM listings l WHERE l.id = mt.listing_id) AS "listingTitle",
              CASE WHEN mt.source = 'host' THEN (SELECT price_credits FROM hosts h WHERE h.user_id = CASE WHEN mt.started_by = mt.user_a THEN mt.user_b ELSE mt.user_a END) END AS "pricePerMessage"
       FROM matches mt
       WHERE (mt.user_a = $1 OR mt.user_b = $1) AND mt.unmatched_at IS NULL AND NOT is_blocked(mt.user_a, mt.user_b)
       ORDER BY "updatedAt" DESC
       LIMIT 200`,
      [me.id],
    );
    const members = await many<MemberCard>(`SELECT ${MEMBER_COLS} ${MEMBER_FROM} WHERE u.id = ANY ($2::uuid[]) AND u.status = 'active'`, [
      me.id,
      rows.map((r) => r.otherId),
    ]);
    const byId = new Map(members.map((m) => [m.id, m]));
    return {
      conversations: rows.filter((r) => byId.has(r.otherId)).map((r) => ({ ...r, member: byId.get(r.otherId) })),
    };
  });

  app.get("/api/conversations/:id/messages", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const q = parse(z.object({ before: z.string().datetime().optional() }), req.query);
    const other = await otherIn(id, me.id);
    // Read receipts only show if both people have them switched on.
    const receipts = await one<{ on: boolean }>(
      `SELECT bool_and(read_receipts) AS on FROM privacy WHERE user_id IN ($1, $2)`,
      [me.id, other],
    );
    const messages = await many(
      `SELECT ${MESSAGE_COLS}, CASE WHEN $3::boolean OR m.sender_id IS DISTINCT FROM $4 THEN m.read_at END AS "readAt"
       FROM messages m
       WHERE m.match_id = $1 AND m.deleted_at IS NULL AND ($2::timestamptz IS NULL OR m.created_at < $2)
       ORDER BY m.created_at DESC LIMIT 50`,
      [id, q.before ?? null, receipts?.on ?? false, me.id],
    );
    return { messages: messages.reverse(), hasMore: messages.length === 50 };
  });

  app.post("/api/conversations/:id/messages", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const { body } = parse(z.object({ body: z.string().trim().min(1).max(2000) }), req.body);
    const c = await convo(id, me.id);
    const other = c.other;
    const active = await one(`SELECT 1 FROM users WHERE id = $1 AND status = 'active'`, [other]);
    if (!active) throw forbidden("unavailable", "This member can't receive messages right now.");
    if (!(await sameCountry(me.id, other))) {
      track(req, "messages.country_blocked");
      throw forbidden("other_country", COUNTRY_MESSAGE);
    }
    const paidChat = c.source === "host";
    const verdict = await moderateText(body, paidChat ? "paid_chat" : "message");
    if (verdict.action === "block") {
      await recordBlock(req, verdict, paidChat ? "paid_chat" : "message", { userId: me.id, kind: "message", excerpt: body });
      contentBlocked(verdict);
    }

    // Paid chats: the member who opened the chat pays the host per message; the host's replies are free.
    const payer = paidChat && c.startedBy === me.id;
    let answered = 0;
    const message = await tx(async (db) => {
      let credits = 0;
      if (payer) {
        const host = await one<{ price: number }>(
          `SELECT price_credits AS price FROM hosts WHERE user_id = $1 AND enabled AND status = 'active'`,
          [other],
          db,
        );
        if (!host) throw forbidden("host_unavailable", "This host isn't taking paid chats right now.");
        await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`credits:${me.id}`]); // one spend at a time
        const [balance, spent, cap] = await Promise.all([
          creditBalance(me.id, db),
          spentToday(me.id, db),
          one<{ cap: number }>(`SELECT spend_cap_credits AS cap FROM users WHERE id = $1`, [me.id], db),
        ]);
        if (balance < host.price) {
          track(req, "payments.no_credits");
          throw limitReached("no_credits", `This message costs ${host.price} credits. Top up to send it.`, { price: host.price, balance });
        }
        if (spent + host.price > (cap?.cap ?? 0)) {
          track(req, "payments.spend_cap");
          throw limitReached("spend_cap", "You've reached your daily limit for paid chats. You can change it in your wallet.", { cap: cap?.cap ?? 0, spent });
        }
        credits = host.price;
      }
      const m = await one<{ id: string }>(
        `INSERT INTO messages (match_id, sender_id, kind, body, credits, settled) VALUES ($1, $2, 'text', $3, $4, $5)
         RETURNING id, match_id AS "matchId", sender_id AS "senderId", kind, body, created_at AS "createdAt", read_at AS "readAt", credits, settled`,
        [id, me.id, body, credits, credits ? "held" : null],
        db,
      );
      if (credits) await exec(`INSERT INTO credit_ledger (user_id, delta, reason, ref_id) VALUES ($1, $2, 'chat_hold', $3)`, [me.id, -credits, m!.id], db);
      if (paidChat && !payer) answered = await settleOnReply(db, id, me.id);
      return m!;
    });
    if (verdict.action === "flag") {
      await fileAiReport(verdict, { userId: me.id, kind: "message", id: message.id, excerpt: body });
      trackFlag(req, verdict, paidChat ? "paid_chat" : "message");
    }
    emit(other, { type: "message", matchId: id, message });
    emit(me.id, { type: "message", matchId: id, message });
    track(req, "messages.sent");
    if (payer) track(req, "hosts.paid_message");
    if (answered) track(req, "hosts.replied", { messages: answered });
    if (!isConnected(other)) await notify(other, "message", `New message from ${me.displayName}`, me.id, id);
    return reply.status(201).send({ message });
  });

  app.post("/api/conversations/:id/read", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const other = await otherIn(id, me.id);
    const n = await exec(
      `UPDATE messages SET read_at = now() WHERE match_id = $1 AND sender_id = $2 AND read_at IS NULL`,
      [id, other],
    );
    if (n) {
      const receipts = await one<{ on: boolean }>(`SELECT bool_and(read_receipts) AS on FROM privacy WHERE user_id IN ($1, $2)`, [me.id, other]);
      if (receipts?.on) emit(other, { type: "read", matchId: id, by: me.id, at: new Date().toISOString() });
    }
    return { ok: true };
  });

  /** Delete one of your own messages for both people. */
  app.delete("/api/messages/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const n = await exec(`UPDATE messages SET deleted_at = now(), body = '' WHERE id = $1 AND sender_id = $2 AND deleted_at IS NULL`, [id, me.id]);
    if (!n) throw notFound();
    return { ok: true };
  });

  // ------------------------------------------------------------ live socket
  /**
   * WebSocket at /api/ws (same cookie session).
   * Client → server: {"type":"typing","matchId":"…"}   Server → client: see LiveEvent in lib/realtime.ts
   */
  app.get("/api/ws", { websocket: true }, (socket, req) => {
    const user = req.user;
    if (!user || user.status !== "active") {
      socket.close(4401, "unauthorized");
      return;
    }
    addSocket(user.id, socket);
    const allowed = new Map<string, string>(); // matchId → other user (checked once per socket)
    let lastTyping = 0;
    socket.on("message", async (raw: Buffer) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; matchId?: string };
        if (msg.type === "ping") return socket.send(JSON.stringify({ type: "pong" }));
        if (msg.type !== "typing" || typeof msg.matchId !== "string") return;
        if (Date.now() - lastTyping < 1500) return;
        lastTyping = Date.now();
        let other = allowed.get(msg.matchId);
        if (!other) {
          other = await otherIn(uuid(msg.matchId), user.id);
          allowed.set(msg.matchId, other);
        }
        emit(other, { type: "typing", matchId: msg.matchId, from: user.id });
      } catch {
        /* ignore bad frames */
      }
    });
  });
}
