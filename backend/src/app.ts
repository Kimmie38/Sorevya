import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import { allowedOrigins, config, isProd } from "./config.js";
import { track } from "./lib/activity.js";
import { clientIp, HttpError } from "./lib/http.js";
import { activityPlugin } from "./plugins/activity.js";
import { authPlugin } from "./plugins/auth.js";
import { geoPlugin } from "./plugins/geo.js";
import { adminRoutes } from "./routes/admin.js";
import { ageCheckRoutes } from "./routes/ageCheck.js";
import { aiRoutes } from "./routes/ai.js";
import { authRoutes } from "./routes/auth.js";
import { matchRoutes } from "./routes/match.js";
import { mediaRoutes } from "./routes/media.js";
import { meRoutes } from "./routes/me.js";
import { memberRoutes } from "./routes/members.js";
import { messageRoutes } from "./routes/messages.js";
import { momentRoutes } from "./routes/moments.js";
import { safetyRoutes } from "./routes/safety.js";
import { adminMoneyRoutes } from "./routes/adminMoney.js";
import { boardRoutes } from "./routes/board.js";
import { communityRoutes } from "./routes/communities.js";
import { hostRoutes } from "./routes/hosts.js";
import { paymentRoutes } from "./routes/payments.js";
import { pushRoutes } from "./routes/push.js";
import { sharedRoutes } from "./routes/shared.js";

export async function buildApp() {
  const app = Fastify({
    logger: { level: isProd ? "info" : "debug", redact: ["req.headers.cookie", "req.headers.authorization"] },
    trustProxy: true, // behind Caddy/Cloudflare
    bodyLimit: 1024 * 1024,
  });

  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "same-site" } });
  await app.register(cors, { origin: allowedOrigins, credentials: true, methods: ["GET", "POST", "PATCH", "PUT", "DELETE"] });
  await app.register(cookie);
  await app.register(rateLimit, {
    max: 300,
    timeWindow: "1 minute",
    keyGenerator: clientIp,
  });
  await app.register(multipart, { limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 5 } });
  await app.register(websocket, { options: { maxPayload: 16 * 1024 } });

  // Called directly (not app.register) so its hooks apply to every route.
  await activityPlugin(app);

  // CSRF: browsers send Origin on cross-site requests; refuse any that aren't ours.
  app.addHook("onRequest", async (req) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
    const origin = req.headers.origin ? String(req.headers.origin).replace(/\/$/, "") : null;
    if (origin && !allowedOrigins.includes(origin)) {
      track(req, "security.bad_origin");
      throw new HttpError(403, "bad_origin", "Request blocked");
    }
  });

  // Called directly (not app.register) so their hooks apply to every route.
  await authPlugin(app);
  await geoPlugin(app);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.status).send({ error: err.code, message: err.message, ...err.extra });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    const route = `${req.method} ${req.routeOptions.url ?? "unknown"}`;
    if (status === 429) {
      track(req, "security.rate_limited", { route });
      return reply.status(429).send({ error: "rate_limited", message: "Slow down a little and try again in a minute." });
    }
    if (status === 413 || (err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE")
      return reply.status(413).send({ error: "too_large", message: `Files must be under ${config.MAX_UPLOAD_MB} MB` });
    if (status < 500) return reply.status(status).send({ error: "bad_request", message: (err as Error).message });
    req.log.error(err);
    track(req, "system.error", { route });
    return reply.status(500).send({ error: "server_error", message: "Something went wrong. Please try again." });
  });

  app.get("/api/health", async () => ({ ok: true, time: new Date().toISOString() }));

  await app.register(authRoutes);
  await app.register(meRoutes);
  await app.register(mediaRoutes);
  await app.register(memberRoutes);
  await app.register(momentRoutes);
  await app.register(matchRoutes);
  await app.register(messageRoutes);
  await app.register(safetyRoutes);
  await app.register(aiRoutes);
  await app.register(ageCheckRoutes);
  await app.register(adminRoutes);
  await app.register(sharedRoutes);
  await app.register(paymentRoutes);
  await app.register(hostRoutes);
  await app.register(boardRoutes);
  await app.register(communityRoutes);
  await app.register(adminMoneyRoutes);
  await app.register(pushRoutes);

  return app;
}
