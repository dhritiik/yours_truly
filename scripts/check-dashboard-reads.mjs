// Self-check for the dashboard's Firestore reads and writes: Publish, guest edits, reports.
// Runs the real code (src/lib/*, useInvitationStore) on an in-memory Firestore.
// Run: node scripts/check-dashboard-reads.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const src = new URL("../src/", import.meta.url);
const js = (code) => ({ format: "module", shortCircuit: true, source: code });
const STUBS = {
  "stub:firebase": "export const db = {};",
  "stub:auth": "export const getAuth = () => ({ currentUser: null });",
  // Just enough React to call one hook again and again, like a re-rendering component.
  "stub:react": `
    let slots = [], i = 0;
    export const begin = () => { i = 0; };
    const slot = (init) => { const n = i++; if (!(n in slots)) slots[n] = init(); return [slots, n]; };
    export const useState = (v) => { const [s, n] = slot(() => v); return [s[n], (x) => { s[n] = typeof x === "function" ? x(s[n]) : x; }]; };
    export const useRef = (v) => { const [s, n] = slot(() => ({ current: v })); return s[n]; };
    export const useCallback = (f) => f;
    export const useEffect = (f) => { slot(() => (f(), true)); };`,
};
registerHooks({
  resolve(spec, ctx, next) {
    const stub = { "@/lib/firebase": "stub:firebase", "firebase/auth": "stub:auth", react: "stub:react" }[spec];
    if (stub) return { url: stub, shortCircuit: true };
    if (spec === "firebase/firestore") return next(new URL("fixtures/fake-firestore.mjs", import.meta.url).href, ctx);
    if (spec.startsWith("@/")) return { url: new URL(`${spec.slice(2)}.ts`, src).href, shortCircuit: true };
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url in STUBS) return js(STUBS[url]);
    if (!url.startsWith(src.href)) return next(url, ctx);
    return js(ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX },
    }).outputText);
  },
});
globalThis.document = { addEventListener() {}, removeEventListener() {}, visibilityState: "visible" };

const { store, fake } = await import("./fixtures/fake-firestore.mjs");
const { begin } = await import("react");
const { useInvitationStore } = await import("@/hooks/useInvitationStore");
const G = await import("@/lib/guestService");
const R = await import("@/lib/reportService");

const ID = "c1", END = "31/12/2099", N = 350;
const customer = () => store.get(`customers/${ID}`);
const report = (slug = "a-b") => store.get(`wedding_reports/${slug}`);
const pub = (id, slug = "a-b") => store.get(`weddings/${slug}/guests/${id}`);
const pubIds = (slug) => [...store.keys()].filter((k) => k.startsWith(`weddings/${slug}/guests/`));
const reads = async (fn) => { const r = fake.reads; const out = await fn(); return [fake.reads - r, out]; };
const hook = () => { begin(); return useInvitationStore(ID); };
const draft = (patch) => { for (const [k, v] of Object.entries(patch)) hook().updateField(k, v); };
const publish = () => reads(async () => { const r = await hook().publishInvitation(); assert.ok(r.success, r.error); return r; });
/** What fn writes, as { path: sorted field names }. */
const written = async (fn) => { const from = fake.log.length; await fn(); return Object.fromEntries(fake.log.slice(from).map(([p, d]) => [p, d && Object.keys(d).sort()])); };

// ── A wedding with 350 guests, never published ──
store.set(`customers/${ID}`, { customer_id: ID });
store.set(`customers/${ID}/invitation/draft`, {
  wedding_id: ID, slug: "a-b", end_date: END, couple: { bride: "A", groom: "B" }, events: [{ event_id: "e1", event_name: "Haldi" }], assets: {},
});
for (let i = 0; i < N; i++) {
  store.set(`customers/${ID}/guests/g${i}`, {
    guest_id: `g${i}`, guest_slug: `guest-${i}`, link_key: `k${i}`, name: `Guest ${i}`, phone_number: "+91999",
    sheet_row: [{ col: "Notes", value: "private" }], event_seats: { e1: 2 }, rsvp_status: "Pending", created_at: `${i}`,
  });
}
hook(); await new Promise((r) => setTimeout(r)); // the draft loads

// ── Publish ──
let [n] = await publish();
assert.ok(n >= N && n <= N + 5, `first publish reads each private guest once, got ${n}`);
assert.equal(pubIds("a-b").length, N);
assert.ok(!("phone_number" in pub("guest-0")) && !("sheet_row" in pub("guest-0")), "private fields never go public");
assert.deepEqual([report().invites, report().pending, report().event_seats.e1], [N, N, 2 * N]);
assert.equal(customer().guests_synced, G.guestsSyncMark("a-b", END));

Object.assign(pub("guest-1"), { rsvp_status: "Accepted", rsvp_updated_at: "t", rsvp_count: 1 });
draft({ occasion_label: "new text" });
[n] = await publish();
assert.ok(n <= 5, `a design-only publish reads no guests, got ${n}`);
assert.equal(store.get("weddings/a-b").occasion_label, "new text", "the design still goes live");
assert.equal(report().invites, N, "report counters survive");

draft({ end_date: "30/12/2099" });
[n] = await publish();
assert.ok(n >= 2 * N, "a new end date syncs every guest");
assert.equal(pub("guest-1").rsvp_status, "Accepted", "RSVP kept");
assert.equal(pub("guest-1").rsvp_count, 1);
assert.equal(report().accepted, 1);
assert.equal(new Date(pub("guest-0").expire_at.ms).getDate(), 30);

// ── Publish writes only what differs from the live docs ──
const DRAFT = `customers/${ID}/invitation/draft`, LIVE = "weddings/a-b", ARCHIVE = "wedding_archives/a-b", REPORT = "wedding_reports/a-b";
const publishedAt = store.get(LIVE).published_at;
// Firestore returns map keys in its own order: that is not a change.
store.set(LIVE, Object.fromEntries(Object.entries(store.get(LIVE)).reverse().map(([k, v]) => [k, k === "couple" ? { groom: v.groom, bride: v.bride } : v])));
let out;
assert.deepEqual(await written(async () => { [, out] = await publish(); }), {}, "nothing changed, nothing written");
assert.equal(out.changed, false);
assert.equal(store.get(LIVE).published_at, publishedAt);

draft({ occasion_label: "newer text", text_colors: { a: "#111111", b: "#222222" } });
assert.deepEqual(await written(async () => { [, out] = await publish(); }), {
  [ARCHIVE]: ["occasion_label", "published_at", "text_colors"], [LIVE]: ["occasion_label", "published_at", "text_colors"], [DRAFT]: ["published_at", "slug"],
}, "only the edited fields go out");
assert.equal(out.changed, true);
assert.equal(store.get(LIVE).published_at, store.get(DRAFT).published_at);

// Removed: a whole field, and one key inside a map.
const { occasion_label: _removed, ...rest } = hook().wedding;
hook().replaceWedding({ ...rest, text_colors: { a: "#111111" } });
await publish();
for (const p of [LIVE, ARCHIVE]) {
  assert.ok(!("occasion_label" in store.get(p)), "a removed field is removed live");
  assert.deepEqual(store.get(p).text_colors, { a: "#111111" });
}

draft({ rsvp_enabled: true });
assert.deepEqual(Object.keys(await written(publish)).sort(), [DRAFT, LIVE], "the archive never has RSVP, so it is not touched");
draft({ events: [{ event_id: "e1", event_name: "Mehndi" }] });
assert.deepEqual((await written(publish))[REPORT], ["event_list", "slug", "updated_at"]);

// The invite docs are saved together or not at all, and the next Publish sends the rest.
draft({ occasion_label: "again" });
const quiet = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
fake.failOn = (p) => p === LIVE;
assert.equal((await quiet(() => hook().publishInvitation())).success, false);
fake.failOn = null;
assert.ok(!("occasion_label" in store.get(ARCHIVE)), "no half-published invite");
await publish();
assert.equal(store.get(LIVE).occasion_label, "again");
assert.equal(store.get(ARCHIVE).occasion_label, "again");

// Another couple's slug is refused before anything is written.
store.set("wedding_archives/taken", { owner_uid: "c2", wedding_id: "c2" });
draft({ slug: "taken" });
assert.match((await hook().publishInvitation()).error, /already in use/);
assert.ok(!store.has("weddings/taken"));
draft({ slug: "a-b" });

// Guests: no end date removes the expiry, and only that; one drifted guest is one write.
const resync = (end) => written(() => G.publishGuestList(ID, "a-b", end));
assert.deepEqual(await resync("30/12/2099"), {}, "a re-sync with nothing to repair writes nothing");
pub("guest-7").name = "Old name";
assert.deepEqual(await resync("30/12/2099"), { "weddings/a-b/guests/guest-7": ["name"] });
draft({ end_date: "" });
// A guest answers while the sync is writing.
fake.failOn = (p) => { if (p.startsWith("weddings/a-b/guests/")) Object.assign(pub("guest-2"), { rsvp_status: "Declined", rsvp_count: 1 }); return false; };
const sent = await written(publish);
fake.failOn = null;
assert.deepEqual(sent["weddings/a-b/guests/guest-2"], ["expire_at"]);
assert.ok(!("expire_at" in pub("guest-0")) && !("expire_at" in store.get(LIVE)));
assert.equal(pub("guest-2").rsvp_status, "Declined", "an RSVP during the sync is kept");
Object.assign(pub("guest-2"), { rsvp_status: "Pending", rsvp_count: 0 }); // the checks below count one answer
draft({ end_date: "30/12/2099" });
await publish();

// ── A sync that fails halfway is repeated, even if the change is undone ──
draft({ end_date: END });
fake.failOn = (p) => p === "weddings/a-b/guests/guest-349";
const realError = console.error; console.error = () => {};
assert.equal((await hook().publishInvitation()).success, false);
console.error = realError; fake.failOn = null;
assert.equal(customer().guests_synced, "");
draft({ end_date: "30/12/2099" });
[n] = await publish();
assert.ok(n >= 2 * N, "syncs again after a failure");

// ── Single guest changes ──
const live = () => ({ slug: hook().wedding.slug, endDate: hook().wedding.end_date, syncMark: customer().guests_synced });
const g5 = store.get(`customers/${ID}/guests/g5`);
[n] = await reads(() => G.saveGuest(ID, { ...g5, name: "Renamed", link_key: "new" }, live(), g5));
assert.equal(n, 0);
assert.deepEqual([pub("guest-5").name, pub("guest-5").link_key], ["Renamed", "new"]);
assert.ok(customer().guests_synced, "an ordinary edit keeps the mark");
[n] = await publish();
assert.ok(n <= 5, "so Publish still skips");

fake.failOn = (p) => p.startsWith("weddings/");
await assert.rejects(G.saveGuest(ID, { ...g5, name: "Half" }, live(), g5));
fake.failOn = null;
assert.equal(store.get(`customers/${ID}/guests/g5`).name, "Renamed", "private and public save together or not at all");

// Edited while the draft has another slug: that write never reached a-b.
draft({ slug: "other" });
const g6 = store.get(`customers/${ID}/guests/g6`);
await G.saveGuest(ID, { ...g6, name: "Moved" }, live(), g6);
assert.equal(customer().guests_synced, "");
draft({ slug: "a-b" });
await publish();
assert.equal(pub("guest-6").name, "Moved", "reverting the slug still syncs the edit");

await G.deleteGuest(ID, g6, live());
assert.equal(pub("guest-6"), undefined);

// ── Guest List subscriptions ──
const listen = (start) => { fake.listeners.length = 0; const got = []; start((x) => got.push(x)); return { got, l: fake.listeners[0] }; };
const snap = (docs, fromCache) => ({ docs: docs.map((d) => ({ data: () => d })), metadata: { fromCache } });
for (const start of [(cb) => G.subscribeToGuests(ID, cb), (cb) => G.subscribeToPublicRsvps("a-b", cb)]) {
  const { got, l } = listen(start);
  l.next(snap([], true));
  assert.equal(got.length, 0, "a list from the browser cache is not shown as the truth");
  l.next(snap([], false));
  l.next(snap([], true)); // went offline later: keep following local edits
  assert.equal(got.length, 2);
}
const [answered, counts] = await reads(() => R.recountGuests(ID, "a-b"));
assert.equal(answered, N - 1 + 1, "Refresh reads each guest once + one answer");
assert.deepEqual([counts.invites, counts.accepted, counts.pending], [N - 1, 1, N - 2]);

// ── Delete data, then publish again ──
await R.deleteCustomerData({ customer_id: ID, invitation_slug: "a-b" }, false);
assert.equal(report().final, true);
assert.equal(pubIds("a-b").length, 0);
assert.equal(customer().guests_synced, "");
await publish();
assert.equal(report().final, false);

console.log("dashboard reads OK");
process.exit(); // the draft's save timer is still waiting
