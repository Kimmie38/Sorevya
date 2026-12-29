/** Plain-English names for everything the API tracks (backend: src/lib/activity.ts). */
import { PRODUCTS, type ProductId } from "../platform/payments";
import { FLAG_LABELS } from "./flags";

export type Area = "account" | "profile" | "matching" | "messages" | "moments" | "ai" | "safety" | "security" | "system" | "payments" | "board" | "communities" | "hosts";

export const AREAS: { id: Area; label: string }[] = [
  { id: "account", label: "Accounts" },
  { id: "profile", label: "Profiles" },
  { id: "matching", label: "Matching" },
  { id: "messages", label: "Messages" },
  { id: "moments", label: "Moments" },
  { id: "ai", label: "Sorevya AI" },
  { id: "safety", label: "Safety" },
  { id: "security", label: "Security" },
  { id: "system", label: "App errors" },
  { id: "payments", label: "Payments" },
  { id: "board", label: "The Board" },
  { id: "communities", label: "Communities" },
  { id: "hosts", label: "Chat hosts" },
];

/** [what the member did, as "Maya …"; the same thing as a chart label] */
const EVENTS: Record<string, [sentence: string, label: string]> = {
  "account.joined": ["joined Sorevya", "New members"],
  "account.login": ["signed in", "Sign-ins"],
  "account.logout": ["signed out", "Sign-outs"],
  "account.email_verified": ["confirmed their email", "Emails confirmed"],
  "account.age_started": ["started an age check", "Age checks started"],
  "account.age_review": ["was sent for an age-check review", "Age checks sent for review"],
  "account.age_passed": ["passed the age check", "Age checks passed"],
  "account.age_failed": ["didn't pass the age check", "Age checks failed"],
  "account.password_changed": ["changed their password", "Password changes"],
  "account.data_export": ["downloaded their data", "Data downloads"],
  "account.deleted": ["deleted their account", "Accounts deleted"],
  "profile.updated": ["updated their profile", "Profile edits"],
  "profile.privacy_updated": ["changed their privacy settings", "Privacy changes"],
  "profile.photo_added": ["added a photo", "Photos added"],
  "profile.photo_removed": ["removed a photo", "Photos removed"],
  "matching.like": ["liked someone", "Likes"],
  "matching.pass": ["passed on someone", "Passes"],
  "matching.match": ["got a match", "Matches"],
  "matching.unmatch": ["unmatched someone", "Unmatches"],
  "messages.sent": ["sent a message", "Messages sent"],
  "messages.photo_request": ["asked to see private photos", "Private photo requests"],
  "messages.photo_shared": ["shared their private photos", "Private photos shared"],
  "messages.photo_declined": ["declined a private photo request", "Private photo requests declined"],
  "messages.photo_revoked": ["stopped sharing private photos", "Private photo sharing stopped"],
  "moments.posted": ["shared a moment", "Moments shared"],
  "moments.liked": ["liked a moment", "Moment likes"],
  "moments.commented": ["commented on a moment", "Moment comments"],
  "moments.removed": ["removed a moment", "Moments removed"],
  "ai.openers": ["asked the AI for openers", "AI openers"],
  "ai.reply": ["asked the AI for a reply", "AI replies"],
  "ai.bio": ["asked the AI for a bio", "AI bios"],
  "ai.coach": ["used the AI message coach", "AI coaching"],
  "ai.limit_reached": ["ran out of free AI uses for the day", "Free AI limit reached"],
  "safety.reported": ["sent a report", "Reports"],
  "safety.blocked": ["blocked someone", "Blocks"],
  "safety.unblocked": ["unblocked someone", "Unblocks"],
  "security.login_failed": ["had a failed sign-in", "Failed sign-ins"],
  "security.login_locked": ["was locked out after too many sign-in attempts", "Sign-in lockouts"],
  "security.region_blocked": ["was turned away: country not allowed", "Blocked by country"],
  "security.rate_limited": ["was slowed down for too many requests", "Too many requests"],
  "security.bad_origin": ["was blocked: request from another website", "Blocked cross-site requests"],
  "system.error": ["ran into an app error", "App errors"],
  "account.setup_done": ["finished setting up their account", "Set-ups finished"],
  "account.shared_created": ["created a couple/group profile", "Shared profiles created"],
  "account.shared_invited": ["invited someone to their shared profile", "Shared-profile invites"],
  "account.shared_joined": ["joined a couple/group profile", "Joined shared profiles"],
  "account.shared_left": ["left a couple/group profile", "Left shared profiles"],
  "matching.search": ["searched for members", "Searches"],
  "matching.search_limit": ["hit the free daily search limit", "Search limit reached"],
  "matching.suggestions": ["looked at AI match suggestions", "AI suggestions viewed"],
  "messages.country_blocked": ["tried to message someone in another country", "Cross-country messages stopped"],
  "payments.checkout": ["started a checkout", "Checkouts started"],
  "payments.paid": ["paid", "Payments"],
  "payments.failed": ["had a payment fail", "Failed payments"],
  "payments.blocked": ["was stopped by the fraud checks", "Payments blocked by fraud checks"],
  "payments.refunded": ["was refunded", "Refunds"],
  "payments.disputed": ["disputed a payment", "Chargebacks"],
  "payments.boost": ["sponsored their profile", "Profile sponsorships"],
  "board.posted": ["posted an ad", "Ads posted"],
  "board.replied": ["replied to an ad", "Ad replies"],
  "board.removed": ["removed an ad", "Ads removed"],
  "board.promoted": ["sponsored an ad", "Ad sponsorships"],
  "communities.created": ["started a community", "Communities created"],
  "communities.joined": ["joined a community", "Community joins"],
  "communities.left": ["left a community", "Community leaves"],
  "communities.message": ["posted in a community", "Group messages"],
  "hosts.enabled": ["became a chat host", "New chat hosts"],
  "hosts.chat_started": ["opened a paid chat", "Paid chats opened"],
  "hosts.paid_message": ["sent a paid message", "Paid messages"],
  "hosts.payout_requested": ["asked for a payout", "Payout requests"],
  "safety.ai_blocked": ["had a post blocked by Sorevya AI", "Posts blocked by AI"],
  "safety.ai_flagged": ["had a post flagged by Sorevya AI", "Posts flagged by AI"],
  "safety.auto_suspended": ["was suspended after three blocked posts", "Automatic suspensions"],
  "account.shared_declined": ["declined a shared-profile invite", "Shared-profile invites declined"],
  "account.push_on": ["turned on notifications", "Notifications turned on"],
  "account.push_off": ["turned off notifications", "Notifications turned off"],
  "profile.photo_approved": ["had a photo approved", "Photos approved"],
  "profile.photo_rejected": ["had a photo turned down", "Photos turned down"],
  "payments.abandoned": ["left a checkout without paying", "Checkouts left unpaid"],
  "payments.premium_cancelled": ["cancelled Premium", "Premium cancellations"],
  "payments.premium_ended": ["came to the end of Premium", "Premium ended"],
  "payments.no_credits": ["ran out of chat credits", "Ran out of credits"],
  "payments.spend_cap": ["reached their daily spending limit", "Daily spending limit reached"],
  "payments.cap_changed": ["changed their daily spending limit", "Spending limit changes"],
  "board.edited": ["edited an ad", "Ads edited"],
  "board.approved": ["had an ad approved", "Ads approved"],
  "board.rejected": ["had an ad turned down", "Ads turned down"],
  "board.taken_down": ["had an ad taken down", "Ads taken down by staff"],
  "communities.requested": ["asked to join a private community", "Requests to join"],
  "communities.edited": ["edited their community", "Communities edited"],
  "communities.closed": ["closed their community", "Communities closed"],
  "communities.member_removed": ["was removed from a community", "People removed from communities"],
  "communities.message_removed": ["deleted a group message", "Group messages deleted"],
  "hosts.paused": ["paused chat hosting", "Hosts pausing"],
  "hosts.resumed": ["started hosting again", "Hosts coming back"],
  "hosts.replied": ["answered a paid chat", "Paid chats answered"],
  "hosts.payout_setup": ["started setting up payouts", "Payout set-ups"],
  "hosts.payout_paid": ["was sent a payout", "Payouts sent"],
  "hosts.payout_rejected": ["had a payout turned down", "Payouts turned down"],
};

const readable = (kind: string) => kind.split(".").pop()!.replace(/_/g, " ");
export const eventSentence = (kind: string) => EVENTS[kind]?.[0] ?? readable(kind);
export const eventLabel = (kind: string) => EVENTS[kind]?.[1] ?? readable(kind);

export const REPORT_REASONS: Record<string, string> = {
  fake: "Fake profile or scam",
  under_18: "Under 18",
  harassment: "Harassment or hate",
  explicit_public: "Nudity or sexual content",
  violence: "Threats or violent language",
  sexual_services: "Selling sex or escorting",
  money: "Asking for money off Sorevya",
  image_abuse: "Shared my image without consent",
  spam: "Spam or selling",
  other: "Something else",
  ai_violence: "AI: violent language",
  ai_self_harm_encouragement: "AI: told someone to self-harm",
  ai_hate: "AI: hate speech",
  ai_sexual_services: "AI: selling sex / escorting",
  ai_explicit: "AI: explicit content",
  ai_off_platform_payment: "AI: money off the app",
  ai_off_platform_contact: "AI: moving chat off the app",
  ai_scam: "AI: possible scam",
  ai_minor: "AI: may be under 18",
};

/** Why an age check failed or needed a person. */
export const AGE_REASONS: Record<string, string> = {
  under_18: "ID shows under 18",
  document_unreadable: "ID couldn't be read",
  document_expired: "ID out of date",
  document_checks_failed: "ID details don't add up",
  dob_mismatch: "date of birth differs from sign-up",
  face_mismatch: "face didn't clearly match the ID",
  face_no_face_on_document: "no face found on the ID",
  engine_unavailable: "face matching was offline",
  review_timeout: "not reviewed within 7 days",
  liveness_no_face: "no face in the live check",
  liveness_multiple_faces: "more than one face in the live check",
  liveness_no_movement: "didn't move in the live check",
  liveness_different_people: "different people in the live check",
  liveness_pose_left: "didn't follow the live check",
  liveness_pose_right: "didn't follow the live check",
  liveness_pose_center: "didn't follow the live check",
};

export const REPORT_OUTCOMES: Record<string, string> = {
  dismiss: "Dismissed",
  warn: "Warned",
  remove_content: "Content removed",
  suspend: "Suspended",
  ban: "Banned",
};

/** Where Sorevya AI checked the text. */
export const AI_PLACES: Record<string, string> = {
  message: "Private messages",
  paid_chat: "Paid chats",
  group: "Community chats",
  comment: "Moment comments",
  caption: "Moment captions",
  profile: "Profiles",
  listing: "Ads",
  community: "Community pages",
};
export const aiReason = (key: string) => {
  const s = (REPORT_REASONS[`ai_${key}`] ?? key.replace(/_/g, " ")).replace(/^AI: /, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** What a report is about. */
export const REPORT_KINDS: Record<string, string> = { listing: "Ad", community_message: "Group message" };
export const reportKind = (k: string) => REPORT_KINDS[k] ?? k.charAt(0).toUpperCase() + k.slice(1);

export const AD_TYPES: Record<string, string> = {
  "services.offering": "Services, offering",
  "services.seeking": "Services, looking for",
  "casual.offering": "Casual, offering",
  "casual.seeking": "Casual, looking for",
};

/** The extra facts worth showing next to an event. */
export function eventNote(kind: string, detail: Record<string, unknown>): string | null {
  if (kind === "safety.reported") return [REPORT_REASONS[String(detail.reason)] ?? null, detail.urgent ? "urgent" : null].filter(Boolean).join(" · ") || null;
  if (kind === "account.login" && detail.method === "email_link") return "email link";
  if (kind === "account.logout" && detail.everywhere) return "every device";
  if (kind === "profile.photo_added" && detail.private) return "private";
  if (kind === "moments.posted" && detail.audience === "matches") return "matches only";
  if (kind === "security.login_failed" && detail.knownAccount === false) return "no such account";
  if (kind.startsWith("account.age_")) return detail.reviewed ? "decided by the team" : (AGE_REASONS[String(detail.reason)] ?? null);
  if (kind === "safety.ai_blocked" || kind === "safety.ai_flagged") return [AI_PLACES[String(detail.where)], detail.reason && aiReason(String(detail.reason)).toLowerCase()].filter(Boolean).join(" · ") || null;
  if (kind === "board.posted") return AD_TYPES[`${detail.area}.${detail.mode}`] ?? null;
  if (kind === "communities.created" && detail.privacy === "private") return "private";
  if (kind === "communities.joined" && detail.approved) return "request accepted";
  if (kind === "communities.member_removed" && detail.banned) return "banned";
  if (kind === "account.shared_left" && detail.removed) return "removed by the profile's creator";
  if (kind.startsWith("account.shared_") && typeof detail.kind === "string") return detail.kind;
  if (kind === "hosts.replied" && Number(detail.messages) > 1) return `${detail.messages} messages`;
  if (kind === "payments.cap_changed") return detail.up ? "raised" : "lowered";
  if (kind === "payments.blocked") return FLAG_LABELS[String(detail.reason)]?.toLowerCase() ?? null;
  if (typeof detail.product === "string") return [PRODUCTS[detail.product as ProductId]?.name ?? detail.product, detail.renewal ? "monthly renewal" : null].filter(Boolean).join(" · ");
  if (typeof detail.route === "string") return detail.route;
  return null;
}

let regions: Intl.DisplayNames | null = null;
export function countryName(code: string | null) {
  if (!code || code === "??") return "Unknown";
  try {
    regions ??= new Intl.DisplayNames("en-GB", { type: "region" });
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

/** What staff did, for the staff log (admin_audit.action). The member it was about is shown next to it. */
const STAFF_ACTIONS: Record<string, string> = {
  "staff.sign_in": "signed in",
  "user.active": "restored an account",
  "user.suspended": "suspended an account",
  "user.banned": "banned an account",
  "user.role": "changed a role",
  "user.view_activity": "looked at a member's activity",
  "report.dismiss": "dismissed a report",
  "report.warn": "warned a member",
  "report.remove_content": "removed reported content",
  "report.suspend": "suspended a member after a report",
  "report.ban": "banned a member after a report",
  "age_check.view": "looked at an age-check image",
  "age_check.approve": "approved an age check",
  "age_check.reject": "turned down an age check",
  "media.approve": "approved a photo",
  "media.reject": "turned down a photo",
  "listing.approve": "approved an ad",
  "listing.reject": "turned down an ad",
  "listing.remove": "took down an ad",
  "payment.refund": "refunded a payment",
  "payout.approve": "approved a host payout",
  "payout.reject": "turned down a host payout",
  "fraud.clear": "cleared a fraud flag",
  "fraud.pause_host": "paused a chat host after a fraud flag",
  "fraud.suspend": "suspended a member after a fraud flag",
  "host.suspend": "suspended a chat host",
  "host.restore": "restored a chat host",
  "community.remove": "removed a community",
  "community.restore": "restored a community",
  "geo.update": "changed the country rules",
};
export const staffAction = (a: string) => STAFF_ACTIONS[a] ?? a.replace(/[._]/g, " ");
