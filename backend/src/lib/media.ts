import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { config } from "../config.js";
import { badRequest, HttpError } from "./http.js";

/**
 * Private file storage on the server's disk (UK VPS). Files are never public:
 * they are served by GET /media/:id after a permission check.
 * Swap these three functions for S3/R2 later without touching the routes.
 */
const root = path.resolve(config.STORAGE_DIR);

const safeKey = (key: string) => {
  if (!/^[a-z]+\/[0-9a-f-]{36}\.webp$/.test(key)) throw new Error("bad storage key");
  return path.join(root, key);
};

export async function putFile(key: string, data: Buffer) {
  const p = safeKey(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, data, { mode: 0o600 });
}
export const getFile = (key: string) => readFile(safeKey(key));
export const deleteFile = (key: string) => rm(safeKey(key), { force: true });

/**
 * Normalise an upload: apply rotation, cap size, convert to WebP and strip ALL metadata
 * (EXIF, including GPS location). Rejects files that aren't real images.
 */
export async function processImage(input: Buffer) {
  if (input.length > config.MAX_UPLOAD_MB * 1024 * 1024) throw new HttpError(413, "too_large", `Photos must be under ${config.MAX_UPLOAD_MB} MB`);
  try {
    const img = sharp(input, { failOn: "error", limitInputPixels: 50_000_000 }).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height) throw new Error("no size");
    const { data, info } = await img
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw badRequest("not_an_image", "That file isn't a photo we can read. Try a JPG, PNG or WebP.");
  }
}

export type ScanVerdict = "live" | "review" | "rejected";

export type MediaKind = "profile" | "private" | "moment" | "listing" | "group";

/**
 * Safety scan. Nudity and sexually explicit images aren't allowed anywhere on Sorevya, private photos included.
 * Plug an automatic detector in here (e.g. Hive, AWS Rekognition, Sightengine) to return 'rejected' for nudity.
 * Until one is connected, PHOTO_REVIEW decides which uploads wait for a moderator before anyone else sees them:
 * 'private' (default) = private photos and ad photos, 'all' = everything, 'none' = nothing (members can still report).
 */
export async function scanImage(_data: Buffer, kind: MediaKind): Promise<ScanVerdict> {
  if (config.PHOTO_REVIEW === "all") return "review";
  if (config.PHOTO_REVIEW === "private" && (kind === "private" || kind === "listing")) return "review";
  return "live";
}
