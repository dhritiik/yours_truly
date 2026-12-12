// Self-check for src/lib/templateEvents.ts — run: node scripts/check-template-events.mjs
import assert from "node:assert/strict";
import { getEventDate, getVisibleEvents, groupEvents, getMainEvent, getEventEmblem } from "../src/lib/templateEvents.ts";

const ev = (id, o = {}) => ({ event_id: id, event_name: id, timestamp: "2026-12-12T09:00:00Z", time_display: "7:30 PM", date_display: "Sunday, 8th March", ...o });
const ymdhm = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];

// Dates: no year → first one after the invite was created, never the "added at" timestamp.
assert.deepEqual(ymdhm(getEventDate(ev("a"), "2026-12-12T00:00:00Z")), [2027, 3, 8, 19, 30]);
// A timestamp on the same day supplies the year, even in the past (so it can't restart next year).
assert.equal(getEventDate(ev("a", { timestamp: new Date(2025, 2, 8, 9).toISOString() }), "2026-01-01").getFullYear(), 2025);
assert.deepEqual(ymdhm(getEventDate(ev("a", { date_display: "14 February 2027", time_display: "12:05 am" }))), [2027, 2, 14, 0, 5]);
assert.deepEqual(ymdhm(getEventDate(ev("a", { date_display: "03/04/2027", time_display: "18:30" }))), [2027, 4, 3, 18, 30]);
assert.deepEqual(ymdhm(getEventDate(ev("a", { date_display: "March 8, 2027", time_display: "" }))), [2027, 3, 8, 0, 0]);
for (const bad of ["", "To be announced", "31 February 2027"]) assert.equal(getEventDate(ev("a", { date_display: bad })), null, bad);

// Masking: only events with seats; no guest (or a name-only guest) sees everything.
const all = [ev("haldi"), ev("sangeet"), ev("wedding")];
const ids = (l) => l.map((e) => e.event_id);
assert.deepEqual(ids(getVisibleEvents(all, { event_seats: { haldi: 0, wedding: 2 } })), ["wedding"]);
assert.deepEqual(ids(getVisibleEvents(all, { invited_events: ["sangeet"] })), ["sangeet"]);
assert.equal(getVisibleEvents(all, null).length, 3);
assert.equal(getVisibleEvents(all, { name: "Late guest" }).length, 3);

assert.deepEqual(groupEvents([ev("a", { event_group: "Sangeet" }), ev("b", { event_group: "sangeet " }), ev("c"), ev("d")]).map((g) => g.events.length), [2, 1, 1]);
assert.equal(getMainEvent(all).event_id, "wedding");
assert.equal(getMainEvent([]), undefined);
assert.equal(getEventEmblem(ev("Mehendi Night"), "lotus"), "mehendi");
assert.equal(getEventEmblem(ev("Mehndi"), "lotus"), "mehendi");
assert.equal(getEventEmblem(ev("Mandap Muhurat"), "lotus"), "kalash");
assert.equal(getEventEmblem(ev("Welcome", { event_group: "Reception" }), "lotus"), "jhumar");
assert.equal(getEventEmblem(ev("Ring exchange"), "rose"), "rose");
console.log("template events ok");
