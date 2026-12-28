/** Wallet, Premium, sponsored profiles/ads and credits. Live: Stripe Checkout via the API. Demo: a test checkout. */
import { api, DEMO, HttpError } from "../api/client";
import { readSession, writeSession, type Session } from "../auth/session";
import { demoId, demoStore, saveDemo, wait } from "./demo";

export const PRODUCTS = {
  premium: { name: "Premium (Individual)", pence: 1499, recurring: true, blurb: "Unlimited searches, see who likes you, incognito, unlimited Sorevya AI." },
  premium_shared: { name: "Premium (Couple / Group)", pence: 1999, recurring: true, blurb: "Everything in Premium for every linked member of your couple or group." },
  boost_24h: { name: "Sponsor my profile, 24 hours", pence: 499, hours: 24, blurb: "Shown first in Discover and Match, and as a Sponsored card in feeds." },
  boost_7d: { name: "Sponsor my profile, 7 days", pence: 1499, hours: 168, blurb: "A week at the top, labelled Sponsored." },
  listing_7d: { name: "Sponsor an ad, 7 days", pence: 699, hours: 168, blurb: "Your ad goes to the top of the Board and into feeds as Sponsored." },
  credits_100: { name: "100 chat credits", pence: 999, credits: 100, blurb: "For paid chats with chat hosts." },
  credits_300: { name: "300 chat credits", pence: 2499, credits: 300, blurb: "Best for regular chats." },
  credits_1000: { name: "1,000 chat credits", pence: 6999, credits: 1000, blurb: "Best value." },
} as const;
export type ProductId = keyof typeof PRODUCTS;

export const gbp = (pence: number) => `£${(pence / 100).toFixed(2)}`;

export type Wallet = {
  credits: number;
  spentToday: number;
  spendCap: number;
  plan: string;
  premiumUntil: string | null;
  subscription: boolean;
  ledger: { delta: number; reason: string; createdAt: string }[];
  payments: { id: string; product: string; amountPence: number; status: string; createdAt: string }[];
  earnings: { available: number; held: number; lifetime: number } | null;
  boostUntil?: string | null;
};

export async function getWallet(): Promise<Wallet> {
  if (!DEMO) return api<Wallet>("/api/wallet");
  await wait(250);
  const s = demoStore();
  const sess = readSession();
  return {
    credits: s.credits,
    spentToday: s.spent.credits,
    spendCap: s.spendCap,
    plan: sess?.plan ?? "free",
    premiumUntil: sess?.premiumUntil ?? null,
    subscription: sess?.plan !== "free" && !!sess?.premiumUntil,
    ledger: s.ledger.slice(0, 30),
    payments: s.payments.slice(0, 20),
    earnings: s.host ? s.earnings : null,
    boostUntil: s.boostUntil,
  };
}

/** Start a purchase. Returns where to send the member (Stripe Checkout live, the test checkout in demo). */
export async function checkout(product: ProductId, refId?: string): Promise<{ url: string; paymentId: string; test: boolean }> {
  if (!DEMO) return api("/api/payments/checkout", { body: { product, refId } });
  await wait(500);
  const s = demoStore();
  // Demo fraud check: same rule as the server's first-day limit
  const today = s.payments.filter((p) => p.status === "paid" && Date.now() - Date.parse(p.createdAt) < 86400_000);
  if (today.length >= 6) throw new HttpError("That's a lot of purchases today. Please try again tomorrow.", 403, "payment_blocked");
  const id = demoId();
  saveDemo((x) => x.payments.unshift({ id, product, amountPence: PRODUCTS[product].pence, status: "pending", createdAt: new Date().toISOString(), refId }));
  return { url: `?test_checkout=${id}`, paymentId: id, test: true };
}

/** Test checkout only: pretend the card was charged (or declined). */
export async function completeTestPayment(paymentId: string, ok: boolean) {
  if (!DEMO) return api(`/api/payments/test/${paymentId}/${ok ? "ok" : "fail"}`, { method: "POST" });
  await wait(900);
  const s = demoStore();
  const p = s.payments.find((x) => x.id === paymentId && x.status === "pending");
  if (!p) return { ok: false };
  if (!ok) {
    saveDemo(() => (p.status = "failed"));
    return { ok: false };
  }
  const item = PRODUCTS[p.product as ProductId] as { credits?: number; hours?: number; recurring?: boolean };
  saveDemo((x) => {
    p.status = "paid";
    if (item.credits) {
      x.credits += item.credits;
      x.ledger.unshift({ delta: item.credits, reason: "purchase", createdAt: new Date().toISOString() });
    }
    if (p.product.startsWith("boost_")) x.boostUntil = new Date(Math.max(Date.now(), Date.parse(x.boostUntil ?? "0")) + item.hours! * 3600_000).toISOString();
    if (p.product === "listing_7d" && p.refId) {
      const l = x.listings.find((l) => l.id === p.refId);
      if (l) l.sponsored = true;
    }
  });
  if (item.recurring) {
    const sess = readSession();
    if (sess) writeSession({ ...sess, plan: p.product === "premium_shared" ? "premium_shared" : "premium", premiumUntil: new Date(Date.now() + 30 * 86400_000).toISOString() });
  }
  return { ok: true };
}

export async function setSpendCap(credits: number) {
  if (!DEMO) return api("/api/me/spend-cap", { method: "PATCH", body: { credits } });
  await wait(300);
  saveDemo((s) => (s.spendCap = credits));
}

export async function cancelPremium() {
  if (!DEMO) await api("/api/payments/subscription/cancel", { method: "POST" });
  else await wait(400);
  const sess = readSession();
  if (sess && DEMO) writeSession({ ...sess, plan: "free", premiumUntil: null } as Session);
}

/** Demo paid chat: hold the credits for one message. Throws the same errors as the API. */
export function demoSpendCredits(price: number) {
  const s = demoStore();
  if (s.credits < price) throw new HttpError(`This message costs ${price} credits. Top up to send it.`, 402, "no_credits", { price, balance: s.credits });
  if (s.spent.credits + price > s.spendCap) throw new HttpError("You've reached your daily limit for paid chats. You can change it in your wallet.", 402, "spend_cap");
  saveDemo((x) => {
    x.credits -= price;
    x.spent.credits += price;
    x.ledger.unshift({ delta: -price, reason: "chat_hold", createdAt: new Date().toISOString() });
  });
}
