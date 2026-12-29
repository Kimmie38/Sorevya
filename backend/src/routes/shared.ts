import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { exec, many, one, tx, type Db } from "../db.js";
import { track } from "../lib/activity.js";
import { newToken, sha256 } from "../lib/crypto.js";
import { badRequest, conflict, contentBlocked, forbidden, notFound, parse, uuid } from "../lib/http.js";
import { emails, sendMail } from "../lib/mailer.js";
import { guard } from "../lib/moderation.js";
import { notify } from "../lib/notify.js";
import { sessionPayload } from "../lib/session.js";
import { requireMember } from "../plugins/auth.js";

/**
 * Couple and group profiles (registration stage 8). Every adult has their own login and passes the age check
 * themselves; they're linked to one shared profile only after they accept the invite and consent.
 */
const MAX = { couple: 2, group: 6 } as const;

async function myLink(userId: string, db?: Db) {
  return one<{ id: string; profile_id: string; role: "owner" | "member"; kind: "couple" | "group" }>(
    `SELECT sm.id, sm.profile_id, sm.role, sp.kind FROM shared_profile_members sm JOIN shared_profiles sp ON sp.id = sm.profile_id
     WHERE sm.user_id = $1 AND sm.status = 'active'`,
    [userId],
    db,
  );
}

async function profileView(profileId: string) {
  const profile = await one(`SELECT id, kind, name, description, created_at AS "createdAt" FROM shared_profiles WHERE id = $1`, [profileId]);
  const members = await many(
    `SELECT sm.id, sm.user_id AS "userId", u.display_name AS name, sm.role, sm.status, sm.invited_email AS email,
            (u.age_verified_at IS NOT NULL) AS verified, sm.invited_at AS "invitedAt", sm.consented_at AS "joinedAt"
     FROM shared_profile_members sm LEFT JOIN users u ON u.id = sm.user_id
     WHERE sm.profile_id = $1 AND sm.status IN ('active', 'invited') ORDER BY sm.role = 'owner' DESC, sm.invited_at`,
    [profileId],
  );
  return { ...profile, members };
}

const text = (max: number) => z.string().trim().max(max);

export async function sharedRoutes(app: FastifyInstance) {
  app.get("/api/shared", async (req) => {
    const me = requireMember(req);
    const link = await myLink(me.id);
    const invites = await many(
      `SELECT sm.id, sp.kind, sp.name, iu.display_name AS "invitedBy"
       FROM shared_profile_members sm JOIN shared_profiles sp ON sp.id = sm.profile_id
       LEFT JOIN users iu ON iu.id = sp.created_by
       WHERE sm.status = 'invited' AND sm.invited_email = (SELECT email FROM users WHERE id = $1)`,
      [me.id],
    );
    return { profile: link ? await profileView(link.profile_id) : null, invites };
  });

  /** Start a couple or group profile. Name is required, description optional. */
  app.post("/api/shared", async (req, reply) => {
    const me = requireMember(req);
    const b = parse(z.object({ kind: z.enum(["couple", "group"]), name: text(40).pipe(z.string().min(2)), description: text(500).default("") }), req.body);
    await guard(req, `${b.name}\n${b.description}`, "profile", { userId: me.id, kind: "profile", id: me.id }, contentBlocked);
    const id = await tx(async (db) => {
      if (await myLink(me.id, db)) throw conflict("already_linked", "You're already part of a shared profile.");
      const p = await one<{ id: string }>(
        `INSERT INTO shared_profiles (kind, name, description, created_by) VALUES ($1, $2, $3, $4) RETURNING id`,
        [b.kind, b.name, b.description, me.id],
        db,
      );
      await exec(
        `INSERT INTO shared_profile_members (profile_id, user_id, role, status, consented_at) VALUES ($1, $2, 'owner', 'active', now())`,
        [p!.id, me.id],
        db,
      );
      await exec(`UPDATE users SET account_type = $2 WHERE id = $1`, [me.id, b.kind], db);
      return p!.id;
    });
    track(req, "account.shared_created", { kind: b.kind });
    return reply.status(201).send({ profile: await profileView(id), session: await sessionPayload(me.id) });
  });

  app.patch("/api/shared", async (req) => {
    const me = requireMember(req);
    const link = await myLink(me.id);
    if (!link) throw notFound();
    const b = parse(z.object({ name: text(40).pipe(z.string().min(2)).optional(), description: text(500).optional() }), req.body);
    await guard(req, `${b.name ?? ""}\n${b.description ?? ""}`, "profile", { userId: me.id, kind: "profile", id: me.id }, contentBlocked);
    await exec(`UPDATE shared_profiles SET name = COALESCE($2, name), description = COALESCE($3, description) WHERE id = $1`, [
      link.profile_id,
      b.name ?? null,
      b.description ?? null,
    ]);
    return { profile: await profileView(link.profile_id) };
  });

  /** Invite a partner or group member by email. They make (or use) their own account to accept. */
  app.post("/api/shared/invite", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req) => {
    const me = requireMember(req);
    const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email().max(254) }), req.body);
    if (email === me.email.toLowerCase()) throw badRequest("self", "That's your own email.");
    const link = await myLink(me.id);
    if (!link) throw badRequest("no_profile", "Create your shared profile first.");
    if (link.role !== "owner") throw forbidden("owner_only", "Only the person who created the profile can invite.");
    const token = newToken();
    const profile = await tx(async (db) => {
      const n = await one<{ n: number }>(
        `SELECT count(*)::int AS n FROM shared_profile_members WHERE profile_id = $1 AND status IN ('active', 'invited')`,
        [link.profile_id],
        db,
      );
      if ((n?.n ?? 0) >= MAX[link.kind]) throw badRequest("full", link.kind === "couple" ? "A couple profile has two people." : `Groups can have up to ${MAX.group} people.`);
      const dupe = await one(`SELECT 1 FROM shared_profile_members WHERE profile_id = $1 AND invited_email = $2 AND status = 'invited'`, [link.profile_id, email], db);
      if (dupe) throw conflict("already_invited", "You've already invited that email.");
      await exec(
        `INSERT INTO shared_profile_members (profile_id, invited_email, invite_hash, role, status) VALUES ($1, $2, $3, 'member', 'invited')`,
        [link.profile_id, email, sha256(token)],
        db,
      );
      return one<{ name: string; kind: string }>(`SELECT name, kind FROM shared_profiles WHERE id = $1`, [link.profile_id], db);
    });
    const m = emails.sharedInvite(me.displayName, profile!.kind, profile!.name, `${config.APP_URL}/join/${token}`);
    await sendMail({ to: email, ...m });
    // Already a member? Tell them in the app too.
    const existing = await one<{ id: string }>(`SELECT id FROM users WHERE email = $1 AND status = 'active'`, [email]);
    if (existing) await notify(existing.id, "invite", `${me.displayName} invited you to join "${profile!.name}"`, me.id, link.profile_id);
    track(req, "account.shared_invited");
    return { profile: await profileView(link.profile_id) };
  });

  /** What the invite link shows before signing in. Reveals nothing about the members beyond the inviter's first name. */
  app.get("/api/shared/invite/:token", async (req) => {
    const token = String((req.params as { token: string }).token ?? "").slice(0, 100);
    const r = await one(
      `SELECT sp.kind, sp.name, u.first_name AS "invitedBy", sm.status
       FROM shared_profile_members sm JOIN shared_profiles sp ON sp.id = sm.profile_id LEFT JOIN users u ON u.id = sp.created_by
       WHERE sm.invite_hash = $1`,
      [sha256(token)],
    );
    if (!r) throw notFound("This invite isn't valid any more.");
    return { invite: r };
  });

  /** Accept with explicit consent. The invite is tied to the email it was sent to. */
  app.post("/api/shared/invite/:token/:answer", async (req) => {
    const me = requireMember(req);
    const p = req.params as { token: string; answer: string };
    const answer = parse(z.enum(["accept", "decline"]), p.answer);
    const b = parse(z.object({ consent: z.boolean().default(false) }), req.body ?? {});
    if (answer === "accept" && !b.consent) throw badRequest("consent_needed", "Please confirm you agree to join.");
    const result = await tx(async (db) => {
      const inv = await one<{ id: string; profile_id: string; invited_email: string; kind: "couple" | "group"; owner: string | null }>(
        `SELECT sm.id, sm.profile_id, sm.invited_email, sp.kind, sp.created_by AS owner
         FROM shared_profile_members sm JOIN shared_profiles sp ON sp.id = sm.profile_id
         WHERE sm.invite_hash = $1 AND sm.status = 'invited' FOR UPDATE`,
        [sha256(String(p.token).slice(0, 100))],
        db,
      );
      if (!inv) throw notFound("This invite isn't valid any more.");
      if (inv.invited_email.toLowerCase() !== me.email.toLowerCase())
        throw forbidden("wrong_account", "This invite was sent to a different email address. Sign in with that account.");
      if (answer === "decline") {
        await exec(`UPDATE shared_profile_members SET status = 'declined', invite_hash = NULL WHERE id = $1`, [inv.id], db);
        return inv;
      }
      if (await myLink(me.id, db)) throw conflict("already_linked", "Leave your current shared profile first.");
      await exec(
        `UPDATE shared_profile_members SET status = 'active', user_id = $2, consented_at = now(), invite_hash = NULL WHERE id = $1`,
        [inv.id, me.id],
        db,
      );
      await exec(`UPDATE users SET account_type = $2 WHERE id = $1`, [me.id, inv.kind], db);
      // Shared Premium covers everyone on the profile.
      await exec(
        `UPDATE users u SET plan = o.plan, premium_until = o.premium_until FROM users o
         WHERE u.id = $1 AND o.id = $2 AND o.plan = 'premium_shared' AND (o.premium_until IS NULL OR o.premium_until > now())`,
        [me.id, inv.owner],
        db,
      );
      return inv;
    });
    if (result.owner) await notify(result.owner, "invite", `${me.displayName} ${answer === "accept" ? "joined" : "declined"} your shared profile`, me.id, result.profile_id);
    track(req, answer === "accept" ? "account.shared_joined" : "account.shared_declined", { kind: result.kind });
    return { profile: answer === "accept" ? await profileView(result.profile_id) : null, session: await sessionPayload(me.id) };
  });

  /** Owner removes someone or cancels an invite. */
  app.delete("/api/shared/members/:id", async (req) => {
    const me = requireMember(req);
    const id = uuid((req.params as { id: string }).id);
    const link = await myLink(me.id);
    if (!link || link.role !== "owner") throw forbidden("owner_only", "Only the profile's creator can do that.");
    const gone = await one<{ user_id: string | null }>(
      `UPDATE shared_profile_members SET status = 'left', invite_hash = NULL WHERE id = $1 AND profile_id = $2 AND role <> 'owner' RETURNING user_id`,
      [id, link.profile_id],
    );
    if (!gone) throw notFound();
    if (gone.user_id) {
      await exec(`UPDATE users SET account_type = 'single' WHERE id = $1`, [gone.user_id]);
      track(req, "account.shared_left", { removed: true }, gone.user_id);
    }
    return { profile: await profileView(link.profile_id) };
  });

  /** Leave. If the creator leaves, the next person takes over; the last person out deletes the shared profile. */
  app.post("/api/shared/leave", async (req) => {
    const me = requireMember(req);
    await tx(async (db) => {
      const link = await myLink(me.id, db);
      if (!link) throw notFound();
      await exec(`UPDATE shared_profile_members SET status = 'left' WHERE id = $1`, [link.id], db);
      await exec(`UPDATE users SET account_type = 'single' WHERE id = $1`, [me.id], db);
      const next = await one<{ id: string }>(
        `SELECT id FROM shared_profile_members WHERE profile_id = $1 AND status = 'active' ORDER BY consented_at LIMIT 1`,
        [link.profile_id],
        db,
      );
      if (!next) await exec(`DELETE FROM shared_profiles WHERE id = $1`, [link.profile_id], db);
      else if (link.role === "owner") await exec(`UPDATE shared_profile_members SET role = 'owner' WHERE id = $1`, [next.id], db);
    });
    track(req, "account.shared_left");
    return { session: await sessionPayload(me.id) };
  });
}
