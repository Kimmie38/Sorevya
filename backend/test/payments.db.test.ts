/**
 * Money flows against a real database. Skipped unless TEST_DATABASE_URL points at a migrated, throwaway database:
 *   TEST_DATABASE_URL=postgres://sorevya:dev@localhost:5432/sorevya_test npm test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

const skip = !url && "set TEST_DATABASE_URL to run";
const db = await import("../src/db.ts");
const pay = await import("../src/lib/payments.ts");
const limits = await import("../src/lib/limits.ts");
const mod = await import("../src/lib/moderation.ts");

after(() => db.pool.end());

async function user(daysOld: number, country = "GB") {
  const r = await db.one<{ id: string }>(
    `INSERT INTO users (email, password_hash, display_name, dob, country, email_verified_at, age_verified_at, onboarded_at, created_at)
     VALUES ($1, 'x', 'Test', '1990-01-01', $2, now(), now(), now(), now() - make_interval(days => $3)) RETURNING id`,
    [`t-${randomUUID()}@test.sorevya`, country, daysOld],
  );
  await db.exec(`INSERT INTO profiles (user_id) VALUES ($1)`, [r!.id]);
  await db.exec(`INSERT INTO privacy (user_id) VALUES ($1)`, [r!.id]);
  return r!.id;
}
async function payment(userId: string, product: string) {
  const r = await db.one<{ id: string }>(`INSERT INTO payments (user_id, product, amount_pence) VALUES ($1, $2, 100) RETURNING id`, [userId, product]);
  return r!.id;
}
async function heldMessage(matchId: string, from: string, credits: number, hoursAgo = 0) {
  const m = await db.one<{ id: string }>(
    `INSERT INTO messages (match_id, sender_id, kind, body, credits, settled, created_at) VALUES ($1, $2, 'text', 'hi', $3, 'held', now() - make_interval(hours => $4)) RETURNING id`,
    [matchId, from, credits, hoursAgo],
  );
  await db.exec(`INSERT INTO credit_ledger (user_id, delta, reason, ref_id) VALUES ($1, $2, 'chat_hold', $3)`, [from, -credits, m!.id]);
  return m!.id;
}

test("fraud checks before checkout", { skip }, async () => {
  const fresh = await user(0);
  const r = await pay.assessPurchase(fresh, "credits_1000", "GB");
  assert.equal(r.allowed, false);
  assert.equal(r.flags[0], "new_account_large");
  const ok = await pay.assessPurchase(fresh, "credits_100", "NG");
  assert.equal(ok.allowed, true);
  assert.ok(ok.flags.includes("country_mismatch") && ok.flags.includes("new_account"));
});

test("credits, paid chat, host earnings, refunds, payouts and chargebacks", { skip }, async () => {
  const payer = await user(10);
  const host = await user(30);
  const p = await payment(payer, "credits_100");
  await db.tx((c) => pay.fulfil(c, p, { providerPayment: `pi_${p}`, cardCountry: "GB" }));
  assert.equal(await db.tx((c) => pay.fulfil(c, p)), null, "a repeated webhook does nothing");
  assert.equal(await pay.creditBalance(payer), 100);

  const mt = await db.one<{ id: string }>(
    `INSERT INTO matches (user_a, user_b, source, started_by) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), 'host', $1) RETURNING id`,
    [payer, host],
  );
  await heldMessage(mt!.id, payer, 10);
  assert.equal(await pay.creditBalance(payer), 90);
  assert.equal(await pay.spentToday(payer), 10);

  assert.equal(await db.tx((c) => pay.settleOnReply(c, mt!.id, host)), 1);
  let bal = await pay.hostBalance(host);
  assert.deepEqual([bal.available, bal.held], [0, 70]);

  // Unanswered for too long → refunded
  await heldMessage(mt!.id, payer, 10, 72);
  assert.ok((await pay.refundUnanswered()) >= 1);
  assert.equal(await pay.creditBalance(payer), 90);
  assert.equal(await pay.spentToday(payer), 10, "a refund cancels that day's spend");

  // Hold ends → available; payout checks
  await db.exec(`UPDATE host_ledger SET available_at = now() - interval '1 minute' WHERE host_id = $1`, [host]);
  bal = await pay.hostBalance(host);
  assert.equal(bal.available, 70);
  const flags = await pay.payoutRisk(host, 70);
  assert.ok(flags.includes("first_payout") && flags.includes("single_payer"));

  // A new earning on hold, then the payer charges back: credits clawed back, held earning reversed, payments paused
  await heldMessage(mt!.id, payer, 20);
  await db.tx((c) => pay.settleOnReply(c, mt!.id, host));
  assert.equal((await pay.hostBalance(host)).held, 140);
  await db.tx((c) => pay.handleDispute(c, `pi_${p}`));
  assert.equal(await pay.creditBalance(payer), -30);
  bal = await pay.hostBalance(host);
  assert.deepEqual([bal.available, bal.held], [70, 0]);
  const blocked = await pay.assessPurchase(payer, "credits_100", "GB");
  assert.equal(blocked.flags[0], "previous_dispute");
});

test("Premium: individual, and shared across a couple", { skip }, async () => {
  const a = await user(5);
  const b = await user(5);
  const sp = await db.one<{ id: string }>(`INSERT INTO shared_profiles (kind, name, created_by) VALUES ('couple', 'A & B', $1) RETURNING id`, [a]);
  await db.exec(`INSERT INTO shared_profile_members (profile_id, user_id, role, status) VALUES ($1, $2, 'owner', 'active'), ($1, $3, 'member', 'active')`, [sp!.id, a, b]);
  const p = await payment(a, "premium_shared");
  await db.tx((c) => pay.fulfil(c, p));
  const rows = await db.many<{ plan: string; days: number }>(
    `SELECT plan, round(extract(epoch FROM premium_until - now()) / 86400)::int AS days FROM users WHERE id = ANY ($1::uuid[])`,
    [[a, b]],
  );
  assert.deepEqual(rows.map((r) => [r.plan, r.days]), [["premium_shared", 30], ["premium_shared", 30]]);
});

test("daily search allowance", { skip }, async () => {
  const u = await user(1);
  const got = [];
  for (let i = 0; i < 4; i++) got.push(await limits.takeOne(u, "search", 3));
  assert.deepEqual(got, [2, 1, 0, null]);
  assert.equal(await limits.usedToday(u, "search"), 3);
});

test("three blocked posts in 30 days suspend the account", { skip }, async () => {
  const u = await user(1);
  const v = { action: "block" as const, categories: ["violence" as const], reason: "no" };
  for (let i = 0; i < 3; i++) {
    await mod.fileAiReport(v, { userId: u, kind: "message", id: null, excerpt: "x" });
    const r = await mod.addStrike(u, v);
    assert.equal(r.suspended, i === 2);
  }
  assert.equal((await db.one<{ status: string }>(`SELECT status FROM users WHERE id = $1`, [u]))!.status, "suspended");
});
