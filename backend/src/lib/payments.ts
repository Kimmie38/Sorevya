import { config } from "../config.js";
import { exec, many, one, type Db, pool } from "../db.js";
import { notify } from "./notify.js";

/** Everything Sorevya sells. Prices in pence (GBP). Subscriptions renew monthly through Stripe. */
export const PRODUCTS = {
  premium: { name: "Sorevya Premium (Individual)", pence: 1499, recurring: true },
  premium_shared: { name: "Sorevya Premium (Couple / Group)", pence: 1999, recurring: true },
  boost_24h: { name: "Sponsored profile, 24 hours", pence: 499, hours: 24 },
  boost_7d: { name: "Sponsored profile, 7 days", pence: 1499, hours: 168 },
  listing_7d: { name: "Sponsored ad, 7 days", pence: 699, hours: 168 },
  credits_100: { name: "100 chat credits", pence: 999, credits: 100 },
  credits_300: { name: "300 chat credits", pence: 2499, credits: 300 },
  credits_1000: { name: "1,000 chat credits", pence: 6999, credits: 1000 },
} as const satisfies Record<string, { name: string; pence: number; recurring?: boolean; hours?: number; credits?: number }>;
export type ProductId = keyof typeof PRODUCTS;
export const PRODUCT_IDS = Object.keys(PRODUCTS) as [ProductId, ...ProductId[]];

// ------------------------------------------------------------------ fraud checks

export type Risk = { allowed: boolean; score: number; flags: string[]; message?: string };

/**
 * Run before a checkout is created. Hard stops for patterns that are almost always fraud
 * (new account spending big, many purchases at once, a past chargeback), a score for the rest.
 */
export async function assessPurchase(userId: string, product: ProductId, requestCountry: string | null, db: Db = pool): Promise<Risk> {
  const pence = PRODUCTS[product].pence;
  const s = await one<{
    age_hours: number;
    country: string;
    today_n: number;
    today_pence: number;
    failed_24h: number;
    disputes: number;
    open_high: number;
  }>(
    `SELECT extract(epoch FROM now() - u.created_at) / 3600 AS age_hours, u.country,
            (SELECT count(*)::int FROM payments p WHERE p.user_id = u.id AND p.status = 'paid' AND p.created_at > now() - interval '1 day') AS today_n,
            (SELECT COALESCE(sum(amount_pence), 0)::int FROM payments p WHERE p.user_id = u.id AND p.status IN ('paid', 'pending') AND p.created_at > now() - interval '1 day') AS today_pence,
            (SELECT count(*)::int FROM payments p WHERE p.user_id = u.id AND p.status IN ('failed', 'blocked') AND p.created_at > now() - interval '1 day') AS failed_24h,
            (SELECT count(*)::int FROM payments p WHERE p.user_id = u.id AND p.status = 'disputed') AS disputes,
            (SELECT count(*)::int FROM fraud_flags f WHERE f.user_id = u.id AND f.status = 'open' AND f.severity = 'high') AS open_high
     FROM users u WHERE u.id = $1`,
    [userId],
    db,
  );
  if (!s) return { allowed: false, score: 100, flags: ["no_user"] };
  const stop = (flag: string, message: string): Risk => ({ allowed: false, score: 100, flags: [flag], message });
  if (s.disputes > 0) return stop("previous_dispute", "Payments are paused on your account. Please contact support.");
  if (s.open_high > 0) return stop("under_review", "Payments are paused while we check your account. Please contact support.");
  if (s.failed_24h >= 3) return stop("repeated_failures", "Too many payments didn't go through today. Please try again tomorrow.");
  if (s.today_n >= 6) return stop("velocity", "That's a lot of purchases today. Please try again tomorrow.");
  if (s.today_pence + pence > 20000) return stop("daily_amount", "You've reached today's spending limit of £200.");
  if (s.age_hours < 24 && pence > 2500) return stop("new_account_large", "New accounts can spend up to £25 on their first day.");

  const flags: string[] = [];
  let score = 0;
  if (s.age_hours < 24 * 7) (score += 20), flags.push("new_account");
  if (requestCountry && requestCountry !== s.country) (score += 25), flags.push("country_mismatch");
  if (s.today_n >= 3) (score += 15), flags.push("many_today");
  if (s.failed_24h > 0) (score += 10 * s.failed_24h), flags.push("recent_failures");
  return { allowed: true, score, flags };
}

export async function raiseFlag(userId: string, kind: string, severity: "low" | "medium" | "high", detail: object, db: Db = pool) {
  await exec(
    `INSERT INTO fraud_flags (user_id, kind, severity, detail)
     SELECT $1, $2, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM fraud_flags WHERE user_id = $1 AND kind = $2 AND status = 'open')`,
    [userId, kind, severity, JSON.stringify(detail)],
    db,
  );
}

// ------------------------------------------------------------------ fulfilment

/** Add to whatever premium time is left (so renewing early doesn't lose days). */
async function grantPremium(userIds: string[], plan: "premium" | "premium_shared", until: Date | null, db: Db) {
  await exec(
    `UPDATE users SET plan = $2,
       premium_until = COALESCE($3::timestamptz, GREATEST(COALESCE(premium_until, now()), now()) + interval '30 days')
     WHERE id = ANY ($1::uuid[])`,
    [userIds, plan, until],
    db,
  );
}

/** Everyone who shares a couple/group profile with this member (including them). */
export async function sharedMembers(userId: string, db: Db = pool) {
  const rows = await many<{ user_id: string }>(
    `SELECT m2.user_id FROM shared_profile_members m1
     JOIN shared_profile_members m2 ON m2.profile_id = m1.profile_id AND m2.status = 'active'
     WHERE m1.user_id = $1 AND m1.status = 'active'`,
    [userId],
    db,
  );
  return rows.length ? rows.map((r) => r.user_id) : [userId];
}

/**
 * Mark a payment paid and hand over what was bought. Safe to call twice (Stripe retries webhooks):
 * only the call that moves it from pending to paid does anything.
 */
export async function fulfil(db: Db, paymentId: string, extra: { providerPayment?: string | null; cardCountry?: string | null; periodEnd?: Date | null } = {}) {
  const p = await one<{ id: string; user_id: string; product: ProductId; ref_id: string | null; amount_pence: number }>(
    `UPDATE payments SET status = 'paid', paid_at = now(), provider_payment = COALESCE($2, provider_payment), card_country = COALESCE($3, card_country)
     WHERE id = $1 AND status = 'pending' RETURNING id, user_id, product, ref_id, amount_pence`,
    [paymentId, extra.providerPayment ?? null, extra.cardCountry ?? null],
    db,
  );
  if (!p) return null;
  const item = PRODUCTS[p.product] as { name: string; pence: number; recurring?: boolean; hours?: number; credits?: number };
  if (p.product === "premium") await grantPremium([p.user_id], "premium", extra.periodEnd ?? null, db);
  if (p.product === "premium_shared") await grantPremium(await sharedMembers(p.user_id, db), "premium_shared", extra.periodEnd ?? null, db);
  if (p.product.startsWith("boost_"))
    await exec(
      `INSERT INTO boosts (user_id, payment_id, starts_at, ends_at)
       SELECT $1, $2, s, s + make_interval(hours => $3)
       FROM (SELECT GREATEST(now(), COALESCE((SELECT max(ends_at) FROM boosts WHERE user_id = $1), now())) AS s) x`,
      [p.user_id, p.id, item.hours],
      db,
    );
  if (p.product === "listing_7d" && p.ref_id)
    await exec(
      `UPDATE listings SET promoted_until = GREATEST(COALESCE(promoted_until, now()), now()) + make_interval(hours => $2),
         expires_at = GREATEST(expires_at, now() + make_interval(hours => $2))
       WHERE id = $1`,
      [p.ref_id, item.hours],
      db,
    );
  if (item.credits) await exec(`INSERT INTO credit_ledger (user_id, delta, reason, ref_id) VALUES ($1, $2, 'purchase', $3)`, [p.user_id, item.credits, p.id], db);

  const owner = await one<{ country: string }>(`SELECT country FROM users WHERE id = $1`, [p.user_id], db);
  if (extra.cardCountry && owner && extra.cardCountry !== owner.country) {
    await exec(`UPDATE payments SET risk_flags = array_append(risk_flags, 'card_country') WHERE id = $1`, [p.id], db);
    await raiseFlag(p.user_id, "card_country", "low", { payment: p.id, card: extra.cardCountry, member: owner.country }, db);
  }
  await notify(p.user_id, "payment", `Payment received: ${item.name}. Thank you!`, null, p.id, db);
  return p;
}

/** A chargeback: take back what was bought, stop held host earnings it paid for, and pause the account's payments. */
export async function handleDispute(db: Db, providerPayment: string) {
  const p = await one<{ id: string; user_id: string; product: ProductId }>(
    `UPDATE payments SET status = 'disputed' WHERE provider_payment = $1 AND status IN ('paid', 'refunded') RETURNING id, user_id, product`,
    [providerPayment],
    db,
  );
  if (!p) return null;
  const item = PRODUCTS[p.product] as { credits?: number };
  if (item.credits) await exec(`INSERT INTO credit_ledger (user_id, delta, reason, ref_id) VALUES ($1, $2, 'chargeback', $3)`, [p.user_id, -item.credits, p.id], db);
  if (p.product === "premium" || p.product === "premium_shared") await exec(`UPDATE users SET plan = 'free', premium_until = NULL WHERE id = ANY ($1::uuid[])`, [await sharedMembers(p.user_id, db)], db);
  // Earnings from this member's paid messages that are still on hold are reversed.
  await exec(
    `INSERT INTO host_ledger (host_id, amount_pence, reason, ref_id, available_at)
     SELECT h.host_id, -h.amount_pence, 'reversal', h.ref_id, h.available_at
     FROM host_ledger h JOIN messages m ON m.id = h.ref_id
     WHERE h.reason = 'earning' AND h.available_at > now() AND m.sender_id = $1
       AND NOT EXISTS (SELECT 1 FROM host_ledger r WHERE r.reason = 'reversal' AND r.ref_id = h.ref_id)`,
    [p.user_id],
    db,
  );
  await raiseFlag(p.user_id, "chargeback", "high", { payment: p.id }, db);
  return p;
}

// ------------------------------------------------------------------ credits

export async function creditBalance(userId: string, db: Db = pool) {
  const r = await one<{ n: number }>(`SELECT COALESCE(sum(delta), 0)::int AS n FROM credit_ledger WHERE user_id = $1`, [userId], db);
  return r?.n ?? 0;
}

/** Credits spent on paid chats today (UK day), after refunds. */
export async function spentToday(userId: string, db: Db = pool) {
  const r = await one<{ n: number }>(
    `SELECT COALESCE(-sum(delta), 0)::int AS n FROM credit_ledger
     WHERE user_id = $1 AND reason IN ('chat_hold', 'chat_refund') AND created_at >= ((now() AT TIME ZONE 'Europe/London')::date AT TIME ZONE 'Europe/London')`,
    [userId],
    db,
  );
  return Math.max(0, r?.n ?? 0);
}

/** What a host gets for a message that cost this many credits (after Sorevya's commission). */
export const hostShare = (credits: number) => Math.floor((credits * config.CREDIT_PENCE * (100 - config.HOST_COMMISSION_PCT)) / 100);

/** When a host answers, every paid message waiting in that chat is paid out to them (after the hold). */
export async function settleOnReply(db: Db, matchId: string, hostId: string) {
  const paid = await many<{ id: string; credits: number }>(
    `UPDATE messages SET settled = 'paid' WHERE match_id = $1 AND settled = 'held' AND sender_id <> $2 RETURNING id, credits`,
    [matchId, hostId],
    db,
  );
  for (const m of paid)
    await exec(
      `INSERT INTO host_ledger (host_id, amount_pence, reason, ref_id, available_at) VALUES ($1, $2, 'earning', $3, now() + make_interval(days => $4))`,
      [hostId, hostShare(m.credits), m.id, config.HOST_HOLD_DAYS],
      db,
    );
  return paid.length;
}

/** Hourly: paid messages nobody answered in time go back to the sender. */
export async function refundUnanswered(db: Db = pool) {
  const rows = await many<{ id: string; sender_id: string; credits: number }>(
    `UPDATE messages SET settled = 'refunded'
     WHERE settled = 'held' AND created_at < now() - make_interval(hours => $1)
     RETURNING id, sender_id, credits`,
    [config.HOST_REPLY_HOURS],
    db,
  );
  for (const r of rows) await exec(`INSERT INTO credit_ledger (user_id, delta, reason, ref_id) VALUES ($1, $2, 'chat_refund', $3)`, [r.sender_id, r.credits, r.id], db);
  const people = new Set(rows.map((r) => r.sender_id));
  for (const u of people) await notify(u, "host", "Some paid messages weren't answered in time, so your credits were refunded.", null, null, db);
  return rows.length;
}

export async function hostBalance(hostId: string, db: Db = pool) {
  const r = await one<{ available: number; held: number; lifetime: number }>(
    `SELECT COALESCE(sum(amount_pence) FILTER (WHERE available_at <= now() OR reason = 'payout'), 0)::int AS available,
            COALESCE(sum(amount_pence) FILTER (WHERE available_at > now() AND reason <> 'payout'), 0)::int AS held,
            COALESCE(sum(amount_pence) FILTER (WHERE reason = 'earning'), 0)::int AS lifetime
     FROM host_ledger WHERE host_id = $1`,
    [hostId],
    db,
  );
  return { available: Math.max(0, r?.available ?? 0), held: r?.held ?? 0, lifetime: r?.lifetime ?? 0 };
}

/** Signs that a payout may be fraud (e.g. one person "paying" themselves through a second account). */
export async function payoutRisk(hostId: string, amount: number, db: Db = pool) {
  const flags: string[] = [];
  const s = await one<{ payouts: number; top_share: number; new_payers: number; payers: number; open_flags: number }>(
    `WITH earn AS (
       SELECT m.sender_id, sum(h.amount_pence) AS p FROM host_ledger h JOIN messages m ON m.id = h.ref_id
       WHERE h.host_id = $1 AND h.reason = 'earning' AND h.created_at > now() - interval '60 days' GROUP BY 1)
     SELECT (SELECT count(*)::int FROM payouts WHERE host_id = $1 AND status = 'paid') AS payouts,
            COALESCE((SELECT max(p) / NULLIF(sum(p), 0) FROM earn), 0)::float AS top_share,
            (SELECT count(*)::int FROM earn e JOIN users u ON u.id = e.sender_id WHERE u.created_at > now() - interval '7 days') AS new_payers,
            (SELECT count(*)::int FROM earn) AS payers,
            (SELECT count(*)::int FROM fraud_flags WHERE user_id = $1 AND status = 'open') AS open_flags`,
    [hostId],
    db,
  );
  if (!s?.payouts) flags.push("first_payout");
  if (amount > 50000) flags.push("large");
  if ((s?.top_share ?? 0) > 0.8 && (s?.payers ?? 0) <= 2) flags.push("single_payer");
  if ((s?.new_payers ?? 0) > 0 && (s?.new_payers ?? 0) >= (s?.payers ?? 1) / 2) flags.push("new_payers");
  if (s?.open_flags) flags.push("host_flagged");
  return flags;
}
