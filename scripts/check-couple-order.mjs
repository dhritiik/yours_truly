// Self-check for src/lib/coupleOrder.ts. Run: node scripts/check-couple-order.mjs
import assert from "node:assert/strict";
const { coupleOrder } = await import("../src/lib/coupleOrder.ts");

const couple = { bride: "Meher", groom: "Arjun", bride_parents: "BP", groom_parents: "GP", blessing_families: ["BF", "GF", "Friends"] };
const read = (c, usual) => { const { first, second, families } = coupleOrder(c, usual); return [first.name, first.parents, first.childOf, second.name, ...families.map((f) => `${f.adj}:${f.name}`)]; };
const brideFirst = ["Meher", "BP", "Daughter of", "Arjun", "bride-family:BF", "groom-family:GF", "undefined:Friends"];
const groomFirst = ["Arjun", "GP", "Son of", "Meher", "groom-family:GF", "bride-family:BF", "undefined:Friends"];

assert.deepEqual(read(couple), brideFirst, "invitations from before the setting stay as they are");
assert.deepEqual(read({ ...couple, first: "groom" }), groomFirst);
assert.deepEqual(read(couple, "groom"), groomFirst, "a template's own order");
assert.deepEqual(read({ ...couple, first: "bride" }, "groom"), brideFirst, "the choice beats the template");
assert.deepEqual(couple.blessing_families, ["BF", "GF", "Friends"], "the stored list is not touched");
assert.deepEqual(coupleOrder({ bride: "A", groom: "B", first: "groom" }).families, []);
console.log("couple order ok");
