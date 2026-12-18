import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

const { hashPassword, verifyPassword, newCode, sha256 } = await import("../src/lib/crypto.ts");
const { ageOn } = await import("../src/lib/age.ts");
const { isAllowed } = await import("../src/lib/geo.ts");
const { matchScore } = await import("../src/lib/score.ts");
const ai = await import("../src/lib/ai.ts");

test("passwords hash and verify", async () => {
  const h = await hashPassword("correct horse 1");
  assert.match(h, /^scrypt\$/);
  assert.equal(await verifyPassword("correct horse 1", h), true);
  assert.equal(await verifyPassword("wrong horse 1", h), false);
  assert.equal(await verifyPassword("anything", null), false);
});

test("codes are 6 digits and hashed", () => {
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^\d{6}$/);
  assert.equal(sha256("a").length, 32);
});

test("age is computed on the UK date", () => {
  const today = new Date("2026-12-17T12:00:00Z");
  assert.equal(ageOn("2008-12-17", today), 18);
  assert.equal(ageOn("2008-12-18", today), 17);
  assert.equal(ageOn("1990-01-01", today), 36);
});

test("country rules", () => {
  const gbOnly = { mode: "allowlist" as const, countries: ["GB"], blockUnknown: false };
  assert.equal(isAllowed(gbOnly, "GB"), true);
  assert.equal(isAllowed(gbOnly, "NG"), false);
  assert.equal(isAllowed(gbOnly, null), true);
  assert.equal(isAllowed({ ...gbOnly, blockUnknown: true }, null), false);
  const noNg = { mode: "blocklist" as const, countries: ["NG"], blockUnknown: false };
  assert.equal(isAllowed(noNg, "NG"), false);
  assert.equal(isAllowed(noNg, "US"), true);
  assert.equal(isAllowed({ mode: "off", countries: ["GB"], blockUnknown: true }, "NG"), true);
});

test("match score rewards shared interests and goals", () => {
  const me = { interests: ["Live music", "Travel"], looking_for: ["Dating"] };
  const close = matchScore({ interests: ["Live music", "Travel"], looking_for: ["Dating"], miles: 2, verified: true, online: true }, me);
  const far = matchScore({ interests: ["Books"], looking_for: ["Friendship"], miles: 40, verified: true, online: false }, me);
  assert.ok(close > far);
  assert.ok(close <= 99);
});

test("AI falls back to templates without a key", async () => {
  const o = await ai.openers({ name: "Sam", city: "Leeds", interests: ["Live music", "Travel"], prompts: [] }, "Playful");
  assert.equal(o.length, 3);
  const c = await ai.coach("send me pics");
  assert.equal(c.verdict, "careful");
  const g = await ai.coach("Hey! I saw you love live music, what's the best gig you've been to this year?");
  assert.equal(g.verdict, "great");
});
