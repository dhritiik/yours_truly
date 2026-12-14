// Self-check for src/lib/crop.ts and the crop kept in a Cloudinary URL. Run: node scripts/check-crop.mjs
import assert from "node:assert/strict";
import { largestCrop, moveCrop, resizeCrop, WHOLE } from "../src/lib/crop.ts";
import { cldImagePreset, getCrop, isCloudinaryUpload, setCrop } from "../src/lib/cloudinary.ts";

const url = "https://res.cloudinary.com/demo/image/upload/v123/yourstruly/a.jpg";
const c = { x: 0.25, y: 0.5, w: 0.5, h: 0.25 };

// The crop comes first, the size preset after it, so the preset applies to the cropped picture.
const cropped = setCrop(url, c);
assert.equal(cropped, "https://res.cloudinary.com/demo/image/upload/c_crop,g_north_west,w_0.5000,h_0.2500,x_0.2500,y_0.5000/v123/yourstruly/a.jpg");
assert.match(cldImagePreset(cropped, "card"), /\/upload\/c_crop,[^/]+\/f_auto,[^/]+w_800\/v123\/yourstruly\/a\.jpg$/);
assert.deepEqual(getCrop(cropped), c);
// Cropping again replaces the crop; the whole picture is the original URL. Same from a URL the page shows.
assert.equal(setCrop(setCrop(cropped, { ...c, x: 0 }), c), cropped);
for (const u of [cropped, cldImagePreset(cropped, "card")]) assert.equal(setCrop(u, null), url);
assert.equal(setCrop(url, WHOLE), url);
// Uncropped pictures are served exactly as before, and other addresses are left alone.
assert.match(cldImagePreset(url, "logo"), /\/upload\/f_auto,[^/]+w_400\/v123\//);
assert.deepEqual([getCrop(url), isCloudinaryUpload(url), isCloudinaryUpload("/logo_sj.webp"), setCrop("/logo_sj.webp", c)], [null, true, false, "/logo_sj.webp"]);

// Any corner, any drag: stays inside the picture and keeps its shape.
for (const shape of [null, 0.5, 1, 2.4]) for (const right of [true, false]) for (const bottom of [true, false])
  for (const [px, py] of [[-1, -1], [2, 2], [0.5, 0.5], [0.3, 0.9], [0, 1]]) {
    const r = resizeCrop(largestCrop(shape), right, bottom, px, py, shape);
    assert.ok(r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9 && r.w > 0 && r.h > 0, JSON.stringify({ shape, right, bottom, px, py, r }));
    if (shape) assert.ok(Math.abs(r.w / r.h - shape) < 1e-9);
  }
assert.deepEqual(resizeCrop(WHOLE, false, false, 0.25, 0.5, null), { x: 0.25, y: 0.5, w: 0.75, h: 0.5 });
assert.deepEqual([moveCrop(c, 9, -9), moveCrop(c, 0, 0)], [{ ...c, x: 0.5, y: 0 }, c]);
console.log("crop ok");
