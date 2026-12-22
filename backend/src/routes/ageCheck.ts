import { randomInt, randomUUID } from "node:crypto";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { decide, type VerifierResult } from "../lib/ageDecision.js";
import { badRequest, HttpError, notFound, parse, uuid } from "../lib/http.js";
import { emails, sendMail } from "../lib/mailer.js";
import { notify } from "../lib/notify.js";
import { sessionPayload } from "../lib/session.js";
import { deleteReview, readForReview, storeForReview } from "../lib/vault.js";
import { requireAdmin, requireUser } from "../plugins/auth.js";

/**
 * In-house age check (AGE_PROVIDER=inhouse):
 *  1. POST /api/age-check/challenge  → random order of head poses
 *  2. the app photographs the ID, then takes one live frame per pose
 *  3. POST /api/age-check/submit     → verifier reads the ID, checks liveness, matches faces
 * Images are only kept (encrypted, max 7 days) when a moderator has to review the result.
 * AGE_PROVIDER=dev follows the same steps but passes everyone without the verifier (refused in production by config.ts).
 */

const MAX_TRIES_PER_DAY = 5;

function randomPoses() {
  const turns = randomInt(2) ? ["left", "right"] : ["right", "left"];
  // center first or between the turns, so the order can't be pre-recorded
  return randomInt(2) ? ["center", ...turns] : [turns[0], "center", turns[1]];
}

async function callVerifier(document: Buffer, frames: Buffer[], poses: string[]): Promise<VerifierResult> {
  const form = new FormData();
  form.append("document", new Blob([new Uint8Array(document)], { type: "image/jpeg" }), "document.jpg");
  frames.forEach((f, i) => form.append("frame", new Blob([new Uint8Array(f)], { type: "image/jpeg" }), `frame${i}.jpg`));
  form.append("poses", poses.join(","));
  const res = await fetch(`${config.VERIFIER_URL}/verify`, {
    method: "POST",
    headers: { "x-verifier-secret": config.VERIFIER_SECRET },
    body: form,
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!res) throw new HttpError(503, "verifier_unavailable", "Age checks are temporarily unavailable. Please try again in a few minutes.");
  if (res.status === 400) throw badRequest("bad_images", "Those images couldn't be read. Please try again.");
  if (!res.ok) throw new HttpError(503, "verifier_unavailable", "Age checks are temporarily unavailable. Please try again in a few minutes.");
  return (await res.json()) as VerifierResult;
}

/** Tell a member what the safety team decided: in the app, and by email because they're usually not signed in. */
async function tellMember(userId: string, passed: boolean, log: FastifyBaseLogger) {
  await notify(userId, "age_check", passed ? "You're verified! Welcome to Sorevya." : "We couldn't verify your age from those photos. Please try again.");
  const u = await one<{ email: string; name: string }>(`SELECT email, display_name AS name FROM users WHERE id = $1`, [userId]);
  if (u) await sendMail({ to: u.email, ...(passed ? emails.ageApproved(u.name) : emails.ageRejected(u.name)) }).catch((e) => log.error(e));
}

/** Remove review images older than 7 days; the member can then try again. */
export async function expireReviews(log: FastifyBaseLogger) {
  const rows = await many<{ id: string; user_id: string }>(
    `UPDATE age_checks SET status = 'failed', reasons = array_append(reasons, 'review_timeout'), review_key = NULL, completed_at = now()
     WHERE status = 'review' AND review_expires_at < now() RETURNING id, user_id`,
  );
  for (const r of rows) {
    await deleteReview(r.id).catch((e) => log.error(e, "ID images not deleted"));
    await exec(`INSERT INTO activity_events (area, kind, user_id, detail) VALUES ('account', 'account.age_failed', $1, '{"reason": "review_timeout"}')`, [r.user_id]);
    await tellMember(r.user_id, false, log);
  }
}

export async function ageCheckRoutes(app: FastifyInstance) {
  app.post("/api/age-check/challenge", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req) => {
    const u = requireUser(req);
    if (!u.emailVerified) throw new HttpError(403, "email_unverified", "Please confirm your email first");
    if (u.ageVerified) return { status: "passed", session: await sessionPayload(u.id) };
    const pending = await one(`SELECT 1 FROM age_checks WHERE user_id = $1 AND status = 'review'`, [u.id]);
    if (pending) return { status: "review" };
    const tries = await one<{ n: number }>(`SELECT count(*)::int AS n FROM age_checks WHERE user_id = $1 AND created_at > now() - interval '1 day'`, [u.id]);
    if ((tries?.n ?? 0) >= MAX_TRIES_PER_DAY) throw new HttpError(429, "too_many_tries", "You've reached today's limit. Please try again tomorrow or contact support.");
    const poses = randomPoses();
    const c = await one<{ id: string }>(
      `INSERT INTO age_challenges (user_id, poses, expires_at) VALUES ($1, $2, now() + interval '5 minutes') RETURNING id`,
      [u.id, poses],
    );
    track(req, "account.age_started");
    return { challengeId: c!.id, poses, expiresIn: 300 };
  });

  app.post("/api/age-check/submit", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req) => {
    const u = requireUser(req);
    if (u.ageVerified) return { status: "passed", session: await sessionPayload(u.id) };
    if (!req.isMultipart()) throw badRequest("no_file", "Please add a photo of your ID");

    let challengeId = "";
    let document: Buffer | null = null;
    const frames: Buffer[] = [];
    for await (const part of req.parts({ limits: { files: 6, fileSize: 12 * 1024 * 1024 } })) {
      if (part.type === "file") {
        const buf = await part.toBuffer();
        if (part.fieldname === "document") document = buf;
        else if (part.fieldname === "frame") frames.push(buf);
      } else if (part.fieldname === "challengeId") {
        challengeId = String(part.value ?? "");
      }
    }
    uuid(challengeId);
    if (!document) throw badRequest("no_document", "Please add a photo of your ID");

    // One use per challenge, within 5 minutes.
    const ch = await one<{ poses: string[] }>(
      `UPDATE age_challenges SET used_at = now()
       WHERE id = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > now() RETURNING poses`,
      [challengeId, u.id],
    );
    if (!ch) throw badRequest("challenge_expired", "That check timed out. Please start again.");
    if (frames.length !== ch.poses.length) throw badRequest("frames_missing", "The live check didn't finish. Please start again.");

    if (config.AGE_PROVIDER === "dev") {
      await tx(async (db) => {
        await exec(`INSERT INTO age_checks (user_id, provider, method, status, completed_at) VALUES ($1, 'dev', 'id_document', 'passed', now())`, [u.id], db);
        await exec(`UPDATE users SET age_verified_at = now(), age_method = 'dev' WHERE id = $1`, [u.id], db);
      });
      track(req, "account.age_passed");
      return { status: "passed", retry: false, message: "You're verified.", session: await sessionPayload(u.id) };
    }

    const result = await callVerifier(document, frames, ch.poses);
    const me = await one<{ dob: string }>(`SELECT to_char(dob, 'YYYY-MM-DD') AS dob FROM users WHERE id = $1`, [u.id]);
    const d = decide(result, me!.dob);

    // Save the images before the check goes to review: a review nobody can open would leave the member stuck.
    // In every other case they're simply dropped, and nothing is written to disk.
    const checkId = randomUUID();
    const reviewKey = d.status === "review" ? await storeForReview(checkId, { document, frames }) : null;

    await tx(async (db) => {
      await exec(
        `INSERT INTO age_checks (id, user_id, provider, method, status, document_kind, document_country, face_score, reasons, completed_at, review_key, review_expires_at)
         VALUES ($1, $2, 'inhouse', 'id_document', $3, $4, $5, $6, $7,
                 CASE WHEN $3 = 'review' THEN NULL ELSE now() END, $8, CASE WHEN $3 = 'review' THEN now() + interval '7 days' END)`,
        [checkId, u.id, d.status, result.document.kind, result.document.country, result.face.score ?? null, d.reasons, reviewKey],
        db,
      );
      if (d.status === "passed") {
        await exec(`UPDATE users SET age_verified_at = now(), age_method = 'id_document' WHERE id = $1`, [u.id], db);
      }
      if (d.reasons.includes("under_18")) {
        // Suspend and put an urgent item in front of the safety team.
        await exec(`UPDATE users SET status = 'suspended' WHERE id = $1 AND role = 'member'`, [u.id], db);
        await exec(
          `INSERT INTO reports (reporter_id, target_user_id, target_kind, reason, details, urgent)
           VALUES (NULL, $1, 'profile', 'under_18', 'Age check: ID shows the member is under 18', true)`,
          [u.id],
          db,
        );
        await exec(`DELETE FROM sessions WHERE user_id = $1`, [u.id], db);
      }
    }).catch(async (e) => {
      if (reviewKey) await deleteReview(checkId).catch(() => {});
      throw e;
    });
    track(req, `account.age_${d.status}`, d.reasons.length ? { reason: d.reasons[0] } : {});
    if (d.reasons.includes("under_18")) track(req, "safety.reported", { reason: "under_18", urgent: true }, null);

    return {
      status: d.status,
      retry: d.retry,
      message: d.message,
      session: d.reasons.includes("under_18") ? null : await sessionPayload(u.id),
    };
  });

  // ------------------------------------------------------------ moderator review
  app.get("/api/admin/age-checks", async (req) => {
    requireAdmin(req, "moderator");
    const checks = await many(
      `SELECT c.id, c.user_id AS "userId", u.display_name AS name, u.email, to_char(u.dob, 'YYYY-MM-DD') AS "claimedDob",
              c.document_kind AS "documentKind", c.document_country AS country, c.face_score AS "faceScore", c.reasons,
              c.created_at AS "createdAt", c.review_expires_at AS "expiresAt",
              (SELECT count(*)::int FROM age_checks c2 WHERE c2.user_id = c.user_id) AS attempts
       FROM age_checks c JOIN users u ON u.id = c.user_id
       WHERE c.status = 'review' ORDER BY c.created_at LIMIT 100`,
    );
    return { checks };
  });

  /** n = 0 is the ID photo, 1.. are the live frames. Never cached. */
  app.get("/api/admin/age-checks/:id/image/:n", async (req, reply) => {
    const admin = requireAdmin(req, "moderator");
    const { id, n } = parse(z.object({ id: z.string().uuid(), n: z.coerce.number().int().min(0).max(5) }), req.params);
    const row = await one(`SELECT 1 FROM age_checks WHERE id = $1 AND status = 'review' AND review_key IS NOT NULL`, [id]);
    if (!row) throw notFound();
    const bundle = await readForReview(id).catch(() => null);
    const img = n === 0 ? bundle?.document : bundle?.frames[n - 1];
    if (!img) throw notFound();
    await exec(`INSERT INTO admin_audit (admin_id, action, target_id, detail) VALUES ($1, 'age_check.view', $2, $3)`, [admin.id, id, JSON.stringify({ n })]);
    reply.header("Content-Type", "image/jpeg").header("Cache-Control", "no-store").header("Content-Disposition", "inline");
    return reply.send(img);
  });

  app.post("/api/admin/age-checks/:id", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const b = parse(z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(500).default("") }), req.body);
    const userId = await tx(async (db) => {
      const c = await one<{ user_id: string }>(
        `UPDATE age_checks SET status = $2, completed_at = now(), reviewed_by = $3, review_key = NULL,
           reasons = CASE WHEN $4 = '' THEN reasons ELSE array_append(reasons, 'note: ' || $4) END
         WHERE id = $1 AND status = 'review' RETURNING user_id`,
        [id, b.decision === "approve" ? "passed" : "failed", admin.id, b.note],
        db,
      );
      if (!c) throw notFound();
      if (b.decision === "approve") await exec(`UPDATE users SET age_verified_at = now(), age_method = 'id_document_reviewed' WHERE id = $1`, [c.user_id], db);
      await exec(`INSERT INTO admin_audit (admin_id, action, target_id, detail) VALUES ($1, $2, $3, $4)`, [admin.id, `age_check.${b.decision}`, c.user_id, JSON.stringify({ check: id, note: b.note })], db);
      return c.user_id;
    });
    await deleteReview(id).catch((e) => req.log.error(e, "ID images not deleted"));
    track(req, b.decision === "approve" ? "account.age_passed" : "account.age_failed", { reviewed: true }, userId);
    await tellMember(userId, b.decision === "approve", req.log);
    return { ok: true };
  });
}
