/**
 * Chat hosts: members who choose to be paid to chat. Members pay credits per message; hosts earn when they reply.
 * Guardrails: clearly labelled as paid, same country only, no sexual content or off-app payment, unanswered
 * messages refunded, a daily spending cap, and earnings held before payout.
 */
import { api, DEMO, HttpError } from "../api/client";
import { members } from "../mock/data";
import { demoId, demoStore, saveDemo, wait } from "./demo";

export type HostSettings = { enabled: boolean; pricePerMessage: number; headline: string; topics: string[]; status?: string; payoutsEnabled: boolean };
export type HostRules = { commissionPct: number; holdDays: number; replyHours: number; minPayoutPence: number; minAccountDays: number; earnPerCreditPence: number };
export type HostMe = {
  host: HostSettings | null;
  balance: { available: number; held: number; lifetime: number };
  payouts: { id: string; amountPence: number; status: string; createdAt: string }[];
  rules: HostRules;
  eligible: boolean;
};

const RULES: HostRules = { commissionPct: 30, holdDays: 7, replyHours: 48, minPayoutPence: 2000, minAccountDays: 7, earnPerCreditPence: 7 };

/** Demo directory: the demo members who host. Live: GET /api/hosts gives member cards with these extra fields. */
export function demoHosts() {
  return members.filter((m) => m.isHost);
}

export async function getHostMe(): Promise<HostMe> {
  if (!DEMO) return api("/api/hosts/me");
  await wait(250);
  const s = demoStore();
  return { host: s.host, balance: s.earnings, payouts: s.payouts, rules: RULES, eligible: true };
}

export async function saveHost(input: { enabled: boolean; pricePerMessage: number; headline: string; topics: string[]; acceptHostTerms: boolean }) {
  if (!DEMO) return api("/api/hosts/me", { method: "PUT", body: input });
  await wait(500);
  if (!demoStore().host && input.enabled && !input.acceptHostTerms) throw new HttpError("Please accept the chat host rules.", 400, "terms_needed");
  saveDemo((s) => {
    s.host = { enabled: input.enabled, pricePerMessage: input.pricePerMessage, headline: input.headline, topics: input.topics, payoutsEnabled: s.host?.payoutsEnabled ?? false };
    // Demo: a little history so the earnings card has something in it
    if (input.enabled && !s.earnings.lifetime) s.earnings = { available: 2450, held: 630, lifetime: 3080 };
  });
}

/** Open a paid chat with a host (no charge until you send a message). Live returns the conversation id. */
export async function startHostChat(hostId: string): Promise<{ matchId: string; free: boolean }> {
  if (!DEMO) return api(`/api/hosts/${hostId}/chat`, { method: "POST" });
  await wait(400);
  return { matchId: `host-${hostId}`, free: false };
}

export async function connectPayouts(): Promise<{ url: string }> {
  if (!DEMO) return api("/api/hosts/me/connect", { method: "POST" });
  await wait(700);
  saveDemo((s) => s.host && (s.host.payoutsEnabled = true));
  return { url: "?connected=1" };
}

export async function requestPayout() {
  if (!DEMO) return api<{ payout: { amountPence: number } }>("/api/hosts/me/payouts", { method: "POST" });
  await wait(600);
  const s = demoStore();
  if (!s.host?.payoutsEnabled) throw new HttpError("Set up your payout account first.", 400, "connect_needed");
  if (s.payouts.some((p) => p.status === "review")) throw new HttpError("You already have a payout being processed.", 400, "payout_pending");
  if (s.earnings.available < RULES.minPayoutPence) throw new HttpError("You can withdraw once you have £20.00 available.", 400, "too_small");
  const amount = s.earnings.available;
  saveDemo((x) => {
    x.payouts.unshift({ id: demoId(), amountPence: amount, status: "review", createdAt: new Date().toISOString() });
    x.earnings.available = 0;
  });
  return { payout: { amountPence: amount } };
}
