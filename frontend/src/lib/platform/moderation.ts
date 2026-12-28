/**
 * Demo copy of Sorevya AI's rule check (the real one runs on the server, see backend/src/lib/moderation.ts),
 * so the demo blocks and flags the same things.
 */
import { HttpError } from "../api/client";

export type Context = "message" | "paid_chat" | "group" | "comment" | "caption" | "profile" | "listing" | "community";
export type Category =
  | "violence"
  | "self_harm_encouragement"
  | "hate"
  | "sexual_services"
  | "explicit"
  | "off_platform_payment"
  | "off_platform_contact"
  | "scam"
  | "minor";
export type Verdict = { action: "allow" | "flag" | "block"; categories: Category[]; reason: string | null };

type Rule = { cat: Category; re: RegExp; weight: 1 | 2 }; // 2 = clear on its own, 1 = borderline

const w = (s: string) => new RegExp(s, "i");
const RULES: Rule[] = [
  // Threats and violent language
  { cat: "violence", weight: 2, re: w(String.raw`\b(i('| a)?m going to|i('| wi)ll|gonna|i want to|imma)\s+(kill|murder|stab|shoot|hurt|beat|batter|strangle|choke|rape|bury|end)\s+(you|u|ya|ur|your|her|him|them)\b`) },
  { cat: "violence", weight: 2, re: w(String.raw`\b(kill|stab|shoot|murder|rape)\s+(you|u|ya)\b`) },
  { cat: "violence", weight: 2, re: w(String.raw`\bi know where (you|u) (live|work|sleep)\b`) },
  { cat: "violence", weight: 2, re: w(String.raw`\b(you('| a)?re|ur|you)\s+(dead|gonna die|going to die)\b`) },
  { cat: "violence", weight: 1, re: w(String.raw`\b(punch|slap|smack|knock)\s+(you|u|your)\b`) },
  { cat: "violence", weight: 1, re: w(String.raw`\b(knife|gun|machete|acid)\b.*\b(you|u|your face)\b`) },
  { cat: "self_harm_encouragement", weight: 2, re: w(String.raw`\b(kys|kill (yo)?urself|go die|end yourself|hang yourself)\b`) },
  // Paid sex / escorting (never allowed anywhere, including ads)
  { cat: "sexual_services", weight: 2, re: w(String.raw`\b(escort(ing)?|full service|happy ending|incalls?|outcalls?|gfe|pse|sugar ?daddy allowance|pay ?(for|4) ?(sex|fun|time together)|£\s?\d+\s?(per|an|a|\/)\s?(hour|hr|night))\b`) },
  { cat: "sexual_services", weight: 1, re: w(String.raw`\b(donations?|tribute|generous (man|gent|guy))\b`) },
  // Explicit sexual content (no nudity or explicit content anywhere on Sorevya)
  { cat: "explicit", weight: 2, re: w(String.raw`\b(nudes?|send (me )?(pics|pictures) of your (body|tits|dick|cock|pussy)|dick ?pic|cock|pussy|blowjob|anal|cum(ming)?)\b`) },
  { cat: "explicit", weight: 1, re: w(String.raw`\b(sexy pics|naked|horny|sext(ing)?)\b`) },
  // Taking money or chats off the app
  { cat: "off_platform_payment", weight: 2, re: w(String.raw`\b(cash ?app|venmo|paypal(\.me)?|zelle|western union|moneygram|revolut me|monzo\.me|gift ?cards?|steam cards?|itunes cards?|send (me )?(money|cash|crypto|btc|usdt|£\s?\d+))\b`) },
  { cat: "off_platform_payment", weight: 1, re: w(String.raw`\b(bank (transfer|details)|sort code|account number|bitcoin|crypto|usdt)\b`) },
  { cat: "off_platform_contact", weight: 1, re: w(String.raw`\b(whats ?app me|telegram me|text me on|snap(chat)? me|add me on (snap|insta|telegram|whatsapp)|my number is)\b`) },
  { cat: "scam", weight: 2, re: w(String.raw`\b(investment opportunity|double your money|guaranteed returns|forex (signals|trading)|crypto (mining|trading) platform|i need money for (a|my) (flight|visa|hospital))\b`) },
  { cat: "hate", weight: 2, re: w(String.raw`\b(n[i1]gg(er|a)s?|f[a@]gg?[o0]ts?|tr[a@]nn(y|ies)|k[i1]kes?|p[a@]k[i1]s?|sp[i1]cs?|ch[i1]nks?)\b`) },
  { cat: "minor", weight: 2, re: w(String.raw`\b(i('| a)?m|im|i am)\s+(1[0-7])\s*(years? old|yrs? old|yo|y\/o)\b`) },
  { cat: "minor", weight: 1, re: w(String.raw`\b(i('| a)?m|im|i am) (under ?18|underage|still in (high |secondary )?school|in year (7|8|9|10|11))\b`) },
];

/** Categories that are always blocked in a given place (otherwise a clear hit blocks and a borderline one flags). */
const BLOCK_IN: Partial<Record<Context, Category[]>> = {
  listing: ["sexual_services", "explicit", "off_platform_payment", "scam"],
  community: ["sexual_services", "explicit", "scam"],
  paid_chat: ["explicit", "off_platform_payment", "off_platform_contact", "sexual_services"],
  profile: ["sexual_services", "explicit", "off_platform_payment"],
};

const REASONS: Record<Category, string> = {
  violence: "Threats or violent language aren't allowed on Sorevya.",
  self_harm_encouragement: "Telling someone to hurt themselves isn't allowed on Sorevya.",
  hate: "Hateful language isn't allowed on Sorevya.",
  sexual_services: "Selling or buying sex, escorting or paid 'companionship' isn't allowed on Sorevya.",
  explicit: "Sexually explicit content isn't allowed anywhere on Sorevya, including private messages.",
  off_platform_payment: "For your safety, payments and money requests have to stay inside Sorevya.",
  off_platform_contact: "For your safety, keep chats on Sorevya until you know someone.",
  scam: "This looks like a money scam, so it can't be posted.",
  minor: "Sorevya is for adults only.",
};

export function ruleCheck(text: string, ctx: Context): Verdict & { score: number } {
  const t = text.normalize("NFKC").replace(/[\u200b-\u200d]/g, "");
  const hits = RULES.filter((r) => r.re.test(t));
  const strong = [...new Set(hits.filter((h) => h.weight === 2).map((h) => h.cat))];
  const weak = [...new Set(hits.filter((h) => h.weight === 1).map((h) => h.cat))];
  const always = BLOCK_IN[ctx] ?? [];
  const blockCats = [...new Set([...strong, ...weak.filter((c) => always.includes(c) && c !== "sexual_services")])];
  const categories = [...new Set([...strong, ...weak])];
  const score = strong.length * 2 + weak.length;
  if (blockCats.length) return { action: "block", categories, reason: REASONS[blockCats[0]], score };
  if (weak.length) return { action: "flag", categories, reason: null, score };
  return { action: "allow", categories: [], reason: null, score: 0 };
}


/** Throws the same error as the API when a post is blocked. */
export function demoModerate(text: string, ctx: Context) {
  const v = ruleCheck(text, ctx);
  if (v.action === "block") throw new HttpError(v.reason ?? "This can't be posted on Sorevya.", 422, "content_blocked", { categories: v.categories });
  return v;
}
