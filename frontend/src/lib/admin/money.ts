/** Admin queues for ads, payments, fraud, payouts, chat hosts and communities (backend: routes/adminMoney.ts). */
import { api, DEMO } from "../api/client";

export type AdminListing = {
  id: string;
  area: "services" | "casual";
  mode: "seeking" | "offering";
  category: string;
  title: string;
  body: string;
  city: string | null;
  priceText: string | null;
  status: string;
  moderation: { ai?: string; categories?: string[] };
  createdAt: string;
  sponsored: boolean;
  userId: string;
  userName: string;
  userEmail: string;
};
export type AdminPayment = {
  id: string;
  product: string;
  amountPence: number;
  status: string;
  cardCountry: string | null;
  riskScore: number;
  riskFlags: string[];
  createdAt: string;
  userName: string | null;
  userEmail: string | null;
  country: string | null;
};
export type PaymentTotals = { revenue30d: number; premium30d: number; credits30d: number; ads30d: number; disputes: number; blocked30d: number };
export type FraudFlag = {
  id: string;
  kind: string;
  severity: "low" | "medium" | "high";
  detail: Record<string, unknown>;
  status: string;
  createdAt: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  userStatus: string | null;
  joinedAt: string | null;
  paidPayments: number;
  isHost: boolean;
};
export type Payout = { id: string; amountPence: number; status: string; riskFlags: string[]; createdAt: string; userName: string | null; userEmail: string | null; joinedAt: string | null; payers: number; lifetime: number };
export type AdminHost = { userId: string; userName: string; userEmail: string; enabled: boolean; status: string; pricePerMessage: number; headline: string; payoutsEnabled: boolean; lifetime: number; reports30d: number };
export type AdminCommunity = { id: string; name: string; description: string; topic: string; privacy: string; country: string; status: string; ownerName: string | null; members: number; messages7d: number; openReports: number };

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const wait = () => new Promise((r) => setTimeout(r, 300));

const demo = {
  listings: [
    { id: "dl1", area: "casual", mode: "seeking", category: "Nights out", title: "Gig buddy wanted", body: "Looking for someone to go to gigs with, whatsapp me", city: "Leeds", priceText: null, status: "review", moderation: { ai: "flag", categories: ["off_platform_contact"] }, createdAt: ago(3), sponsored: false, userId: "u7", userName: "Alex", userEmail: "alex@example.com" },
    { id: "dl2", area: "services", mode: "offering", category: "Fitness & wellbeing", title: "Personal training, first session free", body: "Qualified PT in Manchester. Generous rates for new clients.", city: "Manchester", priceText: "£25/hr", status: "review", moderation: { ai: "flag", categories: ["sexual_services"] }, createdAt: ago(6), sponsored: false, userId: "u1", userName: "Maya", userEmail: "maya@example.com" },
  ] as AdminListing[],
  payments: [
    { id: "p1", product: "premium", amountPence: 1499, status: "paid", cardCountry: "GB", riskScore: 0, riskFlags: [], createdAt: ago(2), userName: "Maya", userEmail: "maya@example.com", country: "GB" },
    { id: "p2", product: "credits_300", amountPence: 2499, status: "paid", cardCountry: "GB", riskScore: 20, riskFlags: ["new_account"], createdAt: ago(5), userName: "Jordan", userEmail: "jordan@example.com", country: "GB" },
    { id: "p3", product: "credits_1000", amountPence: 6999, status: "blocked", cardCountry: null, riskScore: 100, riskFlags: ["new_account_large"], createdAt: ago(9), userName: "Sam", userEmail: "sam@example.com", country: "GB" },
    { id: "p4", product: "boost_7d", amountPence: 1499, status: "paid", cardCountry: "NG", riskScore: 25, riskFlags: ["country_mismatch", "card_country"], createdAt: ago(20), userName: "Dev", userEmail: "dev@example.com", country: "GB" },
    { id: "p5", product: "premium_shared", amountPence: 1999, status: "paid", cardCountry: "GB", riskScore: 0, riskFlags: [], createdAt: ago(30), userName: "Tom", userEmail: "tom@example.com", country: "GB" },
    { id: "p6", product: "credits_100", amountPence: 999, status: "disputed", cardCountry: "GB", riskScore: 10, riskFlags: [], createdAt: ago(80), userName: "Alex", userEmail: "alex@example.com", country: "GB" },
  ] as AdminPayment[],
  totals: { revenue30d: 418_250, premium30d: 289_400, credits30d: 96_350, ads30d: 32_500, disputes: 1, blocked30d: 7 } as PaymentTotals,
  fraud: [
    { id: "f1", kind: "chargeback", severity: "high", detail: { payment: "p6" }, status: "open", createdAt: ago(80), userId: "u7", userName: "Alex", userEmail: "alex@example.com", userStatus: "active", joinedAt: ago(960), paidPayments: 1, isHost: false },
    { id: "f2", kind: "card_country", severity: "low", detail: { card: "NG", member: "GB" }, status: "open", createdAt: ago(20), userId: "u9", userName: "Dev", userEmail: "dev@example.com", userStatus: "active", joinedAt: ago(7200), paidPayments: 3, isHost: false },
    { id: "f3", kind: "risky_checkout", severity: "medium", detail: { flags: ["new_account", "country_mismatch", "many_today"], score: 60 }, status: "open", createdAt: ago(9), userId: "u5", userName: "Sam", userEmail: "sam@example.com", userStatus: "active", joinedAt: ago(10), paidPayments: 0, isHost: false },
  ] as FraudFlag[],
  payouts: [
    { id: "po1", amountPence: 8_420, status: "review", riskFlags: ["first_payout"], createdAt: ago(4), userName: "Ifeoma", userEmail: "ifeoma@example.com", joinedAt: ago(4000), payers: 11, lifetime: 8_420 },
    { id: "po2", amountPence: 52_300, status: "review", riskFlags: ["large", "single_payer", "new_payers"], createdAt: ago(10), userName: "Kwame", userEmail: "kwame@example.com", joinedAt: ago(500), payers: 1, lifetime: 52_300 },
  ] as Payout[],
  hosts: [
    { userId: "h1", userName: "Ifeoma", userEmail: "ifeoma@example.com", enabled: true, status: "active", pricePerMessage: 12, headline: "Life coach energy, zero judgement", payoutsEnabled: true, lifetime: 8_420, reports30d: 0 },
    { userId: "h2", userName: "Kwame", userEmail: "kwame@example.com", enabled: true, status: "active", pricePerMessage: 6, headline: "Footy, films and a good laugh", payoutsEnabled: true, lifetime: 52_300, reports30d: 2 },
    { userId: "h3", userName: "Maya", userEmail: "maya@example.com", enabled: true, status: "active", pricePerMessage: 8, headline: "Karaoke queen & brilliant listener", payoutsEnabled: false, lifetime: 1_260, reports30d: 0 },
  ] as AdminHost[],
  communities: [
    { id: "c2", name: "Weekend Walkers", description: "Gentle hikes and good food.", topic: "Fitness", privacy: "public", country: "GB", status: "active", ownerName: "Zainab", members: 486, messages7d: 312, openReports: 0 },
    { id: "c1", name: "Lagos Foodies", description: "Suya spots and supper clubs.", topic: "Food & drink", privacy: "public", country: "NG", status: "active", ownerName: "Tunde", members: 214, messages7d: 188, openReports: 1 },
    { id: "c3", name: "Couples' Social Club", description: "Couples meeting couples.", topic: "Couples", privacy: "private", country: "GB", status: "active", ownerName: "Tom", members: 92, messages7d: 40, openReports: 0 },
  ] as AdminCommunity[],
};

export async function getListings(status: string) {
  if (DEMO) return wait().then(() => demo.listings.filter((l) => l.status === status));
  return (await api<{ listings: AdminListing[] }>("/api/admin/listings", { query: { status } })).listings;
}
export async function decideListing(id: string, action: "approve" | "reject" | "remove", note = "") {
  if (DEMO) {
    await wait();
    const l = demo.listings.find((x) => x.id === id);
    if (l) l.status = action === "approve" ? "live" : action === "reject" ? "rejected" : "removed";
    return;
  }
  await api(`/api/admin/listings/${id}`, { body: { action, note } });
}
export async function getPayments(status: string) {
  if (DEMO) return wait().then(() => ({ payments: demo.payments.filter((p) => status === "all" || p.status === status), totals: demo.totals }));
  return api<{ payments: AdminPayment[]; totals: PaymentTotals }>("/api/admin/payments", { query: { status } });
}
export async function refundPayment(id: string) {
  if (DEMO) {
    await wait();
    const p = demo.payments.find((x) => x.id === id);
    if (p) p.status = "refunded";
    return;
  }
  await api(`/api/admin/payments/${id}/refund`, { method: "POST" });
}
export async function getFraud(status: string) {
  if (DEMO) return wait().then(() => demo.fraud.filter((f) => f.status === status));
  return (await api<{ flags: FraudFlag[] }>("/api/admin/fraud", { query: { status } })).flags;
}
export async function resolveFraud(id: string, action: "clear" | "pause_host" | "suspend", note = "") {
  if (DEMO) {
    await wait();
    const f = demo.fraud.find((x) => x.id === id);
    if (f) f.status = action === "clear" ? "cleared" : "actioned";
    return;
  }
  await api(`/api/admin/fraud/${id}`, { body: { action, note } });
}
export async function getPayouts(status: string) {
  if (DEMO) return wait().then(() => demo.payouts.filter((p) => p.status === status));
  return (await api<{ payouts: Payout[] }>("/api/admin/payouts", { query: { status } })).payouts;
}
export async function decidePayout(id: string, action: "approve" | "reject", note = "") {
  if (DEMO) {
    await wait();
    const p = demo.payouts.find((x) => x.id === id);
    if (p) p.status = action === "approve" ? "paid" : "rejected";
    return;
  }
  await api(`/api/admin/payouts/${id}`, { body: { action, note } });
}
export async function getHosts() {
  if (DEMO) return wait().then(() => demo.hosts);
  return (await api<{ hosts: AdminHost[] }>("/api/admin/hosts")).hosts;
}
export async function setHost(id: string, action: "suspend" | "restore") {
  if (DEMO) {
    await wait();
    const h = demo.hosts.find((x) => x.userId === id);
    if (h) Object.assign(h, { status: action === "suspend" ? "suspended" : "active", enabled: action !== "suspend" });
    return;
  }
  await api(`/api/admin/hosts/${id}`, { body: { action } });
}
export async function getCommunities() {
  if (DEMO) return wait().then(() => demo.communities);
  return (await api<{ communities: AdminCommunity[] }>("/api/admin/communities")).communities;
}
export async function setCommunity(id: string, action: "remove" | "restore") {
  if (DEMO) {
    await wait();
    const c = demo.communities.find((x) => x.id === id);
    if (c) c.status = action === "remove" ? "removed" : "active";
    return;
  }
  await api(`/api/admin/communities/${id}`, { body: { action } });
}

export const FLAG_LABELS: Record<string, string> = {
  new_account: "New account",
  country_mismatch: "Paying from another country",
  card_country: "Card from another country",
  many_today: "Many purchases today",
  recent_failures: "Recent failed payments",
  new_account_large: "New account, large amount",
  velocity: "Too many purchases",
  daily_amount: "Over the daily limit",
  repeated_failures: "Repeated failures",
  previous_dispute: "Past chargeback",
  under_review: "Account under review",
  chargeback: "Chargeback",
  risky_checkout: "Risky checkout",
  first_payout: "First payout",
  large: "Large amount",
  single_payer: "Almost all from one payer",
  new_payers: "Paid mostly by new accounts",
  host_flagged: "Host has open flags",
  checkout_velocity: "Too many purchases",
  checkout_repeated_failures: "Repeated failures",
  checkout_previous_dispute: "Tried to pay after a chargeback",
};
