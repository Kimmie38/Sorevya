import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exec, many, one, pool, tx, type Db } from "../db.js";
import { AREAS, KINDS, track } from "../lib/activity.js";
import { analytics, audience, communityAnalytics, moneyAnalytics, RANGES, type Range } from "../lib/analytics.js";
import { badRequest, notFound, parse, uuid } from "../lib/http.js";
import { deleteFile } from "../lib/media.js";
import { disconnectUser } from "../lib/realtime.js";
import { EFFECTIVE_PLAN, requireAdmin } from "../plugins/auth.js";
import { clearGeoCache, geoSettings } from "../plugins/geo.js";

export const audit = (db: Db, adminId: string, action: string, targetId: string | null, detail: object = {}) =>
  exec(`INSERT INTO admin_audit (admin_id, action, target_id, detail) VALUES ($1, $2, $3, $4)`, [adminId, action, targetId, JSON.stringify(detail)], db);

export async function setStatus(db: Db, userId: string, status: "active" | "suspended" | "banned") {
  await exec(`UPDATE users SET status = $2 WHERE id = $1 AND role <> 'admin'`, [userId, status], db);
  if (status !== "active") await exec(`DELETE FROM sessions WHERE user_id = $1`, [userId], db);
}

/** Take down reported content. Returns a storage key to delete if a file was removed. */
async function removeContent(db: Db, kind: string, id: string): Promise<string | null> {
  if (kind === "message") await exec(`UPDATE messages SET deleted_at = now(), body = '' WHERE id = $1`, [id], db);
  if (kind === "comment") await exec(`UPDATE moment_comments SET deleted_at = now() WHERE id = $1`, [id], db);
  if (kind === "listing") await exec(`UPDATE listings SET status = 'removed' WHERE id = $1`, [id], db);
  if (kind === "community") await exec(`UPDATE communities SET status = 'removed' WHERE id = $1`, [id], db);
  if (kind === "community_message") await exec(`UPDATE community_messages SET deleted_at = now(), body = '' WHERE id = $1`, [id], db);
  if (kind === "moment") {
    const r = await one<{ storage_key: string }>(`DELETE FROM media WHERE id = (SELECT media_id FROM moments WHERE id = $1) RETURNING storage_key`, [id], db);
    return r?.storage_key ?? null;
  }
  if (kind === "photo") {
    const r = await one<{ storage_key: string }>(`UPDATE media SET status = 'rejected' WHERE id = $1 RETURNING storage_key`, [id], db);
    return r?.storage_key ?? null;
  }
  return null;
}

const range = (query: unknown) => parse(z.object({ days: z.coerce.number().refine((d): d is Range => RANGES.includes(d as Range)).default(30) }), query).days;

export async function adminRoutes(app: FastifyInstance) {
  app.get("/api/admin/stats", async (req) => {
    const staff = requireAdmin(req, "moderator");
    const stats = await one<Record<string, number | null>>(
      `SELECT
         (SELECT count(*)::int FROM users WHERE status = 'active' AND role = 'member') AS members,
         (SELECT count(*)::int FROM users WHERE age_verified_at IS NOT NULL AND status = 'active' AND role = 'member') AS verified,
         (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days' AND role = 'member') AS "newThisWeek",
         (SELECT count(*)::int FROM users WHERE last_active_at > now() - interval '1 day' AND role = 'member') AS "activeToday",
         (SELECT count(*)::int FROM reports WHERE status = 'open') AS "openReports",
         (SELECT count(*)::int FROM reports WHERE status = 'open' AND urgent) AS "urgentReports",
         (SELECT count(*)::int FROM matches WHERE created_at > now() - interval '7 days' AND source = 'match') AS "matchesThisWeek",
         (SELECT count(*)::int FROM moments WHERE created_at > now() - interval '1 day' AND deleted_at IS NULL) AS "momentsToday",
         (SELECT count(*)::int FROM media WHERE status = 'review') AS "photosToReview",
         (SELECT count(*)::int FROM age_checks WHERE status = 'review') AS "ageChecksToReview",
         (SELECT count(*)::int FROM listings WHERE status = 'review') AS "adsToReview",
         (SELECT count(*)::int FROM reports WHERE status = 'open' AND source = 'ai') AS "aiFlags",
         (SELECT count(*)::int FROM fraud_flags WHERE status = 'open') AS "fraudFlags",
         (SELECT count(*)::int FROM payouts WHERE status = 'review') AS "payoutsToReview",
         (SELECT COALESCE(sum(amount_pence), 0)::int FROM payments WHERE status = 'paid' AND paid_at > now() - interval '30 days') AS "revenue30d",
         (SELECT count(*)::int FROM communities WHERE status = 'active') AS communities,
         (SELECT count(*)::int FROM listings WHERE status = 'live' AND expires_at > now()) AS "liveAds"`,
    );
    if (staff.role !== "admin") stats!.revenue30d = null; // money is for admins only
    return { stats };
  });

  // ------------------------------------------------------------ analytics
  app.get("/api/admin/analytics", async (req) => {
    requireAdmin(req, "moderator");
    return analytics(range(req.query));
  });

  /** Ads, communities, chat hosts, couples and groups. */
  app.get("/api/admin/analytics/community", async (req) => {
    requireAdmin(req, "moderator");
    return communityAnalytics(range(req.query));
  });

  /** Revenue, Premium, credits and host earnings. Admins only, like the payments page. */
  app.get("/api/admin/analytics/money", async (req) => {
    requireAdmin(req, "admin");
    return moneyAnalytics(range(req.query));
  });

  app.get("/api/admin/audience", async (req) => {
    requireAdmin(req, "moderator");
    return audience();
  });

  /** What individual members have been doing, newest first. `before` pages back, `after` fetches only what's new. */
  app.get("/api/admin/activity", async (req) => {
    const admin = requireAdmin(req);
    const id = z.coerce.number().int().positive().optional();
    const q = parse(z.object({ area: z.enum(AREAS).optional(), kind: z.enum(KINDS).optional(), userId: z.string().uuid().optional(), before: id, after: id }), req.query);
    const events = await many<{ id: number }>(
      `SELECT e.id::int, e.at, e.area, e.kind, e.user_id AS "userId", u.display_name AS "userName", e.country, e.detail
       FROM activity_events e LEFT JOIN users u ON u.id = e.user_id
       WHERE ($1::text IS NULL OR e.area = $1) AND ($2::text IS NULL OR e.kind = $2) AND ($3::uuid IS NULL OR e.user_id = $3)
         AND ($4::bigint IS NULL OR e.id < $4) AND ($5::bigint IS NULL OR e.id > $5)
       ORDER BY e.id DESC LIMIT 50`,
      [q.area ?? null, q.kind ?? null, q.userId ?? null, q.before ?? null, q.after ?? null],
    );
    // Opening one member's history is itself recorded, like any other staff action.
    if (q.userId && !q.before && !q.after) await audit(pool, admin.id, "user.view_activity", q.userId);
    return { events, nextBefore: events.length === 50 ? events[events.length - 1].id : null };
  });

  // ------------------------------------------------------------ country access
  app.get("/api/admin/geo", async (req) => {
    requireAdmin(req);
    return { geo: await geoSettings(true) };
  });

  app.put("/api/admin/geo", async (req) => {
    const admin = requireAdmin(req);
    const b = parse(
      z.object({
        mode: z.enum(["off", "allowlist", "blocklist"]),
        countries: z.array(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use 2-letter country codes like GB or NG")).max(250),
        blockUnknown: z.boolean().default(false),
      }),
      req.body,
    );
    const countries = [...new Set(b.countries)].sort();
    if (b.mode === "allowlist" && countries.length === 0) throw badRequest("empty_allowlist", "An allow list needs at least one country (e.g. GB).");
    await tx(async (db) => {
      await exec(`UPDATE geo_settings SET mode = $1, countries = $2, block_unknown = $3, updated_at = now(), updated_by = $4 WHERE id = 1`, [
        b.mode,
        countries,
        b.blockUnknown,
        admin.id,
      ], db);
      await audit(db, admin.id, "geo.update", null, { ...b, countries });
    });
    clearGeoCache();
    return { geo: await geoSettings(true) };
  });

  // ------------------------------------------------------------ reports
  app.get("/api/admin/reports", async (req) => {
    requireAdmin(req, "moderator");
    const q = parse(z.object({ status: z.enum(["open", "actioned", "dismissed"]).default("open") }), req.query);
    const reports = await many(
      `SELECT r.id, r.target_kind AS kind, r.target_id AS "targetId", r.reason, r.details, r.urgent, r.status, r.action,
              r.action_note AS note, r.created_at AS "createdAt", r.resolved_at AS "resolvedAt",
              r.reporter_id AS "reporterId", ru.display_name AS "reporterName",
              r.target_user_id AS "userId", tu.display_name AS "userName", tu.email AS "userEmail", tu.status AS "userStatus",
              (SELECT count(*)::int FROM reports r2 WHERE r2.target_user_id = r.target_user_id) AS "reportsAgainstUser",
              CASE r.target_kind
                WHEN 'message' THEN (SELECT body FROM messages WHERE id = r.target_id)
                WHEN 'comment' THEN (SELECT body FROM moment_comments WHERE id = r.target_id)
                WHEN 'moment' THEN (SELECT caption FROM moments WHERE id = r.target_id)
                WHEN 'listing' THEN (SELECT title || ': ' || body FROM listings WHERE id = r.target_id)
                WHEN 'community' THEN (SELECT name || ': ' || description FROM communities WHERE id = r.target_id)
                WHEN 'community_message' THEN (SELECT body FROM community_messages WHERE id = r.target_id)
              END AS excerpt,
              r.source,
              CASE r.target_kind
                WHEN 'moment' THEN (SELECT media_id FROM moments WHERE id = r.target_id)
                WHEN 'photo' THEN r.target_id
              END AS "mediaId"
       FROM reports r
       LEFT JOIN users ru ON ru.id = r.reporter_id
       LEFT JOIN users tu ON tu.id = r.target_user_id
       WHERE r.status = $1
       ORDER BY r.urgent DESC, r.created_at ${q.status === "open" ? "ASC" : "DESC"}
       LIMIT 100`,
      [q.status],
    );
    return { reports };
  });

  app.post("/api/admin/reports/:id/resolve", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const b = parse(
      z.object({ action: z.enum(["dismiss", "warn", "remove_content", "suspend", "ban"]), note: z.string().trim().max(1000).default("") }),
      req.body,
    );
    if (b.action === "ban" && admin.role !== "admin") throw badRequest("admin_only", "Only admins can ban.");
    let fileToDelete: string | null = null;
    let userToDisconnect: string | null = null;
    await tx(async (db) => {
      const r = await one<{ target_user_id: string | null; target_kind: string; target_id: string | null }>(
        `SELECT target_user_id, target_kind, target_id FROM reports WHERE id = $1 FOR UPDATE`,
        [id],
        db,
      );
      if (!r) throw notFound();
      if (b.action === "remove_content" && r.target_id) fileToDelete = await removeContent(db, r.target_kind, r.target_id);
      if ((b.action === "suspend" || b.action === "ban") && r.target_user_id) {
        await setStatus(db, r.target_user_id, b.action === "ban" ? "banned" : "suspended");
        userToDisconnect = r.target_user_id;
      }
      await exec(
        `UPDATE reports SET status = $2, action = $3, action_note = $4, resolved_by = $5, resolved_at = now() WHERE id = $1`,
        [id, b.action === "dismiss" ? "dismissed" : "actioned", b.action, b.note, admin.id],
        db,
      );
      await audit(db, admin.id, `report.${b.action}`, r.target_user_id, { report: id, note: b.note });
    });
    if (fileToDelete) await deleteFile(fileToDelete).catch(() => {});
    if (userToDisconnect) disconnectUser(userToDisconnect);
    return { ok: true };
  });

  // ------------------------------------------------------------ members
  app.get("/api/admin/users", async (req) => {
    requireAdmin(req, "moderator");
    const q = parse(z.object({ q: z.string().trim().max(100).optional(), status: z.enum(["active", "suspended", "banned"]).optional() }), req.query);
    const users = await many(
      `SELECT u.id, u.email, u.display_name AS name, age_years(u.dob) AS age, u.role, u.status, u.country,
              (u.email_verified_at IS NOT NULL) AS "emailVerified", (u.age_verified_at IS NOT NULL) AS "ageVerified",
              u.created_at AS "createdAt", u.last_active_at AS "lastActive", ${EFFECTIVE_PLAN} AS plan, u.account_type AS "accountType",
              EXISTS (SELECT 1 FROM hosts h WHERE h.user_id = u.id AND h.enabled AND h.status = 'active') AS "isHost",
              (SELECT count(*)::int FROM reports r WHERE r.target_user_id = u.id) AS reports
       FROM users u
       WHERE ($1::text IS NULL OR u.email ILIKE '%' || $1 || '%' OR u.display_name ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR u.status = $2)
       ORDER BY u.created_at DESC LIMIT 100`,
      [q.q || null, q.status ?? null],
    );
    return { users };
  });

  app.post("/api/admin/users/:id/status", async (req) => {
    const admin = requireAdmin(req);
    const id = uuid((req.params as { id: string }).id);
    const b = parse(z.object({ status: z.enum(["active", "suspended", "banned"]), note: z.string().trim().max(1000).default("") }), req.body);
    if (id === admin.id) throw badRequest("self", "You can't change your own status");
    await tx(async (db) => {
      await setStatus(db, id, b.status);
      await audit(db, admin.id, `user.${b.status}`, id, { note: b.note });
    });
    if (b.status !== "active") disconnectUser(id);
    return { ok: true };
  });

  app.post("/api/admin/users/:id/role", async (req) => {
    const admin = requireAdmin(req);
    const id = uuid((req.params as { id: string }).id);
    const { role } = parse(z.object({ role: z.enum(["member", "moderator", "admin"]) }), req.body);
    if (id === admin.id) throw badRequest("self", "You can't change your own role");
    await tx(async (db) => {
      await exec(`UPDATE users SET role = $2 WHERE id = $1`, [id, role], db);
      // Staff and members use separate areas, so they sign in again to land in the right one.
      await exec(`DELETE FROM sessions WHERE user_id = $1`, [id], db);
      await audit(db, admin.id, "user.role", id, { role });
    });
    disconnectUser(id);
    return { ok: true };
  });

  // ------------------------------------------------------------ photo review queue
  app.get("/api/admin/media/review", async (req) => {
    requireAdmin(req, "moderator");
    const media = await many(
      `SELECT m.id, m.kind, m.owner_id AS "ownerId", u.display_name AS "ownerName", u.email AS "ownerEmail", m.created_at AS "createdAt"
       FROM media m JOIN users u ON u.id = m.owner_id WHERE m.status = 'review' ORDER BY m.created_at LIMIT 100`,
    );
    return { media };
  });

  app.post("/api/admin/media/:id", async (req) => {
    const admin = requireAdmin(req, "moderator");
    const id = uuid((req.params as { id: string }).id);
    const { decision } = parse(z.object({ decision: z.enum(["approve", "reject"]) }), req.body);
    const row = await tx(async (db) => {
      const r = await one<{ storage_key: string; owner_id: string }>(
        `UPDATE media SET status = $2 WHERE id = $1 AND status = 'review' RETURNING storage_key, owner_id`,
        [id, decision === "approve" ? "live" : "rejected"],
        db,
      );
      if (!r) throw notFound();
      await audit(db, admin.id, `media.${decision}`, r.owner_id, { media: id });
      return r;
    });
    track(req, decision === "approve" ? "profile.photo_approved" : "profile.photo_rejected", {}, row.owner_id);
    if (decision === "reject") await deleteFile(row.storage_key).catch(() => {});
    return { ok: true };
  });

  app.get("/api/admin/audit", async (req) => {
    requireAdmin(req);
    const entries = await many(
      `SELECT a.id, a.action, a.target_id AS "targetId", a.detail, a.created_at AS "createdAt", u.display_name AS "adminName", t.display_name AS "targetName"
       FROM admin_audit a LEFT JOIN users u ON u.id = a.admin_id LEFT JOIN users t ON t.id = a.target_id ORDER BY a.created_at DESC LIMIT 200`,
    );
    return { entries };
  });
}
