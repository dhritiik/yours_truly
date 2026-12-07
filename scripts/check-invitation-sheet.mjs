// Self-check for src/lib/invitationSheet.ts. Run: node scripts/check-invitation-sheet.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// Resolve the app's "@/…" alias and extensionless imports to src/*.ts.
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(new URL(`${spec.slice(2)}.ts`, src).href, ctx);
    return next(spec, ctx);
  },
});

const {
  applyInvitationSheet, parseSheetDate, parseSheetTime, formatDateDisplay, formatTimeDisplay, parseColours,
} = await import(pathToFileURL(fileURLToPath(new URL("invitationSheet.ts", new URL("lib/", src)))).href);

// ── Dates & times ──
assert.deepEqual(parseSheetDate("14/02/2027"), { y: 2027, m: 2, d: 14 });
assert.deepEqual(parseSheetDate("8-3-27"), { y: 2027, m: 3, d: 8 });
assert.deepEqual(parseSheetDate("2027-02-14"), { y: 2027, m: 2, d: 14 });
assert.deepEqual(parseSheetDate("8th March 2027"), { y: 2027, m: 3, d: 8 });
assert.deepEqual(parseSheetDate("Sunday, March 8, 2027"), { y: 2027, m: 3, d: 8 });
assert.deepEqual(parseSheetDate("46432"), { y: 2027, m: 2, d: 14 }, "Excel serial");
assert.equal(parseSheetDate("31/02/2027"), null, "impossible date");
assert.equal(parseSheetDate("soon"), null);
assert.equal(formatDateDisplay({ y: 2027, m: 3, d: 8 }), "Monday, 8th March");
assert.equal(formatDateDisplay({ y: 2027, m: 3, d: 11 }), "Thursday, 11th March");
assert.equal(formatDateDisplay({ y: 2027, m: 3, d: 22 }), "Monday, 22nd March");

assert.deepEqual(parseSheetTime("7:30 PM"), { h: 19, min: 30 });
assert.deepEqual(parseSheetTime("7 pm"), { h: 19, min: 0 });
assert.deepEqual(parseSheetTime("12 am"), { h: 0, min: 0 });
assert.deepEqual(parseSheetTime("19:00"), { h: 19, min: 0 });
assert.deepEqual(parseSheetTime("0.75"), { h: 18, min: 0 }, "Excel time fraction");
assert.equal(parseSheetTime("7"), null, "bare hour is ambiguous");
assert.equal(parseSheetTime("13 pm"), null);
assert.equal(formatTimeDisplay({ h: 0, min: 5 }), "12:05 AM");
assert.equal(formatTimeDisplay({ h: 12, min: 0 }), "12:00 PM");

// ── Colours ──
assert.deepEqual(parseColours("Yellow, mustard & #f59e0b"), { hex: ["#FACC15", "#D4A017", "#F59E0B"], unknown: [] });
assert.deepEqual(parseColours("shades of pink; tangerine dream").unknown, ["tangerine dream"]);

// ── The real Customer-Details-Form.xlsx, answers filled with its examples ──
const { readFileSync } = await import("node:fs");
const form = JSON.parse(readFileSync(new URL("fixtures/customer-form-filled.json", import.meta.url), "utf8"));
const answer = (label, value) => {
  const copy = structuredClone(form);
  const row = copy[0].rows.find((r) => r[1].startsWith(label));
  assert.ok(row, `fixture has "${label}"`);
  row[3] = value;
  return copy;
};
// Set an answer inside one event section (labels repeat per event).
const eventAnswer = (sheets, eventNo, label, value) => {
  const rows = sheets[0].rows;
  const start = rows.findIndex((r) => r[1].startsWith(`EVENT ${eventNo} `));
  rows.slice(start + 1).find((r) => r[1].startsWith(label))[3] = value;
  return sheets;
};

const current = {
  wedding_id: "c1", slug: "", template_id: "RoyalInvites_v1",
  couple: { bride: "Old", groom: "Old", blessing_families: ["Old bride fam", "Old groom fam"] },
  assets: { hero_image: "/hero.webp", logo_image: "/logo.webp" },
  events: [
    { event_id: "e1", event_name: "Haldi", timestamp: "", time_display: "", date_display: "", location_details: "Old venue", maps_url: "", description: "Custom words", isDescriptionCustomized: true, ambient_effect: "stars", dress_code: { enabled: true, shades: ["#000000"], title_size: 80 } },
    { event_id: "e2", event_name: "Mehendi", timestamp: "", time_display: "", date_display: "", location_details: "", maps_url: "", description: "" },
  ],
  theme_texts: { closing_message: { text: "old", fontFamily: "font-serif", fontSize: "text-xl", color: "text-gold", isItalic: false } },
  created_at: "",
};

const r = applyInvitationSheet(form, current);
assert.deepEqual(r.errors, [], r.errors.join("\n"));
assert.equal(r.wedding.couple.bride, "Saloni Shah");
assert.equal(r.wedding.couple.bride_parents, "Mr. Rajesh Shah & Mrs. Meena Shah");
assert.equal(r.wedding.couple.groom_parents, "Mr. Anil Mehta & Mrs. Rekha Mehta");
assert.deepEqual(r.wedding.couple.blessing_families, ["Late Smt. Kamla Shah & Shri Mohanlal Shah", "Shri Ramesh Mehta & Smt. Sushila Mehta"]);
assert.deepEqual(r.wedding.couple.signoff_names, ["The Shah & Mehta Families"]);
assert.equal(r.wedding.religious_header, "|| Shree Ganeshay Namah ||");
assert.equal(r.wedding.occasion_label, "Wedding ceremony");
assert.deepEqual(r.wedding.theme_texts.closing_message,
  { text: "Your presence is our blessing", fontFamily: "font-serif", fontSize: "text-xl", color: "text-gold", isItalic: false, isCustomized: true },
  "closing text replaced, its styling kept");
assert.deepEqual(r.customer, {
  bride_name: "Saloni Shah", groom_name: "Jay Mehta", contact_name: "Rajesh Shah",
  contact_phone: "+91 98765 43210", contact_email: "name@example.com", wedding_date: "2026-11-14",
});
assert.equal(r.wedding.end_date, "16/11/2026", "end date with a note in brackets");
assert.equal(r.wedding.rsvp_enabled, true);

assert.deepEqual(r.wedding.events.map((e) => e.event_name), ["Haldi", "Sangeet", "Marriage", "Reception"], "blank extra events skipped");
const [haldi, sangeet] = r.wedding.events;
assert.equal(haldi.event_id, "e1", "matching event keeps its id (guest seats)");
assert.equal(haldi.description, "Custom words", "customised description kept when answer blank");
assert.equal(sangeet.isDescriptionCustomized, false, "new event gets the default description");
assert.ok(sangeet.description.length > 0);
assert.equal(haldi.date_display, "Friday, 13th November");
assert.equal(haldi.time_display, "10:00 AM");
assert.equal(haldi.location_details, "The Leela Palace, Lake Pichola, Udaipur, Rajasthan 313001");
assert.equal(haldi.parking_note, "Valet parking available");
assert.deepEqual(haldi.dress_code, {
  enabled: true, shades: ["#FACC15", "#D4A017", "#F59E0B"], title_size: 80, label: "Dresscode",
  theme: "Shades of Yellow", note: "Kurta for men · Saree / lehenga for women",
}, "dress code filled, size settings kept");
assert.ok(r.wedding.events.every((e) => e.ambient_effect === "petals"), "falling effect applied to all events");
assert.equal(haldi.image_url, undefined, "photos not imported");
assert.ok(r.warnings.some((w) => w.startsWith("Photos and media aren't imported") && w.includes("couple.jpg")));
assert.ok(r.warnings.some((w) => w.includes('"Mehendi"')), "removed event is reported");
assert.ok(r.warnings.some((w) => w.includes("Preferred design")));
assert.ok(r.warnings.some((w) => w.includes("Special requests")));
assert.ok(!r.warnings.some((w) => w.includes("Name order")), "bride first needs no warning");

assert.equal(r.wedding.story_enabled, true);
assert.equal(r.wedding.story_heading, "Our Story / How We Met");
assert.deepEqual(r.wedding.story_cards.map((c) => [c.date, c.title, c.description]), [["June 2019", "The First Hello", "We met at a friend's wedding…"]]);
assert.equal(current.couple.bride, "Old", "input draft not mutated");

// Sub-heading: "Sangeet" + "Dinner & Dancing" → group above name.
const sub = applyInvitationSheet(eventAnswer(structuredClone(form), 2, "Sub-heading", "Dinner & Dancing"), current);
assert.equal(sub.wedding.events[1].event_group, "Sangeet");
assert.equal(sub.wedding.events[1].event_name, "Dinner & Dancing");

// Blank form: nothing changes, required answers listed.
const blank = structuredClone(form);
blank[0].rows.slice(4).forEach((row) => { if (row[0]) row[3] = ""; });
const b = applyInvitationSheet(blank, current);
assert.deepEqual(b.errors, []);
assert.deepEqual(b.wedding, current, "blank answers change nothing");
assert.ok(b.warnings.some((w) => w.includes("Required answers left blank")));

// ── Errors block ──
let bad = answer("Contact email", "not-an-email");
bad[0].rows.find((r) => r[1].startsWith("Main wedding date"))[3] = "next spring";
bad[0].rows.find((r) => r[1].startsWith("Show RSVP"))[3] = "maybe";
bad[0].rows.find((r) => r[1].startsWith("Falling effect"))[3] = "confetti";
bad = eventAnswer(bad, 1, "Date", "13/13/2026");
bad = eventAnswer(bad, 2, "Google Maps link", "near the lake");
bad = eventAnswer(bad, 5, "Venue name", "Somewhere"); // extra event with answers but no name
const e = applyInvitationSheet(bad, current);
assert.equal(e.errors.length, 7, e.errors.join("\n"));
assert.equal(applyInvitationSheet([{ name: "Guest List", rows: [["Name", "Haldi"]] }], current).errors.length, 1, "wrong file");
assert.equal(applyInvitationSheet(answer("Name order on invite", "Groom first"), current).warnings.some((w) => w.includes("Name order")), true);

console.log("invitationSheet ok");
