// Self-check for src/lib/layoutAdjust.ts — run: node scripts/check-layout-adjust.mjs
import assert from "node:assert/strict";
import { cleanAdjustment, getAdjustment, layoutCss, setAdjustment, unitPx } from "../src/lib/layoutAdjust.ts";

const T = "RoseCourt_v1";
const at = (l, d, t = T) => getAdjustment(l, t, d, "hero-logo");
assert.equal(layoutCss(undefined, T), "");

// Phone applies everywhere until a bigger device gets its own value; a reset inherits again.
let l = setAdjustment(undefined, T, "phone", "hero-logo", { x: 5, y: -2, s: 1.5 });
assert.deepEqual(at(l, "desktop"), { x: 5, y: -2, s: 1.5 });
l = setAdjustment(l, T, "tablet", "hero-logo", { x: 0, y: 0, s: 1 });
assert.deepEqual([at(l, "phone").s, at(l, "tablet").s, at(l, "desktop").s], [1.5, 1, 1]);
assert.equal(at(setAdjustment(l, T, "tablet", "hero-logo", null), "desktop").s, 1.5);

// Another template keeps its own layout.
assert.deepEqual(at(l, "phone", "LotusLake_v1"), { x: 0, y: 0, s: 1 });
assert.equal(layoutCss(l, "LotusLake_v1"), "");

// Phone rules come first and unwrapped, bigger screens after them in media queries.
const css = layoutCss(l, T);
assert.ok(css.startsWith('[data-adj="hero-logo"]{translate:calc(min(1vw, 4.8px)*5/1.5) calc(min(1vw, 4.8px)*-2/1.5);zoom:1.5}@media (min-width:768px){'), css);

// Pictures sized in % of their card are scaled, everything else zoomed.
assert.equal(layoutCss(setAdjustment(undefined, T, "phone", "event-art", { x: 3, y: 0, s: 2 }), T), '[data-adj="event-art"]{translate:calc(min(1vw, 4.8px)*3) calc(min(1vw, 4.8px)*0);scale:2}');

// Nothing but known-shape keys and in-range numbers reaches the public page's <style>.
assert.equal(layoutCss({ [T]: { phone: { 'x"]{}</style><script>': { x: 1, y: 1, s: 1 } } } }, T), "");
assert.deepEqual(cleanAdjustment({ x: "1;}", y: Infinity, s: 99 }), { x: 0, y: 0, s: 3 });
assert.deepEqual([unitPx(390), unitPx(1280)], [3.9, 4.8]);
console.log("layout adjust ok");
