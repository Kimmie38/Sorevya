import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, contentBlocked, forbidden, notFound, parse, uuid } from "../lib/http.js";
import { MEMBER_COLS, MEMBER_FROM, MEMBER_LISTED, MEMBER_VISIBLE, type MemberCard } from "../lib/members.js";
import { guard } from "../lib/moderation.js";
import { notify } from "../lib/notify.js";
import { hostBalance, hostShare, payoutRisk } from "../lib/payments.js";
import { stripe } from "../lib/stripe.js";
import { requireMember } from "../plugins/auth.js";
import { COUNTRY_MESSAGE, sameCountry } from "./messages.js";

/**
 * Chat hosts: members who choose to be paid to chat. Members pay credits per message; the host earns when they reply.
 * Guardrails: clearly labelled as paid, same country only, no sexual content or off-app payment (AI moderator blocks it),
 * unanswered messages are refunded, a daily spending cap, and earnings are held before they can be withdrawn.
 */
const HOST_COLS = `h.price_credits AS "pricePerMessage", h.headline, h.topics,
  (SELECT count(DISTINCT mt.id)::int FROM matches mt WHERE mt.source = 'host' AND (mt.user_a = h.user_id OR mt.user_b = h.user_id)) AS chats,
  (SELECT round(100.0 * count(*) FILTER (WHERE settled = 'paid') / NULLIF(count(*) FILTER (WHERE settled IN ('paid', 'refunded')), 0))::int
     FROM messages m JOIN matches mt ON mt.id = m.match_id
     WHERE mt.source = 'host' AND (mt.user_a = h.user_id OR mt.user_b = h.user_id) AND m.created_at > now() - interval '30 days') AS "replyRate"`;

export async function hostRoutes(app: FastifyInstance) {
  app.get("/api/hosts", async (req) => {
    const me = requireMember(req);
    const q = parse(z.object({ topic: z.string().max(40).optional() }), req.query);
    const hosts = await many<MemberCard>(
      `SELECT ${MEMBER_COLS}, ${HOST_COLS}
       ${MEMBER_FROM} JOIN hosts h ON h.user_id = u.id
       WHERE ${MEMBER_VISIBLE} AND ${MEMBER_LISTED} AND h.enabled AND h.status = 'active'
         AND ($2::text IS NULL OR $2 = ANY (h.topics))
       ORDER BY (u.last_active_at > now() - interval '5 minutes') DESC, u.last_active_at DESC LIMIT 60`,
      [me.id, q.topic ?? null],
    );
    return { hosts, creditPence: config.CREDIT_PENCE, replyHours: config.HOST_REPLY_HOURS };
  });

  app.get("/api/hosts/me", async (req) => {
    const me = requireMember(req);
    const [host, balance, payouts, eligible] = await Promise.all([
      one(
        `SELECT enabled, price_credits AS "pricePerMessage", headline, topics, status, payouts_enabled AS "payoutsEnabled" FROM hosts WHERE user_id = $1`,
        [me.id],
      ),
      hostBalance(me.id),
      many(`SELECT id, amount_pence AS "amountPence", status, created_at AS "createdAt" FROM payouts WHERE host_id = $1 ORDER BY created_at DESC LIMIT 20`, [me.id]),
      one<{ ok: boolean }>(`SELECT created_at < now() - make_interval(days => $2) AS ok FROM users WHERE id = $1`, [me.id, config.HOST_MIN_ACCOUNT_DAYS]),
    ]);
    return {
      host,
      balance,
      payouts,
      rules: {
        commissionPct: config.HOST_COMMISSION_PCT,
        holdDays: config.HOST_HOLD_DAYS,
        replyHours: config.HOST_REPLY_HOURS,
        minPayoutPence: config.MIN_PAYOUT_PENCE,
        minAccountDays: config.HOST_MIN_ACCOUNT_DAYS,
        earnPerCreditPence: hostShare(1),
      },
      eligible: !!eligible?.ok,
    };
  });

  /** Turn hosting on or off and set a price. First time on needs the host terms accepted. */
  app.put("/api/hosts/me", async (req) => {
    const me = requireMember(req);
    const b = parse(
      z.object({
        enabled: z.boolean(),
        pricePerMessage: z.number().int().min(2).max(100).default(10),
        headline: z.string().trim().max(80).default(""),
        topics: z.array(z.string().trim().min(1).max(30)).max(6).default([]),
        acceptHostTerms: z.boolean().default(false),
      }),
      req.body,
    );
    const existing = await one<{ status: string; enabled: boolean }>(`SELECT status, enabled FROM hosts WHERE user_id = $1`, [me.id]);
    if (existing?.status === "suspended") throw forbidden("host_suspended", "Hosting is switched off on your account. Contact support.");
    if (b.enabled) {
      if (!existing && !b.acceptHostTerms) throw badRequest("terms_needed", "Please accept the chat host rules.");
      const old = await one<{ ok: boolean }>(`SELECT created_at < now() - make_interval(days => $2) AS ok FROM users WHERE id = $1`, [me.id, config.HOST_MIN_ACCOUNT_DAYS]);
      if (!old?.ok) throw forbidden("too_new", `You can become a chat host once your account is ${config.HOST_MIN_ACCOUNT_DAYS} days old.`);
    }
    if (b.headline || b.topics.length) await guard(req, `${b.headline}\n${b.topics.join(", ")}`, "profile", { userId: me.id, kind: "profile", id: me.id }, contentBlocked);
    await exec(
      `INSERT INTO hosts (user_id, enabled, price_credits, headline, topics) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET enabled = $2, price_credits = $3, headline = $4, topics = $5`,
      [me.id, b.enabled, b.pricePerMessage, b.headline, b.topics],
    );
    if (b.enabled && !existing) track(req, "hosts.enabled");
    if (existing && b.enabled !== existing.enabled) track(req, b.enabled ? "hosts.resumed" : "hosts.paused");
    return { ok: true };
  });

  /** Open (or reopen) a paid chat with a host. Nothing is charged until you send a message. */
  app.post("/api/hosts/:id/chat", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    if (id === me.id) throw badRequest("self", "That's you!");
    const host = await one(
      `SELECT 1 ${MEMBER_FROM} JOIN hosts h ON h.user_id = u.id WHERE u.id = $2 AND ${MEMBER_VISIBLE} AND h.enabled AND h.status = 'active'`,
      [me.id, id],
    );
    if (!host) throw notFound("This host isn't available");
    if (!(await sameCountry(me.id, id))) throw forbidden("other_country", COUNTRY_MESSAGE);
    const m = await tx(async (db) => {
      const existing = await one<{ id: string; source: string; unmatched_at: Date | null }>(
        `SELECT id, source, unmatched_at FROM matches WHERE user_a = LEAST($1::uuid, $2::uuid) AND user_b = GREATEST($1::uuid, $2::uuid) FOR UPDATE`,
        [me.id, id],
        db,
      );
      // Already matched for real: that chat stays free.
      if (existing && existing.source === "match" && !existing.unmatched_at) return { id: existing.id, free: true };
      if (existing) {
        await exec(`UPDATE matches SET source = 'host', started_by = $2, unmatched_at = NULL WHERE id = $1`, [existing.id, me.id], db);
        return { id: existing.id, free: false };
      }
      const created = await one<{ id: string }>(
        `INSERT INTO matches (user_a, user_b, source, started_by) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), 'host', $1) RETURNING id`,
        [me.id, id],
        db,
      );
      await exec(
        `INSERT INTO messages (match_id, sender_id, kind, body) VALUES ($1, NULL, 'system', 'Paid chat: each message you send costs credits. Unanswered messages are refunded. Keep it friendly and on Sorevya.')`,
        [created!.id],
        db,
      );
      return { id: created!.id, free: false };
    });
    track(req, "hosts.chat_started");
    const member = await one(`SELECT ${MEMBER_COLS} ${MEMBER_FROM} WHERE u.id = $2`, [me.id, id]);
    return { matchId: m.id, free: m.free, member };
  });

  /** Set up payouts (Stripe Connect Express). Returns a Stripe onboarding link. */
  app.post("/api/hosts/me/connect", async (req) => {
    const me = requireMember(req);
    const h = await one<{ account: string | null }>(`SELECT stripe_account_id AS account FROM hosts WHERE user_id = $1`, [me.id]);
    if (!h) throw badRequest("not_host", "Turn on hosting first.");
    if (!h.account) track(req, "hosts.payout_setup");
    if (config.PAYMENTS_DRIVER === "dev") {
      await exec(`UPDATE hosts SET payouts_enabled = true, stripe_account_id = COALESCE(stripe_account_id, 'acct_test') WHERE user_id = $1`, [me.id]);
      return { url: `${config.APP_URL}/app/wallet?connected=1` };
    }
    let account = h.account;
    if (!account) {
      const a = await stripe<{ id: string }>("POST", "accounts", { type: "express", country: me.country, email: me.email, capabilities: { transfers: { requested: true } } }, `acct-${me.id}`);
      account = a.id;
      await exec(`UPDATE hosts SET stripe_account_id = $2 WHERE user_id = $1`, [me.id, account]);
    }
    const link = await stripe<{ url: string }>("POST", "account_links", {
      account,
      type: "account_onboarding",
      refresh_url: `${config.APP_URL}/app/wallet?connect=retry`,
      return_url: `${config.APP_URL}/app/wallet?connected=1`,
    });
    return { url: link.url };
  });

  /** Ask for a payout of everything available. A moderator checks every payout before money moves. */
  app.post("/api/hosts/me/payouts", { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } }, async (req, reply) => {
    const me = requireMember(req);
    const payout = await tx(async (db) => {
      await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`payout:${me.id}`]);
      const h = await one<{ payouts_enabled: boolean; status: string }>(`SELECT payouts_enabled, status FROM hosts WHERE user_id = $1`, [me.id], db);
      if (!h) throw badRequest("not_host", "Turn on hosting first.");
      if (h.status === "suspended") throw forbidden("host_suspended", "Payouts are paused on your account.");
      if (!h.payouts_enabled) throw badRequest("connect_needed", "Set up your payout account first.");
      const pending = await one(`SELECT 1 FROM payouts WHERE host_id = $1 AND status IN ('review', 'approved')`, [me.id], db);
      if (pending) throw badRequest("payout_pending", "You already have a payout being processed.");
      const { available } = await hostBalance(me.id, db);
      if (available < config.MIN_PAYOUT_PENCE) throw badRequest("too_small", `You can withdraw once you have £${(config.MIN_PAYOUT_PENCE / 100).toFixed(2)} available.`);
      const flags = await payoutRisk(me.id, available, db);
      const p = await one<{ id: string }>(
        `INSERT INTO payouts (host_id, amount_pence, risk_flags) VALUES ($1, $2, $3) RETURNING id`,
        [me.id, available, flags],
        db,
      );
      await exec(`INSERT INTO host_ledger (host_id, amount_pence, reason, ref_id) VALUES ($1, $2, 'payout', $3)`, [me.id, -available, p!.id], db);
      return { id: p!.id, amountPence: available, status: "review", riskFlags: flags };
    });
    track(req, "hosts.payout_requested");
    await notify(me.id, "host", `Payout of £${(payout.amountPence / 100).toFixed(2)} requested. We'll check it and send it within 3 working days.`);
    return reply.status(201).send({ payout });
  });
}
