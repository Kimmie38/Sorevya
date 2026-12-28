import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { config, isProd } from "../config.js";
import { exec, one, type Db, pool } from "../db.js";
import { newToken, sha256 } from "../lib/crypto.js";
import { forbidden, HttpError, unauthorized } from "../lib/http.js";

export const SESSION_COOKIE = "sv_session";

/** Premium lasts until premium_until (null = no end date, e.g. given by staff). */
export const EFFECTIVE_PLAN = `(CASE WHEN u.plan <> 'free' AND (u.premium_until IS NULL OR u.premium_until > now()) THEN u.plan ELSE 'free' END)`;

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: "member" | "moderator" | "admin";
  status: "active" | "suspended" | "banned" | "deleted";
  /** Effective plan: Premium that has run out counts as free. */
  plan: "free" | "premium" | "premium_shared";
  country: string;
  emailVerified: boolean;
  ageVerified: boolean;
  sessionId: string;
};

declare module "fastify" {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

/** Remember that a member used the app today (UK date). Feeds "active members" and retention. */
const markActiveDay = (userId: string, db: Db = pool) =>
  exec(`INSERT INTO user_days (day, user_id) VALUES ((now() AT TIME ZONE 'Europe/London')::date, $1) ON CONFLICT DO NOTHING`, [userId], db);

export async function authPlugin(app: FastifyInstance) {
  app.decorateRequest("user", null);

  app.addHook("onRequest", async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return;
    const row = await one<SessionUser & { lastActive: Date }>(
      `SELECT u.id, u.email, u.display_name AS "displayName", u.role, u.status, u.country,
              ${EFFECTIVE_PLAN} AS plan,
              (u.email_verified_at IS NOT NULL) AS "emailVerified",
              (u.age_verified_at IS NOT NULL) AS "ageVerified",
              s.id AS "sessionId", u.last_active_at AS "lastActive"
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND u.status IN ('active', 'suspended')`,
      [sha256(token)],
    );
    if (!row) return;
    const { lastActive, ...user } = row;
    req.user = user;
    // Cheap "last active" + session touch, at most once a minute.
    if (Date.now() - new Date(lastActive).getTime() > 60_000) {
      exec(`UPDATE users SET last_active_at = now() WHERE id = $1`, [user.id]).catch(() => {});
      exec(`UPDATE sessions SET last_seen_at = now() WHERE id = $1`, [user.sessionId]).catch(() => {});
      markActiveDay(user.id).catch(() => {});
    }
  });
}

const cookieOpts = () => ({
  path: "/",
  httpOnly: true,
  secure: isProd,
  sameSite: "lax" as const,
  domain: config.COOKIE_DOMAIN,
  maxAge: config.SESSION_DAYS * 24 * 60 * 60,
});

/** Create a session and set the httpOnly cookie. */
export async function startSession(req: FastifyRequest, reply: FastifyReply, userId: string, db: Db = pool, remember = true) {
  const token = newToken();
  // "Remember me" off: browser-session cookie and a 1-day server expiry.
  await exec(
    `INSERT INTO sessions (user_id, token_hash, user_agent, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
    [userId, sha256(token), String(req.headers["user-agent"] ?? "").slice(0, 200), remember ? config.SESSION_DAYS : 1],
    db,
  );
  await exec(`UPDATE users SET failed_logins = 0, locked_until = NULL, last_active_at = now() WHERE id = $1`, [userId], db);
  await markActiveDay(userId, db);
  const opts = cookieOpts();
  reply.setCookie(SESSION_COOKIE, token, remember ? opts : { ...opts, maxAge: undefined });
}

export function clearSessionCookie(reply: FastifyReply) {
  reply.clearCookie(SESSION_COOKIE, { path: "/", domain: config.COOKIE_DOMAIN });
}

/** Signed in (any status that can sign in). */
export function requireUser(req: FastifyRequest): SessionUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

/** Signed in, active, email + age verified: needed for anything social. */
export function requireMember(req: FastifyRequest): SessionUser {
  const u = requireUser(req);
  // Staff accounts are only for the admin area: they can't browse, match or chat.
  if (u.role !== "member") throw forbidden("staff_account", "Staff accounts can't use the member app.");
  if (u.status !== "active") throw forbidden("account_suspended", "Your account is suspended. Check your email for details.");
  if (!u.emailVerified) throw new HttpError(403, "email_unverified", "Please confirm your email first");
  if (!u.ageVerified) throw new HttpError(403, "age_unverified", "Please verify your age first");
  return u;
}

export function requireAdmin(req: FastifyRequest, level: "moderator" | "admin" = "admin"): SessionUser {
  const u = requireUser(req);
  const ok = level === "moderator" ? u.role === "moderator" || u.role === "admin" : u.role === "admin";
  if (!ok) throw forbidden();
  return u;
}
