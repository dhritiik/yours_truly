// Self-check for src/lib/layoutAdjust.ts — run: node scripts/check-layout-adjust.mjs
import assert from "node:assert/strict";
import { cleanAdjustment, getAdjustment, layoutCss, phoneViewport, screenCss, setAdjustment, topLayer, unitPx } from "../src/lib/layoutAdjust.ts";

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

// Brought to the front: above the last one, kept when moved, absent when never asked for.
const front = setAdjustment(undefined, T, "phone", "hero-logo", { x: 0, y: 0, s: 1, z: topLayer(undefined, T) });
assert.deepEqual([at(front, "desktop").z, topLayer(front, T), topLayer(front, "LotusLake_v1")], [1, 2, 1]);
assert.match(layoutCss(front, T), /\[data-adj="hero-logo"\]\{z-index:1\}/);
assert.deepEqual([cleanAdjustment({ z: 999 }).z, "z" in cleanAdjustment({ z: "1;}" })], [15, false]);

// Longer event cards: never shorter than their text, and a bigger screen can go back to the design's length.
let c = setAdjustment(undefined, T, "phone", "event-card", { x: 0, y: 0, s: 1, h: 40 });
assert.match(layoutCss(c, T), /\[data-panel\]::before.*\{--more:calc\(min\(1vw, 4\.8px\)\*40\)\}/);
c = setAdjustment(c, T, "desktop", "event-card", { x: 0, y: 0, s: 1, h: 0 });
assert.match(layoutCss(c, T), /min-width:1024px\)\{\[data-adj="event-card"\]\{--more:calc\(min\(1vw, 4\.8px\)\*0\)/);
assert.deepEqual([cleanAdjustment({ h: -5 }), cleanAdjustment({ h: 999 }).h], [{ x: 0, y: 0, s: 1 }, 200]);
console.log("layout adjust ok");

// Phones use the preview's screen: width always, height once something was adjusted for phones.
assert.deepEqual([phoneViewport(360, true), phoneViewport(430, true)], ["width=390", "width=390"]);
assert.deepEqual([phoneViewport(360, false), phoneViewport(820, true)], Array(2).fill("width=device-width, initial-scale=1"));
assert.ok(screenCss(l, T).includes("--screen-h:844px"));
assert.ok(!screenCss(l, "LotusLake_v1").includes("--screen-h"));
