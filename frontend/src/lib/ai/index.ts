/**
 * Sorevya AI: demo templates in demo mode, the API (/api/ai/*) when live.
 * The server counts the daily free uses and strips personal details before any model call.
 */
import { api, DEMO } from "../api/client";
import type { Member } from "../mock/data";
import * as mock from "./mock";

export { tones, type CoachResult, type Tone } from "./mock";

export async function openers(m: Member, tone: mock.Tone): Promise<string[]> {
  if (DEMO) return mock.openers(m, tone);
  return (await api<{ openers: string[] }>("/api/ai/openers", { body: { memberId: m.id, tone } })).openers;
}

export async function replies(theirMessage: string, tone: mock.Tone): Promise<string[]> {
  if (DEMO) return mock.replies(theirMessage, tone);
  return (await api<{ replies: string[] }>("/api/ai/reply", { body: { text: theirMessage, tone } })).replies;
}

export async function bio(keywords: string[], tone: mock.Tone): Promise<string> {
  if (DEMO) return mock.bio(keywords, tone);
  return (await api<{ bio: string }>("/api/ai/bio", { body: { keywords, tone } })).bio;
}

export async function coach(message: string): Promise<mock.CoachResult> {
  if (DEMO) return mock.coach(message);
  return api<mock.CoachResult>("/api/ai/coach", { body: { text: message } });
}
