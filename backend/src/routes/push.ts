import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { exec, one } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, parse } from "../lib/http.js";
import { pushEnabled } from "../lib/push.js";
import { requireUser } from "../plugins/auth.js";

export async function pushRoutes(app: FastifyInstance) {
  /** The public key the browser needs to subscribe (null = push is switched off on the server). */
  app.get("/api/push/key", async () => ({ publicKey: pushEnabled ? config.VAPID_PUBLIC_KEY : null }));

  app.post("/api/push/subscribe", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = requireUser(req);
    if (!pushEnabled) throw badRequest("push_disabled", "Notifications aren't available yet.");
    const b = parse(
      z.object({
        endpoint: z.string().url().max(1000).refine((s) => s.startsWith("https://"), "must be https"),
        keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
      }),
      req.body,
    );
    // An endpoint belongs to one browser: re-point it if someone else signs in on that device.
    const row = await one<{ fresh: boolean }>(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = $1, p256dh = $3, auth = $4, user_agent = $5
       RETURNING (xmax = 0) AS fresh`,
      [u.id, b.endpoint, b.keys.p256dh, b.keys.auth, String(req.headers["user-agent"] ?? "").slice(0, 200)],
    );
    if (row?.fresh) track(req, "account.push_on"); // browsers re-send this on later visits
    return { ok: true };
  });

  app.delete("/api/push/subscribe", async (req) => {
    const u = requireUser(req);
    const { endpoint } = parse(z.object({ endpoint: z.string().max(1000) }), req.body ?? {});
    const n = await exec(`DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2`, [u.id, endpoint]);
    if (n) track(req, "account.push_off");
    return { ok: true };
  });
}
