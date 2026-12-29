import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, notFound, parse, uuid } from "../lib/http.js";
import { notify } from "../lib/notify.js";
import { disconnectUser } from "../lib/realtime.js";
import { stripe } from "../lib/stripe.js";
import { requireAdmin } from "../plugins/auth.js";
import { audit, setStatus } from "./admin.js";

/** Admin queues for the paid and community features: ads, payments, fraud, payouts, hosts, communities. */
export async function adminMoneyRoutes(app: FastifyInstance) {
  // ------------------------------------------------------------ ads waiting for review
  app.get("/api/admin/listings", async (req) => {
    requireAdmin(req, "moderator");
    const q = parse(z.object({ status: z.enum(["review", "live", "rejected", "removed"]).default("review") }), req.query);
    const listings = await many(
      `SELECT l.id, l.area, l.mode, l.category, l.title, l.body, l.city, l.country, l.price_text AS "priceText", l.media_id AS "mediaId",
              l.status, l.moderation, l.created_at AS "createdAt", (l.promoted_until > now()) AS sponsored,
              u.id AS "userId", u.display_name AS "userName", u.email AS "userEmail"
       FROM listings l JOIN users u ON u.id = l.author_id
       WHERE l.status = $1 ORDER BY l.created_at ${q.status === "review" ? "ASC" : "DESC"} LIMIT 100`,
      [q.status],
    );
    return { listings };
  });

  app.post("/api/admin/listings/:id", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const b = parse(z.object({ action: z.enum(["approve", "reject", "remove"]), note: z.string().trim().max(500).default("") }), req.body);
    const status = b.action === "approve" ? "live" : b.action === "reject" ? "rejected" : "removed";
    const l = await tx(async (db) => {
      const row = await one<{ author_id: string; title: string }>(`UPDATE listings SET status = $2 WHERE id = $1 RETURNING author_id, title`, [id, status], db);
      if (!row) throw notFound();
      // Close the AI report that held it back.
      await exec(`UPDATE reports SET status = $2, action = $3, resolved_by = $4, resolved_at = now() WHERE target_kind = 'listing' AND target_id = $1 AND status = 'open'`, [
        id,
        b.action === "approve" ? "dismissed" : "actioned",
        b.action === "approve" ? "dismiss" : "remove_content",
        admin.id,
      ], db);
      await audit(db, admin.id, `listing.${b.action}`, row.author_id, { listing: id, note: b.note });
      return row;
    });
    track(req, b.action === "approve" ? "board.approved" : b.action === "reject" ? "board.rejected" : "board.taken_down", {}, l.author_id);
    await notify(
      l.author_id,
      "listing",
      b.action === "approve" ? `Your ad "${l.title}" is live.` : `Your ad "${l.title}" wasn't approved.${b.note ? ` ${b.note}` : " It didn't meet our Community Guidelines."}`,
      null,
      id,
    );
    return { ok: true };
  });

  // ------------------------------------------------------------ payments
  app.get("/api/admin/payments", async (req) => {
    requireAdmin(req, "admin");
    const q = parse(z.object({ status: z.enum(["all", "paid", "pending", "failed", "blocked", "refunded", "disputed"]).default("all") }), req.query);
    const [payments, totals] = await Promise.all([
      many(
        `SELECT p.id, p.product, p.amount_pence AS "amountPence", p.status, p.provider, p.card_country AS "cardCountry",
                p.risk_score AS "riskScore", p.risk_flags AS "riskFlags", p.created_at AS "createdAt", p.paid_at AS "paidAt",
                u.id AS "userId", u.display_name AS "userName", u.email AS "userEmail", u.country
         FROM payments p LEFT JOIN users u ON u.id = p.user_id
         WHERE ($1 = 'all' OR p.status = $1) ORDER BY p.created_at DESC LIMIT 200`,
        [q.status],
      ),
      one(
        `SELECT COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND paid_at > now() - interval '30 days'), 0)::int AS "revenue30d",
                COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND product LIKE 'premium%' AND paid_at > now() - interval '30 days'), 0)::int AS "premium30d",
                COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND product LIKE 'credits%' AND paid_at > now() - interval '30 days'), 0)::int AS "credits30d",
                COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND (product LIKE 'boost%' OR product = 'listing_7d') AND paid_at > now() - interval '30 days'), 0)::int AS "ads30d",
                count(*) FILTER (WHERE status = 'disputed')::int AS disputes,
                count(*) FILTER (WHERE status = 'blocked' AND created_at > now() - interval '30 days')::int AS "blocked30d"
         FROM payments`,
      ),
    ]);
    return { payments, totals };
  });

  /** Refund a payment through Stripe (credits bought with it are taken back by the refund webhook). */
  app.post("/api/admin/payments/:id/refund", async (req) => {
    const admin = requireAdmin(req, "admin");
    const id = uuid((req.params as { id: string }).id);
    const p = await one<{ provider_payment: string | null; user_id: string; status: string; product: string }>(`SELECT provider_payment, user_id, status, product FROM payments WHERE id = $1`, [id]);
    if (!p || p.status !== "paid") throw badRequest("not_paid", "Only paid payments can be refunded.");
    if (config.PAYMENTS_DRIVER === "stripe" && p.provider_payment) await stripe("POST", "refunds", { payment_intent: p.provider_payment }, `refund-${id}`);
    else {
      await exec(`UPDATE payments SET status = 'refunded' WHERE id = $1`, [id]);
      track(req, "payments.refunded", { product: p.product }, p.user_id); // Stripe refunds are recorded when its webhook confirms them
    }
    await tx((db) => audit(db, admin.id, "payment.refund", p.user_id, { payment: id }));
    return { ok: true };
  });

  // ------------------------------------------------------------ fraud
  app.get("/api/admin/fraud", async (req) => {
    requireAdmin(req, "moderator");
    const q = parse(z.object({ status: z.enum(["open", "cleared", "actioned"]).default("open") }), req.query);
    const flags = await many(
      `SELECT f.id, f.kind, f.severity, f.detail, f.status, f.created_at AS "createdAt",
              u.id AS "userId", u.display_name AS "userName", u.email AS "userEmail", u.status AS "userStatus", u.country,
              u.created_at AS "joinedAt",
              (SELECT count(*)::int FROM payments p WHERE p.user_id = u.id AND p.status = 'paid') AS "paidPayments",
              EXISTS (SELECT 1 FROM hosts h WHERE h.user_id = u.id AND h.enabled) AS "isHost"
       FROM fraud_flags f LEFT JOIN users u ON u.id = f.user_id
       WHERE f.status = $1 ORDER BY (f.severity = 'high') DESC, f.created_at DESC LIMIT 200`,
      [q.status],
    );
    return { flags };
  });

  app.post("/api/admin/fraud/:id", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const b = parse(z.object({ action: z.enum(["clear", "pause_host", "suspend"]), note: z.string().trim().max(500).default("") }), req.body);
    let disconnect: string | null = null;
    await tx(async (db) => {
      const f = await one<{ user_id: string | null }>(
        `UPDATE fraud_flags SET status = $2, resolved_by = $3, resolved_at = now() WHERE id = $1 RETURNING user_id`,
        [id, b.action === "clear" ? "cleared" : "actioned", admin.id],
        db,
      );
      if (!f) throw notFound();
      if (f.user_id && b.action === "pause_host") await exec(`UPDATE hosts SET status = 'suspended', enabled = false WHERE user_id = $1`, [f.user_id], db);
      if (f.user_id && b.action === "suspend") {
        await setStatus(db, f.user_id, "suspended");
        disconnect = f.user_id;
      }
      await audit(db, admin.id, `fraud.${b.action}`, f.user_id, { flag: id, note: b.note });
    });
    if (disconnect) disconnectUser(disconnect);
    return { ok: true };
  });

  // ------------------------------------------------------------ host payouts (every payout is checked by a person)
  app.get("/api/admin/payouts", async (req) => {
    requireAdmin(req, "admin");
    const q = parse(z.object({ status: z.enum(["review", "approved", "paid", "rejected", "failed"]).default("review") }), req.query);
    const payouts = await many(
      `SELECT po.id, po.amount_pence AS "amountPence", po.status, po.risk_flags AS "riskFlags", po.note, po.created_at AS "createdAt",
              u.id AS "userId", u.display_name AS "userName", u.email AS "userEmail", u.created_at AS "joinedAt",
              (SELECT count(DISTINCT m.sender_id)::int FROM host_ledger h JOIN messages m ON m.id = h.ref_id WHERE h.host_id = po.host_id AND h.reason = 'earning') AS payers,
              (SELECT COALESCE(sum(amount_pence), 0)::int FROM host_ledger h WHERE h.host_id = po.host_id AND h.reason = 'earning') AS lifetime
       FROM payouts po LEFT JOIN users u ON u.id = po.host_id
       WHERE po.status = $1 ORDER BY po.created_at LIMIT 100`,
      [q.status],
    );
    return { payouts };
  });

  app.post("/api/admin/payouts/:id", async (req) => {
    const admin = requireAdmin(req, "admin");
    const id = uuid((req.params as { id: string }).id);
    const b = parse(z.object({ action: z.enum(["approve", "reject"]), note: z.string().trim().max(500).default("") }), req.body);
    const po = await one<{ host_id: string; amount_pence: number; status: string; account: string | null }>(
      `SELECT po.host_id, po.amount_pence, po.status, h.stripe_account_id AS account FROM payouts po LEFT JOIN hosts h ON h.user_id = po.host_id WHERE po.id = $1`,
      [id],
    );
    if (!po || po.status !== "review") throw notFound();
    if (b.action === "reject") {
      await tx(async (db) => {
        await exec(`UPDATE payouts SET status = 'rejected', reviewed_by = $2, note = $3, decided_at = now() WHERE id = $1`, [id, admin.id, b.note], db);
        await exec(`INSERT INTO host_ledger (host_id, amount_pence, reason, ref_id) VALUES ($1, $2, 'adjust', $3)`, [po.host_id, po.amount_pence, id], db);
        await audit(db, admin.id, "payout.reject", po.host_id, { payout: id, note: b.note });
      });
      track(req, "hosts.payout_rejected", {}, po.host_id);
      await notify(po.host_id, "host", `Your payout wasn't approved.${b.note ? ` ${b.note}` : ""} The money is back in your balance.`);
      return { ok: true };
    }
    let ref: string | null = null;
    if (config.PAYMENTS_DRIVER === "stripe") {
      if (!po.account) throw badRequest("no_account", "This host hasn't set up a payout account.");
      const t = await stripe<{ id: string }>("POST", "transfers", { amount: po.amount_pence, currency: "gbp", destination: po.account, metadata: { payout_id: id } }, `payout-${id}`);
      ref = t.id;
    }
    await tx(async (db) => {
      await exec(`UPDATE payouts SET status = 'paid', provider_ref = $2, reviewed_by = $3, note = $4, decided_at = now() WHERE id = $1`, [id, ref ?? "test", admin.id, b.note], db);
      await audit(db, admin.id, "payout.approve", po.host_id, { payout: id, amount: po.amount_pence });
    });
    track(req, "hosts.payout_paid", {}, po.host_id);
    await notify(po.host_id, "host", `£${(po.amount_pence / 100).toFixed(2)} is on its way to your account.`);
    return { ok: true };
  });

  // ------------------------------------------------------------ hosts and communities
  app.get("/api/admin/hosts", async (req) => {
    requireAdmin(req, "moderator");
    const hosts = await many(
      `SELECT h.user_id AS "userId", u.display_name AS "userName", u.email AS "userEmail", h.enabled, h.status, h.price_credits AS "pricePerMessage",
              h.headline, h.payouts_enabled AS "payoutsEnabled", h.created_at AS "createdAt",
              (SELECT COALESCE(sum(amount_pence), 0)::int FROM host_ledger l WHERE l.host_id = h.user_id AND l.reason = 'earning') AS lifetime,
              (SELECT count(*)::int FROM reports r WHERE r.target_user_id = h.user_id AND r.created_at > now() - interval '30 days') AS "reports30d"
       FROM hosts h JOIN users u ON u.id = h.user_id ORDER BY h.created_at DESC LIMIT 200`,
    );
    return { hosts };
  });

  app.post("/api/admin/hosts/:id", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const { action } = parse(z.object({ action: z.enum(["suspend", "restore"]) }), req.body);
    await tx(async (db) => {
      const n = await exec(`UPDATE hosts SET status = $2, enabled = CASE WHEN $2 = 'suspended' THEN false ELSE enabled END WHERE user_id = $1`, [id, action === "suspend" ? "suspended" : "active"], db);
      if (!n) throw notFound();
      await audit(db, admin.id, `host.${action}`, id);
    });
    return { ok: true };
  });

  app.get("/api/admin/communities", async (req) => {
    requireAdmin(req, "moderator");
    const communities = await many(
      `SELECT c.id, c.name, c.description, c.topic, c.privacy, c.country, c.status, c.created_at AS "createdAt",
              u.display_name AS "ownerName", c.owner_id AS "ownerId",
              (SELECT count(*)::int FROM community_members m WHERE m.community_id = c.id AND m.status = 'member') AS members,
              (SELECT count(*)::int FROM community_messages m WHERE m.community_id = c.id AND m.created_at > now() - interval '7 days') AS "messages7d",
              (SELECT count(*)::int FROM reports r WHERE r.status = 'open' AND ((r.target_kind = 'community' AND r.target_id = c.id)
                 OR (r.target_kind = 'community_message' AND r.target_id IN (SELECT id FROM community_messages WHERE community_id = c.id)))) AS "openReports"
       FROM communities c LEFT JOIN users u ON u.id = c.owner_id ORDER BY "openReports" DESC, c.created_at DESC LIMIT 200`,
    );
    return { communities };
  });

  app.post("/api/admin/communities/:id", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const { action } = parse(z.object({ action: z.enum(["remove", "restore"]) }), req.body);
    await tx(async (db) => {
      const n = await exec(`UPDATE communities SET status = $2 WHERE id = $1`, [id, action === "remove" ? "removed" : "active"], db);
      if (!n) throw notFound();
      await audit(db, admin.id, `community.${action}`, null, { community: id });
    });
    return { ok: true };
  });

  /** Couple and group profiles, with who's on them. Read-only: one that breaks the rules is handled through its members. */
  app.get("/api/admin/shared-profiles", async (req) => {
    requireAdmin(req, "moderator");
    const profiles = await many(
      `SELECT sp.id, sp.kind, sp.name, sp.description, sp.created_at AS "createdAt",
              COALESCE(array_agg(u.display_name ORDER BY sm.role = 'owner' DESC, sm.consented_at) FILTER (WHERE sm.status = 'active'), '{}') AS members,
              count(*) FILTER (WHERE sm.status = 'invited')::int AS invited,
              COALESCE(bool_or(u.plan = 'premium_shared' AND (u.premium_until IS NULL OR u.premium_until > now())) FILTER (WHERE sm.status = 'active'), false) AS premium
       FROM shared_profiles sp LEFT JOIN shared_profile_members sm ON sm.profile_id = sp.id LEFT JOIN users u ON u.id = sm.user_id
       GROUP BY sp.id ORDER BY sp.created_at DESC LIMIT 200`,
    );
    return { profiles };
  });
}
