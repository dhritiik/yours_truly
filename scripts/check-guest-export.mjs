// Self-check for src/lib/guestExport.ts (+ sheet_row from csvImporter.ts).
// Run: node scripts/check-guest-export.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(new URL(`${spec.slice(2)}.ts`, src).href, ctx);
    return next(spec, ctx);
  },
});
const { parseGuestCsv, buildGuestsFromCsv } = await import(new URL("lib/csvImporter.ts", src).href);
const { buildLinksSheet } = await import(new URL("lib/guestExport.ts", src).href);

const events = [
  { event_id: "e1", event_name: "Haldi" },
  { event_id: "e2", event_name: "Wedding" },
  { event_id: "e3", event_name: "Dinner and Dancing", event_group: "Sangeet" }, // added after the import
];
const link = (g) => `https://x.test/${g.name}`;

// ── Import keeps the whole row, in file order ──
const csv = "1,Guest Name,Phone,Haldi,Wedding,Notes\n7,Priya Shah,98200 11111,Family,-,veg\n8,Ravi Rao,,Y,2,";
const parsed = parseGuestCsv(csv, events.slice(0, 2));
const imported = buildGuestsFromCsv(parsed.rows, parsed.mapping, "w1", parsed.headers)
  .map((g, i) => ({ ...g, guest_id: `g${i}`, rsvp_status: i ? "Accepted" : "Pending" }));
assert.deepEqual(imported[0].sheet_row, [
  { col: "1", value: "7" }, // number-like header stays first
  { col: "Guest Name", value: "Priya Shah", map: "__name__" },
  { col: "Phone", value: "98200 11111" },
  { col: "Haldi", value: "Family", map: "e1" },
  { col: "Wedding", value: "-", map: "e2" },
  { col: "Notes", value: "veg" },
]);
assert.deepEqual(imported[0].event_seats, { e1: 4, e2: 0 });
assert.ok(imported[0].created_at < imported[1].created_at, "created_at keeps file order");

// Edited after import: new name and seats must show, not the imported text.
imported[1] = { ...imported[1], name: "Ravi K. Rao", event_seats: { e1: 3, e2: 2, e3: 1 } };
const manual = { guest_id: "m", name: "Nani", phone_number: "+919999999999", event_seats: { e2: 1 }, rsvp_status: "Declined" };

const rows = buildLinksSheet([...imported, manual], events, link);
assert.deepEqual(rows, [
  ["1", "Guest Name", "Phone", "Haldi", "Wedding", "Notes", "Sangeet · Dinner and Dancing", "Phone (dashboard)", "Invite Link", "RSVP"],
  ["7", "Priya Shah", "98200 11111", 4, "", "veg", "", "", "https://x.test/Priya Shah", "Pending"],
  ["8", "Ravi K. Rao", "", 3, 2, "", 1, "", "https://x.test/Ravi K. Rao", "Accepted"],
  ["", "Nani", "", "", 1, "", "", "+919999999999", "https://x.test/Nani", "Declined"],
]);

// ── Re-importing an export doesn't duplicate or keep stale link columns ──
const again = parseGuestCsv(rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\n"), events);
const reimported = buildGuestsFromCsv(again.rows, again.mapping, "w1", again.headers)
  .map((g) => ({ ...g, rsvp_status: "Pending" }));
const [header2, , , nani] = buildLinksSheet(reimported, events, link);
assert.equal(header2.filter((h) => h === "Invite Link").length, 1);
assert.equal(header2.filter((h) => h === "RSVP").length, 1);
assert.equal(nani[header2.indexOf("Invite Link")], "https://x.test/Nani", "fresh link");
assert.equal(nani[header2.indexOf("Phone (dashboard)")], "+919999999999", "old dashboard phone kept as a sheet column");

// ── Nobody imported: plain name + event columns ──
assert.deepEqual(buildLinksSheet([manual], events, link)[0],
  ["Guest Name", "Haldi", "Wedding", "Sangeet · Dinner and Dancing", "Phone (dashboard)", "Invite Link", "RSVP"]);

console.log("guestExport OK");
