import type { FastifyInstance } from "fastify";
import { exec } from "../db.js";
import { areaOf, createThrottle, type Area, type Kind } from "../lib/activity.js";
import { clientIp } from "../lib/http.js";
import { countryOf } from "./geo.js";

/** These can repeat endlessly from one place, so each address counts once per hour per kind. The address itself is never saved. */
const THROTTLED = new Set<Kind>(["security.region_blocked", "security.rate_limited", "security.bad_origin"]);

/** Stripe's servers call this, so where the request came from says nothing about the member. */
const WEBHOOK = "/api/payments/webhook";

const STAFF_TOO = new Set<Area>(["security", "system"]);

/** Saves whatever a request tracked, after its response has gone out. */
export async function activityPlugin(app: FastifyInstance) {
  const firstThisHour = createThrottle(60 * 60 * 1000);
  app.decorateRequest("activity", null);

  app.addHook("onResponse", async (req) => {
    if (!req.activity) return;
    for (const e of req.activity) {
      if (THROTTLED.has(e.kind) && !firstThisHour(`${e.kind} ${clientIp(req)}`)) continue;
      // Activity is about members. What staff do goes in the staff log (admin_audit) instead.
      if (req.user && req.user.role !== "member" && e.userId === undefined && !STAFF_TOO.has(areaOf(e.kind))) continue;
      const userId = e.userId === undefined ? (req.user?.id ?? null) : e.userId;
      // When staff decide something about a member, the request comes from the staff member's country, not theirs.
      const country = req.url.startsWith(WEBHOOK) || (userId && req.user && userId !== req.user.id) ? null : countryOf(req);
      await exec(`INSERT INTO activity_events (area, kind, user_id, country, detail) VALUES ($1, $2, $3, $4, $5)`, [
        areaOf(e.kind),
        e.kind,
        userId,
        country,
        JSON.stringify(e.detail),
      ]).catch((err) => req.log.error(err, "activity not saved"));
    }
  });
}
