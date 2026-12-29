import type { FastifyRequest } from "fastify";
import { config } from "../config.js";
import { exec, one, type Db, pool } from "../db.js";
import { track } from "./activity.js";
import { notify } from "./notify.js";

/**
 * Sorevya AI moderator for text: messages, group chats, comments, captions, bios, ads and community pages.
 *
 * It always runs a fast rule check (works offline). When AI_PROVIDER=anthropic it also asks the model about
 * anything the rules found borderline, and about every ad, because ads are where paid sexual services and scams
 * try to get in. Its verdicts:
 *   allow – fine
 *   flag  – posted, but a moderator gets a report to look at
 *   block – not posted; the member sees why; a moderator gets a report and the member gets a strike
 * Three strikes in 30 days suspends the account until a moderator looks at it.
 */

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

const PROMPT = `You moderate a global adult (18+) social and dating app. Classify the TEXT below.
Categories: violence (threats, violent language aimed at someone), self_harm_encouragement, hate, sexual_services (selling/buying sex, escorting, paid companionship, sugar arrangements),
explicit (sexually explicit content), off_platform_payment (asking for money or to pay outside the app), off_platform_contact (moving the chat to another app),
scam, minor (writer says they are under 18).
Friendly flirting, dating, swearing that isn't aimed at someone, and talking about films or games are fine.
Reply ONLY with JSON: {"categories":[...],"severity":"none"|"low"|"high"}`;

async function aiCheck(text: string, ctx: Context): Promise<{ categories: Category[]; severity: "none" | "low" | "high" } | null> {
  if (config.AI_PROVIDER !== "anthropic" || !config.ANTHROPIC_API_KEY) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": config.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: config.ANTHROPIC_MODEL,
        max_tokens: 120,
        system: PROMPT,
        messages: [{ role: "user", content: `PLACE: ${ctx}\nTEXT: """${text.slice(0, 2000)}"""` }],
      }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const raw = data.content?.find((c) => c.type === "text")?.text ?? "";
    const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { categories?: unknown; severity?: unknown };
    const known = Object.keys(REASONS) as Category[];
    const categories = Array.isArray(j.categories) ? j.categories.filter((c): c is Category => known.includes(c as Category)) : [];
    const severity = j.severity === "high" || j.severity === "low" ? j.severity : "none";
    return { categories, severity };
  } catch {
    return null; // the rules' verdict stands if the model can't be reached
  }
}

/** Check text before it's saved. */
export async function moderateText(text: string, ctx: Context): Promise<Verdict> {
  if (!text.trim()) return { action: "allow", categories: [], reason: null };
  const rules = ruleCheck(text, ctx);
  if (rules.action === "block") return rules;
  if (rules.action === "allow" && ctx !== "listing" && ctx !== "community") return rules;
  const ai = await aiCheck(text, ctx);
  if (!ai) return rules;
  const categories = [...new Set([...rules.categories, ...ai.categories])];
  const always = BLOCK_IN[ctx] ?? [];
  const hard = ai.categories.find((c) => ai.severity === "high" || always.includes(c));
  if (hard) return { action: "block", categories, reason: REASONS[hard] };
  if (ai.categories.length || rules.action === "flag") return { action: "flag", categories, reason: null };
  return { action: "allow", categories: [], reason: null };
}

const URGENT_CATS: Category[] = ["minor", "violence", "self_harm_encouragement"];

/** File what the AI found into the normal reports queue (reporter = Sorevya AI). */
export async function fileAiReport(
  v: Verdict,
  target: { userId: string; kind: string; id: string | null; excerpt: string },
  db: Db = pool,
) {
  if (v.action === "allow") return;
  await exec(
    `INSERT INTO reports (reporter_id, target_user_id, target_kind, target_id, reason, details, urgent, source)
     VALUES (NULL, $1, $2, $3, $4, $5, $6, 'ai')`,
    [
      target.userId,
      target.kind,
      target.id,
      `ai_${v.categories[0] ?? "other"}`,
      `${v.action === "block" ? "Blocked" : "Flagged"} by Sorevya AI (${v.categories.join(", ")}): "${target.excerpt.slice(0, 900)}"`,
      v.categories.some((c) => URGENT_CATS.includes(c)),
    ],
    db,
  );
}

/** A blocked post counts as a strike. Three in 30 days suspends the account until a moderator reviews it. */
export async function addStrike(userId: string, v: Verdict, db: Db = pool) {
  await exec(`UPDATE users SET strikes = strikes + 1 WHERE id = $1`, [userId], db);
  const recent = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM reports WHERE target_user_id = $1 AND source = 'ai' AND details LIKE 'Blocked%' AND created_at > now() - interval '30 days'`,
    [userId],
    db,
  );
  if ((recent?.n ?? 0) >= 3) {
    await exec(`UPDATE users SET status = 'suspended' WHERE id = $1 AND role = 'member'`, [userId], db);
    await exec(`DELETE FROM sessions WHERE user_id = $1`, [userId], db);
    return { suspended: true };
  }
  await notify(userId, "moderation", `${v.reason ?? "Something you wrote broke our rules."} Please keep Sorevya safe and kind.`, null, null, db);
  return { suspended: false };
}

/** Something was blocked: report it, add a strike, and record it for the admin charts (never the text itself). */
export async function recordBlock(req: FastifyRequest, v: Verdict, ctx: Context, who: { userId: string; kind: string; id?: string | null; excerpt: string }) {
  await fileAiReport(v, { ...who, id: who.id ?? null });
  const { suspended } = await addStrike(who.userId, v);
  track(req, "safety.ai_blocked", { where: ctx, reason: v.categories[0] ?? "other" });
  if (suspended) track(req, "safety.auto_suspended");
}
export const trackFlag = (req: FastifyRequest, v: Verdict, ctx: Context) => track(req, "safety.ai_flagged", { where: ctx, reason: v.categories[0] ?? "other" });

/** The usual handling: check, and if it's blocked or flagged, report it (and strike on block). Throws on block. */
export async function guard(
  req: FastifyRequest,
  text: string,
  ctx: Context,
  who: { userId: string; kind: string; id?: string | null },
  onBlock: (v: Verdict) => never,
): Promise<Verdict> {
  const v = await moderateText(text, ctx);
  if (v.action === "allow") return v;
  if (v.action === "block") {
    await recordBlock(req, v, ctx, { ...who, excerpt: text });
    onBlock(v);
  }
  await fileAiReport(v, { userId: who.userId, kind: who.kind, id: who.id ?? null, excerpt: text });
  trackFlag(req, v, ctx);
  return v;
}

/** Two-step version for things that need their id in the report: check (throws on block), save, then report a flag. */
export async function checkOrBlock(req: FastifyRequest, text: string, ctx: Context, userId: string, kind: string, onBlock: (v: Verdict) => never) {
  const v = await moderateText(text, ctx);
  if (v.action === "block") {
    await recordBlock(req, v, ctx, { userId, kind, excerpt: text });
    onBlock(v);
  }
  return v;
}
export async function reportIfFlagged(req: FastifyRequest, v: Verdict, ctx: Context, userId: string, kind: string, id: string, text: string) {
  if (v.action !== "flag") return;
  await fileAiReport(v, { userId, kind, id, excerpt: text });
  trackFlag(req, v, ctx);
}
