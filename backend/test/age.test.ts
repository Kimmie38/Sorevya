import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
process.env.AGE_REVIEW_KEY = Buffer.alloc(32, 7).toString("base64");

const { decide } = await import("../src/lib/ageDecision.ts");
const { encrypt, decrypt } = await import("../src/lib/vault.ts");

const today = new Date("2026-12-22T12:00:00Z");
const good = {
  document: { kind: "driving_licence", birthDate: "1992-06-14", expiryDate: "2031-01-01", country: "GBR", checks: { birth_date_matches_licence_number: true, not_expired: true }, valid: true },
  liveness: { passed: true },
  face: { passed: true, score: 0.62 },
};

test("everything checks out → passed", () => {
  assert.equal(decide(good, "1992-06-14", today).status, "passed");
});

test("under 18 on the ID → failed, no retry", () => {
  const d = decide({ ...good, document: { ...good.document, birthDate: "2009-01-01" } }, "1990-01-01", today);
  assert.equal(d.status, "failed");
  assert.deepEqual(d.reasons, ["under_18"]);
  assert.equal(d.retry, false);
});

test("photo held up to the camera → failed, can retry", () => {
  const d = decide({ ...good, liveness: { passed: false, reason: "pose_left" } }, "1992-06-14", today);
  assert.equal(d.status, "failed");
  assert.equal(d.retry, true);
});

test("date of birth differs from sign-up, or face unsure → human review", () => {
  assert.equal(decide(good, "1993-06-14", today).status, "review");
  assert.equal(decide({ ...good, face: { passed: false, score: 0.2 } }, "1992-06-14", today).status, "review");
});

test("expired or unreadable ID → retry", () => {
  assert.equal(decide({ ...good, document: { ...good.document, checks: { not_expired: false }, valid: false } }, "1992-06-14", today).reasons[0], "document_expired");
  assert.equal(decide({ ...good, document: { ...good.document, kind: "unknown", birthDate: null } }, "1992-06-14", today).reasons[0], "document_unreadable");
});

test("review images are encrypted and tamper-evident", () => {
  const blob = encrypt(Buffer.from("id-photo"));
  assert.notEqual(blob.toString(), "id-photo");
  assert.equal(decrypt(blob).toString(), "id-photo");
  blob[blob.length - 1] ^= 1;
  assert.throws(() => decrypt(blob));
});
