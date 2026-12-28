import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";
import { config } from "../config.js";
import { exec, many, one } from "../db.js";

/**
 * Web push to installed apps / browsers. Disabled unless VAPID keys are set.
 * Lock screens are public, so by default the text is discreet ("New message") with no names or content;
 * members can switch previews on in Privacy.
 *
 * Built on Node's own crypto (no library): VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291).
 */
export const pushEnabled = !!(config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY);

const b64u = (b: Buffer) => b.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s, "base64url");

/** Signed VAPID token for one push service (valid 12 hours). */
export function vapidHeader(endpoint: string, publicKey: string, privateKey: string, subject: string, now = Date.now()) {
  const pub = fromB64u(publicKey);
  const key = createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: "jwk",
  });
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${publicKey}`;
}

/** Encrypt a payload for one browser subscription (aes128gcm, single record). */
export function encryptPayload(payload: Buffer, p256dh: string, auth: string, salt = randomBytes(16)) {
  const uaPublic = fromB64u(p256dh);
  const ecdh = createECDH("prime256v1"); // a fresh key pair for every message
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, fromB64u(auth), keyInfo, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

async function deliver(sub: Sub, payload: string, o: { TTL: number; urgency: string }) {
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: vapidHeader(sub.endpoint, config.VAPID_PUBLIC_KEY!, config.VAPID_PRIVATE_KEY!, config.VAPID_SUBJECT),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(o.TTL),
      Urgency: o.urgency,
    },
    body: encryptPayload(Buffer.from(payload), sub.keys.p256dh, sub.keys.auth),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw Object.assign(new Error(`push ${res.status}`), { statusCode: res.status });
}

const DISCREET: Record<string, string> = {
  message: "You have a new message",
  match: "You have a new match 🎉",
  like: "Someone likes you",
  photo_request: "You have a new request",
  photo_granted: "Someone shared something with you",
  moment_like: "Someone liked your moment",
  moment_comment: "New comment on your moment",
  age_check: "Update on your age check",
  community: "New activity in a community",
  listing: "Update on your ad",
  host: "Update on your paid chats",
  payment: "Update on a payment",
  invite: "You've been invited to a shared profile",
  moderation: "A message from the Sorevya team",
};

function urlFor(kind: string, actorId: string | null) {
  if ((kind === "message" || kind === "match" || kind.startsWith("photo_")) && actorId) return `/app/messages?c=${actorId}`;
  if (kind === "like") return "/app/match";
  if (kind === "community") return "/app/communities";
  if (kind === "listing") return "/app/board";
  if (kind === "host" || kind === "payment") return "/app/wallet";
  return "/app";
}

export async function sendPush(userId: string, kind: string, body: string, actorId: string | null) {
  if (!pushEnabled) return;
  const [subs, prefs] = await Promise.all([
    many<{ id: string; endpoint: string; p256dh: string; auth: string }>(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1`, [userId]),
    one<{ previews: boolean; on: boolean }>(`SELECT push_previews AS previews, notify_push AS on FROM privacy WHERE user_id = $1`, [userId]),
  ]);
  if (!subs.length || prefs?.on === false) return;
  const payload = JSON.stringify({
    title: "Sorevya",
    body: prefs?.previews ? body : (DISCREET[kind] ?? "You have a new notification"),
    url: urlFor(kind, actorId),
    tag: kind === "message" && actorId ? `chat-${actorId}` : kind,
  });
  await Promise.all(
    subs.map((s) =>
      deliver({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: kind === "message" ? "high" : "normal" })
        .catch(async (e: { statusCode?: number }) => {
          // Subscription expired or the app was uninstalled
          if (e.statusCode === 404 || e.statusCode === 410) await exec(`DELETE FROM push_subscriptions WHERE id = $1`, [s.id]);
        }),
    ),
  );
}
