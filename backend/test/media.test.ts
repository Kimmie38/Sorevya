import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";

process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";
const { processImage } = await import("../src/lib/media.ts");

test("uploads are converted to WebP with location metadata removed", async () => {
  const jpg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#9c0cb4" } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Make: "Phone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } } as never })
    .toBuffer();
  assert.ok((await sharp(jpg).metadata()).exif, "fixture has EXIF");
  const out = await processImage(jpg);
  const meta = await sharp(out.data).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined);
  assert.equal(out.width, 2048);
});

test("non-images are rejected", async () => {
  await assert.rejects(processImage(Buffer.from("<script>alert(1)</script>")), /isn't a photo/);
});
