import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { one } from "../db.js";
import { track } from "../lib/activity.js";
import * as ai from "../lib/ai.js";
import { HttpError, notFound, parse } from "../lib/http.js";
import { MEMBER_FROM, MEMBER_VISIBLE } from "../lib/members.js";
import { requireMember, type SessionUser } from "../plugins/auth.js";
import { isPremium } from "../lib/limits.js";

const tone = z.enum(["Playful", "Flirty", "Witty", "Respectful"]).default("Playful");

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

async function remaining(u: SessionUser) {
  if (isPremium(u.plan)) return null; // unlimited
  const row = await one<{ used: number }>(`SELECT used FROM ai_usage WHERE user_id = $1 AND day = $2`, [u.id, today()]);
  return Math.max(0, config.AI_DAILY_FREE - (row?.used ?? 0));
}

/** Take one credit atomically (free plan). Throws 402 when none left. */
async function spend(req: FastifyRequest, u: SessionUser) {
  if (isPremium(u.plan)) return null;
  const row = await one<{ used: number }>(
    `INSERT INTO ai_usage (user_id, day, used) VALUES ($1, $2, 1)
     ON CONFLICT (user_id, day) DO UPDATE SET used = ai_usage.used + 1 WHERE ai_usage.used < $3
     RETURNING used`,
    [u.id, today(), config.AI_DAILY_FREE],
  );
  if (!row) {
    track(req, "ai.limit_reached");
    throw new HttpError(402, "no_credits", "You've used today's free suggestions. They reset at midnight, or go Premium for unlimited.");
  }
  return config.AI_DAILY_FREE - row.used;
}

export async function aiRoutes(app: FastifyInstance) {
  const limit = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  app.get("/api/ai/credits", async (req) => {
    const u = requireMember(req);
    return { remaining: await remaining(u), daily: config.AI_DAILY_FREE, unlimited: isPremium(u.plan) };
  });

  app.post("/api/ai/openers", limit, async (req) => {
    const u = requireMember(req);
    const b = parse(z.object({ memberId: z.string().uuid(), tone }), req.body);
    const m = await one<{ name: string; city: string | null; interests: string[]; prompts: { q: string; a: string }[] }>(
      `SELECT u.display_name AS name, p.city, p.interests, p.prompts ${MEMBER_FROM} WHERE u.id = $2 AND ${MEMBER_VISIBLE}`,
      [u.id, b.memberId],
    );
    if (!m) throw notFound();
    const left = await spend(req, u);
    track(req, "ai.openers");
    return { openers: await ai.openers(m, b.tone), remaining: left };
  });

  app.post("/api/ai/reply", limit, async (req) => {
    const u = requireMember(req);
    const b = parse(z.object({ conversationId: z.string().uuid().optional(), text: z.string().trim().max(1000).optional(), tone }), req.body);
    let text = b.text;
    if (b.conversationId) {
      const last = await one<{ body: string }>(
        `SELECT m.body FROM messages m JOIN matches mt ON mt.id = m.match_id
         WHERE m.match_id = $1 AND (mt.user_a = $2 OR mt.user_b = $2) AND m.sender_id IS NOT NULL AND m.sender_id <> $2
           AND m.kind = 'text' AND m.deleted_at IS NULL
         ORDER BY m.created_at DESC LIMIT 1`,
        [b.conversationId, u.id],
      );
      text = last?.body ?? text;
    }
    if (!text) throw new HttpError(400, "nothing_to_reply", "There's no message to reply to yet.");
    const left = await spend(req, u);
    track(req, "ai.reply");
    return { replies: await ai.replies(text, b.tone), remaining: left };
  });

  app.post("/api/ai/bio", limit, async (req) => {
    const u = requireMember(req);
    const b = parse(z.object({ keywords: z.array(z.string().trim().min(1).max(40)).max(8).default([]), tone }), req.body);
    const left = await spend(req, u);
    track(req, "ai.bio");
    return { bio: await ai.bio(b.keywords, b.tone), remaining: left };
  });

  app.post("/api/ai/coach", limit, async (req) => {
    const u = requireMember(req);
    const b = parse(z.object({ text: z.string().trim().min(1).max(1000) }), req.body);
    const left = await spend(req, u);
    track(req, "ai.coach");
    return { ...(await ai.coach(b.text)), remaining: left };
  });
}
