// Self-check for src/lib/textStyle.ts. Run: node scripts/check-text-style.mjs
import assert from "node:assert/strict";
import { getColor, hasColor, setColor, textStyleCss } from "../src/lib/textStyle.ts";

const w = { events: [{ event_id: "e1" }, { event_id: "e_2" }] };
assert.equal(textStyleCss(w), "");

// Event colours belong to one event, the rest to the whole invitation.
const one = setColor(w, "event-name-bg", "e_2", "#FACC15");
assert.deepEqual([getColor(one, "event-name-bg", "e1"), getColor(one, "event-name-bg", "e_2")], [undefined, "#FACC15"]);
assert.equal(textStyleCss(one), '[data-adj="event-name"]:is([data-item~="e_2"],[data-item~="e_2"] *){background:#FACC15!important}');
assert.deepEqual(setColor(w, "event-group", "e1 e_2", "#000000").events.map((e) => e.colors), [{ "event-group": "#000000" }, { "event-group": "#000000" }]);
assert.equal(textStyleCss(setColor(w, "bride-parents", undefined, "#dfa920")), '[data-adj="bride-parents"],[data-adj="bride-parents"] :not([data-adj]){color:#dfa920!important}');

// Back to the design's colour: the key goes, never undefined (Firestore refuses it).
assert.deepEqual(setColor(one, "event-name-bg", "e_2", null).events[1], { event_id: "e_2", colors: {} });

// Nothing but known shapes reaches the public page's <style>.
const bad = { text_colors: { "bride-name": "red}</style>", 'x"]{}': "#000000" }, names_font: 'x"}</style>',
  events: [{ event_id: 'e"]{}', colors: { "event-name": "#000000" } }, { event_id: "e1", colors: { "event-name": "url(x)" } }] };
assert.equal(textStyleCss(bad), "");
assert.match(textStyleCss({ ...w, names_font: "Great Vibes" }), /font-family:"Great Vibes",cursive!important/);
assert.equal(textStyleCss({ ...w, names_font: "Cookie" }), ""); // not in the list
const both = textStyleCss({ ...w, names_font: "Great Vibes", guest_font: "EB Garamond" });
assert.match(both, /\[data-adj="hero-names"\].*font-family:"Great Vibes"/);
assert.match(both, /\[data-adj="guest-name"\].*font-family:"EB Garamond",serif/);
assert.deepEqual(["event-name", "event-card", "event-art", "hero-logo", "main-invite"].map(hasColor), [true, false, false, false, false]);
console.log("text style ok");
