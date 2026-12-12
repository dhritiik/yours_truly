// Builds a 350-guest test sheet covering every combination of 5 events, with
// mixed seat values and awkward names, for the Guest List import.
// Run: node scripts/make-test-guests.mjs  → scripts/fixtures/test-350-guests.xlsx
// Prints the totals the dashboard should show after importing it.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(new URL(`${spec.slice(2)}.ts`, src).href, ctx);
    return next(spec, ctx);
  },
});
const { buildXlsx } = await import(new URL("lib/xlsxWriter.ts", src).href);
const { parseSeatCell } = await import(new URL("lib/csvImporter.ts", src).href);

// The fresh invite must have events with exactly these names (import Step 1).
const EVENTS = ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception"];
const TOTAL = 350;
const NO_EVENTS = 5; // guests invited to nothing (edge case)

// Every spelling the importer accepts, invited and not invited.
const YES = ["Y", "2", "3", "4", "Family", "1", "5", "yes", "x", "✓", "FAMILY", " 2 ", "6", "true"];
const NO = ["", "-", "N", "no", "0", "–"];

const FIRST = ["Aarav", "Diya", "Kabir", "Meera", "Rohan", "Ananya", "Vihaan", "Isha", "Arjun", "Saanvi",
  "Reyansh", "Kiara", "Aditya", "Myra", "Vivaan", "Tara", "Ishaan", "Riya", "Dhruv", "Anika",
  "Kunal", "Pooja", "Nikhil", "Sneha", "Yash"];
const LAST = ["Shah", "Patel", "Mehta", "Desai", "Iyer", "Kapoor", "Reddy", "Joshi", "Nair", "Gupta",
  "Bose", "Malhotra", "Chopra", "Trivedi"];

// Names that stress slugs, de-duplication, CSV quoting and trimming.
const ODD = {
  10: "Priya Shah", 11: "Priya Shah", 12: "Priya Shah",          // → priya-shah, -2, -3
  20: "Zoë D'Souza", 21: "Dr. R. Menon", 22: "Mehta, Rohan",       // accent, dots, comma
  23: "राहुल शर्मा", 24: "सीमा",                                       // no latin letters → "guest", "guest-2"
  25: "  Anita   Rao  ", 26: "O'Brien-Kapoor", 27: "Nani 🌸",
  28: "Shri Ramakrishnan Venkataraman Subramaniam Iyer (Chennai)",
  29: "PRIYA SHAH",                                                 // same slug, different case → priya-shah-4
};

const header = ["Sr No", "Guest Name", "Phone", "Side", ...EVENTS, "Notes"];
const rows = [header];
for (let i = 0; i < TOTAL; i++) {
  const mask = i < NO_EVENTS ? 0 : ((i - NO_EVENTS) % 31) + 1; // all 31 non-empty event combinations
  const name = ODD[i] ?? `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`;
  const seats = EVENTS.map((_, j) => (mask >> j) & 1 ? YES[(i * 3 + j * 7) % YES.length] : NO[(i + j) % NO.length]);
  rows.push([i + 1, name, i % 4 === 0 ? `98${String(20000000 + i * 7919).slice(0, 8)}` : "",
    i % 2 ? "Bride" : "Groom", ...seats, i % 9 === 0 ? "veg; needs parking" : ""]);
}

const out = new URL("fixtures/test-350-guests.xlsx", import.meta.url);
writeFileSync(out, buildXlsx("Guest List", rows));

// ── Expected numbers after import (same parsing as the app) ──
const guests = rows.slice(1).map((r) => EVENTS.map((_, j) => parseSeatCell(String(r[4 + j]))));
const perEvent = EVENTS.map((e, j) => [e, guests.reduce((n, g) => n + g[j], 0), guests.filter((g) => g[j] > 0).length]);
const combos = new Set(guests.map((g) => g.map((s) => (s > 0 ? 1 : 0)).join("")));
const maxSeatSum = guests.reduce((n, g) => n + Math.max(...g, 0), 0); // Guest List "total seats"

assert.equal(guests.length, TOTAL);
assert.equal(combos.size, 32, "all 31 combinations + invited to nothing");
assert.equal(guests.filter((g) => g.every((s) => s === 0)).length, NO_EVENTS);

console.log(`Wrote ${out.pathname}`);
console.log(`Guests: ${TOTAL} (${NO_EVENTS} invited to no event) · event combinations: ${combos.size}`);
console.log(`Guest List header "total seats": ${maxSeatSum}`);
console.log("Per event (seats / guests invited):");
for (const [e, seats, n] of perEvent) console.log(`  ${e.padEnd(10)} ${String(seats).padStart(4)} seats · ${n} guests`);
