// Self-check for src/lib/invitationText.ts. Run: node scripts/check-invitation-text.mjs
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve: (spec, ctx, next) => next(spec.startsWith("@/") ? new URL(`${spec.slice(2)}.ts`, src).href : spec, ctx),
});
const { eventColors, fieldIds, textFields, wordingFields } = await import("../src/lib/invitationText.ts");

const ev = (id, o = {}) => ({ event_id: id, event_name: id, date_display: "1 May", time_display: "7 PM", location_details: "Hall, City", description: "", ...o });
const w = {
  couple: { bride: "Palak", groom: "Jay" },
  events: [ev("a", { event_group: "Day 1" }), ev("b", { event_group: "Day 1" }), ev("c")],
  story_cards: [{ id: "s1", date: "2019", image_url: "", description: "Met" }, { id: "s2", date: "2020", image_url: "", description: "" }],
};
const sel = (key, item, text = "") => ({ key, item, text });
const edit = (key, value, item, n = 0) => textFields(w, sel(key, item))[n].set(value);

// Every field reads back what was typed, exactly, including when emptied, and never stores undefined (Firestore refuses it).
const ITEM = { event: "a", story: "s1", dress: "a", countdown: "a", hero: "a", date: "a" };
for (const key of ["hero-names", "bride-name", "groom-name", "bride-parents", "groom-parents", "families", "signoff", "love", "love-heading", "religious-header", "blessing-intro",
  "main-invite", "closing-message", "story-heading", "story-date", "story-title", "story-text", "event-group", "event-name", "event-when", "event-venue",
  "event-description", "event-parking", "dress-code", "countdown-event", "hero-date", "hero-venue", "invite-line", "occasion-line", "footer-blessing"]) {
  const s = sel(key, ITEM[key.split("-")[0]], "shown");
  const fields = textFields(w, s);
  assert.ok(fields.length, key);
  assert.deepEqual(fields.map((f) => f.id), fieldIds(key), key);
  fields.forEach((f, i) => {
    for (const typed of ["New text", "ends with space ", "two\nlines\n", ""]) {
      const next = f.set(typed);
      assert.equal(textFields(next, s)[i].value, typed, `${f.id}: "${typed}"`);
      assert.deepEqual(JSON.parse(JSON.stringify(next)), next, `${f.id} stores undefined`);
    }
  });
}

// One family's name leaves the other alone, also on a draft that has none yet.
assert.deepEqual(edit("groom-family", "Patel").couple.blessing_families, ["The Bride's Family", "Patel"]);
// A group heading renames the group for all its events; an event's own text changes only that event.
assert.deepEqual(edit("event-group", "Friday", "a b").events.map((e) => e.event_group), ["Friday", "Friday", undefined]);
assert.deepEqual(edit("event-name", "Haldi", "b").events.map((e) => e.event_name), ["a", "Haldi", "c"]);
assert.deepEqual(edit("story-text", "Hi", "s2").story_cards.map((c) => c.description), ["Met", "Hi"]);
// Deleted event, or a part filled in per guest: nothing to edit.
assert.deepEqual([textFields(w, sel("event-name", "gone")), textFields(w, sel("guest-name"))], [[], []]);
// The template's own wording is offered until it is changed; changed lines stay listed.
assert.equal(textFields(w, sel("invite-line", undefined, "We cordially invite"))[0].value, "We cordially invite");
const worded = edit("invite-line", "Please join us,");
assert.deepEqual(wordingFields(worded, sel("rsvp-title", undefined, "RSVP")).map((f) => f.value), ["Please join us,", "RSVP"]);

// Emptied stays empty; only the reset brings back the template's own wording, and leaves the other lines alone.
const blank = textFields(worded, sel("rsvp-title"))[0].set("");
assert.equal(textFields(blank, sel("rsvp-title", undefined, "RSVP"))[0].value, "");
assert.deepEqual(textFields(blank, sel("rsvp-title"))[0].reset().wording, worded.wording);
assert.equal(textFields(w, sel("rsvp-title"))[0].reset, undefined);

// Every data-adj in the code is either editable text or known to have none.
const NO_TEXT = ["guest-line", "guest-name", "hero-guest", "event-seats", "countdown", "rsvp-text", "rsvp-buttons", "hero-logo", "footer-logo", "ampersand", "flute", "event-flower"];
const files = [...readdirSync(new URL("templates/", src)).map((f) => `templates/${f}`), ...["StorySection", "RsvpSection", "DressCodeBlock"].map((f) => `components/${f}.tsx`)];
for (const f of files.filter((f) => f.endsWith(".tsx")))
  for (const [, key] of readFileSync(new URL(f, src), "utf8").matchAll(/adj="([a-z-]+)"/g))
    assert.ok(fieldIds(key).length || NO_TEXT.includes(key) || key.endsWith("-art"), `${f}: ${key}`);

// The editor offers a colour for exactly the event lines each template has ("-bg" aside; the day on RoyalBaraat's road is desktop-only).
for (const f of readdirSync(new URL("templates/", src)).filter((f) => f.endsWith(".tsx"))) {
  const code = readFileSync(new URL(`templates/${f}`, src), "utf8");
  const has = new Set([...code.matchAll(/data-adj="(event-[a-z]+|flip-hint)"/g)].map((m) => m[1]).filter((k) => !/-(art|card|flower|day)$/.test(k)).concat("dress-code"));
  const offered = new Set(eventColors(f.replace(".tsx", "")).map(([k]) => k).filter((k) => !k.endsWith("-bg")));
  assert.deepEqual([...offered].sort(), [...has].sort(), f);
  assert.ok(code.includes("data-panel"), `${f}: no data-panel, so its event cards cannot be lengthened`);
}
console.log("invitation text ok");
