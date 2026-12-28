/** Made-up numbers so the admin charts can be shown without a backend. The same day always gives the same numbers. */
import type { ActivityEvent, ActivityPage, Analytics, Audience, Days } from "./analytics";
import type { Area } from "./events";

const DAY = 86_400_000;
const AGE_OF_APP = 240; // days since the pretend launch

/** What a normal day looks like now. Earlier days are scaled down, because the app is growing. */
const PER_DAY: Record<string, number> = {
  "account.joined": 14.5, "account.email_verified": 13.6, "account.age_passed": 11.6, "account.age_review": 0.7, "account.age_failed": 0.9, "account.login": 160, "account.logout": 31, "account.deleted": 0.7, "account.password_changed": 2.1,
  "profile.updated": 44, "profile.privacy_updated": 17, "profile.photo_added": 38,
  "matching.like": 760, "matching.pass": 910, "matching.match": 77, "matching.unmatch": 6,
  "messages.sent": 1480, "messages.photo_request": 24, "messages.photo_shared": 15, "messages.photo_declined": 6,
  "moments.posted": 74, "moments.liked": 410, "moments.commented": 131,
  "ai.openers": 96, "ai.reply": 141, "ai.bio": 27, "ai.coach": 33, "ai.limit_reached": 26,
  "safety.reported": 1.3, "safety.blocked": 3.4,
  "matching.search": 520, "matching.search_limit": 41, "matching.suggestions": 230,
  "payments.checkout": 22, "payments.paid": 17, "payments.blocked": 0.8, "payments.boost": 4,
  "board.posted": 19, "board.replied": 63, "communities.message": 340, "communities.joined": 27, "hosts.paid_message": 120, "hosts.chat_started": 14,
  "safety.ai_blocked": 6, "safety.ai_flagged": 11,
  "security.login_failed": 14, "security.login_locked": 1.6, "security.region_blocked": 9, "security.rate_limited": 1.8, "system.error": 0.4,
  active: 412,
};
const WEEKDAY = [1.22, 0.84, 0.86, 0.92, 0.97, 1.06, 1.16]; // Sunday first

function noise(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

const today = () => Math.floor(Date.now() / DAY);
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** One kind on one day (days since 1970). */
function onDay(kind: string, day: number) {
  const age = today() - day;
  if (age >= AGE_OF_APP) return 0;
  const soFar = age === 0 && kind !== "active" ? (new Date().getHours() + 1) / 24 : 1;
  const x = PER_DAY[kind] * Math.exp(-age / 92) * WEEKDAY[new Date(day * DAY).getUTCDay()] * (0.82 + 0.36 * noise(kind + day)) * soFar;
  return Math.floor(x + noise(day + kind));
}
const sum = (kind: string, from: number, to: number) => {
  let s = 0;
  for (let d = from; d <= to; d++) s += onDay(kind, d);
  return s;
};

export function demoAnalytics(days: Days): Analytics {
  const end = today();
  const bucket = days > 90 ? "week" : "day";
  const monday = end - ((new Date(end * DAY).getUTCDay() + 6) % 7);
  const start = bucket === "week" ? monday - 51 * 7 : end - days + 1;
  const step = bucket === "week" ? 7 : 1;
  const starts: number[] = [];
  for (let d = start; d <= end; d += step) starts.push(d);
  const comparable = AGE_OF_APP >= days * 2;

  const totals: Analytics["totals"] = {};
  const series: Analytics["series"] = {};
  for (const kind of Object.keys(PER_DAY)) {
    if (kind === "active") continue;
    series[kind] = starts.map((d) => sum(kind, d, Math.min(end, d + step - 1)));
    totals[kind] = { now: series[kind].reduce((a, b) => a + b, 0), before: comparable ? sum(kind, start - days, start - 1) : null };
  }
  // Members overlap from day to day, so active members aren't a sum.
  series.active = starts.map((d) => Math.round(onDay("active", Math.min(end, d + (step >> 1))) * (step === 7 ? 1.9 : 1)));
  const active = { 7: 786, 30: 1094, 90: 1213, 365: 1284 }[days];
  totals.active = { now: active, before: comparable ? Math.round(active * (days === 7 ? 0.95 : days === 30 ? 0.79 : 0.52)) : null };

  const hours: Analytics["hours"] = [];
  const everything = Object.entries(totals).reduce((s, [k, v]) => (k === "active" || k.startsWith("sec") ? s : s + v.now), 0);
  const weight = (dow: number, h: number) =>
    (0.12 + 1.5 * Math.exp(-((h - 21) ** 2) / 7) + 0.5 * Math.exp(-((h - 13) ** 2) / 5) + 0.3 * Math.exp(-((h - 8) ** 2) / 3) + (h < 2 && dow > 5 ? 0.6 : 0)) *
    (h > 1 && h < 6 ? 0.25 : 1) * WEEKDAY[dow % 7] * (0.9 + 0.2 * noise(`${dow}h${h}`));
  let all = 0;
  for (let dow = 1; dow <= 7; dow++) for (let h = 0; h < 24; h++) all += weight(dow, h);
  for (let dow = 1; dow <= 7; dow++) for (let hour = 0; hour < 24; hour++) hours.push({ dow, hour, n: Math.round((weight(dow, hour) / all) * everything) });

  const joined = totals["account.joined"].now;
  const part = (f: number) => Math.round(joined * f);
  return {
    range: { days, from: iso(start), to: iso(end), bucket },
    buckets: starts.map(iso),
    totals,
    series,
    hours,
    funnel: { joined, email: part(0.94), age: part(0.77), liked: part(0.71), matched: part(0.52), messaged: part(0.44) },
    joinedByCountry: [
      { key: "GB", n: joined - part(0.021) - part(0.009) },
      { key: "IE", n: part(0.021) },
      { key: "NG", n: part(0.009) },
    ].filter((c) => c.n > 0),
    blockedByCountry: [["US", 0.38], ["NG", 0.27], ["FR", 0.16], ["IN", 0.12], ["DE", 0.07]].map(([key, f]) => ({ key: String(key), n: Math.round(totals["security.region_blocked"].now * Number(f)) })),
    reports: {
      open: 3,
      urgentOpen: 1,
      medianHours: 5.4,
      reasons: [["fake", 0.36], ["harassment", 0.24], ["spam", 0.18], ["image_abuse", 0.12], ["other", 0.1]].map(([key, f]) => ({ key: String(key), n: Math.round(totals["safety.reported"].now * Number(f)) })).filter((r) => r.n > 0),
      outcomes: [["warn", 0.4], ["dismiss", 0.25], ["remove_content", 0.18], ["suspend", 0.12]].map(([key, f]) => ({ key: String(key), n: Math.round(totals["safety.reported"].now * Number(f)) })).filter((r) => r.n > 0),
    },
  };
}

export function demoAudience(): Audience {
  const end = today();
  const monday = end - ((new Date(end * DAY).getUTCDay() + 6) % 7);
  const keep = [1, 0.71, 0.6, 0.53, 0.49, 0.46, 0.44, 0.42];
  const list = (o: Record<string, number>) => Object.entries(o).map(([key, n]) => ({ key, n }));
  return {
    totals: { members: 1284, premium: 141, emailVerified: 1231, ageVerified: 1127, withPhoto: 1038, suspended: 6, banned: 11 },
    ages: list({ "18–24": 218, "25–34": 562, "35–44": 331, "45–54": 124, "55+": 49 }),
    cities: list({ London: 316, Manchester: 164, Birmingham: 121, Bristol: 108, Leeds: 92, Glasgow: 71, Liverpool: 66, Edinburgh: 58 }),
    interests: list({ Travel: 611, "Live music": 548, Foodie: 497, Cocktails: 402, Festivals: 366, Dancing: 341, Hiking: 288, Comedy: 254 }),
    lookingFor: list({ Dating: 812, Friendship: 431, "Socials & events": 366, "Casual connections": 298 }),
    cohorts: [7, 6, 5, 4, 3, 2, 1, 0].map((ago) => {
      const week = monday - ago * 7;
      const size = sum("account.joined", week, Math.min(end, week + 6));
      return { week: iso(week), size, kept: keep.slice(0, ago + 1).map((k, i) => (i ? Math.round(size * Math.min(1, k * (0.92 + 0.16 * noise(`c${week}${i}`)))) : size)) };
    }),
  };
}

// ---------------------------------------------------------------- activity feed
const PEOPLE = [["u1", "Maya"], ["u9", "Dev"], ["u7", "Alex"], ["u2", "Sophie"], ["u3", "Chris"], ["u4", "Tasha"], ["u5", "Sam"], ["u6", "Priya"]] as const;
const DETAIL: Record<string, Record<string, unknown>> = {
  "safety.reported": { reason: "fake", urgent: false },
  "moments.posted": { audience: "matches" },
  "account.login": { method: "email_link" },
  "system.error": { route: "POST /api/moments" },
};
const NOBODY = new Set(["security.region_blocked", "security.rate_limited", "account.deleted"]);
const KINDS = Object.keys(PER_DAY).filter((k) => k !== "active");
const WEIGHTS = KINDS.map((k) => PER_DAY[k] ** 0.55); // flattened, so rarer things show up too
const ALL = WEIGHTS.reduce((a, b) => a + b, 0);

function makeEvent(id: number, at: number): ActivityEvent {
  let r = noise(`k${id}`) * ALL;
  const kind = KINDS[WEIGHTS.findIndex((w) => (r -= w) <= 0)] ?? KINDS[0];
  const [userId, userName] = PEOPLE[Math.floor(noise(`p${id}`) * PEOPLE.length)];
  const nobody = NOBODY.has(kind);
  return { id, at: new Date(at).toISOString(), area: kind.split(".")[0] as Area, kind, userId: nobody ? null : userId, userName: nobody ? null : userName, country: kind === "security.region_blocked" ? "US" : "GB", detail: DETAIL[kind] ?? {} };
}
let feed: ActivityEvent[] | null = null;

export function demoActivity(q: { area?: Area; userId?: string; before?: number; after?: number }): ActivityPage {
  if (!feed) {
    let at = Date.now() - 20_000;
    feed = Array.from({ length: 400 }, (_, i) => makeEvent(1000 - i, (at -= 15_000 + noise(`t${i}`) * 220_000)));
  } else if (q.after) {
    feed.unshift(makeEvent(feed[0].id + 1, Date.now()));
  }
  const rows = feed.filter((e) => (!q.area || e.area === q.area) && (!q.userId || e.userId === q.userId) && (!q.before || e.id < q.before) && (!q.after || e.id > q.after));
  return { events: rows.slice(0, 50), nextBefore: rows.length > 50 ? rows[49].id : null };
}
