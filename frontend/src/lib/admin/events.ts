/** Plain-English names for everything the API tracks (backend: src/lib/activity.ts). */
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

/** The extra facts worth showing next to an event. */
export function eventNote(kind: string, detail: Record<string, unknown>): string | null {
  if (kind === "safety.reported") return [REPORT_REASONS[String(detail.reason)] ?? null, detail.urgent ? "urgent" : null].filter(Boolean).join(" · ") || null;
  if (kind === "account.login" && detail.method === "email_link") return "email link";
  if (kind === "account.logout" && detail.everywhere) return "every device";
  if (kind === "profile.photo_added" && detail.private) return "private";
  if (kind === "moments.posted" && detail.audience === "matches") return "matches only";
  if (kind === "security.login_failed" && detail.knownAccount === false) return "no such account";
  if (kind.startsWith("account.age_")) return detail.reviewed ? "decided by the team" : (AGE_REASONS[String(detail.reason)] ?? null);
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
