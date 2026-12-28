import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

const { ruleCheck } = await import("../src/lib/moderation.ts");
const { suggest } = await import("../src/lib/matching.ts");
const { formEncode, verifyWebhook } = await import("../src/lib/stripe.ts");
const { hostShare, PRODUCTS } = await import("../src/lib/payments.ts");

test("AI moderator: threats and violent language are blocked", () => {
  for (const t of ["I'm going to kill you", "i know where you live", "kys", "I will stab you"]) assert.equal(ruleCheck(t, "message").action, "block", t);
  assert.equal(ruleCheck("I'm going to punch you", "message").action, "flag");
});

test("AI moderator: everyday chat is fine", () => {
  for (const t of ["Fancy a coffee on Saturday?", "That film killed me 😂", "I'm 5 minutes away", "My analysis of the match was spot on", "Cocktails at 8?"])
    assert.equal(ruleCheck(t, "message").action, "allow", t);
});

test("AI moderator: ads can't sell sex or take payment off the app", () => {
  assert.equal(ruleCheck("Escort available, incalls only", "listing").action, "block");
  assert.equal(ruleCheck("Wedding photographer, message me here for prices", "listing").action, "allow");
  assert.equal(ruleCheck("Pay me via bank transfer before we meet", "listing").action, "block");
  assert.equal(ruleCheck("Pay me via bank transfer", "message").action, "flag");
  assert.equal(ruleCheck("send me £50 on cashapp", "paid_chat").action, "block");
});

test("AI moderator: explicit content is blocked, including private messages", () => {
  assert.equal(ruleCheck("send nudes", "message").action, "block");
  assert.equal(ruleCheck("I'm 16 years old", "message").categories.includes("minor"), true);
});

const base = {
  accountType: "single" as const, age: 30, gender: "woman", orientation: "straight", interestedIn: ["singles"], ageMin: 25, ageMax: 40,
  interests: ["Hiking", "Coffee"], lookingFor: ["Dating"], connectionTypes: ["Dating"], languages: ["English", "Yoruba"],
};
const cand = { ...base, gender: "man", km: 10, verified: true, online: false, sponsored: false };

test("matching: within 100 km, both ways on age, account type and orientation", () => {
  const s = suggest(base, cand, 100);
  assert.ok(s && s.score > 50);
  assert.equal(suggest(base, { ...cand, km: 150 }, 100), null);
  assert.equal(suggest(base, { ...cand, age: 50 }, 100), null);
  assert.equal(suggest(base, { ...cand, ageMin: 35 }, 100), null);
  assert.equal(suggest(base, { ...cand, gender: "woman" }, 100), null); // straight woman & woman
  assert.ok(suggest({ ...base, orientation: "bisexual" }, { ...cand, gender: "woman", orientation: "lesbian" }, 100));
  assert.equal(suggest(base, { ...cand, accountType: "couple" }, 100), null); // she only wants singles
  assert.ok(suggest({ ...base, interestedIn: ["singles", "couples"] }, { ...cand, accountType: "couple", interestedIn: ["singles"] }, 100));
  // Friendship-only ignores orientation
  assert.ok(suggest({ ...base, connectionTypes: ["Friendship"] }, { ...cand, gender: "woman", connectionTypes: ["Friendship"] }, 100));
  // Orientation not shared: not used
  assert.ok(suggest({ ...base, orientation: null }, { ...cand, gender: "woman", orientation: null }, 100));
  assert.ok(s!.reasons.some((r) => r.includes("Yoruba")));
});

test("stripe: form encoding and webhook signatures", () => {
  assert.equal(formEncode({ a: 1, line_items: [{ price_data: { currency: "gbp" } }], expand: ["x"] }).join("&"), "a=1&line_items%5B0%5D%5Bprice_data%5D%5Bcurrency%5D=gbp&expand%5B0%5D=x");
  const raw = Buffer.from('{"id":"evt_1"}');
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", "whsec_test").update(`${t}.${raw}`).digest("hex");
  assert.equal(verifyWebhook(raw, `t=${t},v1=${sig}`, "whsec_test"), true);
  assert.equal(verifyWebhook(raw, `t=${t},v1=${sig}`, "whsec_other"), false);
  assert.equal(verifyWebhook(raw, `t=${t - 1000},v1=${sig}`, "whsec_test"), false);
  assert.equal(verifyWebhook(Buffer.from("{}"), `t=${t},v1=${sig}`, "whsec_test"), false);
});

test("payments: prices and host share", () => {
  assert.equal(PRODUCTS.premium.pence, 1499);
  assert.equal(PRODUCTS.premium_shared.pence, 1999);
  assert.equal(hostShare(10), 70); // 10 credits × 10p, less 30%
});

test("web push: payload decrypts on the browser side (RFC 8291) and VAPID token verifies", async () => {
  const { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } = await import("node:crypto");
  const { encryptPayload, vapidHeader } = await import("../src/lib/push.ts");
  // The browser's keys
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  const body = encryptPayload(Buffer.from('{"title":"Sorevya"}'), ua.getPublicKey().toString("base64url"), auth.toString("base64url"));
  // Decrypt like a browser would
  const salt = body.subarray(0, 16);
  const idlen = body.readUInt8(20);
  const asPublic = body.subarray(21, 21 + idlen);
  const shared = ua.computeSecret(asPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, auth, keyInfo, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const data = body.subarray(21 + idlen);
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  assert.equal(plain.subarray(0, plain.length - 1).toString(), '{"title":"Sorevya"}');
  assert.equal(plain[plain.length - 1], 2);

  // VAPID: sign with a fresh key pair, verify with the public key
  const server = createECDH("prime256v1");
  server.generateKeys();
  const pub = server.getPublicKey().toString("base64url");
  const header = vapidHeader("https://fcm.googleapis.com/fcm/send/abc", pub, server.getPrivateKey().toString("base64url"), "mailto:test@sorevya.test");
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
  assert.equal(k, pub);
  const [h, p, sig] = token.split(".");
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  const raw = server.getPublicKey();
  const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") }, format: "jwk" });
  assert.equal(verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")), true);
});
