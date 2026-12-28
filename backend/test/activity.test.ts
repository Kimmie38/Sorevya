import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

const { AREAS, areaOf, createThrottle, KINDS } = await import("../src/lib/activity.ts");
const { bucketStarts, toSeries } = await import("../src/lib/analytics.ts");

test("every tracked kind belongs to a known area", () => {
  for (const k of KINDS) assert.ok(AREAS.includes(areaOf(k)), k);
});

test("repeats count once per window, and a flood can't grow memory", () => {
  const first = createThrottle(1000, 2);
  assert.equal(first("a", 0), true);
  assert.equal(first("a", 999), false);
  assert.equal(first("a", 1000), true);
  assert.equal(first("b", 1000), true);
  assert.equal(first("c", 1001), false); // full
  assert.equal(first("c", 2000), true); // old entries cleared
});

test("chart days have no gaps, even over the October clock change", () => {
  assert.deepEqual(bucketStarts("2026-10-24", "2026-10-27", "day"), ["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]);
  assert.deepEqual(bucketStarts("2026-12-07", "2026-12-22", "week"), ["2026-12-07", "2026-12-14", "2026-12-21"]);
});

test("quiet days are zero, not missing", () => {
  const days = ["2026-12-20", "2026-12-21", "2026-12-22"];
  assert.deepEqual(toSeries(days, [{ bucket: "2026-12-21", kind: "messages.sent", n: 4 }, { bucket: "2025-01-01", kind: "messages.sent", n: 9 }]), { "messages.sent": [0, 4, 0] });
});
