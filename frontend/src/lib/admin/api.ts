/**
 * Admin / moderator API (backend: /api/admin/*). Demo mode returns sample data so the console can be shown.
 */
import { api, API_BASE, DEMO } from "../api/client";

export type Stats = {
  members: number;
  verified: number;
  newThisWeek: number;
  activeToday: number;
  openReports: number;
  urgentReports: number;
  matchesThisWeek: number;
  momentsToday: number;
  photosToReview: number;
  ageChecksToReview: number;
  adsToReview?: number;
  aiFlags?: number;
  fraudFlags?: number;
  payoutsToReview?: number;
  revenue30d?: number;
  communities?: number;
  liveAds?: number;
};
export type Report = {
  id: string;
  kind: "profile" | "message" | "photo" | "moment" | "comment" | "listing" | "community" | "community_message";
  /** "ai" = flagged by Sorevya AI */
  source?: "member" | "ai" | "system";
  reason: string;
  details: string;
  urgent: boolean;
  status: "open" | "actioned" | "dismissed";
  action: string | null;
  note: string | null;
  createdAt: string;
  reporterName: string | null;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  userStatus: string | null;
  reportsAgainstUser: number;
  excerpt: string | null;
  mediaId: string | null;
};
export type AgeCheck = {
  id: string;
  userId: string;
  name: string;
  email: string;
  claimedDob: string;
  documentKind: string | null;
  country: string | null;
  faceScore: number | null;
  reasons: string[];
  createdAt: string;
  expiresAt: string;
  attempts: number;
};
export type AdminUser = {
  id: string;
  email: string;
  name: string;
  age: number;
  role: "member" | "moderator" | "admin";
  status: "active" | "suspended" | "banned";
  plan: string;
  country: string | null;
  emailVerified: boolean;
  ageVerified: boolean;
  createdAt: string;
  lastActive: string;
  reports: number;
};
export type Geo = { mode: "off" | "allowlist" | "blocklist"; countries: string[]; blockUnknown: boolean };
export type AuditEntry = { id: number; action: string; targetId: string | null; detail: Record<string, unknown>; createdAt: string; adminName: string | null };

// ---------------------------------------------------------------- demo data
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const demo = {
  stats: { members: 1284, verified: 1127, newThisWeek: 96, activeToday: 412, openReports: 3, urgentReports: 1, matchesThisWeek: 538, momentsToday: 74, photosToReview: 0, ageChecksToReview: 2 } as Stats,
  signups: [
    { country: "NG", n: 468 },
    { country: "GB", n: 412 },
    { country: "IE", n: 9 },
    { country: "NG", n: 4 },
  ],
  reports: [
    { id: "r1", kind: "message", reason: "image_abuse", details: "Says they'll share my photos if I don't reply.", urgent: true, status: "open", action: null, note: null, createdAt: ago(1), reporterName: "Maya", userId: "u9", userName: "Dev", userEmail: "dev@example.com", userStatus: "active", reportsAgainstUser: 2, excerpt: "You'd better reply or everyone sees those pics", mediaId: null },
    { id: "r2", kind: "profile", reason: "fake", details: "Same photos as another account.", urgent: false, status: "open", action: null, note: null, createdAt: ago(5), reporterName: "Jordan", userId: "u7", userName: "Alex", userEmail: "alex@example.com", userStatus: "active", reportsAgainstUser: 1, excerpt: null, mediaId: null },
    { id: "r4", kind: "message", source: "ai", reason: "ai_violence", details: 'Blocked by Sorevya AI (violence): "I know where you live, you\'ll regret this"', urgent: true, status: "open", action: null, note: null, createdAt: ago(0.5), reporterName: null, userId: "u9", userName: "Dev", userEmail: "dev@example.com", userStatus: "active", reportsAgainstUser: 3, excerpt: null, mediaId: null },
    { id: "r5", kind: "listing", source: "ai", reason: "ai_off_platform_contact", details: 'Flagged by Sorevya AI (off_platform_contact): "Gig buddy wanted… whatsapp me"', urgent: false, status: "open", action: null, note: null, createdAt: ago(3), reporterName: null, userId: "u7", userName: "Alex", userEmail: "alex@example.com", userStatus: "active", reportsAgainstUser: 1, excerpt: "Gig buddy wanted: Looking for someone to go to gigs with, whatsapp me", mediaId: null },
    { id: "r3", kind: "comment", reason: "harassment", details: "", urgent: false, status: "open", action: null, note: null, createdAt: ago(20), reporterName: "Priya", userId: "u5", userName: "Sam", userEmail: "sam@example.com", userStatus: "active", reportsAgainstUser: 1, excerpt: "nobody asked you", mediaId: null },
  ] as Report[],
  ageChecks: [
    { id: "a1", userId: "u3", name: "Chris", email: "chris@example.com", claimedDob: "1995-04-02", documentKind: "driving_licence", country: "GBR", faceScore: 0.31, reasons: ["face_mismatch"], createdAt: ago(2), expiresAt: ago(-166), attempts: 1 },
    { id: "a2", userId: "u4", name: "Tasha", email: "tasha@example.com", claimedDob: "1999-11-19", documentKind: "passport", country: "GBR", faceScore: 0.62, reasons: ["dob_mismatch"], createdAt: ago(7), expiresAt: ago(-161), attempts: 2 },
  ] as AgeCheck[],
  users: [
    { id: "u1", email: "maya@example.com", name: "Maya", age: 29, role: "member", status: "active", plan: "premium", country: "GB", emailVerified: true, ageVerified: true, createdAt: ago(900), lastActive: ago(0.2), reports: 0 },
    { id: "u9", email: "dev@example.com", name: "Dev", age: 33, role: "member", status: "active", plan: "free", country: "NG", emailVerified: true, ageVerified: true, createdAt: ago(300), lastActive: ago(1), reports: 2 },
    { id: "u7", email: "alex@example.com", name: "Alex", age: 27, role: "member", status: "active", plan: "free", country: "GB", emailVerified: true, ageVerified: false, createdAt: ago(40), lastActive: ago(4), reports: 1 },
    { id: "u2", email: "sophie@example.com", name: "Sophie", age: 31, role: "moderator", status: "active", plan: "free", country: "GB", emailVerified: true, ageVerified: true, createdAt: ago(2000), lastActive: ago(0.5), reports: 0 },
  ] as AdminUser[],
  geo: { mode: "off", countries: [], blockUnknown: false } as Geo,
  audit: [
    { id: 3, action: "report.dismiss", targetId: "u5", detail: { note: "Banter between friends" }, createdAt: ago(26), adminName: "Sophie" },
    { id: 2, action: "geo.update", targetId: null, detail: { mode: "allowlist", countries: ["GB"] }, createdAt: ago(72), adminName: "Sorevya Admin" },
  ] as AuditEntry[],
};
const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- calls
export async function getStats() {
  if (DEMO) return wait().then(() => ({ stats: demo.stats, signupsByCountry: demo.signups }));
  return api<{ stats: Stats; signupsByCountry: { country: string; n: number }[] }>("/api/admin/stats");
}

export async function getReports(status: Report["status"] = "open") {
  if (DEMO) return wait().then(() => demo.reports.filter((r) => r.status === status));
  return (await api<{ reports: Report[] }>("/api/admin/reports", { query: { status } })).reports;
}

export async function resolveReport(id: string, action: "dismiss" | "warn" | "remove_content" | "suspend" | "ban", note: string) {
  if (DEMO) {
    await wait();
    const r = demo.reports.find((x) => x.id === id);
    if (r) Object.assign(r, { status: action === "dismiss" ? "dismissed" : "actioned", action, note });
    return;
  }
  await api(`/api/admin/reports/${id}/resolve`, { body: { action, note } });
}

export async function getAgeChecks() {
  if (DEMO) return wait().then(() => demo.ageChecks);
  return (await api<{ checks: AgeCheck[] }>("/api/admin/age-checks")).checks;
}

/** n = 0 → the ID photo, 1.. → live frames. Null in demo mode. */
export const ageCheckImage = (id: string, n: number) => (DEMO ? null : `${API_BASE}/api/admin/age-checks/${id}/image/${n}`);

export async function decideAgeCheck(id: string, decision: "approve" | "reject", note: string) {
  if (DEMO) {
    await wait();
    demo.ageChecks = demo.ageChecks.filter((c) => c.id !== id);
    return;
  }
  await api(`/api/admin/age-checks/${id}`, { body: { decision, note } });
}

export async function getUsers(q = "", status?: AdminUser["status"]) {
  if (DEMO) {
    await wait();
    const s = q.toLowerCase();
    return demo.users.filter((u) => (!s || `${u.name} ${u.email}`.toLowerCase().includes(s)) && (!status || u.status === status));
  }
  return (await api<{ users: AdminUser[] }>("/api/admin/users", { query: { q, status } })).users;
}

export async function setUserStatus(id: string, status: AdminUser["status"], note = "") {
  if (DEMO) {
    await wait();
    const u = demo.users.find((x) => x.id === id);
    if (u) u.status = status;
    return;
  }
  await api(`/api/admin/users/${id}/status`, { body: { status, note } });
}

export async function setUserRole(id: string, role: AdminUser["role"]) {
  if (DEMO) {
    await wait();
    const u = demo.users.find((x) => x.id === id);
    if (u) u.role = role;
    return;
  }
  await api(`/api/admin/users/${id}/role`, { body: { role } });
}

export async function getGeo() {
  if (DEMO) return wait().then(() => ({ ...demo.geo, countries: [...demo.geo.countries] }));
  return (await api<{ geo: Geo }>("/api/admin/geo")).geo;
}

export async function saveGeo(geo: Geo) {
  if (DEMO) {
    await wait();
    demo.geo = { ...geo, countries: [...geo.countries] };
    return demo.geo;
  }
  return (await api<{ geo: Geo }>("/api/admin/geo", { method: "PUT", body: geo })).geo;
}

export async function getAudit() {
  if (DEMO) return wait().then(() => demo.audit);
  return (await api<{ entries: AuditEntry[] }>("/api/admin/audit")).entries;
}
