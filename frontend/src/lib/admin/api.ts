/**
 * Admin / moderator API (backend: /api/admin/*). Everything here comes from the live database.
 */
import { api, API_BASE } from "../api/client";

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
  /** Null for moderators */
  revenue30d?: number | null;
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
export type PhotoCheck = { id: string; kind: "profile" | "private" | "moment" | "listing" | "group"; ownerId: string; ownerName: string; ownerEmail: string; createdAt: string };
export type AdminUser = {
  id: string;
  email: string;
  name: string;
  age: number;
  role: "member" | "moderator" | "admin";
  status: "active" | "suspended" | "banned";
  plan: string;
  accountType?: "single" | "couple" | "group";
  isHost?: boolean;
  country: string | null;
  emailVerified: boolean;
  ageVerified: boolean;
  createdAt: string;
  lastActive: string;
  reports: number;
};
export type Geo = { mode: "off" | "allowlist" | "blocklist"; countries: string[]; blockUnknown: boolean };
export type AuditEntry = { id: number; action: string; targetId: string | null; detail: Record<string, unknown>; createdAt: string; adminName: string | null; targetName: string | null };

// ---------------------------------------------------------------- calls
export async function getStats() {
  return api<{ stats: Stats }>("/api/admin/stats");
}

export async function getReports(status: Report["status"] = "open") {
  return (await api<{ reports: Report[] }>("/api/admin/reports", { query: { status } })).reports;
}

export async function resolveReport(id: string, action: "dismiss" | "warn" | "remove_content" | "suspend" | "ban", note: string) {
  await api(`/api/admin/reports/${id}/resolve`, { body: { action, note } });
}

export async function getAgeChecks() {
  return (await api<{ checks: AgeCheck[] }>("/api/admin/age-checks")).checks;
}

/** n = 0 → the ID photo, 1.. → live frames. */
export const ageCheckImage = (id: string, n: number) => `${API_BASE}/api/admin/age-checks/${id}/image/${n}`;

export async function decideAgeCheck(id: string, decision: "approve" | "reject", note: string) {
  await api(`/api/admin/age-checks/${id}`, { body: { decision, note } });
}

/** Photos held back until a person has looked at them: private photos and photos on ads. */
export async function getPhotoChecks() {
  return (await api<{ media: PhotoCheck[] }>("/api/admin/media/review")).media;
}
export async function decidePhoto(id: string, decision: "approve" | "reject") {
  await api(`/api/admin/media/${id}`, { body: { decision } });
}

export async function getUsers(q = "", status?: AdminUser["status"]) {
  return (await api<{ users: AdminUser[] }>("/api/admin/users", { query: { q, status } })).users;
}

export async function setUserStatus(id: string, status: AdminUser["status"], note = "") {
  await api(`/api/admin/users/${id}/status`, { body: { status, note } });
}

export async function setUserRole(id: string, role: AdminUser["role"]) {
  await api(`/api/admin/users/${id}/role`, { body: { role } });
}

export async function getGeo() {
  return (await api<{ geo: Geo }>("/api/admin/geo")).geo;
}

export async function saveGeo(geo: Geo) {
  return (await api<{ geo: Geo }>("/api/admin/geo", { method: "PUT", body: geo })).geo;
}

export async function getAudit() {
  return (await api<{ entries: AuditEntry[] }>("/api/admin/audit")).entries;
}
