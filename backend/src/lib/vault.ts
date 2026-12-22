import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.js";

/**
 * Encrypted, short-lived storage for ID images that a moderator must review.
 * AES-256-GCM with AGE_REVIEW_KEY. Files are deleted as soon as the check is decided,
 * and a cleanup job removes anything older than 7 days.
 */
const dir = path.resolve(config.STORAGE_DIR, "review");

function key() {
  const k = Buffer.from(config.AGE_REVIEW_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("AGE_REVIEW_KEY must be 32 bytes, base64 encoded (openssl rand -base64 32)");
  return k;
}

export type ReviewBundle = { document: Buffer; frames: Buffer[] };

const pack = (b: ReviewBundle) => {
  const parts = [b.document, ...b.frames];
  const header = Buffer.alloc(4 + parts.length * 4);
  header.writeUInt32BE(parts.length, 0);
  parts.forEach((p, i) => header.writeUInt32BE(p.length, 4 + i * 4));
  return Buffer.concat([header, ...parts]);
};

const unpack = (buf: Buffer): ReviewBundle => {
  const n = buf.readUInt32BE(0);
  let off = 4 + n * 4;
  const parts: Buffer[] = [];
  for (let i = 0; i < n; i++) {
    const len = buf.readUInt32BE(4 + i * 4);
    parts.push(buf.subarray(off, off + len));
    off += len;
  }
  return { document: parts[0], frames: parts.slice(1) };
};

export function encrypt(plain: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

export function decrypt(blob: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key(), blob.subarray(0, 12));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

const fileFor = (checkId: string) => {
  if (!/^[0-9a-f-]{36}$/.test(checkId)) throw new Error("bad id");
  return path.join(dir, `${checkId}.bin`);
};

export async function storeForReview(checkId: string, bundle: ReviewBundle) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(fileFor(checkId), encrypt(pack(bundle)), { mode: 0o600 });
  return `review/${checkId}.bin`;
}

export async function readForReview(checkId: string) {
  return unpack(decrypt(await readFile(fileFor(checkId))));
}

export const deleteReview = (checkId: string) => rm(fileFor(checkId), { force: true });
