import type { FastifyRequest } from "fastify";

/**
 * Everything the admin console tracks. The part before the dot is the area it's grouped under.
 * To track something new: add it here, call track(req, "area.name") in the route,
 * and give it a label in frontend/src/lib/admin/events.ts.
 */
export const KINDS = [
  "account.joined",
  "account.login",
  "account.logout",
  "account.email_verified",
  "account.age_started",
  "account.age_review",
  "account.age_passed",
  "account.age_failed",
  "account.password_changed",
  "account.data_export",
  "account.deleted",
  "profile.updated",
  "profile.privacy_updated",
  "profile.photo_added",
  "profile.photo_removed",
  "matching.like",
  "matching.pass",
  "matching.match",
  "matching.unmatch",
  "messages.sent",
  "messages.photo_request",
  "messages.photo_shared",
  "messages.photo_declined",
  "messages.photo_revoked",
  "moments.posted",
  "moments.liked",
  "moments.commented",
  "moments.removed",
  "ai.openers",
  "ai.reply",
  "ai.bio",
  "ai.coach",
  "ai.limit_reached",
  "safety.reported",
  "safety.blocked",
  "safety.unblocked",
  "security.login_failed",
  "security.login_locked",
  "security.region_blocked",
  "security.rate_limited",
  "security.bad_origin",
  "system.error",
  "account.setup_done",
  "account.shared_created",
  "account.shared_invited",
  "account.shared_joined",
  "account.shared_left",
  "matching.search",
  "matching.search_limit",
  "matching.suggestions",
  "messages.country_blocked",
  "payments.checkout",
  "payments.paid",
  "payments.failed",
  "payments.blocked",
  "payments.refunded",
  "payments.disputed",
  "payments.boost",
  "board.posted",
  "board.replied",
  "board.removed",
  "board.promoted",
  "communities.created",
  "communities.joined",
  "communities.left",
  "communities.message",
  "hosts.enabled",
  "hosts.chat_started",
  "hosts.paid_message",
  "hosts.payout_requested",
  "safety.ai_blocked",
  "safety.ai_flagged",
  "safety.auto_suspended",
  "account.shared_declined",
  "account.push_on",
  "account.push_off",
  "profile.photo_approved",
  "profile.photo_rejected",
  "payments.abandoned",
  "payments.premium_cancelled",
  "payments.premium_ended",
  "payments.no_credits",
  "payments.spend_cap",
  "payments.cap_changed",
  "board.edited",
  "board.approved",
  "board.rejected",
  "board.taken_down",
  "communities.requested",
  "communities.edited",
  "communities.closed",
  "communities.member_removed",
  "communities.message_removed",
  "hosts.paused",
  "hosts.resumed",
  "hosts.replied",
  "hosts.payout_setup",
  "hosts.payout_paid",
  "hosts.payout_rejected",
] as const;
export type Kind = (typeof KINDS)[number];

/** Recorded against a member, but done by staff, Stripe or a community's owner, so they don't say when members are active. */
export const NOT_BY_MEMBER: Kind[] = [
  "profile.photo_approved",
  "profile.photo_rejected",
  "payments.refunded",
  "payments.disputed",
  "payments.abandoned",
  "payments.premium_ended",
  "board.approved",
  "board.rejected",
  "board.taken_down",
  "communities.member_removed",
  "hosts.payout_paid",
  "hosts.payout_rejected",
  "safety.auto_suspended",
];

export const AREAS = ["account", "profile", "matching", "messages", "moments", "ai", "safety", "security", "system", "payments", "board", "communities", "hosts"] as const;
export type Area = (typeof AREAS)[number];
export const areaOf = (kind: Kind) => kind.split(".")[0] as Area;

export type Tracked = { kind: Kind; userId: string | null | undefined; detail: Record<string, string | number | boolean> };

declare module "fastify" {
  interface FastifyRequest {
    activity: Tracked[] | null;
  }
}

/**
 * Note something that happened. It's saved once the response has been sent (see plugins/activity.ts), so it never
 * slows a request down or makes one fail.
 * Keep `detail` free of personal data: no names, message text, IP addresses or other people's ids.
 * `userId` is only needed when it isn't the signed-in member (e.g. during login).
 */
export function track(req: FastifyRequest, kind: Kind, detail: Tracked["detail"] = {}, userId?: string | null) {
  (req.activity ??= []).push({ kind, detail, userId });
}

/**
 * True the first time a key is seen in a time window. One blocked visitor reloading a page (or an attacker hammering
 * a route) then counts as one event instead of filling the table.
 */
export function createThrottle(windowMs: number, maxKeys = 10_000) {
  const seen = new Map<string, number>();
  return (key: string, now = Date.now()) => {
    const last = seen.get(key);
    if (last !== undefined && now - last < windowMs) return false;
    if (seen.size >= maxKeys) {
      for (const [k, t] of seen) if (now - t >= windowMs) seen.delete(k);
      if (seen.size >= maxKeys) return false; // flooded: drop rather than grow without limit
    }
    seen.set(key, now);
    return true;
  };
}
