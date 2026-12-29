/** Admin queues for ads, payments, fraud, payouts, chat hosts and communities (backend: routes/adminMoney.ts). */
import { api } from "../api/client";

export { FLAG_LABELS } from "./flags";

export type AdminListing = {
  id: string;
  area: "services" | "casual";
  mode: "seeking" | "offering";
  category: string;
  title: string;
  body: string;
  city: string | null;
  priceText: string | null;
  mediaId?: string | null;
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
export type SharedProfile = { id: string; kind: "couple" | "group"; name: string; description: string; members: string[]; invited: number; premium: boolean; createdAt: string };
export type AdminCommunity = { id: string; name: string; description: string; topic: string; privacy: string; country: string; status: string; ownerName: string | null; members: number; messages7d: number; openReports: number };

export async function getListings(status: string) {
  return (await api<{ listings: AdminListing[] }>("/api/admin/listings", { query: { status } })).listings;
}
export async function decideListing(id: string, action: "approve" | "reject" | "remove", note = "") {
  await api(`/api/admin/listings/${id}`, { body: { action, note } });
}
export async function getPayments(status: string) {
  return api<{ payments: AdminPayment[]; totals: PaymentTotals }>("/api/admin/payments", { query: { status } });
}
export async function refundPayment(id: string) {
  await api(`/api/admin/payments/${id}/refund`, { method: "POST" });
}
export async function getFraud(status: string) {
  return (await api<{ flags: FraudFlag[] }>("/api/admin/fraud", { query: { status } })).flags;
}
export async function resolveFraud(id: string, action: "clear" | "pause_host" | "suspend", note = "") {
  await api(`/api/admin/fraud/${id}`, { body: { action, note } });
}
export async function getPayouts(status: string) {
  return (await api<{ payouts: Payout[] }>("/api/admin/payouts", { query: { status } })).payouts;
}
export async function decidePayout(id: string, action: "approve" | "reject", note = "") {
  await api(`/api/admin/payouts/${id}`, { body: { action, note } });
}
export async function getHosts() {
  return (await api<{ hosts: AdminHost[] }>("/api/admin/hosts")).hosts;
}
export async function setHost(id: string, action: "suspend" | "restore") {
  await api(`/api/admin/hosts/${id}`, { body: { action } });
}
export async function getCommunities() {
  return (await api<{ communities: AdminCommunity[] }>("/api/admin/communities")).communities;
}
export async function setCommunity(id: string, action: "remove" | "restore") {
  await api(`/api/admin/communities/${id}`, { body: { action } });
}
export async function getSharedProfiles() {
  return (await api<{ profiles: SharedProfile[] }>("/api/admin/shared-profiles")).profiles;
}
