import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { config, isProd } from "../config.js";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, forbidden, HttpError, notFound, parse, uuid } from "../lib/http.js";
import { isPremium } from "../lib/limits.js";
import {
  assessPurchase,
  creditBalance,
  fulfil,
  handleDispute,
  hostBalance,
  PRODUCT_IDS,
  PRODUCTS,
  raiseFlag,
  sharedMembers,
  spentToday,
  type ProductId,
} from "../lib/payments.js";
import { stripe, verifyWebhook } from "../lib/stripe.js";
import { requireMember, requireUser } from "../plugins/auth.js";
import { countryOf } from "../plugins/geo.js";

type StripeObj = Record<string, unknown> & { id: string };

export async function paymentRoutes(app: FastifyInstance) {
  app.get("/api/payments/products", async () => ({
    products: Object.entries(PRODUCTS).map(([id, p]) => ({ id, ...p })),
    creditPence: config.CREDIT_PENCE,
    driver: config.PAYMENTS_DRIVER,
  }));

  /** Credits, today's paid-chat spending, Premium, recent payments, and earnings for hosts. */
  app.get("/api/wallet", async (req) => {
    const me = requireUser(req);
    const [credits, spent, user, ledger, payments, host] = await Promise.all([
      creditBalance(me.id),
      spentToday(me.id),
      one<{ cap: number; until: string | null; sub: boolean }>(
        `SELECT spend_cap_credits AS cap, premium_until AS until, (stripe_subscription_id IS NOT NULL) AS sub FROM users WHERE id = $1`,
        [me.id],
      ),
      many(`SELECT delta, reason, created_at AS "createdAt" FROM credit_ledger WHERE user_id = $1 ORDER BY id DESC LIMIT 30`, [me.id]),
      many(
        `SELECT id, product, amount_pence AS "amountPence", status, created_at AS "createdAt" FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
        [me.id],
      ),
      one(`SELECT 1 FROM hosts WHERE user_id = $1`, [me.id]),
    ]);
    return {
      credits,
      spentToday: spent,
      spendCap: user?.cap ?? 0,
      plan: me.plan,
      premiumUntil: user?.until ?? null,
      subscription: user?.sub ?? false,
      ledger,
      payments,
      earnings: host ? await hostBalance(me.id) : null,
    };
  });

  /** Start a purchase. Returns a URL to send the member to (Stripe Checkout, or the test checkout in dev). */
  app.post("/api/payments/checkout", { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } }, async (req) => {
    const me = requireMember(req);
    const b = parse(z.object({ product: z.enum(PRODUCT_IDS), refId: z.string().uuid().optional() }), req.body);
    const product = PRODUCTS[b.product] as { name: string; pence: number; recurring?: boolean };

    if (b.product === "premium_shared") {
      const linked = await one(`SELECT 1 FROM shared_profile_members WHERE user_id = $1 AND status = 'active'`, [me.id]);
      if (!linked) throw badRequest("not_shared", "Couple / Group Premium needs a linked couple or group profile.");
    }
    if ((b.product === "premium" || b.product === "premium_shared") && isPremium(me.plan))
      throw badRequest("already_premium", "You already have Premium.");
    if (b.product === "listing_7d") {
      const own = b.refId && (await one(`SELECT 1 FROM listings WHERE id = $1 AND author_id = $2 AND status = 'live'`, [b.refId, me.id]));
      if (!own) throw badRequest("listing_required", "Choose one of your live ads to sponsor.");
    }

    const risk = await assessPurchase(me.id, b.product, countryOf(req));
    const payment = await one<{ id: string }>(
      `INSERT INTO payments (user_id, product, ref_id, amount_pence, status, provider, risk_score, risk_flags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [me.id, b.product, b.refId ?? null, product.pence, risk.allowed ? "pending" : "blocked", config.PAYMENTS_DRIVER, risk.score, risk.flags],
    );
    if (!risk.allowed) {
      track(req, "payments.blocked", { reason: risk.flags[0] ?? "risk" });
      if (["velocity", "repeated_failures", "previous_dispute"].includes(risk.flags[0] ?? ""))
        await raiseFlag(me.id, `checkout_${risk.flags[0]}`, "medium", { product: b.product });
      throw forbidden("payment_blocked", risk.message ?? "This payment can't go ahead.");
    }
    if (risk.score >= 50) await raiseFlag(me.id, "risky_checkout", "medium", { product: b.product, flags: risk.flags, score: risk.score });
    track(req, "payments.checkout", { product: b.product });

    const back = b.product === "listing_7d" ? "/app/board" : "/app/wallet";
    if (config.PAYMENTS_DRIVER === "dev") return { url: `${config.APP_URL}${back}?test_checkout=${payment!.id}`, paymentId: payment!.id, test: true };

    // Stripe Checkout (card details are entered on Stripe, never on Sorevya)
    const u = await one<{ email: string; customer: string | null }>(`SELECT email, stripe_customer_id AS customer FROM users WHERE id = $1`, [me.id]);
    let customer = u?.customer;
    if (!customer) {
      const c = await stripe<StripeObj>("POST", "customers", { email: u!.email, metadata: { user_id: me.id } }, `cust-${me.id}`);
      customer = c.id;
      await exec(`UPDATE users SET stripe_customer_id = $2 WHERE id = $1`, [me.id, customer]);
    }
    const session = await stripe<StripeObj & { url: string }>(
      "POST",
      "checkout/sessions",
      {
        mode: product.recurring ? "subscription" : "payment",
        customer,
        client_reference_id: payment!.id,
        metadata: { payment_id: payment!.id, user_id: me.id, product: b.product },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "gbp",
              unit_amount: product.pence,
              product_data: { name: product.name },
              ...(product.recurring ? { recurring: { interval: "month" } } : {}),
            },
          },
        ],
        ...(product.recurring ? { subscription_data: { metadata: { user_id: me.id, product: b.product } } } : { payment_intent_data: { metadata: { payment_id: payment!.id } } }),
        success_url: `${config.APP_URL}${back}?paid=${payment!.id}`,
        cancel_url: `${config.APP_URL}${back}?cancelled=1`,
      },
      `checkout-${payment!.id}`,
    );
    await exec(`UPDATE payments SET provider_session = $2 WHERE id = $1`, [payment!.id, session.id]);
    return { url: session.url, paymentId: payment!.id, test: false };
  });

  /** Test checkout (PAYMENTS_DRIVER=dev only): pretend the card was charged. */
  app.post("/api/payments/test/:id/:result", async (req) => {
    if (config.PAYMENTS_DRIVER !== "dev" || isProd) throw notFound();
    const me = requireMember(req);
    const p = req.params as { id: string; result: string };
    const id = uuid(p.id);
    const owner = await one(`SELECT 1 FROM payments WHERE id = $1 AND user_id = $2 AND status = 'pending'`, [id, me.id]);
    if (!owner) throw notFound();
    if (p.result === "fail") {
      await exec(`UPDATE payments SET status = 'failed' WHERE id = $1`, [id]);
      track(req, "payments.failed");
      return { ok: false };
    }
    const paid = await tx((db) => fulfil(db, id, { providerPayment: `test_${id}`, cardCountry: me.country }));
    trackPaid(req, paid);
    return { ok: true };
  });

  app.get("/api/payments/:id", async (req) => {
    const me = requireUser(req);
    const id = uuid((req.params as { id: string }).id);
    const p = await one(`SELECT id, product, amount_pence AS "amountPence", status FROM payments WHERE id = $1 AND user_id = $2`, [id, me.id]);
    if (!p) throw notFound();
    return { payment: p };
  });

  /** Stop Premium renewing. It stays on until the end of the month already paid for. */
  app.post("/api/payments/subscription/cancel", async (req) => {
    const me = requireUser(req);
    const u = await one<{ sub: string | null }>(`SELECT stripe_subscription_id AS sub FROM users WHERE id = $1`, [me.id]);
    if (u?.sub && config.PAYMENTS_DRIVER === "stripe") await stripe("POST", `subscriptions/${u.sub}`, { cancel_at_period_end: true });
    await exec(`UPDATE users SET stripe_subscription_id = NULL, premium_until = COALESCE(premium_until, now() + interval '30 days') WHERE id = $1`, [me.id]);
    if (isPremium(me.plan)) track(req, "payments.premium_cancelled");
    return { ok: true };
  });

  // ------------------------------------------------------------ Stripe webhook (raw body for the signature)
  await app.register(async (hook) => {
    hook.removeContentTypeParser("application/json");
    hook.addContentTypeParser("application/json", { parseAs: "buffer" }, (_req, body, done) => done(null, body));
    hook.post("/api/payments/webhook", { config: { rateLimit: { max: 300, timeWindow: "1 minute" } } }, async (req) => {
      const raw = req.body as Buffer;
      if (!verifyWebhook(raw, req.headers["stripe-signature"] as string | undefined, config.STRIPE_WEBHOOK_SECRET ?? ""))
        throw new HttpError(400, "bad_signature", "Invalid signature");
      const event = JSON.parse(raw.toString("utf8")) as { type: string; data: { object: StripeObj } };
      await handleEvent(req, event.type, event.data.object);
      return { received: true };
    });
  });
}

type Paid = Awaited<ReturnType<typeof fulfil>>;
/** Record a completed purchase. `fulfil` returns null for a repeated webhook, so nothing is counted twice. */
function trackPaid(req: FastifyRequest, p: Paid, renewal = false) {
  if (!p) return;
  track(req, "payments.paid", { product: p.product, ...(renewal ? { renewal } : {}) }, p.user_id);
  if (p.product.startsWith("boost_")) track(req, "payments.boost", {}, p.user_id);
  if (p.product === "listing_7d") track(req, "board.promoted", {}, p.user_id);
}

async function cardCountryOf(paymentIntent: unknown) {
  if (typeof paymentIntent !== "string") return null;
  try {
    const pi = await stripe<{ latest_charge?: { payment_method_details?: { card?: { country?: string } } } }>("GET", `payment_intents/${paymentIntent}`, {
      expand: ["latest_charge"],
    });
    return pi.latest_charge?.payment_method_details?.card?.country ?? null;
  } catch {
    return null;
  }
}

async function handleEvent(req: FastifyRequest, type: string, o: StripeObj) {
  if (type === "checkout.session.completed") {
    const paymentId = String(o.client_reference_id ?? "");
    if (!/^[0-9a-f-]{36}$/.test(paymentId)) return;
    if (o.mode === "subscription" && typeof o.subscription === "string") {
      const sub = await stripe<{ current_period_end: number; latest_invoice?: { payment_intent?: string } }>("GET", `subscriptions/${o.subscription}`, {
        expand: ["latest_invoice"],
      });
      const pi = sub.latest_invoice?.payment_intent ?? null;
      const paid = await tx(async (db) => {
        const p = await fulfil(db, paymentId, { providerPayment: pi, cardCountry: await cardCountryOf(pi), periodEnd: new Date(sub.current_period_end * 1000) });
        if (p) await exec(`UPDATE users SET stripe_subscription_id = $2 WHERE id = $1`, [p.user_id, o.subscription], db);
        return p;
      });
      trackPaid(req, paid);
      return;
    }
    if (o.payment_status !== "paid") return; // async methods finish later
    const cc = await cardCountryOf(o.payment_intent);
    trackPaid(req, await tx((db) => fulfil(db, paymentId, { providerPayment: String(o.payment_intent ?? ""), cardCountry: cc })));
    return;
  }
  if (type === "checkout.session.async_payment_succeeded") {
    const cc = await cardCountryOf(o.payment_intent);
    trackPaid(req, await tx((db) => fulfil(db, String(o.client_reference_id), { providerPayment: String(o.payment_intent ?? ""), cardCountry: cc })));
    return;
  }
  if (type === "checkout.session.expired" || type === "checkout.session.async_payment_failed") {
    const p = await one<{ user_id: string | null; product: string }>(
      `UPDATE payments SET status = 'failed' WHERE provider_session = $1 AND status = 'pending' RETURNING user_id, product`,
      [o.id],
    );
    // "Expired" means they left Stripe's page without paying, which isn't the same as a card being refused.
    if (p) track(req, type.endsWith("expired") ? "payments.abandoned" : "payments.failed", { product: p.product }, p.user_id);
    return;
  }
  if (type === "invoice.paid" && o.billing_reason === "subscription_cycle" && typeof o.subscription === "string") {
    // Monthly renewal: record it and extend Premium to the new period end.
    const u = await one<{ id: string; plan: string }>(`SELECT id, plan FROM users WHERE stripe_subscription_id = $1`, [o.subscription]);
    if (!u) return req.log.warn({ sub: o.subscription }, "renewal for unknown subscription");
    const product: ProductId = u.plan === "premium_shared" ? "premium_shared" : "premium";
    const lines = o.lines as { data?: { period?: { end?: number } }[] } | undefined;
    const end = lines?.data?.[0]?.period?.end;
    const renewed = await tx(async (db) => {
      const p = await one<{ id: string }>(
        `INSERT INTO payments (user_id, product, amount_pence, status, provider, provider_session)
         VALUES ($1, $2, $3, 'pending', 'stripe', $4) ON CONFLICT (provider_session) DO NOTHING RETURNING id`,
        [u.id, product, Number(o.amount_paid ?? PRODUCTS[product].pence), o.id],
        db,
      );
      return p && fulfil(db, p.id, { providerPayment: typeof o.payment_intent === "string" ? o.payment_intent : null, periodEnd: end ? new Date(end * 1000) : null });
    });
    trackPaid(req, renewed, true);
    return;
  }
  if (type === "customer.subscription.deleted") {
    const u = await one<{ id: string }>(`UPDATE users SET stripe_subscription_id = NULL WHERE stripe_subscription_id = $1 RETURNING id`, [o.id]);
    if (!u) return;
    await exec(`UPDATE users SET premium_until = LEAST(COALESCE(premium_until, now()), now()) WHERE id = ANY ($1::uuid[])`, [await sharedMembers(u.id)]);
    track(req, "payments.premium_ended", {}, u.id);
    return;
  }
  if (type === "charge.dispute.created" && typeof o.payment_intent === "string") {
    const p = await tx((db) => handleDispute(db, o.payment_intent as string));
    if (p) track(req, "payments.disputed", { product: p.product }, p.user_id);
    return;
  }
  if (type === "charge.refunded" && typeof o.payment_intent === "string") {
    const refunded = await tx(async (db) => {
      const p = await one<{ id: string; user_id: string; product: ProductId }>(
        `UPDATE payments SET status = 'refunded' WHERE provider_payment = $1 AND status = 'paid' RETURNING id, user_id, product`,
        [o.payment_intent],
        db,
      );
      const credits = p && (PRODUCTS[p.product] as { credits?: number }).credits;
      if (p && credits) await exec(`INSERT INTO credit_ledger (user_id, delta, reason, ref_id) VALUES ($1, $2, 'adjust', $3)`, [p.user_id, -credits, p.id], db);
      return p;
    });
    if (refunded) track(req, "payments.refunded", { product: refunded.product }, refunded.user_id);
  }
}
