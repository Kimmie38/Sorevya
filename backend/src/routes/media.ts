import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { exec, many, one, tx } from "../db.js";
import { track } from "../lib/activity.js";
import { badRequest, forbidden, HttpError, notFound, parse, uuid } from "../lib/http.js";
import { deleteFile, getFile, processImage, putFile, scanImage, type MediaKind } from "../lib/media.js";
import { notify } from "../lib/notify.js";
import { emit } from "../lib/realtime.js";
import { requireMember, requireUser } from "../plugins/auth.js";

const MAX_PHOTOS = { profile: 6, private: 6 } as const;

/** Read the single uploaded file + text fields from a multipart request. */
export async function readUpload(req: FastifyRequest) {
  if (!req.isMultipart()) throw badRequest("no_file", "Please choose a photo");
  const fields: Record<string, string> = {};
  let file: Buffer | null = null;
  for await (const part of req.parts()) {
    if (part.type === "file") {
      if (file) throw badRequest("one_file", "One photo at a time");
      file = await part.toBuffer();
    } else {
      fields[part.fieldname] = String(part.value ?? "");
    }
  }
  if (!file) throw badRequest("no_file", "Please choose a photo");
  return { file, fields };
}

/** Process, store and safety-scan an image; returns the media row. */
export async function saveImage(ownerId: string, kind: MediaKind, file: Buffer, position = 0) {
  const img = await processImage(file);
  const id = randomUUID();
  const key = `${kind}/${id}.webp`;
  await putFile(key, img.data);
  await exec(
    `INSERT INTO media (id, owner_id, kind, storage_key, width, height, status, position) VALUES ($1, $2, $3, $4, $5, $6, 'scanning', $7)`,
    [id, ownerId, kind, key, img.width, img.height, position],
  );
  const verdict = await scanImage(img.data, kind);
  await exec(`UPDATE media SET status = $2 WHERE id = $1`, [id, verdict]);
  if (verdict === "rejected") {
    await deleteFile(key);
    throw new HttpError(422, "photo_rejected", "That photo can't be used. Nudity and sexual images aren't allowed anywhere on Sorevya.");
  }
  return { id, status: verdict, width: img.width, height: img.height };
}

export async function mediaRoutes(app: FastifyInstance) {
  // ------------------------------------------------------------ my photos
  app.post("/api/me/photos", { config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const u = requireUser(req);
    if (u.status !== "active") throw forbidden("account_suspended");
    const { file, fields } = await readUpload(req);
    const kind = fields.private === "true" ? "private" : "profile";
    const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM media WHERE owner_id = $1 AND kind = $2 AND status <> 'rejected'`, [u.id, kind]);
    if ((count?.n ?? 0) >= MAX_PHOTOS[kind]) throw badRequest("too_many_photos", `You can have up to ${MAX_PHOTOS[kind]} ${kind === "private" ? "private" : "public"} photos`);
    const saved = await saveImage(u.id, kind, file, count?.n ?? 0);
    track(req, "profile.photo_added", { private: kind === "private" });
    return reply.status(201).send({ photo: { id: saved.id, private: kind === "private", status: saved.status, position: count?.n ?? 0 } });
  });

  app.delete("/api/me/photos/:id", async (req) => {
    const u = requireUser(req);
    const id = uuid((req.params as { id: string }).id);
    const row = await one<{ storage_key: string }>(
      `DELETE FROM media WHERE id = $1 AND owner_id = $2 AND kind IN ('profile', 'private') RETURNING storage_key`,
      [id, u.id],
    );
    if (!row) throw notFound();
    await deleteFile(row.storage_key);
    track(req, "profile.photo_removed");
    return { ok: true };
  });

  app.patch("/api/me/photos/order", async (req) => {
    const u = requireUser(req);
    const { ids } = parse(z.object({ ids: z.array(z.string().uuid()).max(12) }), req.body);
    await tx(async (db) => {
      for (const [i, id] of ids.entries()) await exec(`UPDATE media SET position = $3 WHERE id = $1 AND owner_id = $2`, [id, u.id, i], db);
    });
    return { ok: true };
  });

  // ------------------------------------------------------------ serving files
  app.get("/media/:id", async (req, reply) => {
    const viewer = requireUser(req);
    const id = uuid((req.params as { id: string }).id);
    const m = await one<{ owner_id: string; kind: string; status: string; storage_key: string; allowed: boolean }>(
      `SELECT m.owner_id, m.kind, m.status, m.storage_key,
         (m.owner_id = $2) OR $3::boolean OR (
           m.status = 'live'
           AND NOT is_blocked(m.owner_id, $2)
           AND EXISTS (SELECT 1 FROM users o WHERE o.id = m.owner_id AND o.status = 'active')
           AND CASE m.kind
             WHEN 'profile' THEN true
             WHEN 'private' THEN EXISTS (SELECT 1 FROM photo_grants g WHERE g.owner_id = m.owner_id AND g.viewer_id = $2 AND g.status = 'granted')
             WHEN 'moment' THEN EXISTS (
               SELECT 1 FROM moments mo WHERE mo.media_id = m.id AND mo.deleted_at IS NULL
                 AND (mo.audience = 'everyone' OR match_between(mo.author_id, $2) IS NOT NULL))
             WHEN 'listing' THEN EXISTS (SELECT 1 FROM listings l WHERE l.media_id = m.id AND l.status = 'live')
             WHEN 'group' THEN EXISTS (SELECT 1 FROM communities c WHERE c.media_id = m.id AND c.status = 'active')
             ELSE false
           END
         ) AS allowed
       FROM media m WHERE m.id = $1`,
      // Moderators can open any file to review reports.
      [id, viewer.id, viewer.role === "admin" || viewer.role === "moderator"],
    );
    if (!m || !m.allowed) throw notFound();
    const data = await getFile(m.storage_key).catch(() => null);
    if (!data) throw notFound();
    reply
      .header("Content-Type", "image/webp")
      .header("Cache-Control", m.kind === "private" ? "private, no-store, max-age=0" : "private, max-age=600")
      .header("Content-Disposition", "inline");
    return reply.send(data);
  });

  // ------------------------------------------------------------ private photo consent
  /** Ask a match to see their private photos. */
  app.post("/api/photo-requests/:ownerId", { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } }, async (req) => {
    const me = requireMember(req);
    const ownerId = uuid((req.params as { ownerId: string }).ownerId);
    const matchId = (await one<{ id: string | null }>(`SELECT match_between($1, $2) AS id`, [me.id, ownerId]))?.id;
    if (!matchId) throw forbidden("not_matched", "You can ask once you've matched.");
    const current = await one<{ status: string; updated_at: Date }>(`SELECT status, updated_at FROM photo_grants WHERE owner_id = $1 AND viewer_id = $2`, [ownerId, me.id]);
    if (current?.status === "granted") return { status: "granted" };
    if (current?.status === "requested") return { status: "requested" };
    if (current && Date.now() - current.updated_at.getTime() < 24 * 3600 * 1000) {
      throw new HttpError(429, "ask_later", "They said no for now. You can ask again tomorrow.");
    }
    await tx(async (db) => {
      await exec(
        `INSERT INTO photo_grants (owner_id, viewer_id, status) VALUES ($1, $2, 'requested')
         ON CONFLICT (owner_id, viewer_id) DO UPDATE SET status = 'requested', updated_at = now()`,
        [ownerId, me.id],
        db,
      );
      const msg = await one(
        `INSERT INTO messages (match_id, sender_id, kind, body) VALUES ($1, $2, 'photo_request', 'Asked to see your private photos')
         RETURNING id, match_id AS "matchId", sender_id AS "senderId", kind, body, created_at AS "createdAt", read_at AS "readAt"`,
        [matchId, me.id],
        db,
      );
      emit(ownerId, { type: "message", matchId, message: msg });
      emit(me.id, { type: "message", matchId, message: msg });
      await notify(ownerId, "photo_request", `${me.displayName} asked to see your private photos`, me.id, matchId, db);
    });
    track(req, "messages.photo_request");
    return { status: "requested" };
  });

  /** Owner answers a request (or shares unprompted with a match). */
  app.post("/api/photo-requests/:viewerId/respond", async (req) => {
    const me = requireMember(req);
    const viewerId = uuid((req.params as { viewerId: string }).viewerId);
    const { grant } = parse(z.object({ grant: z.boolean() }), req.body);
    const matchId = (await one<{ id: string | null }>(`SELECT match_between($1, $2) AS id`, [me.id, viewerId]))?.id;
    if (!matchId) throw forbidden("not_matched");
    const status = grant ? "granted" : "declined";
    await tx(async (db) => {
      await exec(
        `INSERT INTO photo_grants (owner_id, viewer_id, status) VALUES ($1, $2, $3)
         ON CONFLICT (owner_id, viewer_id) DO UPDATE SET status = $3, updated_at = now()`,
        [me.id, viewerId, status],
        db,
      );
      if (grant) {
        const msg = await one(
          `INSERT INTO messages (match_id, sender_id, kind, body) VALUES ($1, $2, 'photo_shared', 'Shared their private photos with you')
           RETURNING id, match_id AS "matchId", sender_id AS "senderId", kind, body, created_at AS "createdAt", read_at AS "readAt"`,
          [matchId, me.id],
          db,
        );
        emit(viewerId, { type: "message", matchId, message: msg });
        emit(me.id, { type: "message", matchId, message: msg });
        await notify(viewerId, "photo_granted", `${me.displayName} shared their private photos with you`, me.id, matchId, db);
      }
    });
    track(req, grant ? "messages.photo_shared" : "messages.photo_declined");
    emit(viewerId, { type: "photo_grant", ownerId: me.id, status });
    return { status };
  });

  /** Stop sharing private photos with someone. Takes effect immediately. */
  app.delete("/api/photo-grants/:viewerId", async (req) => {
    const me = requireUser(req);
    const viewerId = uuid((req.params as { viewerId: string }).viewerId);
    await exec(`UPDATE photo_grants SET status = 'revoked', updated_at = now() WHERE owner_id = $1 AND viewer_id = $2`, [me.id, viewerId]);
    track(req, "messages.photo_revoked");
    emit(viewerId, { type: "photo_grant", ownerId: me.id, status: "revoked" });
    return { ok: true };
  });

  app.get("/api/photo-grants", async (req) => {
    const me = requireUser(req);
    const [given, received] = await Promise.all([
      many(
        `SELECT g.viewer_id AS "userId", u.display_name AS name, g.status, g.updated_at AS "updatedAt"
         FROM photo_grants g JOIN users u ON u.id = g.viewer_id WHERE g.owner_id = $1 ORDER BY g.updated_at DESC`,
        [me.id],
      ),
      many(
        `SELECT g.owner_id AS "userId", u.display_name AS name, g.status, g.updated_at AS "updatedAt",
           CASE WHEN g.status = 'granted' THEN
             (SELECT coalesce(json_agg(m.id ORDER BY m.position), '[]') FROM media m WHERE m.owner_id = g.owner_id AND m.kind = 'private' AND m.status = 'live')
           END AS "photoIds"
         FROM photo_grants g JOIN users u ON u.id = g.owner_id
         WHERE g.viewer_id = $1 AND NOT is_blocked(g.owner_id, $1) ORDER BY g.updated_at DESC`,
        [me.id],
      ),
    ]);
    return { given, received };
  });
}
