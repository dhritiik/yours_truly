/**
 * guestService.ts
 * Firestore CRUD for the guest list.
 *
 * Private path (draft): customers/{customer_id}/guests/{guest_id}
 * Public path (live):   weddings/{slug}/guests/{guest_slug}  (publicGuestId)
 *
 * Architecture:
 * - Private collection is the single source of truth for guest data.
 * - Public collection is a mirror for guest-facing magic link views.
 * - Guests' RSVPs are written to the PUBLIC doc only (RsvpSection); the dashboard overlays them.
 * - publishGuestList() uses a smart merge — preserves rsvp_status from public.
 * - Single adds/edits/deletes write private + public in ONE batch (saveGuest,
 *   deleteGuest), so the two can't drift apart. That is what lets Publish skip
 *   publishGuestList() while customers/{id}.guests_synced matches (guestsSyncMark).
 *
 * Security improvements (§4.1):
 * - phone_number is NEVER written to the public collection. It's only stored in
 *   the private users/{uid}/guests collection where only the owner can read it.
 *   This limits GDPR exposure if the public guest collection is enumerated.
 * - Magic links now include &gid={guest_id} so WeddingPage can do a direct
 *   getDoc() instead of a getDocs() query — enabling Firestore list rules to
 *   be restricted to the wedding owner only.
 */

import {
  collection,
  doc,
  getDocsFromServer,
  writeBatch,
  query,
  where,
  orderBy,
  onSnapshot,
  type Unsubscribe,
  type WriteBatch,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Guest } from "@/lib/types";
import { endOfDay } from "@/lib/expiry";
import { changedFields } from "@/lib/changedFields";

/**
 * `expire_at` for public docs, from the wedding's "DD/MM/YYYY" end date.
 * Must be a real Firestore Timestamp: firestore.rules compares it with
 * request.time to cut off access. Empty when no end date is set.
 */
export function expiryStamp(endDate?: string): { expire_at?: Timestamp } {
  const d = endOfDay(endDate);
  return d ? { expire_at: Timestamp.fromDate(d) } : {};
}

/** Where guest changes go live: the draft's slug + end date, and the customer's `guests_synced`. */
export interface GuestLiveTarget {
  slug?: string;
  endDate?: string;
  syncMark?: string;
}

/**
 * Value of customers/{id}.guests_synced after a full publishGuestList(): which
 * slug and expiry every public guest doc was written for. While it still equals
 * this, Publish has nothing to sync. Bump "v1" if the public guest doc changes
 * shape or id, so the next Publish of every wedding rewrites them.
 */
export const guestsSyncMark = (slug = "", endDate?: string) =>
  `v1|${slug.trim()}|${endOfDay(endDate)?.toISOString() ?? ""}`;

/**
 * Part of every single-guest batch. If the draft's slug or end date changed
 * since the last full sync, this write goes to (or is stamped for) the new one
 * only, so the old mark must not be trusted again, even if the draft is reverted.
 */
function dropStaleSyncMark(batch: WriteBatch, uid: string, live: GuestLiveTarget) {
  if (live.syncMark && live.syncMark !== guestsSyncMark(live.slug, live.endDate)) {
    batch.update(doc(db, "customers", uid), { guests_synced: "" });
  }
}

// Firestore batch limit is 500 operations; use 490 as a safe margin.
const BATCH_CHUNK_SIZE = 490;

// ── Path helpers ─────────────────────────────────────────────────────────────

export const guestCollectionPath = (customerId: string) =>
  collection(db, "customers", customerId, "guests");

export const guestDocPath = (customerId: string, guestId: string) =>
  doc(db, "customers", customerId, "guests", guestId);

/**
 * Id of a guest's public doc: the guest_slug (see generateGuestSlug below), so
 * the invite page can getDoc() it straight from the URL. Guests created before
 * guest_slug existed fall back to guest_id.
 */
export const publicGuestId = (g: Pick<Guest, "guest_id" | "guest_slug">) =>
  g.guest_slug?.trim() || g.guest_id;

export const publicGuestPath = (slug: string, docId: string) =>
  doc(db, "weddings", slug, "guests", docId);

export const publicGuestCollectionPath = (slug: string) =>
  collection(db, "weddings", slug, "guests");

// ── Guest slug generation ─────────────────────────────────────────────────────

/**
 * Slugify a guest's name into a URL-safe, lowercase, hyphenated string.
 * e.g. "Priya Aunty" -> "priya-aunty", "Dr. R. Menon" -> "dr-r-menon"
 */
function slugifyName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
  return base || "guest";
}

/**
 * Generate a guest_slug that's unique against `existingSlugs`.
 * On collision, appends -2, -3, etc. (e.g. two guests both named "Priya"
 * become "priya" and "priya-2").
 *
 * Callers must pass the set of slugs already in use for this wedding
 * (existing guests + any already assigned earlier in the same batch).
 */
export function generateGuestSlug(name: string, existingSlugs: Set<string>): string {
  const base = slugifyName(name);
  if (!existingSlugs.has(base)) return base;
  let n = 2;
  while (existingSlugs.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** Total RSVP answers a guest may give (first + changes); then it's locked. Same number in firestore.rules. */
export const RSVP_MAX_ANSWERS = 3;

/** Fresh secret for a guest's link — see Guest.link_key. */
export const newLinkKey = () => crypto.randomUUID().slice(0, 8);

// ── Privacy: public guest shape ───────────────────────────────────────────────

/**
 * Strip fields that should NEVER appear in the public Firestore collection.
 *
 * phone_number — belongs only in the private users/{uid}/guests collection.
 *   The host uses it from the admin dashboard to send WhatsApp messages.
 *   Guests do not need to see their own phone number on the invite page.
 *   Removing it from public prevents bulk harvesting via getDocs().
 */
type PublicGuest = Omit<Guest, "phone_number" | "sheet_row">;

/** sheet_row (the imported row) is private too: it can hold phone numbers and notes. */
function toPublicGuest(guest: Guest): PublicGuest {
  // Destructure to explicitly omit the private fields — TS will error if we miss one
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { phone_number, sheet_row, ...publicGuest } = guest;
  return publicGuest;
}

// ── Internal: chunked batch execution ────────────────────────────────────────

/**
 * Execute an arbitrary list of batch operations in sequential chunks of 490.
 * Handles weddings with 500+ guests without hitting Firestore's batch limit.
 */
async function commitInChunks(
  ops: Array<(batch: WriteBatch) => void>
): Promise<void> {
  if (ops.length === 0) return;
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const batch = writeBatch(db);
    ops.slice(i, i + BATCH_CHUNK_SIZE).forEach((op) => op(batch));
    await batch.commit();
  }
}

// ── Realtime listener ─────────────────────────────────────────────────────────

/**
 * Subscribe to the user's private guest list in real-time.
 * Returns an unsubscribe function.
 *
 * The browser cache (firebase.ts) would first hand over the list as it was last
 * time. Wait for the server's answer instead, so old links are never exported
 * and old counts never saved to the report. Only changed docs are read for it.
 */
export function subscribeToGuests(
  uid: string,
  callback: (guests: Guest[]) => void
): Unsubscribe {
  const q = query(guestCollectionPath(uid), orderBy("created_at", "asc"));
  let synced = false;
  return onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    synced ||= !snap.metadata.fromCache;
    if (synced) callback(snap.docs.map((d) => d.data() as Guest));
  });
}

export type RsvpState = Pick<Guest, "rsvp_status" | "rsvp_updated_at" | "rsvp_count">;

/**
 * guest_id -> the guest's actual answer, from PUBLIC guest docs (where guests
 * write their RSVP). Keyed by guest_id, not doc id, so a stray second doc for
 * the same guest can't be counted twice — the most recent answer wins.
 * "Pending" is not an answer and is left out. rsvp_count rides along so an
 * admin edit or republish doesn't reset the guest's change limit.
 */
export function rsvpsByGuestId(publicDocs: Guest[]): Map<string, RsvpState> {
  const m = new Map<string, RsvpState>();
  for (const g of publicDocs) {
    if (!g.guest_id || !g.rsvp_status || g.rsvp_status === "Pending") continue;
    const prev = m.get(g.guest_id);
    if (!prev || (g.rsvp_updated_at ?? "") > (prev.rsvp_updated_at ?? "")) {
      // No undefined values: setDoc rejects them, and older docs lack these fields.
      m.set(g.guest_id, {
        rsvp_status: g.rsvp_status,
        ...(g.rsvp_updated_at !== undefined && { rsvp_updated_at: g.rsvp_updated_at }),
        ...(g.rsvp_count !== undefined && { rsvp_count: g.rsvp_count }),
      });
    }
  }
  return m;
}

/**
 * Public docs of guests who have answered. "Pending" ones hold nothing that
 * rsvpsByGuestId() uses, so they are never read.
 */
export const answeredGuestsQuery = (slug: string) =>
  query(publicGuestCollectionPath(slug), where("rsvp_status", "in", ["Accepted", "Declined"]));

/**
 * Realtime map of guest_id -> RSVP answer from the PUBLIC guest collection.
 * Overlay this on the private list. Waits for the server like subscribeToGuests.
 */
export function subscribeToPublicRsvps(
  slug: string,
  callback: (m: Map<string, RsvpState>) => void
): Unsubscribe {
  let synced = false;
  return onSnapshot(answeredGuestsQuery(slug), { includeMetadataChanges: true }, (snap) => {
    synced ||= !snap.metadata.fromCache;
    if (synced) callback(rsvpsByGuestId(snap.docs.map((d) => d.data() as Guest)));
    // On error report nothing: an empty map would read as "nobody has RSVP'd".
  }, (e) => console.warn("Live RSVPs unavailable:", e));
}

// ── Write operations ──────────────────────────────────────────────────────────

/**
 * Add or overwrite ONE guest: the private record and its public copy (private
 * fields stripped) in one batch, so both are saved or neither.
 *
 * Pass `previous` (the guest before the edit) when editing: if its public doc id
 * differs, the old doc is deleted too, so no orphan is left. The guest object
 * must already carry the live RSVP (the Guest List overlays it), since this
 * overwrites the public doc.
 */
export async function saveGuest(uid: string, guest: Guest, live: GuestLiveTarget, previous?: Guest): Promise<void> {
  const batch = writeBatch(db);
  batch.set(guestDocPath(uid, guest.guest_id), guest);
  const slug = live.slug?.trim();
  if (slug) {
    const id = publicGuestId(guest);
    batch.set(publicGuestPath(slug, id), { ...toPublicGuest(guest), ...expiryStamp(live.endDate) });
    const old = previous && publicGuestId(previous);
    if (old && old !== id) batch.delete(publicGuestPath(slug, old));
  }
  dropStaleSyncMark(batch, uid, live);
  await batch.commit();
}

/**
 * Batch-write an array of new guests (e.g. from CSV import) to the private collection.
 * Uses chunked batches to support 500+ guests safely.
 * `takenSlugs`: guest slugs already in this wedding (when appending to an
 * existing list), so a new "Priya" becomes "priya-2" instead of a duplicate.
 * Returns the complete Guest objects with their assigned IDs.
 */
export async function importGuests(
  uid: string,
  weddingId: string,
  guests: Omit<Guest, "guest_id" | "guest_slug">[],
  takenSlugs: Iterable<string> = []
): Promise<Guest[]> {
  const saved: Guest[] = [];
  const ops: Array<(batch: WriteBatch) => void> = [];
  const usedSlugs = new Set<string>(takenSlugs);

  for (const g of guests) {
    const id = crypto.randomUUID();
    const slug = generateGuestSlug(g.name, usedSlugs);
    usedSlugs.add(slug);
    const full: Guest = { ...g, guest_id: id, guest_slug: slug, link_key: newLinkKey(), wedding_id: weddingId };
    ops.push((batch) => batch.set(guestDocPath(uid, id), full));
    saved.push(full);
  }

  await commitInChunks(ops);
  return saved;
}

/**
 * Delete a guest from the private list AND the public collection.
 * Always pass `live.slug` if the invitation is published — keeps both in sync and
 * avoids orphaned guest documents in the public collection.
 */
export async function deleteGuest(uid: string, guest: Guest, live: GuestLiveTarget): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(guestDocPath(uid, guest.guest_id));
  if (live.slug?.trim()) {
    batch.delete(publicGuestPath(live.slug, publicGuestId(guest)));
  }
  dropStaleSyncMark(batch, uid, live);
  await batch.commit();
}

/**
 * Delete ALL guests from the private list AND public collection.
 * Handles 500+ guests via chunked batches.
 * Always pass `slug` for published invitations.
 */
export async function clearGuests(uid: string, slug?: string): Promise<void> {
  const privateSnap = await getDocsFromServer(guestCollectionPath(uid));

  const privateOps: Array<(batch: WriteBatch) => void> = [];
  privateSnap.docs.forEach((d) => {
    privateOps.push((batch) => batch.delete(d.ref));
  });
  await commitInChunks(privateOps);

  if (slug?.trim()) {
    const publicSnap = await getDocsFromServer(publicGuestCollectionPath(slug));
    const publicOps: Array<(batch: WriteBatch) => void> = [];
    publicSnap.docs.forEach((d) => {
      publicOps.push((batch) => batch.delete(d.ref));
    });
    await commitInChunks(publicOps);
  }
}

// ── Public collection sync ────────────────────────────────────────────────────

/**
 * Add new guests (already saved privately, e.g. a CSV append) to the public
 * collection without touching anyone else's doc. Chunked for 500+ guests.
 */
export async function addGuestsToPublic(slug: string, guests: Guest[], endDate?: string): Promise<void> {
  if (!slug.trim()) return;
  await commitInChunks(
    guests.map((g) => (batch) =>
      batch.set(publicGuestPath(slug, publicGuestId(g)), { ...toPublicGuest(g), ...expiryStamp(endDate) })
    )
  );
}

/**
 * Smart publish: mirrors the private guest list to weddings/{slug}/guests/.
 *
 * Improvements:
 * 1. RSVP preservation: reads existing public rsvp_status before writing.
 * 2. No destructive delete: only removes public guests deleted from private.
 * 3. Chunked batches: handles 500+ guests safely.
 * 4. Privacy: phone_number is stripped from every public write.
 * 5. Incremental: a live doc gets only its changed fields, or no write at all.
 *    So an RSVP that arrives during the sync is not overwritten.
 *
 * Reads the server, never the browser cache: a stale list would delete live guests.
 * Costs 2 reads per guest. Call on: a Publish whose guestsSyncMark() changed, or
 * "Re-sync guests". NOT on individual guest edits.
 * Returns every guest with their RSVP, so the report needs no second read.
 */
export async function publishGuestList(uid: string, slug: string, endDate?: string): Promise<PublicGuest[]> {
  const [privateSnap, publicSnap] = await Promise.all([
    getDocsFromServer(guestCollectionPath(uid)),
    getDocsFromServer(publicGuestCollectionPath(slug)),
  ]);

  // Guest responses from public, by guest_id — we never want to lose these,
  // even when a doc moves to a new id.
  const publicRsvpMap = rsvpsByGuestId(publicSnap.docs.map((d) => d.data() as Guest));

  const allOps: Array<(batch: WriteBatch) => void> = [];

  // Step 1: work out every private guest's public doc.
  // - Assign a guest_slug on the fly for any legacy guest that predates it,
  //   de-duplicated against slugs already used in this wedding.
  // - Guests from before link secrets get one now. Write it (and any new
  //   slug) back to the private doc too, or the dashboard keeps showing the
  //   old link — whose secret no longer matches once this one is set.
  const usedSlugs = new Set(privateSnap.docs.map((d) => publicGuestId(d.data() as Guest)));
  const wanted = new Map<string, PublicGuest>();
  const guests: PublicGuest[] = [];
  privateSnap.docs.forEach((d) => {
    const privateData = d.data() as Guest;
    let slugKey = privateData.guest_slug?.trim();
    if (!slugKey) {
      usedSlugs.delete(privateData.guest_id);
      slugKey = generateGuestSlug(privateData.name, usedSlugs);
      usedSlugs.add(slugKey);
    }
    const linkKey = privateData.link_key || newLinkKey();
    if (linkKey !== privateData.link_key || slugKey !== privateData.guest_slug) {
      allOps.push((batch) => batch.update(d.ref, { link_key: linkKey, guest_slug: slugKey }));
    }
    // Strip phone_number; keep the guest's own answer if they already replied.
    const publicData: PublicGuest = {
      ...toPublicGuest(privateData),
      guest_slug: slugKey,
      link_key: linkKey,
      ...publicRsvpMap.get(privateData.guest_id),
    };
    wanted.set(publicGuestId(publicData), publicData);
    guests.push(publicData);
  });

  // Step 2: delete public docs that aren't wanted any more — guests removed
  // from the private list, and docs under any other id (e.g. the
  // "{link_key}_{guest_slug}" ids from v2.2), which this moves back.
  publicSnap.docs.forEach((d) => {
    if (!wanted.has(d.id)) allOps.push((batch) => batch.delete(d.ref));
  });

  // Step 3: add the missing public docs, and update the ones that differ.
  const liveDocs = new Map(publicSnap.docs.map((d) => [d.id, d.data()]));
  wanted.forEach((data, id) => {
    const live = liveDocs.get(id);
    const changes = changedFields(live, { ...data, ...expiryStamp(endDate) });
    if (Object.keys(changes).length === 0) return;
    const ref = publicGuestPath(slug, id);
    allOps.push((batch) => (live ? batch.update(ref, changes) : batch.set(ref, changes)));
  });

  await commitInChunks(allOps);
  return guests;
}

// ── Magic link ────────────────────────────────────────────────────────────────

/**
 * Build a personalised magic link for a guest.
 *
 * Format: /i/{slug}/{link_key}/{guest_slug}
 *
 * link_key is the guest's secret: the invite page refuses the link unless it
 * matches, and caches the guest's data under it. It changes on every edit,
 * so the old link stops working — re-send the link after editing a guest.
 *
 * The guest_slug is a recognizable, human-readable identifier (e.g.
 * "priya-aunty") rather than a secret token — the public guest document is
 * keyed by this same slug, so the invite page can resolve it with a single
 * direct getDoc() call. This trades link secrecy for readability; the guest
 * list itself is still protected from enumeration because Firestore `list`
 * is admin-only (only single-document `get` is open).
 *
 * Falls back to the old token-based query format if guest_slug hasn't been
 * assigned yet (guests created before this field existed).
 */
export function buildMagicLink(
  slug: string,
  guest: Pick<Guest, "guest_token" | "guest_id" | "guest_slug" | "link_key">,
  baseUrl?: string
): string {
  // Guest-facing links must always point at the public domain
  // (yourstrulyinvites.com), never at window.location.origin — the dashboard
  // itself is served from admin.yourstrulyinvites.com, and guests should not
  // see that internal hostname.
  const base = baseUrl ?? "https://yourstrulyinvites.com/i";

  if (guest.guest_slug?.trim()) {
    // No link_key yet (guest predates it): old two-part link, still accepted.
    return `${base}/${slug}/${guest.link_key ? `${guest.link_key}/` : ""}${guest.guest_slug}`;
  }
  // Legacy fallback for guests without a guest_slug yet.
  return `${base}/${slug}?t=${guest.guest_token}&gid=${guest.guest_id}`;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleaned = phone.replace(/\D/g, "");
  return `https://wa.me/${cleaned}?text=${encodeURIComponent(message)}`;
}
