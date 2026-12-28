import { config } from "../config.js";
import * as T from "./aiTemplates.js";

export type Tone = T.Tone;
export const tones = T.tones;

const SYSTEM = `You are Sorevya AI, a dating-conversation helper on a global adult (18+) social and dating app.
Write in natural British English. Be warm, specific and confident, never crude.
Never write sexually explicit content, never pressure anyone, never ask for photos, phone numbers or addresses,
and never encourage moving off the app quickly. Respect consent: the other person sets the pace.
Reply ONLY with JSON, no prose.`;

/** Strip things that shouldn't go to the model: emails, phone numbers, links, postcodes. */
function scrub(s: string) {
  return s
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[number]")
    .replace(/https?:\/\/\S+/g, "[link]")
    .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, "[postcode]")
    .slice(0, 1200);
}

async function claude<T>(prompt: string): Promise<T | null> {
  if (config.AI_PROVIDER !== "anthropic" || !config.ANTHROPIC_API_KEY) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": config.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: config.ANTHROPIC_MODEL, max_tokens: 600, system: SYSTEM, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = data.content?.find((c) => c.type === "text")?.text ?? "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

const list = (v: unknown, n: number) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 400).slice(0, n) : [];

export async function openers(m: T.AiMember, tone: Tone) {
  const out = await claude<{ openers: string[] }>(
    `Write 3 different opening messages (max 200 characters each) in a ${tone.toLowerCase()} tone to someone whose profile says:
interests: ${m.interests.join(", ") || "not listed"}
prompts: ${m.prompts.map((p) => `${p.q}: ${scrub(p.a)}`).join(" | ") || "none"}
Refer to something specific. Don't use their name. JSON: {"openers": ["...", "...", "..."]}`,
  );
  const got = list(out?.openers, 3);
  return got.length === 3 ? got : T.openers(m, tone);
}

export async function replies(theirMessage: string, tone: Tone) {
  const out = await claude<{ replies: string[] }>(
    `They just sent: "${scrub(theirMessage)}". Suggest 3 replies (max 200 characters each) in a ${tone.toLowerCase()} tone that keep the conversation going.
JSON: {"replies": ["...", "...", "..."]}`,
  );
  const got = list(out?.replies, 3);
  return got.length === 3 ? got : T.replies(theirMessage, tone);
}

export async function bio(keywords: string[], tone: Tone) {
  const out = await claude<{ bio: string }>(
    `Write a dating profile bio (max 300 characters) in a ${tone.toLowerCase()} tone using: ${keywords.map(scrub).join(", ") || "good food, live music, weekends away"}.
JSON: {"bio": "..."}`,
  );
  return typeof out?.bio === "string" && out.bio.length <= 500 ? out.bio : T.bio(keywords, tone);
}

/** Rules always run (they catch pushy messages reliably); the model only rewrites. */
export async function coach(message: string) {
  const base = await T.coach(message);
  if (base.verdict === "great") return base;
  const out = await claude<{ improved: string }>(
    `Improve this first message so it's warm, specific and easy to answer, keeping the sender's intent if it's respectful (max 200 characters): "${scrub(message)}".
JSON: {"improved": "..."}`,
  );
  return typeof out?.improved === "string" && out.improved.length < 300 ? { ...base, improved: out.improved } : base;
}
