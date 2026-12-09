/**
 * guestService.ts
 * Firestore CRUD for the guest list.
 *
 * Private path (draft): customers/{customer_id}/guests/{guest_id}
 * Public path (live):   weddings/{slug}/guests/{link_key}_{guest_slug}  (publicGuestId)
 *
 * Architecture:
 * - Private collection is the single source of truth for guest data.
 * - Public collection is a mirror for guest-facing magic link views.
 * - Guests' RSVPs are written to the PUBLIC doc only (RsvpSection); the dashboard overlays them.
 * - publishGuestList() uses a smart merge — preserves rsvp_status from public.
 * - Individual guest edits call syncSingleGuestToPublic() — O(1) not O(N×3).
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
  setDoc,
  getDocs,
  writeBatch,
  query,
  orderBy,
  onSnapshot,
  Unsubscribe,
  WriteBatch,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Guest } from "@/lib/types";
import { endOfDay } from "@/lib/expiry";

/**
 * `expire_at` for public docs, from the wedding's "DD/MM/YYYY" end date.
 * Must be a real Firestore Timestamp: firestore.rules compares it with
 * request.time to cut off access. Empty when no end date is set.
 */
export function expiryStamp(endDate?: string): { expire_at?: Timestamp } {
  const d = endOfDay(endDate);
  return d ? { expire_at: Timestamp.fromDate(d) } : {};
}

// Firestore batch limit is 500 operations; use 490 as a safe margin.
const BATCH_CHUNK_SIZE = 490;

// ── Path helpers ─────────────────────────────────────────────────────────────

export const guestCollectionPath = (customerId: string) =>
  collection(db, "customers", customerId, "guests");

export const guestDocPath = (customerId: string, guestId: string) =>
  doc(db, "customers", customerId, "guests", guestId);

/**
 * Id of a guest's public doc: "{link_key}_{guest_slug}". Anyone may read a
 * single public guest doc (the invite page has no login), so the id itself
 * must carry the link's secret — a bare "priya-aunty" could be guessed.
 * The invite page builds the same id from its URL /{slug}/{link_key}/{guest_slug}.
 * "_" never appears in either part (hex key, slugifyName), so it can't collide.
 * Guests without a link_key (pre-secret) keep their bare slug / guest_id.
 */
export function publicGuestId(g: Pick<Guest, "guest_id" | "guest_slug" | "link_key">): string {
  const key = legacyPublicGuestId(g);
  return g.link_key ? `${g.link_key}_${key}` : key;
}

/**
 * The id public guest docs had before publicGuestId. Such docs live on until
 * their wedding is republished (publishGuestList moves them), so readers and
 * writers still fall back to it.
 * shortcut: remove the fallbacks once every live wedding has been republished.
 */
export const legacyPublicGuestId = (g: Pick<Guest, "guest_id" | "guest_slug">) =>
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

/** Fresh secret for a guest's link — see Guest.link_key. 16 hex chars (~60 random bits). */
export const newLinkKey = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);

// ── Privacy: public guest shape ───────────────────────────────────────────────

/**
 * Strip fields that should NEVER appear in the public Firestore collection.
 *
 * phone_number — belongs only in the private users/{uid}/guests collection.
 *   The host uses it from the admin dashboard to send WhatsApp messages.
 *   Guests do not need to see their own phone number on the invite page.
 *   Removing it from public prevents bulk harvesting via getDocs().
 */
type PublicGuest = Omit<Guest, "phone_number">;

function toPublicGuest(guest: Guest): PublicGuest {
  // Destructure to explicitly omit phone_number — TS will error if we miss it
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { phone_number, ...publicGuest } = guest;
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
 */
export function subscribeToGuests(
  uid: string,
  callback: (guests: Guest[]) => void
): Unsubscribe {
  const q = query(guestCollectionPath(uid), orderBy("created_at", "asc"));
  return onSnapshot(q, (snap) => {
    const guests = snap.docs.map((d) => d.data() as Guest);
    callback(guests);
  });
}

export type RsvpState = { rsvp_status: Guest["rsvp_status"]; rsvp_updated_at?: string };

/**
 * guest_id -> the guest's actual answer, from PUBLIC guest docs (where guests
 * write their RSVP). Keyed by guest_id, not doc id: the doc id changes with
 * the link_key. "Pending" is not an answer and is left out. If a guest has two
 * docs (mid-migration), the most recent answer wins.
 */
export function rsvpsByGuestId(publicDocs: Guest[]): Map<string, RsvpState> {
  const m = new Map<string, RsvpState>();
  for (const g of publicDocs) {
    if (!g.guest_id || !g.rsvp_status || g.rsvp_status === "Pending") continue;
    const prev = m.get(g.guest_id);
    if (!prev || (g.rsvp_updated_at ?? "") > (prev.rsvp_updated_at ?? "")) {
      m.set(g.guest_id, { rsvp_status: g.rsvp_status, rsvp_updated_at: g.rsvp_updated_at });
    }
  }
  return m;
}

/**
 * Realtime map of guest_id -> RSVP answer from the PUBLIC guest collection.
 * Overlay this on the private list.
 */
export function subscribeToPublicRsvps(
  slug: string,
  callback: (m: Map<string, RsvpState>) => void
): Unsubscribe {
  return onSnapshot(publicGuestCollectionPath(slug), (snap) => {
    callback(rsvpsByGuestId(snap.docs.map((d) => d.data() as Guest)));
    // On error report nothing: an empty map would read as "nobody has RSVP'd".
  }, (e) => console.warn("Live RSVPs unavailable:", e));
}

// ── Write operations ──────────────────────────────────────────────────────────

/** Add or fully overwrite a single guest record in the private collection only. */
export async function saveGuest(uid: string, guest: Guest): Promise<void> {
  await setDoc(guestDocPath(uid, guest.guest_id), guest);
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

/** Update a guest record in the private collection. */
export async function updateGuest(uid: string, guest: Guest): Promise<void> {
  await setDoc(guestDocPath(uid, guest.guest_id), guest);
}

/**
 * Delete a guest from the private list AND the public collection.
 * Always pass `slug` if the invitation is published — keeps both in sync and
 * avoids orphaned guest documents in the public collection.
 */
export async function deleteGuest(uid: string, guest: Guest, slug?: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(guestDocPath(uid, guest.guest_id));
  if (slug?.trim()) {
    for (const id of new Set([publicGuestId(guest), legacyPublicGuestId(guest)])) {
      batch.delete(publicGuestPath(slug, id));
    }
  }
  await batch.commit();
}

/**
 * Delete ALL guests from the private list AND public collection.
 * Handles 500+ guests via chunked batches.
 * Always pass `slug` for published invitations.
 */
export async function clearGuests(uid: string, slug?: string): Promise<void> {
  const privateSnap = await getDocs(guestCollectionPath(uid));

  const privateOps: Array<(batch: WriteBatch) => void> = [];
  privateSnap.docs.forEach((d) => {
    privateOps.push((batch) => batch.delete(d.ref));
  });
  await commitInChunks(privateOps);

  if (slug?.trim()) {
    const publicSnap = await getDocs(publicGuestCollectionPath(slug));
    const publicOps: Array<(batch: WriteBatch) => void> = [];
    publicSnap.docs.forEach((d) => {
      publicOps.push((batch) => batch.delete(d.ref));
    });
    await commitInChunks(publicOps);
  }
}

// ── Public collection sync ────────────────────────────────────────────────────

/**
 * Sync ONE guest to the public collection (phone_number stripped).
 *
 * Use this for individual guest adds/edits — it's an O(1) operation
 * vs publishGuestList which was O(N×3) for every single change.
 *
 * Pass `previous` (the guest before the edit) when editing: a new link_key
 * gives the doc a new id, and the old doc is deleted in the same batch so the
 * old link stops working. The guest object must already carry the live RSVP
 * (the Guest List overlays it), since this overwrites the public doc.
 */
export async function syncSingleGuestToPublic(
  slug: string,
  guest: Guest,
  endDate?: string,
  previous?: Guest
): Promise<void> {
  if (!slug.trim()) return;
  const id = publicGuestId(guest);
  const batch = writeBatch(db);
  // Strip phone_number — it must never appear in the public collection
  batch.set(publicGuestPath(slug, id), { ...toPublicGuest(guest), ...expiryStamp(endDate) });
  if (previous) {
    for (const old of new Set([publicGuestId(previous), legacyPublicGuestId(previous)])) {
      if (old !== id) batch.delete(publicGuestPath(slug, old));
    }
  }
  await batch.commit();
}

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
 *
 * Call on: Explicit "Publish" or CSV import. NOT on individual guest edits.
 */
export async function publishGuestList(uid: string, slug: string, endDate?: string): Promise<void> {
  const [privateSnap, publicSnap] = await Promise.all([
    getDocs(guestCollectionPath(uid)),
    getDocs(publicGuestCollectionPath(slug)),
  ]);

  // Guest responses from public, by guest_id — we never want to lose these,
  // even when a doc moves to a new id (legacy slug id -> publicGuestId).
  const publicRsvpMap = rsvpsByGuestId(publicSnap.docs.map((d) => d.data() as Guest));

  const allOps: Array<(batch: WriteBatch) => void> = [];

  // Step 1: work out every private guest's public doc.
  // - Assign a guest_slug on the fly for any legacy guest that predates it,
  //   de-duplicated against slugs already used in this wedding.
  // - Guests from before link secrets get one now. Write it (and any new
  //   slug) back to the private doc too, or the dashboard keeps showing the
  //   old link — whose secret no longer matches once this one is set.
  const usedSlugs = new Set(privateSnap.docs.map((d) => legacyPublicGuestId(d.data() as Guest)));
  const wanted = new Map<string, PublicGuest>();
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
  });

  // Step 2: delete public docs that aren't wanted any more — guests removed
  // from the private list, and docs still under an old (guessable) id.
  publicSnap.docs.forEach((d) => {
    if (!wanted.has(d.id)) allOps.push((batch) => batch.delete(d.ref));
  });

  // Step 3: upsert every wanted public doc.
  wanted.forEach((data, id) => {
    allOps.push((batch) => batch.set(publicGuestPath(slug, id), { ...data, ...expiryStamp(endDate) }));
  });

  await commitInChunks(allOps);
}

// ── Magic link ────────────────────────────────────────────────────────────────

/**
 * Build a personalised magic link for a guest.
 *
 * Format: /i/{slug}/{link_key}/{guest_slug}
 *
 * link_key is the guest's secret: the public guest doc's id is
 * "{link_key}_{guest_slug}" (publicGuestId), so only someone holding the link
 * can read it, and the page caches the guest's data under it. It changes on
 * every edit, so the old link stops working — re-send the link after editing.
 *
 * The guest_slug is the recognizable, human-readable part (e.g.
 * "priya-aunty"). Firestore `list` is admin-only, so the guest list can't be
 * enumerated either.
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
