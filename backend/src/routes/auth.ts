import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { exec, one, tx, type Db } from "../db.js";
import { track } from "../lib/activity.js";
import { hashPassword, newCode, newToken, sha256, verifyPassword } from "../lib/crypto.js";
import { badRequest, conflict, forbidden, HttpError, parse } from "../lib/http.js";
import { emails, sendMail } from "../lib/mailer.js";
import { ageOn } from "../lib/age.js";
import { sessionPayload } from "../lib/session.js";
import { disconnectUser } from "../lib/realtime.js";
import { clearSessionCookie, requireUser, startSession } from "../plugins/auth.js";
import { countryOf } from "../plugins/geo.js";

const email = z.string().trim().toLowerCase().email().max(254);
const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /[0-9\W_]/.test(p), "Mix letters with numbers or symbols");
const tag = z.string().trim().min(1).max(40);

const strict = (max: number, minutes = 1) => ({ config: { rateLimit: { max, timeWindow: `${minutes} minute` } } });

async function sendVerifyCode(db: Db, user: { id: string; email: string; display_name: string }) {
  const code = newCode();
  await exec(`UPDATE email_codes SET used_at = now() WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL`, [user.id], db);
  await exec(
    `INSERT INTO email_codes (user_id, purpose, code_hash, expires_at) VALUES ($1, 'verify_email', $2, now() + interval '15 minutes')`,
    [user.id, sha256(user.id + code)],
    db,
  );
  const m = emails.verifyCode(user.display_name, code);
  await sendMail({ to: user.email, ...m });
}

/** Record a sign-in: members in the activity feed, staff in the staff log. */
async function signedIn(req: FastifyRequest, userId: string, method: "password" | "email_link") {
  const session = await sessionPayload(userId);
  if (session.role === "member") track(req, "account.login", { method }, userId);
  else await exec(`INSERT INTO admin_audit (admin_id, action, target_id, detail) VALUES ($1, 'staff.sign_in', NULL, $2)`, [userId, JSON.stringify({ method })]);
  return session;
}

async function issueLinkToken(db: Db, userId: string, kind: "reset" | "magic") {
  const token = newToken();
  await exec(`UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND kind = $2 AND used_at IS NULL`, [userId, kind], db);
  await exec(
    `INSERT INTO auth_tokens (user_id, kind, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + CASE WHEN $2 = 'reset' THEN interval '1 hour' ELSE interval '15 minutes' END)`,
    [userId, kind, sha256(token)],
    db,
  );
  return token;
}

async function consumeLinkToken(db: Db, token: string, kind: "reset" | "magic") {
  const row = await one<{ user_id: string }>(
    `UPDATE auth_tokens SET used_at = now()
     WHERE token_hash = $1 AND kind = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [sha256(token), kind],
    db,
  );
  if (!row) throw badRequest("invalid_token", "That link has expired or was already used. Request a new one.");
  return row.user_id;
}

export async function authRoutes(app: FastifyInstance) {
  // ---------------------------------------------------------------- register
  /**
   * Stage 1 of registration: first name, email, password (twice), country of residence, date of birth and the three
   * policies. Date of birth is only a first check: everyone still passes the age check before they can use the app.
   */
  app.post("/api/auth/register", strict(5, 10), async (req, reply) => {
    const body = parse(
      z
        .object({
          firstName: z.string().trim().min(1).max(40),
          displayName: z.string().trim().min(2).max(30).optional(),
          email,
          password,
          confirmPassword: z.string().max(128).optional(),
          country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Choose your country"),
          dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          acceptTerms: z.literal(true, { errorMap: () => ({ message: "Please accept the Terms of Service" }) }),
          acceptPrivacy: z.literal(true, { errorMap: () => ({ message: "Please accept the Privacy Policy" }) }),
          acceptGuidelines: z.literal(true, { errorMap: () => ({ message: "Please accept the Community Guidelines" }) }),
          marketing: z.boolean().default(false),
          interests: z.array(tag).max(15).default([]),
          lookingFor: z.array(tag).max(5).default([]),
        })
        .refine((b) => b.confirmPassword === undefined || b.confirmPassword === b.password, {
          message: "Passwords don't match",
          path: ["confirmPassword"],
        }),
      req.body,
    );
    if (Number.isNaN(Date.parse(body.dob)) || ageOn(body.dob) < 18) throw badRequest("under_18", "Sorevya is for adults aged 18 and over.");
    if (ageOn(body.dob) > 110) throw badRequest("invalid_dob", "Please check your date of birth.");

    const hash = await hashPassword(body.password);
    const user = await tx(async (db) => {
      const exists = await one(`SELECT 1 FROM users WHERE email = $1`, [body.email], db);
      if (exists) throw conflict("email_taken", "An account already exists for that email. Try logging in instead.");
      const u = await one<{ id: string; email: string; display_name: string }>(
        `INSERT INTO users (email, password_hash, first_name, display_name, dob, country, signup_country, marketing_opt_in,
                            terms_accepted_at, privacy_accepted_at, guidelines_accepted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), now(), now()) RETURNING id, email, display_name`,
        [body.email, hash, body.firstName, body.displayName ?? body.firstName, body.dob, body.country, countryOf(req), body.marketing],
        db,
      );
      await exec(`INSERT INTO profiles (user_id, interests, looking_for) VALUES ($1, $2, $3)`, [u!.id, body.interests, body.lookingFor], db);
      await exec(`INSERT INTO privacy (user_id) VALUES ($1)`, [u!.id], db);
      await sendVerifyCode(db, u!);
      await startSession(req, reply, u!.id, db);
      return u!;
    });
    track(req, "account.joined", { country: body.country }, user.id);
    return reply.status(201).send({ session: await sessionPayload(user.id) });
  });

  // ---------------------------------------------------------------- login
  app.post("/api/auth/login", strict(10), async (req, reply) => {
    const body = parse(z.object({ email, password: z.string().min(1).max(128), remember: z.boolean().default(true) }), req.body);
    const u = await one<{ id: string; password_hash: string | null; status: string; locked_until: Date | null; failed_logins: number }>(
      `SELECT id, password_hash, status, locked_until, failed_logins FROM users WHERE email = $1`,
      [body.email],
    );
    if (u?.locked_until && u.locked_until > new Date()) {
      track(req, "security.login_locked", {}, u.id);
      const retryAfter = Math.ceil((u.locked_until.getTime() - Date.now()) / 1000);
      throw new HttpError(429, "rate_limited", "Too many attempts. Please wait a moment and try again.", { retryAfter });
    }
    const ok = await verifyPassword(body.password, u?.password_hash ?? null);
    if (!u || !ok) {
      track(req, "security.login_failed", { knownAccount: !!u }, u?.id ?? null);
      if (u) {
        // 5 misses → lock 1 min, doubling each further miss, max 15 min.
        const fails = u.failed_logins + 1;
        const lockSecs = fails >= 5 ? Math.min(900, 60 * 2 ** (fails - 5)) : 0;
        await exec(
          `UPDATE users SET failed_logins = $2, locked_until = CASE WHEN $3 > 0 THEN now() + make_interval(secs => $3) END WHERE id = $1`,
          [u.id, fails, lockSecs],
        );
        if (lockSecs) throw new HttpError(429, "rate_limited", "Too many attempts. Please wait a moment and try again.", { retryAfter: lockSecs });
      }
      throw new HttpError(401, "invalid_credentials", "That email and password don't match. Check them and try again.");
    }
    if (u.status === "banned" || u.status === "deleted") throw forbidden("account_closed", "This account has been closed.");
    await startSession(req, reply, u.id, undefined, body.remember);
    return { session: await signedIn(req, u.id, "password") };
  });

  app.get("/api/auth/session", async (req) => ({ session: req.user ? await sessionPayload(req.user.id) : null }));

  app.post("/api/auth/logout", async (req, reply) => {
    if (req.user) {
      track(req, "account.logout");
      await exec(`DELETE FROM sessions WHERE id = $1`, [req.user.sessionId]);
    }
    clearSessionCookie(reply);
    return { ok: true };
  });

  /** Sign out every device. */
  app.post("/api/auth/logout-all", async (req, reply) => {
    const u = requireUser(req);
    await exec(`DELETE FROM sessions WHERE user_id = $1`, [u.id]);
    track(req, "account.logout", { everywhere: true });
    disconnectUser(u.id);
    clearSessionCookie(reply);
    return { ok: true };
  });

  // ---------------------------------------------------------------- email code
  app.post("/api/auth/verify-email", strict(10), async (req) => {
    const u = requireUser(req);
    const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), req.body);
    const ok = await tx(async (db) => {
      const row = await one<{ id: string; attempts: number; code_hash: Buffer }>(
        `SELECT id, attempts, code_hash FROM email_codes
         WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [u.id],
        db,
      );
      if (!row || row.attempts >= 5) return "expired" as const;
      if (!row.code_hash.equals(sha256(u.id + code))) {
        await exec(`UPDATE email_codes SET attempts = attempts + 1 WHERE id = $1`, [row.id], db);
        return "wrong" as const;
      }
      await exec(`UPDATE email_codes SET used_at = now() WHERE id = $1`, [row.id], db);
      await exec(`UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1`, [u.id], db);
      return "ok" as const;
    });
    if (ok === "expired") throw badRequest("code_expired", "That code has expired. Tap resend to get a new one.");
    if (ok === "wrong") throw badRequest("invalid_code", "That code isn't right. Check your email and try again.");
    if (!u.emailVerified) track(req, "account.email_verified");
    return { session: await sessionPayload(u.id) };
  });

  app.post("/api/auth/resend-code", strict(3, 5), async (req) => {
    const u = requireUser(req);
    if (u.emailVerified) return { ok: true };
    await tx((db) => sendVerifyCode(db, { id: u.id, email: u.email, display_name: u.displayName }));
    return { ok: true };
  });

  // ---------------------------------------------------------------- magic link
  app.post("/api/auth/magic-link", strict(3, 5), async (req) => {
    const body = parse(z.object({ email }), req.body);
    const u = await one<{ id: string; display_name: string }>(`SELECT id, display_name FROM users WHERE email = $1 AND status IN ('active', 'suspended')`, [body.email]);
    if (u) {
      const token = await tx((db) => issueLinkToken(db, u.id, "magic"));
      await sendMail({ to: body.email, ...emails.magicLink(u.display_name, `${config.APP_URL}/login?magic=${token}`) });
    }
    return { ok: true }; // same answer either way, so emails can't be probed
  });

  app.post("/api/auth/magic-link/consume", strict(10), async (req, reply) => {
    const { token } = parse(z.object({ token: z.string().min(20).max(100) }), req.body);
    const userId = await tx(async (db) => {
      const id = await consumeLinkToken(db, token, "magic");
      // Opening the link proves the email address.
      await exec(`UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1`, [id], db);
      await startSession(req, reply, id, db);
      return id;
    });
    return { session: await signedIn(req, userId, "email_link") };
  });

  // ---------------------------------------------------------------- password reset
  app.post("/api/auth/forgot-password", strict(3, 5), async (req) => {
    const body = parse(z.object({ email }), req.body);
    const u = await one<{ id: string; display_name: string }>(`SELECT id, display_name FROM users WHERE email = $1 AND status IN ('active', 'suspended')`, [body.email]);
    if (u) {
      const token = await tx((db) => issueLinkToken(db, u.id, "reset"));
      await sendMail({ to: body.email, ...emails.reset(u.display_name, `${config.APP_URL}/reset-password?token=${token}`) });
    }
    return { ok: true };
  });

  app.post("/api/auth/reset-password", strict(5), async (req) => {
    const body = parse(z.object({ token: z.string().min(20).max(100), password }), req.body);
    const hash = await hashPassword(body.password);
    const u = await tx(async (db) => {
      const id = await consumeLinkToken(db, body.token, "reset");
      const row = await one<{ email: string; display_name: string }>(
        `UPDATE users SET password_hash = $2, failed_logins = 0, locked_until = NULL WHERE id = $1 RETURNING email, display_name`,
        [id, hash],
        db,
      );
      await exec(`DELETE FROM sessions WHERE user_id = $1`, [id], db);
      return { id, ...row! };
    });
    track(req, "account.password_changed", { method: "reset_link" }, u.id);
    disconnectUser(u.id);
    await sendMail({ to: u.email, ...emails.passwordChanged(u.display_name) }).catch((e) => req.log.error(e));
    return { ok: true };
  });

  app.post("/api/auth/change-password", strict(5), async (req, reply) => {
    const me = requireUser(req);
    const body = parse(z.object({ current: z.string().min(1).max(128), password }), req.body);
    const row = await one<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE id = $1`, [me.id]);
    if (!(await verifyPassword(body.current, row?.password_hash ?? null))) throw badRequest("invalid_credentials", "Your current password isn't right.");
    await exec(`UPDATE users SET password_hash = $2 WHERE id = $1`, [me.id, await hashPassword(body.password)]);
    await exec(`DELETE FROM sessions WHERE user_id = $1 AND id <> $2`, [me.id, me.sessionId]);
    track(req, "account.password_changed", { method: "settings" });
    await sendMail({ to: me.email, ...emails.passwordChanged(me.displayName) }).catch((e) => req.log.error(e));
    return reply.send({ ok: true });
  });

  // ---------------------------------------------------------------- age assurance
  app.post("/api/age-assurance/session", strict(5, 10), async (req) => {
    const u = requireUser(req);
    if (!u.emailVerified) throw new HttpError(403, "email_unverified", "Please confirm your email first");
    if (u.ageVerified) return { status: "passed" };
    const { method } = parse(z.object({ method: z.enum(["selfie", "id"]) }), req.body);

    if (config.AGE_PROVIDER === "dev") {
      // Development only (blocked in production by config): passes straight away.
      await tx(async (db) => {
        await exec(
          `INSERT INTO age_checks (user_id, provider, provider_ref, method, status, completed_at) VALUES ($1, 'dev', $2, $3, 'passed', now())`,
          [u.id, newToken(8), method],
          db,
        );
        await exec(`UPDATE users SET age_verified_at = now(), age_method = $2 WHERE id = $1`, [u.id, method], db);
      });
      track(req, "account.age_passed", { method });
      return { status: "passed", session: await sessionPayload(u.id) };
    }

    // Production uses the in-house check: POST /api/age-check/challenge, then /api/age-check/submit.
    throw badRequest("use_age_check", "Please verify with your ID and a live selfie.");
  });

  app.get("/api/age-assurance/status", async (req) => {
    const u = requireUser(req);
    const row = await one<{ status: string }>(`SELECT status FROM age_checks WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [u.id]);
    return { status: u.ageVerified ? "passed" : (row?.status ?? "none") };
  });
}
