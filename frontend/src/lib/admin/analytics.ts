/**
 * Analytics + activity API (backend: /api/admin/analytics, /audience, /activity). Demo mode returns made-up numbers.
 */
import { api, DEMO } from "../api/client";
import { demoActivity, demoAnalytics, demoAudience } from "./demo";
import type { Area } from "./events";

export const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "12 months" },
] as const;
export type Days = (typeof RANGES)[number]["days"];

export type Count = { key: string; n: number };
export type Analytics = {
  range: { days: Days; from: string; to: string; bucket: "day" | "week" };
  /** First day of each point on the time charts (YYYY-MM-DD) */
  buckets: string[];
  /** Per event kind, plus "active". `before` = the same length of time just before; null when we weren't recording yet. */
  totals: Record<string, { now: number; before: number | null }>;
  /** Per event kind, plus "active", one number per bucket. A kind with no events is missing. */
  series: Record<string, number[]>;
  /** dow: 1 = Monday … 7 = Sunday, UK time */
  hours: { dow: number; hour: number; n: number }[];
  funnel: { joined: number; email: number; age: number; liked: number; matched: number; messaged: number };
  joinedByCountry: Count[];
  blockedByCountry: Count[];
  reports: { open: number; urgentOpen: number; medianHours: number | null; reasons: Count[]; outcomes: Count[] };
};
export type Audience = {
  totals: { members: number; premium: number; emailVerified: number; ageVerified: number; withPhoto: number; suspended: number; banned: number };
  ages: Count[];
  cities: Count[];
  interests: Count[];
  lookingFor: Count[];
  /** kept[0] = the week they joined, kept[1] = a week later… The last one is the current, unfinished week. */
  cohorts: { week: string; size: number; kept: number[] }[];
};
export type ActivityEvent = {
  id: number;
  at: string;
  area: Area;
  kind: string;
  userId: string | null;
  userName: string | null;
  country: string | null;
  detail: Record<string, unknown>;
};
export type ActivityPage = { events: ActivityEvent[]; nextBefore: number | null };

const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));

export async function getAnalytics(days: Days): Promise<Analytics> {
  if (DEMO) return wait().then(() => demoAnalytics(days));
  return api<Analytics>("/api/admin/analytics", { query: { days } });
}

export async function getAudience(): Promise<Audience> {
  if (DEMO) return wait().then(demoAudience);
  return api<Audience>("/api/admin/audience");
}

export async function getActivity(q: { area?: Area; userId?: string; before?: number; after?: number } = {}): Promise<ActivityPage> {
  if (DEMO) return wait().then(() => demoActivity(q));
  return api<ActivityPage>("/api/admin/activity", { query: q });
}

export const total = (a: Analytics, ...kinds: string[]) => kinds.reduce((sum, k) => sum + (a.totals[k]?.now ?? 0), 0);

/** The same sum for the period before, or null when there's nothing to compare with. */
export function totalBefore(a: Analytics, ...kinds: string[]) {
  if (a.totals.active?.before == null) return null;
  return kinds.reduce((sum, k) => sum + (a.totals[k]?.before ?? 0), 0);
}

export const series = (a: Analytics, ...kinds: string[]) => a.buckets.map((_, i) => kinds.reduce((sum, k) => sum + (a.series[k]?.[i] ?? 0), 0));

/** Share in percent, or null when there's nothing to divide by. */
export const share = (n: number, of: number) => (of > 0 ? (n / of) * 100 : null);
