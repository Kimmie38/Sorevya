/**
 * What the admin area records and shows for each feature, through the real API and a real database.
 * Skipped unless TEST_DATABASE_URL points at a migrated, throwaway database (see payments.db.test.ts).
 */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
process.env.APP_URL = "http://localhost:3000";
process.env.PAYMENTS_DRIVER = "dev";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
process.env.AI_PROVIDER = "templates";
process.env.NODE_ENV = "test";

const skip = !url && "set TEST_DATABASE_URL to run";
const db = await import("../src/db.ts");
const { sha256 } = await import("../src/lib/crypto.ts");
const { buildApp } = await import("../src/app.ts");
let app: Awaited<ReturnType<typeof buildApp>>;

type Who = { id: string; email: string; cookie: string };
type Role = "member" | "moderator" | "admin";
before(async () => {
  if (!url) return;
  app = await buildApp();
  app.log.level = "silent";
  await app.ready();
});
after(async () => {
  await app?.close();
  await db.pool.end();
});

async function person(role: Role = "member"): Promise<Who> {
  const email = `a-${randomUUID()}@test.sorevya`;
  const r = await db.one<{ id: string }>(
    `INSERT INTO users (email, password_hash, display_name, dob, country, role, email_verified_at, age_verified_at, onboarded_at, created_at)
     VALUES ($1, 'x', 'Test', '1990-01-01', 'GB', $2, now(), now(), now(), now() - interval '40 days') RETURNING id`,
    [email, role],
  );
  await db.exec(`INSERT INTO profiles (user_id, city) VALUES ($1, 'London')`, [r!.id]);
  await db.exec(`INSERT INTO privacy (user_id) VALUES ($1)`, [r!.id]);
  const token = randomUUID();
  await db.exec(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [sha256(token), r!.id]);
  return { id: r!.id, email, cookie: `sv_session=${token}` };
}
let ip = 0;
async function call(who: Who | null, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: object, expect = 200) {
  const res = await app.inject({ method, url: path, payload: body, headers: { ...(who ? { cookie: who.cookie } : {}), "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}` } });
  assert.equal(res.statusCode, expect, `${method} ${path}: ${res.body.slice(0, 300)}`);
  return res.json();
}
/** Events are saved just after the response goes out. */
async function events(who: Who, want: string[]) {
  let got: { kind: string; detail: Record<string, unknown>; country: string | null }[] = [];
  for (let i = 0; i < 40; i++) {
    got = await db.many(`SELECT kind, detail, country FROM activity_events WHERE user_id = $1 ORDER BY id`, [who.id]);
    if (got.length >= want.length) break;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.deepEqual(got.map((e) => e.kind).sort(), [...want].sort());
  return got;
}
async function webhook(type: string, object: object) {
  const raw = JSON.stringify({ type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", "whsec_test").update(`${t}.${raw}`).digest("hex");
  const res = await app.inject({ method: "POST", url: "/api/payments/webhook", payload: raw, headers: { "content-type": "application/json", "stripe-signature": `t=${t},v1=${v1}` } });
  assert.equal(res.statusCode, 200, res.body);
}
async function pending(who: Who, product: string, pence: number) {
  const id = randomUUID();
  await db.exec(`INSERT INTO payments (id, user_id, product, amount_pence, provider, provider_session, provider_payment) VALUES ($1, $2, $3, $4, 'stripe', $5, $6)`, [id, who.id, product, pence, `cs_${id}`, `pi_${id}`]);
  return id;
}

test("payments confirmed by Stripe are recorded once, with refunds, chargebacks and unfinished checkouts", { skip }, async () => {
  const m = await person();
  const boost = await pending(m, "boost_24h", 499);
  const paid = { client_reference_id: boost, mode: "payment", payment_status: "paid" };
  await webhook("checkout.session.completed", paid);
  await webhook("checkout.session.completed", paid); // Stripe retries
  await db.exec(`UPDATE payments SET provider_payment = $2 WHERE id = $1`, [boost, `pi_${boost}`]);
  await webhook("charge.refunded", { payment_intent: `pi_${boost}` });
  await webhook("charge.refunded", { payment_intent: `pi_${boost}` });

  const credits = await pending(m, "credits_300", 2499);
  await webhook("checkout.session.completed", { client_reference_id: credits, mode: "payment", payment_status: "paid" });
  await db.exec(`UPDATE payments SET provider_payment = $2 WHERE id = $1`, [credits, `pi_${credits}`]);
  await webhook("charge.dispute.created", { payment_intent: `pi_${credits}` });

  await webhook("checkout.session.expired", { id: `cs_${await pending(m, "credits_100", 999)}` });
  await webhook("checkout.session.async_payment_failed", { id: `cs_${await pending(m, "credits_100", 999)}` });
  const got = await events(m, ["payments.paid", "payments.boost", "payments.refunded", "payments.paid", "payments.disputed", "payments.abandoned", "payments.failed"]);
  assert.ok(got.every((e) => e.country === null), "Stripe's own location isn't the member's");
  assert.equal(got.find((e) => e.kind === "payments.refunded")!.detail.product, "boost_24h");
});

test("a Premium renewal is recorded, and so is the end of a subscription", { skip }, async () => {
  const m = await person();
  const sub = `sub_${randomUUID()}`;
  await db.exec(`UPDATE users SET plan = 'premium', stripe_subscription_id = $2 WHERE id = $1`, [m.id, sub]);
  const invoice = { id: `in_${randomUUID()}`, billing_reason: "subscription_cycle", subscription: sub, amount_paid: 1499 };
  await webhook("invoice.paid", invoice);
  await webhook("invoice.paid", invoice);
  await webhook("customer.subscription.deleted", { id: sub });
  const got = await events(m, ["payments.paid", "payments.premium_ended"]);
  assert.deepEqual(got[0].detail, { product: "premium", renewal: true });
});

test("ads: posted, edited, blocked, held for review, approved, sponsored and answered", { skip }, async () => {
  const [author, reader, staff] = await Promise.all([person(), person(), person("moderator")]);
  const ad = { area: "casual", mode: "seeking", category: "Nights out", title: "Gig buddy wanted", body: "Looking for someone to go to gigs with." };
  const { id } = await call(author, "POST", "/api/board", ad, 201);
  await call(author, "PATCH", `/api/board/${id}`, { title: "Gig buddy wanted!" });
  await call(author, "POST", "/api/board", { ...ad, title: "Escort, full service" }, 422);
  const held = await call(author, "POST", "/api/board", { ...ad, body: "Gigs and gigs, whatsapp me for details" }, 201);
  assert.equal(held.status, "review");
  await call(staff, "POST", `/api/admin/listings/${held.id}`, { action: "approve" });
  const pay = await call(author, "POST", "/api/payments/checkout", { product: "listing_7d", refId: id });
  await call(author, "POST", `/api/payments/test/${pay.paymentId}/pay`);
  await call(reader, "POST", `/api/board/${id}/reply`, { body: "Hello, count me in" }, 201);
  await call(author, "DELETE", `/api/board/${held.id}`);

  const got = await events(author, [
    "board.posted", "board.edited", "safety.ai_blocked", "safety.ai_flagged", "board.posted", "board.approved",
    "payments.checkout", "payments.paid", "board.promoted", "board.removed",
  ]);
  assert.deepEqual(got.find((e) => e.kind === "safety.ai_blocked")!.detail, { where: "listing", reason: "sexual_services" });
  assert.ok(!JSON.stringify(got).toLowerCase().includes("gig"), "what the ad says is never recorded");
  await events(reader, ["board.replied"]);
  await events(staff, []);
});

test("communities: created, asked to join, let in, removed from, chatted in and closed", { skip }, async () => {
  const [owner, guest] = await Promise.all([person(), person()]);
  const { id } = await call(owner, "POST", "/api/communities", { name: "Walkers", privacy: "private" }, 201);
  await call(guest, "POST", `/api/communities/${id}/join`);
  await call(owner, "POST", `/api/communities/${id}/members/${guest.id}`, { action: "approve" });
  await call(guest, "POST", `/api/communities/${id}/messages`, { body: "I'm going to kill you" }, 422);
  const { message } = await call(guest, "POST", `/api/communities/${id}/messages`, { body: "Morning all" }, 201);
  await call(owner, "DELETE", `/api/communities/${id}/messages/${message.id}`);
  // Staff can take a reported group message down too.
  const staff = await person("moderator");
  const bad = await call(guest, "POST", `/api/communities/${id}/messages`, { body: "Something rude" }, 201);
  const report = await db.one<{ id: string }>(`INSERT INTO reports (target_user_id, target_kind, target_id, reason) VALUES ($1, 'community_message', $2, 'harassment') RETURNING id`, [guest.id, bad.message.id]);
  await call(staff, "POST", `/api/admin/reports/${report!.id}/resolve`, { action: "remove_content", note: "" });
  assert.equal((await call(owner, "GET", `/api/communities/${id}/messages`)).messages.filter((x: { senderId: string }) => x.senderId === guest.id).length, 0);
  await call(owner, "POST", `/api/communities/${id}/members/${guest.id}`, { action: "ban" });
  await call(owner, "POST", `/api/communities/${id}/leave`);
  await events(owner, ["communities.created", "communities.message_removed", "communities.left", "communities.closed"]);
  await events(guest, ["communities.requested", "communities.joined", "safety.ai_blocked", "communities.message", "communities.message", "communities.member_removed"]);
});

test("chat hosts: hosting, paid messages, running out of credits, payouts", { skip }, async () => {
  const [host, payer, staff] = await Promise.all([person(), person(), person("admin")]);
  await call(host, "PUT", "/api/hosts/me", { enabled: true, pricePerMessage: 50, acceptHostTerms: true });
  await call(host, "PUT", "/api/hosts/me", { enabled: false, pricePerMessage: 50 });
  await call(host, "PUT", "/api/hosts/me", { enabled: true, pricePerMessage: 50 });
  await call(host, "POST", "/api/hosts/me/connect");
  await call(host, "POST", "/api/hosts/me/connect");
  const { matchId } = await call(payer, "POST", `/api/hosts/${host.id}/chat`);
  const send = (who: Who, expect: number) => call(who, "POST", `/api/conversations/${matchId}/messages`, { body: "Hello there" }, expect);
  const none = await app.inject({ method: "POST", url: `/api/conversations/${matchId}/messages`, payload: { body: "Hello there" }, headers: { cookie: payer.cookie } });
  assert.equal(none.json().error, "no_credits");
  await db.exec(`INSERT INTO credit_ledger (user_id, delta, reason) VALUES ($1, 5000, 'purchase')`, [payer.id]);
  await call(payer, "PATCH", "/api/me/spend-cap", { credits: 100 });
  await send(payer, 201);
  await send(payer, 201);
  const cap = await app.inject({ method: "POST", url: `/api/conversations/${matchId}/messages`, payload: { body: "Hello there" }, headers: { cookie: payer.cookie } });
  assert.equal(cap.json().error, "spend_cap");
  await send(host, 201);
  await send(host, 201);

  const money = await call(staff, "GET", "/api/admin/analytics/money?days=7");
  const people = await call(staff, "GET", "/api/admin/analytics/community?days=7");
  assert.ok(money.hosts.earned >= 700 && money.hosts.commission >= 300, "£10 of credits: £7 to the host, £3 commission");
  assert.ok(people.hosts.chats.answered >= 2);

  await db.exec(`UPDATE host_ledger SET available_at = now() - interval '1 minute' WHERE host_id = $1`, [host.id]);
  await db.exec(`INSERT INTO host_ledger (host_id, amount_pence, reason, available_at) VALUES ($1, 5000, 'adjust', now() - interval '1 day')`, [host.id]);
  const first = await call(host, "POST", "/api/hosts/me/payouts", undefined, 201);
  await call(staff, "POST", `/api/admin/payouts/${first.payout.id}`, { action: "reject" });
  const second = await call(host, "POST", "/api/hosts/me/payouts", undefined, 201);
  await call(staff, "POST", `/api/admin/payouts/${second.payout.id}`, { action: "approve" });
  const got = await events(host, [
    "hosts.enabled", "hosts.paused", "hosts.resumed", "hosts.payout_setup", "messages.sent", "messages.sent", "hosts.replied",
    "hosts.payout_requested", "hosts.payout_rejected", "hosts.payout_requested", "hosts.payout_paid",
  ]);
  assert.deepEqual(got.find((e) => e.kind === "hosts.replied")!.detail, { messages: 2 });
  await events(payer, ["hosts.chat_started", "payments.no_credits", "payments.cap_changed", "messages.sent", "hosts.paid_message", "messages.sent", "hosts.paid_message", "payments.spend_cap"]);
});

test("couples and groups, and a third blocked post suspending the account", { skip }, async () => {
  const [a, b, c] = await Promise.all([person(), person(), person()]);
  await call(a, "POST", "/api/shared", { kind: "couple", name: "A & B" }, 201);
  const invite = async (email: string) => {
    const token = randomUUID();
    await db.exec(`INSERT INTO shared_profile_members (profile_id, invited_email, invite_hash, status) SELECT profile_id, $2, $3, 'invited' FROM shared_profile_members WHERE user_id = $1`, [a.id, email, sha256(token)]);
    return token;
  };
  await call(c, "POST", `/api/shared/invite/${await invite(c.email)}/decline`);
  await call(b, "POST", `/api/shared/invite/${await invite(b.email)}/accept`, { consent: true });
  await call(b, "POST", "/api/shared/leave");
  await events(a, ["account.shared_created"]);
  await events(b, ["account.shared_joined", "account.shared_left"]);
  const { id } = await call(c, "POST", "/api/communities", { name: "Chess club" }, 201);
  for (let i = 0; i < 3; i++) await call(c, "POST", `/api/communities/${id}/messages`, { body: "kill yourself" }, 422);
  await events(c, ["account.shared_declined", "communities.created", "safety.ai_blocked", "safety.ai_blocked", "safety.ai_blocked", "safety.auto_suspended"]);
});

test("money and community figures add up, and only the right people see them", { skip }, async () => {
  const [admin, mod, m] = await Promise.all([person("admin"), person("moderator"), person()]);
  const sold = (r: { products: { key: string; pence: number }[] }) => r.products.find((p) => p.key === "credits_1000")?.pence ?? 0;
  const was = await call(admin, "GET", "/api/admin/analytics/money?days=30");
  await call(null, "GET", "/api/admin/analytics/money?days=30", undefined, 401);
  await call(m, "GET", "/api/admin/analytics/money?days=30", undefined, 403);
  await call(mod, "GET", "/api/admin/analytics/money?days=30", undefined, 403);
  await call(m, "GET", "/api/admin/analytics/community?days=30", undefined, 403);
  await call(mod, "GET", "/api/admin/analytics/community?days=30");
  await call(admin, "GET", "/api/admin/analytics/money?days=31", undefined, 400);
  await call(m, "GET", "/api/admin/shared-profiles", undefined, 403);
  assert.ok(Array.isArray((await call(mod, "GET", "/api/admin/shared-profiles")).profiles));
  assert.equal((await call(mod, "GET", "/api/admin/stats")).stats.revenue30d, null, "moderators don't see revenue");
  assert.equal(typeof (await call(admin, "GET", "/api/admin/stats")).stats.revenue30d, "number");
  assert.ok((await call(admin, "GET", "/api/admin/users")).users.every((u: object) => "isHost" in u && "accountType" in u));
  const { ai, funnel } = await call(mod, "GET", "/api/admin/analytics?days=7");
  assert.ok(Array.isArray(ai.where) && Array.isArray(ai.reasons) && typeof funnel.setup === "number");

  const id = await pending(m, "credits_1000", 6999);
  await webhook("checkout.session.completed", { client_reference_id: id, mode: "payment", payment_status: "paid" });
  const now = await call(admin, "GET", "/api/admin/analytics/money?days=30");
  assert.equal(sold(now) - sold(was), 6999);
  const sum = (o: Record<string, number[]>) => Object.values(o).flat().reduce((s, n) => s + n, 0);
  for (const days of [7, 30, 90, 365]) {
    const r = await call(admin, "GET", `/api/admin/analytics/money?days=${days}`);
    assert.equal(sum(r.series), r.revenue.now, `${days} days: the chart adds up to the total`);
    assert.equal(r.products.reduce((s: number, p: { pence: number }) => s + p.pence, 0), r.revenue.now);
    assert.ok(Object.values(r.series as Record<string, number[]>).every((v) => v.length === r.buckets.length));
  }
  await call(admin, "POST", `/api/admin/payments/${id}/refund`);
  await events(m, ["payments.paid", "payments.refunded"]);
  assert.equal(sold(await call(admin, "GET", "/api/admin/analytics/money?days=30")), sold(was), "a refund stops counting as revenue");

  const before = (await call(mod, "GET", "/api/admin/audience")).totals.premium;
  await db.exec(`UPDATE users SET plan = 'premium_shared' WHERE id = $1`, [m.id]);
  assert.ok((await call(mod, "GET", "/api/admin/audience")).totals.premium > before, "couple and group Premium counts as Premium");
});

test("a new member appears in admin with the country they chose, and the staff log names who was acted on", { skip }, async () => {
  const admin = await person("admin");
  const ng = (a: { joinedByCountry: { key: string; n: number }[] }) => a.joinedByCountry.find((c) => c.key === "NG")?.n ?? 0;
  const was = await call(admin, "GET", "/api/admin/analytics?days=7");
  const email = `a-${randomUUID()}@test.sorevya`;
  const password = "Member-pass-123";
  await call(null, "POST", "/api/auth/register", {
    firstName: "Ada", email, password, confirmPassword: password, country: "NG", dob: "1995-05-05",
    acceptTerms: true, acceptPrivacy: true, acceptGuidelines: true, marketing: false,
  }, 201);
  const { users } = await call(admin, "GET", `/api/admin/users?q=${encodeURIComponent(email)}`);
  assert.equal(users.length, 1);
  assert.equal(users[0].country, "NG");
  await events({ id: users[0].id, email, cookie: "" }, ["account.joined"]);
  assert.equal(ng(await call(admin, "GET", "/api/admin/analytics?days=7")), ng(was) + 1);

  await call(admin, "POST", `/api/admin/users/${users[0].id}/status`, { status: "suspended", note: "test" });
  const { entries } = await call(admin, "GET", "/api/admin/audit");
  const entry = entries.find((e: { targetId: string }) => e.targetId === users[0].id);
  assert.equal(entry.action, "user.suspended");
  assert.equal(entry.targetName, "Ada");
});

test("staff sessions are short, and only real activity keeps them open", { skip }, async () => {
  const a = await person("admin");
  const m = await person();
  const idle = (who: Who, ago: string) => db.exec(`UPDATE sessions SET last_seen_at = now() - $2::interval WHERE user_id = $1`, [who.id, ago]);
  const seen = async () => (await db.one<{ s: number }>(`SELECT extract(epoch FROM now() - last_seen_at)::int AS s FROM sessions WHERE user_id = $1`, [a.id]))!.s;

  assert.equal((await call(a, "GET", "/api/auth/session")).session.idleMinutes, 5);
  assert.equal((await call(m, "GET", "/api/auth/session")).session.idleMinutes, undefined);

  // A live refresh works but doesn't count as activity; a normal request does.
  await idle(a, "4 minutes");
  const bg = await app.inject({ method: "GET", url: "/api/admin/activity", headers: { cookie: a.cookie, "x-background": "1" } });
  assert.equal(bg.statusCode, 200);
  assert.ok((await seen()) >= 240);
  await call(a, "GET", "/api/admin/stats");
  assert.ok((await seen()) < 5);

  await idle(a, "7 minutes");
  await call(a, "GET", "/api/admin/stats", undefined, 401);
  assert.equal((await call(a, "GET", "/api/auth/session")).session, null);
  await idle(m, "7 minutes");
  assert.ok((await call(m, "GET", "/api/auth/session")).session, "members stay signed in");

  // Eight hours at most, however busy
  await db.exec(`UPDATE sessions SET last_seen_at = now(), created_at = now() - interval '9 hours' WHERE user_id = $1`, [a.id]);
  await call(a, "GET", "/api/admin/stats", undefined, 401);
});

test("an admin login skips the age check, ends with the browser, and the area is closed to everyone else", { skip }, async () => {
  const { hashPassword } = await import("../src/lib/crypto.ts");
  const hash = await hashPassword("Test-password-1");
  const login = async (who: Who) => {
    await db.exec(`UPDATE users SET password_hash = $2, email_verified_at = NULL, age_verified_at = NULL, onboarded_at = NULL WHERE id = $1`, [who.id, hash]);
    const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: who.email, password: "Test-password-1", remember: true }, headers: { "x-forwarded-for": `10.9.0.${++ip & 255}` } });
    assert.equal(res.statusCode, 200, res.body);
    const c = res.cookies.find((x) => x.name === "sv_session")!;
    return { who: { ...who, cookie: `sv_session=${c.value}` }, maxAge: c.maxAge, role: res.json().session.role };
  };
  const a = await login(await person("admin"));
  assert.equal(a.role, "admin");
  assert.equal(a.maxAge, undefined);
  await call(a.who, "GET", "/api/admin/stats");
  const m = await login(await person());
  assert.ok(m.maxAge! > 86400);
  await call(m.who, "GET", "/api/admin/stats", undefined, 403);
  await call(null, "GET", "/api/admin/stats", undefined, 401);
});
