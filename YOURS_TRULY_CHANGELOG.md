# Yours Truly: Change Log & System Reference

**Project:** `yours_truly/`, the admin dashboard and guest invite app for Yours Truly Invites
**Live at:** `https://yourstrulyinvites.com/i/*` (proxied) and `https://admin.yourstrulyinvites.com/i/*` (direct)
**Last updated:** 2026-12-12 (from `git log` up to `2eca897`, plus uncommitted work in the tree)

This file covers what the app does, how its parts connect, every Firestore rule, and what changed in each version. **Update the [Change Log](#13-change-log) every time you ship.** There is a template at the end.

Deeper write-ups for some topics are kept one folder up:

| Doc | Covers |
|---|---|
| `../DOMAIN_AND_DEPLOYMENT_ARCHITECTURE.md` | GoDaddy DNS, the two Vercel projects, the `/i` proxy, troubleshooting |
| `../INVITE_EXPIRY_AND_REPORTS.md` | End dates, keepsake archives, reports, Delete data, service-account setup (stale v2.2 parts corrected 2026-12-12) |

---

## Contents

1. [What the product is](#1-what-the-product-is)
2. [Tech stack](#2-tech-stack)
3. [Hosting, domains & URLs](#3-hosting-domains--urls)
4. [Environment variables & external services](#4-environment-variables--external-services)
5. [Folder map](#5-folder-map)
6. [Routes](#6-routes)
7. [Firestore data model](#7-firestore-data-model)
8. [Firestore security rules, explained](#8-firestore-security-rules-explained)
9. [Core flows (how the pieces connect)](#9-core-flows-how-the-pieces-connect)
10. [Features in detail](#10-features-in-detail)
11. [Caching, performance & cost controls](#11-caching-performance--cost-controls)
12. [Scripts & self-checks](#12-scripts--self-checks)
13. [Change log](#13-change-log)
14. [Known gaps & risks](#14-known-gaps--risks)
15. [Deploy checklist](#15-deploy-checklist)
16. [How to add a change-log entry](#16-how-to-add-a-change-log-entry)

---

## 1. What the product is

Yours Truly sells digital wedding invitations. There are three kinds of user:

| Who | What they do | Where |
|---|---|---|
| **Admin** (you) | Signs in with Google and manages every couple ("customer"): builds the invitation, imports the guest list, publishes, sends personal WhatsApp links, watches RSVPs, shares a report with the couple, deletes data after the wedding, follows up on leads. | `/i/dashboard/*` |
| **Guest** | Opens a personal link (no login), sees only the events they're invited to with their seat counts, and RSVPs. | `/i/{slug}/{secret}/{guest-slug}` |
| **Couple** | Gets a read-only report link with invite and RSVP numbers. | `/i/report/{token}` |

A fourth source of data is the **prospect scrapbook** on the marketing site (`yourstrulyinvites.com/invite/`, in the separate `landing/` project). It writes **leads** into this app's Firestore, and the admin sees them under Dashboard → Leads.

---

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js 16.2.3** (App Router), React 19.2.4 | `AGENTS.md` warns that this Next version has breaking changes; read `node_modules/next/dist/docs/` before writing Next-specific code. |
| Language | TypeScript 5 | |
| Styling | Tailwind CSS 4 (`@tailwindcss/postcss`), `tailwindcss-animate` | shadcn/ui components in `src/components/ui/` (Radix-based) |
| Animation | framer-motion 12 | Used in every template plus the envelope, story and dashboard UI |
| 3D | three, @react-three/fiber, drei | Installed; not central to current templates |
| Database | **Firebase Firestore** (client SDK `firebase@12`) | All reads and writes go straight from the browser, guarded by `firestore.rules` |
| Auth | **Firebase Auth**, Google sign-in popup only | |
| Server-side DB | **firebase-admin@14**, used only by `/report/[token]` | Read-only service account |
| Media | **Cloudinary** (unsigned uploads + URL transforms), **Vercel Blob** (default intro video/background) | |
| Hosting | **Vercel** (project `yours-truly`) | |
| Package install | `.npmrc` → `legacy-peer-deps=true` | Needed for peer conflicts (React 19 vs older libs) |

Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`.

---

## 3. Hosting, domains & URLs

```
                    yourstrulyinvites.com (GoDaddy DNS)
                                 │
          ┌──────────────────────┴───────────────────────┐
   www.yourstrulyinvites.com                admin.yourstrulyinvites.com
   Vercel project "radiant-invites"         Vercel project "yours-truly"
   (landing/ — Vite + React)                (THIS APP — Next.js)
   owns "/" and proxies "/i/*" ─────────────►  served under basePath "/i"
   also hosts /invite/ scrapbook ──writes──► Firestore "leads"
```

- **`basePath`** (`next.config.ts`) is `/i` in production and empty in dev, so `localhost:3000/` works without the prefix. It is exposed to the client as `NEXT_PUBLIC_BASE_PATH`.
- **`withBasePath()`** (`src/lib/basePath.ts`) must wrap every raw `<img src="/…">`, `<audio>` and CSS `url(/…)`. Next.js only prefixes `next/image` and `next/link` on its own. Missing this caused production 404s (fixed in v1.2/v1.4).
- **Root redirect:** on the raw `*.vercel.app` domain, `/` redirects to `/i` so the deployment doesn't look broken.
- **Server Actions allowed origins:** `localhost:3000`, `192.168.29.142`, `admin.yourstrulyinvites.com`, `www.yourstrulyinvites.com`.
- **Remote image hosts allowed:** `res.cloudinary.com`, the Vercel Blob host, `*.googleapis.com`, `images.pexels.com`, `images.unsplash.com`.
- **Guest-facing links always use the public domain** `https://yourstrulyinvites.com/i/…`, never `window.location.origin`, so guests never see the `admin.` hostname. This is hardcoded in `buildMagicLink` (guestService), `getShareLink` (reportService) and the Share page.

---

## 4. Environment variables & external services

Set in `.env.local` (git-ignored) **and** in Vercel → Project → Settings → Environment Variables.

| Variable | Used by | Secret? |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `src/lib/firebase.ts` | Public (client config) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | same | Public |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | same | Public |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | same | Public |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | same | Public |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | same | Public |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | same | Public |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | `ImageUploader` | Public |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | `ImageUploader` (unsigned preset) | Public |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Not referenced in `src/` today | **Secret** |
| `FIREBASE_SERVICE_ACCOUNT` | `src/lib/firebaseAdmin.ts`: JSON key of the read-only `report-share-reader@…` account (role *Cloud Datastore Viewer*), pasted on one line | **Secret. Never prefix with `NEXT_PUBLIC_`** |

The Firebase client config has no hardcoded fallback. If a key is missing, the browser console logs which one. `getAuth()` is wrapped in a try/catch so a build without env vars doesn't crash.

**External services and how they connect:**

| Service | Direction | What for |
|---|---|---|
| Firebase Auth (Google) | Browser → Firebase | Admin sign-in |
| Firestore | Browser ↔ Firestore (rules-guarded); server → Firestore (admin SDK, report page only) | All app data |
| Cloudinary | Browser → Cloudinary upload API; guest browser ← Cloudinary CDN | Image uploads; optimized delivery via `cldImagePreset` / `cldVideo` |
| Vercel Blob (`n7kwk6h7z8gkdqba.public.blob.vercel-storage.com`) | Guest browser ← CDN | Default intro video `intro.mp4` and background `bg.png` |
| WhatsApp (`wa.me`) | Admin opens a link | Sends personal invite links; messages leads |
| Landing site scrapbook | Prospect browser → Firestore REST | Creates and updates `leads/{id}` |

---

## 5. Folder map

```
yours_truly/
├── firestore.rules            ← Security rules (deploy from the Firebase console or CLI)
├── next.config.ts             ← basePath "/i", redirects, image hosts, server-action origins
├── public/                    ← WebP template art, Customer-Details-Form.xlsx, Invite-Format.xlsx, robots.txt
├── scripts/                   ← Self-check scripts + one-time WebP migration
└── src/
    ├── app/
    │   ├── layout.tsx, page.tsx (redirects → /sign-in), globals.css
    │   ├── sign-in/page.tsx                 Google sign-in
    │   ├── [slug]/page.tsx                  Public invite (generic)
    │   ├── [slug]/WeddingPage.tsx           Client: resolves guest, picks template
    │   ├── [slug]/[guest]/page.tsx          Legacy /{slug}/{guest-slug}
    │   ├── [slug]/[guest]/[name]/page.tsx   Current /{slug}/{secret}/{guest-slug}
    │   ├── report/[token]/page.tsx          Public read-only report (server, firebase-admin)
    │   └── dashboard/
    │       ├── layout.tsx                   Auth guard + Customer/Wedding providers + shell
    │       ├── page.tsx                     Invitation editor (?section=…&event=…)
    │       ├── guests/page.tsx              Guest List (import, add, edit, delete, WhatsApp)
    │       ├── share/page.tsx               Generic share link + WhatsApp
    │       ├── analytics/page.tsx           "Insights": reports, share link, Refresh, Delete data
    │       ├── customers/page.tsx           Admin: add/select/delete couples
    │       └── leads/page.tsx               Admin: scrapbook leads
    ├── components/
    │   ├── dashboard/  DashboardShell, InvitationEditor, editorSections, PhonePreview,
    │   │               TemplatePicker, ImageUploader, SheetImportPanel
    │   ├── Envelope, RsvpSection, StorySection, DressCodeBlock, RenderCustomText,
    │   │   ReportView, TemplateAmbientBackground (shared by all templates)
    │   ├── AmbientBackground.tsx            (not imported anywhere; legacy)
    │   └── ui/                              shadcn/ui primitives
    ├── contexts/   AuthContext, CustomerContext, WeddingContext, RegionContext (unused)
    ├── hooks/      useInvitationStore (draft load/save/publish), use-toast, use-mobile
    ├── lib/        types, firebase, firebaseAdmin, basePath, cloudinary, defaultAssets,
    │               defaults, expiry, customerService, guestService, guestCache,
    │               reportService, userService, getWeddingData, csvImporter,
    │               invitationSheet, xlsxToCsv, utils
    └── templates/  SaloniJay_v1, WeddingElegant_v2, Anniversary_v3, RoyalInvites_v1
```

---

## 6. Routes

All paths below are shown **without** the `/i` prefix. Add it in production.

| Route | Type | Who | What it does |
|---|---|---|---|
| `/` | Server redirect | anyone | → `/sign-in` |
| `/sign-in` | Client | admin | Google popup → `/dashboard` |
| `/dashboard` | Client | signed-in | Invitation editor. `?section=import\|template\|couple\|texts\|events\|story\|media\|music` (default `couple`), `&event={id}` opens one event |
| `/dashboard/guests` | Client | signed-in | Guest list |
| `/dashboard/share` | Client | signed-in | Copy the generic link and open WhatsApp |
| `/dashboard/analytics` | Client | admin | Insights (reports) |
| `/dashboard/customers` | Client | admin | Customers CRUD |
| `/dashboard/leads` | Client | admin | Leads list (latest 300, newest activity first) |
| `/{slug}` | ISR (300 s) + client | public | Generic invite. If the wedding expired or was deleted, serves the archive and asks for a name |
| `/{slug}/{guest-slug}` | ISR + client | guest | Legacy personal link. Only opens for guests with **no** `link_key` |
| `/{slug}/{secret}/{guest-slug}` | ISR + client | guest | **Current** personal link. `secret` must equal the guest doc's `link_key` |
| `/{slug}?t={token}&gid={guest_id}` | ISR + client | guest | Oldest link format (token check) |
| `/report/{token}` | Server (dynamic) | couple | Read-only report, `noindex` |

`report` is a **reserved slug**. Publishing refuses it.

Demo slugs served from hardcoded mock data in `getWeddingData`: `saloni-jay-demo`, `priya-rahul-demo`, `ayesha-vikram-demo`.

---

## 7. Firestore data model

```
users/{uid}                                   AppUser: profile + role
customers/{customerId}                        Customer: one couple
  ├── invitation/draft                        WeddingData: the editable draft
  └── guests/{guest_id}                       Guest: PRIVATE, includes phone_number
weddings/{slug}                               WeddingData (+ expire_at): the LIVE public invite
  └── guests/{guest_slug}                     Guest minus phone_number (+ expire_at): PUBLIC mirror, holds RSVPs
wedding_archives/{slug}                       WeddingData, rsvp_enabled:false, no expiry: permanent keepsake
wedding_reports/{slug}                        WeddingReport: consolidated numbers
leads/{randomId}                              Lead: prospect from the landing scrapbook
```

### `users/{uid}` (AppUser)
`uid, email, display_name, photo_url, created_at, role ("admin"|"customer"), plan?, invitation_slug?`
- Created on first login by `upsertUserProfile` with `role: "customer"`. `created_at` is written only once.
- Writes are throttled to once per 24 h per browser (`localStorage` key `yt_profile_sync_{uid}`).
- **Promote to admin only from the Firebase console or admin SDK.** The rules block clients from changing `role` or `plan`.

### `customers/{customerId}` (Customer)
`customer_id (UUID), bride_name, groom_name, display_name ("Bride & Groom"), created_by (admin uid), created_at, status, contact_name?, contact_email?, contact_phone?, wedding_date? (YYYY-MM-DD), notes?, owner_uid?, invitation_slug? (set on publish), end_date? ("DD/MM/YYYY"), deletion? ("started"|"done")`

### `WeddingData` (draft, live, and archive share this shape)
| Field | Meaning |
|---|---|
| `wedding_id` | = customer id |
| `slug` | URL path, sanitized to `[a-z0-9-]` |
| `template_id` | `SaloniJay_v1` \| `WeddingElegant_v2` \| `Anniversary_v3` \| `RoyalInvites_v1` |
| `couple` | `bride, groom, bride_parents?, groom_parents?, story_text?, blessing_families[], signoff_names[]` |
| `assets` | `hero_image, logo_image, intro_video?, intro_bg?, audio_url?, ambient_particle_url?` |
| `events[]` | `WeddingEvent` (below) |
| `religious_header`, `religious_header_style {fontSize,color}` | e.g. "॥ श्री गणेशाय नमः ॥" |
| `occasion_label` | e.g. "wedding ceremony", "50th Anniversary Celebration" |
| `theme_texts` | `{ blessing_intro, main_invite, closing_message }`, each a `CustomTextSection {text,fontFamily,fontSize,color,isItalic,isCustomized?}` |
| `story_enabled`, `story_heading`, `story_cards[] {id,date,title?,image_url,description}` | "Our Story" section |
| `rsvp_enabled` | Show the RSVP block (default off) |
| `show_seat_counts` | Show "N seats reserved" (default on) |
| `end_date` | "DD/MM/YYYY". Links expire at 23:59:59.999 that day in the publisher's local time |
| `published_at`, `owner_uid` (= customer id), `created_at` | |
| `expire_at` | **Only on live docs**: Firestore `Timestamp` from `end_date`. Stripped before rendering |
| `expired` | **Never stored**: set by `getWeddingData` when serving the archive |

**`WeddingEvent`:** `event_id, event_name, event_group?, timestamp, time_display, date_display, location_details, maps_url, description, image_url?, parking_note?, ambient_effect? (petals|lights|rice_roses|stars|none), particle_image_url?, dress_code?, isDescriptionCustomized?`

**`DressCode`:** `enabled, label?, theme?, shades[] (hex), note?, image_url?, show_shades?, title_size?, swatch_size?, text_size? (percent of default)`

### `Guest`
| Field | Private | Public | Notes |
|---|---|---|---|
| `guest_id` | ✓ | ✓ | UUID |
| `wedding_id` | ✓ | ✓ | |
| `name` | ✓ | ✓ | |
| `phone_number` | ✓ | **✗ never** | Stripped by `toPublicGuest` |
| `guest_token` | ✓ | ✓ | Legacy link token |
| `guest_slug` | ✓ | ✓ | e.g. `priya-aunty`, de-duplicated with `-2`, `-3`… |
| `link_key` | ✓ | ✓ | 8-char secret in the link. **Rotated on every dashboard edit** |
| `event_seats` | ✓ | ✓ | `{event_id: seats}`. 0 = not invited |
| `invited_events` | legacy | legacy | Deprecated; derived from `event_seats` |
| `rsvp_status` | ✓ | ✓ | `Pending` / `Accepted` / `Declined`. **The guest writes it on the public doc only** |
| `rsvp_updated_at` | | ✓ | ISO string |
| `rsvp_count` | | ✓ | Number of answers given. Capped at 4 by the rules (uncommitted) |
| `custom_note` | ✓ | ✓ | Personal message shown on their invite |
| `sheet_row` | ✓ | **✗ never** | Original imported row `{col, value, map?}[]`, used by Export links. Stripped by `toPublicGuest` |
| `created_at`, `imported_via` | ✓ | ✓ | |
| `expire_at` | | ✓ | Timestamp from `end_date` |

### `wedding_reports/{slug}` (WeddingReport)
`slug, customer_id, created_by, bride_name, groom_name, end_date, expires_at, invites, accepted, declined, pending, event_seats {event_id: total seats}, event_list [{event_id,name}], share_token?, updated_at, final?`

### `leads/{id}`
`name (≤40), whatsapp? (^[+]?[0-9]{8,15}$), code? (≤20), created_at, updated_at, dm_at?, remind_at?, whatsapp_at?` (timestamps)

### Browser storage keys
| Key | Purpose |
|---|---|
| `yt_profile_sync_{uid}` | Throttle for profile upserts (24 h) |
| `yt_selected_customer_id` | Last customer chosen in the dashboard |
| `yt-guest:{slug}:{guest_slug}` | Cached guest doc `{k: link_key, at, guest}`. 60-day TTL. Ignored if `link_key` differs |

---

## 8. Firestore security rules, explained

File: `firestore.rules`. **Rules are not deployed by `git push` or Vercel.** Publish them in the Firebase console → Firestore → Rules, or with `firebase deploy --only firestore:rules`.

### Helpers
| Function | Logic |
|---|---|
| `isSignedIn()` | `request.auth != null` |
| `isAdmin()` | signed in **and** `users/{auth.uid}.role == "admin"`. Costs one extra document read per evaluation |
| `notExpired(data)` | `expire_at` missing, or `expire_at > request.time` |

### Per collection

| Path | read / get | list | create | update | delete |
|---|---|---|---|---|---|
| `users/{uid}` | self | self | self, and only with `role == "customer"` and no `plan` | self, and may **not** touch `role` or `plan` | ✗ |
| `customers/{id}` | admin | admin | admin, `created_by == auth.uid` | admin | admin |
| `customers/{id}/invitation/{doc}` | admin | admin | admin | admin | admin |
| `customers/{id}/guests/{g}` | admin | admin | admin | admin | admin |
| `leads/{id}` | admin | admin | **anyone**, if `validLead` and `created_at` within ±10 min of server time | **anyone**, if `validLead` and `created_at` unchanged | admin |
| `wedding_archives/{slug}` | **anyone** | anyone | admin | admin | admin |
| `wedding_reports/{slug}` | admin | admin | admin | admin, and if frozen (`final == true`) only to un-freeze it or to change `share_token` alone | admin |
| `weddings/{slug}` | **anyone** | anyone | admin | admin | admin |
| `weddings/{slug}/guests/{guestId}` | **anyone**, single doc, if missing or `notExpired` | **admin only** (no enumeration) | admin | admin, **or a guest RSVP** (below) | admin |

**`validLead(d)`:** only the keys `name, whatsapp, code, created_at, updated_at, dm_at, remind_at, whatsapp_at`; `name` is a string of 40 chars or fewer; `whatsapp` matches `^[+]?[0-9]{8,15}$`; `code` is 20 chars or fewer; every `*_at` is a timestamp.

**Guest RSVP update (no login), current rules on disk:**
- changes **only** `rsvp_status`, `rsvp_updated_at`, `rsvp_count`
- `rsvp_count` goes up by exactly 1 and stays ≤ 4 (first answer + `RSVP_MAX_CHANGES = 3`). **Keep the two numbers in sync.**
- the doc is not expired
- `rsvp_status ∈ {Accepted, Declined}`
- `rsvp_updated_at` is a string of 40 chars or fewer

**Not covered by these rules:** `/report/{token}` reads through **firebase-admin**, which bypasses the rules, so `wedding_reports` can stay admin-only.

### How the rules evolved
| Version | Rule change |
|---|---|
| v1.0 | Per-user `users/{uid}/invitation` + `guests`; customer owners (`owner_uid`) could read and write their own customer; wedding writes allowed by `owner_uid` |
| v1.6 (bf3535d) | Guest RSVP update rule added |
| v1.7 | `notExpired()`, `wedding_archives`, `wedding_reports` with frozen logic; guests could bump report counters by ±1 |
| v2.0 | `leads` collection: create-only, action-based |
| v2.1 | `leads` reworked to one doc per prospect with `validLead()` and an update rule |
| v2.2 | **Admin-only lockdown.** Removed customer-owner access, `users/{uid}` subcollections, guest report-counter writes, and owner-based wedding writes. `users/{uid}` blocks `role`/`plan` changes. `rsvp_updated_at` validated. Public guest doc id became `{link_key}_{guest_slug}` |
| Unreleased | Guest doc id reverted to `{guest_slug}`; `rsvp_count` limit added (see the change log) |

---

## 9. Core flows (how the pieces connect)

### 9.1 Dashboard boot
```
/dashboard/layout.tsx
  AuthProvider ── one onAuthStateChanged for the whole dashboard
   └ DashboardGuard ── not signed in → /sign-in
      └ CustomerProvider
          1. upsertUserProfile()  (creates users/{uid} on first login)
          2. read users/{uid}.role → isAdmin
          3. admin → onSnapshot(customers where created_by == uid, order created_at desc)
          4. restore yt_selected_customer_id, else the first customer
         └ WeddingProvider → useInvitationStore(selectedCustomerId)
             reads customers/{id}/invitation/draft (creates a default draft if missing)
            └ DashboardShell (sidebar + "select a customer" gate) → page
```
Non-admins get no customers (the rules deny them), so the dashboard is effectively admin-only.

### 9.2 Editing the draft (`useInvitationStore`)
- Every `update*` helper changes local state, then calls `saveToFirestore`, which **debounces for 4 s**.
- `flushSave` skips the write if the JSON matches the last saved copy (dirty flag). It also runs on tab hide, unmount, customer switch, and before publish.
- Writes `customers/{id}/invitation/draft` as a full `setDoc`.
- Changing the template swaps the hero and logo to that template's defaults.

### 9.3 Publish (`publishInvitation`)
1. Flush the pending save.
2. Validate: the slug is set, sanitizes to something non-empty, and isn't `report`. `end_date` is a real DD/MM/YYYY date and not in the past.
3. **Slug collision guard:** if `weddings/{slug}` or `wedding_archives/{slug}` exists with a different `owner_uid` or `wedding_id`, refuse.
4. Write `wedding_archives/{slug}` = draft + `rsvp_enabled: false` (no expiry).
5. Write `weddings/{slug}` = draft + `owner_uid`, `published_at`, `expire_at`.
6. Merge `published_at`, `slug` into the draft.
7. Merge `invitation_slug`, `end_date` into `customers/{id}`, and **clear `deletion`** (a republish revives the customer).
8. `publishGuestList()`: mirror private guests to public (below).
9. `saveReport()`: full recount, with `event_list` names captured and `final: false`.

### 9.4 Guest list sync (private ⇄ public)

| Action | Private write | Public write | Report |
|---|---|---|---|
| Add guest (modal) | `saveGuest` | `syncSingleGuestToPublic` | `bumpReport(undefined, g)` |
| Edit guest | `updateGuest` with a **new `link_key`** | `syncSingleGuestToPublic(…, previous)`; deletes the old doc if its id changed | `bumpReport(before, after)` |
| Delete guest | batch delete private + public | (same batch) | `bumpReport(g, undefined)` |
| Clear all | `clearGuests` (chunked) | public cleared too | `saveReport(zeros)` |
| Import, **append** | `importGuests` (new slugs avoid taken ones) | `addGuestsToPublic` (new guests only) | `saveReport(countGuests(all))` |
| Import, **replace** | `clearGuests` + `importGuests` | `publishGuestList` | `saveReport(countGuests(imported))` |
| Publish | (back-fills missing `guest_slug`/`link_key`) | `publishGuestList`: upsert wanted docs, delete unwanted ones, **keep RSVPs** | full recount |

- Batches are chunked at **490 ops** (Firestore's limit is 500).
- `phone_number` is **never** written to public docs.
- `rsvpsByGuestId()` keys answers by `guest_id`, keeps the newest `rsvp_updated_at`, and ignores "Pending". It carries `rsvp_count` so republishing doesn't reset the change limit.
- The Guest List page overlays live public RSVPs on the private list and **self-heals the report**: if its counts drift from the true counts, it rewrites them 1.5 s later.

### 9.5 Guest opens an invite
```
/{slug}/{secret}/{guest-slug}   (server, ISR 300 s)
  getWeddingData(slug)  ── unstable_cache, revalidate 300, tag "wedding-data"
     weddings/{slug}  → expired or missing? → wedding_archives/{slug} (+ expired:true)
     strips owner_uid, expire_at
  expired → redirect /{slug}
  └ WeddingPage (client)
      cache hit (yt-guest:…, same link_key, < 60 days) → use it, no read
      else getDoc(weddings/{slug}/guests/{guest-slug})
           doc.link_key !== secret → "Invitation not found"
           else render + cache
      expired wedding → name prompt ("you're late for the wedding!") → template with every event
  └ template (dynamic import, ssr:false) by template_id
      shows only events with event_seats > 0, seat counts, custom_note, RSVP block
```

### 9.6 Guest RSVPs (`RsvpSection`)
- Shown only if `wedding.rsvp_enabled` and a guest is resolved.
- `updateDoc(publicGuestPath(slug, publicGuestId(guest)), {rsvp_status, rsvp_updated_at, rsvp_count: increment(1)})`, written straight to Firestore with no API route.
- Picking the same answer again costs nothing. After 3 changes the UI shows "Your response is final."
- Patches the local cache so a reload shows the new answer.
- The dashboard sees it live via `subscribeToPublicRsvps`. Reports pick it up through the Guest List self-heal, Insights → Refresh, or the shared report page's live count.

### 9.7 Reports & Insights
- **Insights** (`/dashboard/analytics`) runs `onSnapshot(wedding_reports where created_by == uid)` and reads no guest docs.
  - **Refresh:** `recountGuests` (reads private + public guests) → `saveReport`.
  - **Copy share link:** `getShareLink` creates a `share_token` UUID on first use → `https://yourstrulyinvites.com/i/report/{token}`.
  - **Delete data** (irreversible, `deleteCustomerData`): set `deletion: "started"` → freeze the report (`final: true`, recounted unless already frozen) → clear private + public guests → delete `weddings/{slug}` → delete the draft → `deletion: "done"`. Safe to re-run. What remains: the customer doc, the report, the share link, and the archive.
- **Status badge** (`reportStatus`): Delete incomplete → Wedding complete (final) → Expired (`expires_at` passed) → Live.
- **Shared report** `/report/{token}`: token must match the UUID regex; read via admin SDK. If not final, counts **live from public guest docs** on every view.

### 9.8 Leads
The landing scrapbook creates one `leads/{randomId}` per prospect and merges `dm_at` / `remind_at` / `whatsapp_at` as they act. Dashboard → Leads shows badges, a "Message" button (`wa.me`, adds `91` to 10-digit numbers), and delete.

---

## 10. Features in detail

### Invitation editor (`/dashboard`, sidebar "My Invitation")
Sections, each its own URL `?section=`:

| Section | Contents |
|---|---|
| **Fill from form** *(admin)* | Upload the couple's filled `Customer-Details-Form.xlsx`. Preview shows "will be filled", "check these" and "must fix". Apply fills the draft and the customer's contact details. Nothing is published. |
| **Design Template** | Template picker (4 templates) |
| **Couple Details** | Names, parents (toggle), blessing families, religious header + size/colour, RSVP toggle, seats-per-event toggle, occasion label, **URL slug**, **end date (DD/MM/YYYY)** |
| **Text & Wording** | Blessing intro, main invite, closing message: text, font, size, colour, italic, revert to default |
| **Events** | Add, remove, reorder. Group title, sub-event name, time, date, venue, cover photo, Maps URL, description (auto default + revert), ambient effect, custom particle image, **dress code** (heading, theme, hex shades, show/hide circles, size sliders, note, illustration) |
| **Our Story** | Toggle, heading, cards (date, title, photo, description) |
| **Photos & Video** | Hero, logo/monogram, global particle image, intro video URL, intro fallback background |
| **Music** | Audio URL (opt-in; no default track) |

- Events appear as sub-links in the sidebar (`&event=`).
- Header shows Saving… / Saved, **Share Draft**, and **Publish**.
- **Phone preview** on the right (desktop) renders the real template with `skipEnvelope`.
- **ImageUploader:** drag-drop or click → Cloudinary unsigned upload (≤ 10 MB), with a manual URL fallback.

### Templates
| ID | Name | Look | RSVP variant |
|---|---|---|---|
| `SaloniJay_v1` | Saloni & Jay | Indian wedding: marigolds, reds, gold; flip event cards | classic |
| `WeddingElegant_v2` | Elegant | Minimalist, soft florals | classic |
| `Anniversary_v3` | Anniversary | Deep blues and champagne | classic |
| `RoyalInvites_v1` | Royal Invites | Courtyard arch, **rope-pull envelope**, unrolling "farman" scroll timeline | royal |

All four share: `Envelope` (intro video tap-to-open, mute), `TemplateAmbientBackground` (petals / lights / rice & roses / stars / custom particle, memoized), `StorySection` (swipeable card stack), `DressCodeBlock`, `RenderCustomText`, `RsvpSection`, and the Cloudinary helpers. Event cards auto-size to their content (v1.91).

**Event masking:** a guest with `event_seats` sees only events where seats > 0. With no guest, every event shows.

**Defaults** (`src/lib/defaults.ts`): event descriptions and ambient effects keyed by event name (mandap, mameru, haldi, mehendi, bhakti sandhya, jaan aagman/baraat, hast melap/wedding, reception, sangeet…), with fuzzy matching.

### Guest List (`/dashboard/guests`)
- Stats (total / pending / accepted / declined / total seats), search, status filter.
- **Import wizard:** Step 1 confirms events (no blanks or duplicates). Step 2 takes the file (.xlsx or .csv), auto-maps columns to events, lets you re-map or skip columns, previews rows, then **append** (default; optionally skip names already on the list) or **replace** (with a warning that it kills sent links and RSVPs).
- **Seat cells:** `Family` → 4 · a number → exact · `Y/Yes/x/✓/true` → 1 · `N/No/-/blank/0` → not invited.
- Download sample sheet `Invite-Format.xlsx`.
- **Export links (.xlsx):** your imported sheet's columns + `Invite Link` + `RSVP` at the end. Available once published.
- Per-guest: personal link (copy), **WhatsApp send** (`wa.me/{phone}?text=…`), edit (name, phone, seats per event 0–20, personal note), delete.
- `.xlsx` is read in the browser with **no dependency** (`xlsxToCsv.ts` unzips with `DecompressionStream` + `DOMParser`). It uses the "Guest List" tab, else the first sheet.

### Customer form import (`invitationSheet.ts`)
- Finds the tab with "Detail" and "Your Answer" columns (prefers "Invite Details"). Labels are matched loosely.
- Dates: DD/MM/YYYY, "8 March 2026", ISO, or Excel serial. **Never MM/DD.**
- A blank answer never erases anything. Filled events **replace** the event list, but an event with a matching name **keeps its id**, so guest seats still point at it.
- Photos, name order, preferred design and special requests are shown but not applied.
- Self-check: `scripts/check-invitation-sheet.mjs` with `scripts/fixtures/customer-form-filled.json`.

### Expiry & keepsake
Covered in §9.3, §9.5 and `../INVITE_EXPIRY_AND_REPORTS.md`. Past the end date, personal links redirect to `/{slug}`, which serves the archive and asks for a name.

---

## 11. Caching, performance & cost controls

| Mechanism | Where | Effect |
|---|---|---|
| ISR `revalidate = 300` | all `[slug]` routes | Pages rebuild at most every 5 min |
| `unstable_cache` (300 s, tag `wedding-data`) | `getWeddingData` | One Firestore read per slug per 5 min, shared by page + metadata + all guest routes |
| Dynamic template imports (`ssr:false`) | WeddingPage, PhonePreview | Only the chosen template's JS loads |
| Guest localStorage cache (60 days, keyed by `link_key`) | `guestCache.ts` | Repeat visits make zero guest reads |
| Debounced draft save (4 s) + dirty flag | `useInvitationStore` | One write per pause, none if unchanged |
| Profile upsert throttle (24 h) | `userService` | |
| Single auth listener | `AuthContext` | Replaced 4 separate listeners |
| Report increments, not recounts | `bumpReport` | O(1) per guest change |
| Cloudinary presets | `cloudinary.ts` | `f_auto,q_auto,dpr_auto,c_limit`: hero 1600, card 800, logo 400, particle 200; video `f_auto,q_auto` |
| WebP static assets | `public/` (v1.6) | |
| Memoized ambient particles | `TemplateAmbientBackground` | No animation restart on parent re-render |

---

## 12. Scripts & self-checks

| Script | Run | Checks |
|---|---|---|
| `scripts/check-expiry.mjs` | `node scripts/check-expiry.mjs` | `endOfDay()`: day-first parsing, invalid dates rejected |
| `scripts/check-guest-cache.mjs` | `node scripts/check-guest-cache.mjs` | Cache hit/miss on `link_key`, TTL, patching |
| `scripts/check-invitation-sheet.mjs` | `node scripts/check-invitation-sheet.mjs` | Form parsing against the fixture |
| `scripts/check-xlsx-writer.mjs` | `node scripts/check-xlsx-writer.mjs` | Zip structure + CRCs as the app's reader walks them, XML escaping, header style |
| `scripts/check-guest-export.mjs` | `node scripts/check-guest-export.mjs` | Export columns: imported order kept, live name/seats, manual guests, re-import doesn't duplicate links |
| `scripts/make-test-guests.mjs` | `node scripts/make-test-guests.mjs` | Writes `scripts/fixtures/test-350-guests.xlsx` and prints the expected totals |
| `scripts/convert-public-images-to-webp.mjs` | `node scripts/convert-public-images-to-webp.mjs [--dry-run]` | One-time: converts `public/` jpg/png to WebP and deletes the originals |

There is no unit-test framework. Report counting and the rules have no automated tests.

---

## 13. Change log

Newest first. Dates are commit dates (IST).

### [Unreleased]: working tree, not yet committed
**Export guest links to Excel + 350-guest test sheet**
- **Guest List → "Export links"** downloads `{slug}-invite-links.xlsx`: **the imported sheet's own columns, in the same order**, then `Invite Link` and `RSVP` at the end (`src/lib/guestExport.ts`).
  - The name and event columns show the **current** name and seats (blank = not invited). Every other column (Sr No, Phone, Side, Notes…) is written exactly as imported.
  - Events added after the import get their own seat column. Guests added by hand fill the name and seat columns. `Phone (dashboard)` appears when any guest has a dashboard phone number.
  - Disabled until the invite is published, since links don't open before then. Exports every guest, whatever the search or filter.
  - Re-importing an export works, and the next export doesn't duplicate or keep stale link/RSVP columns.
- **Import now keeps each guest's whole row** as `Guest.sheet_row` (`{col, value, map?}[]`, file order). **Private:** `toPublicGuest` strips it with `phone_number`, so it never reaches the public guest doc. Guests imported before this change export with name + seat columns only; re-import to get the original columns back (a "replace" import changes their links).
- `buildGuestsFromCsv(rows, mapping, weddingId, headers?, familySeatCount?)`: new `headers` argument for true column order.
- **Imported guests keep the file's row order.** `created_at` is now 1 ms apart per row. Before, all rows shared nearly the same timestamp, so the list (and export) fell back to random-id order. Guests already imported keep their scrambled order until re-imported.
- Guest List shows "Not published yet: guest links won't open…" under the header while the invite is unpublished. Before, the reason was only in the disabled Export button's tooltip.
- New `src/lib/xlsxWriter.ts`: dependency-free .xlsx writer (stored zip + inline strings, bold frozen header, column widths), the counterpart of `xlsxToCsv.ts`. Self-check: `scripts/check-xlsx-writer.mjs`.
- New `scripts/make-test-guests.mjs` → `scripts/fixtures/test-350-guests.xlsx`: 350 guests across all 31 combinations of Haldi/Mehendi/Sangeet/Wedding/Reception plus 5 invited to nothing, every accepted seat spelling, and awkward names (duplicates, accents, commas, Devanagari, emoji, a 57-char name). Prints the totals the dashboard should show.
- `csvImporter.ts`: `import type` for its types, so scripts can load it. No behaviour change.

**Guest link id reverted + RSVP change limit**
- **Public guest doc id is back to the bare guest slug** (`weddings/{slug}/guests/{guest_slug}`). v2.2 had put the secret in the id (`{link_key}_{guest_slug}`). Removed `legacyPublicGuestId` and every dual-id fallback in `WeddingPage`, `RsvpSection`, `deleteGuest` and `syncSingleGuestToPublic`. `publishGuestList` moves any v2.2-style docs back on the next publish.
- `newLinkKey()` is back to 8 characters (`randomUUID().slice(0,8)`); v2.2 used 16 hex chars.
- **RSVP change limit:** new `Guest.rsvp_count` and `RSVP_MAX_CHANGES = 3`. The rules require `rsvp_count` to rise by exactly 1 per answer, to at most 4. `RsvpSection` uses `increment(1)`, ignores re-picking the same answer, shows "You can change it N more times", then "Your response is final." `rsvpsByGuestId` carries `rsvp_count` so edits and republishes don't reset it, and omits undefined fields.
- Files: `firestore.rules`, `src/lib/guestService.ts`, `src/lib/types.ts`, `src/components/RsvpSection.tsx`, `src/app/[slug]/WeddingPage.tsx`, `src/app/dashboard/guests/page.tsx` (comment).
- ⚠️ **Before shipping:** deploy the new rules **and** the app together. Then republish every live wedding so guest docs move back to slug ids. Read the security note in §14 first.

### v2.2 (`2eca897`, 2026-12-09): "ness fixes" (security hardening)
- **Rules locked down to admin-only:** removed `isCustomerOwner` / `isCustomerAdminOrOwner`, removed the `users/{uid}/invitation` and `users/{uid}/guests` rules, and removed owner-based writes on `weddings`, `wedding_archives` and guest docs.
- `users/{uid}`: create only with `role == "customer"` and no `plan`; update may not touch `role`/`plan`.
- Removed the rule that let guests bump report counters. Reports are now corrected by the Guest List self-heal, Insights → Refresh, and the live count on the shared report page (`countPublicGuests`).
- RSVP rule validates `rsvp_updated_at` (string, ≤ 40 chars).
- Public guest doc id became `{link_key}_{guest_slug}` with legacy fallbacks, and `link_key` grew to 16 hex chars. *(Reverted in Unreleased.)*
- Guest List: report self-heal effect, guarded against mixing customers mid-switch. `rsvpsByGuestId` dedupes by `guest_id`.
- `CustomerContext`: non-admins get no customers. Deleted `firebase-debug.log`.

### v2.1 (`c0f354a`, 2026-12-09): leads rules updated
- Leads became **one doc per prospect**, with each action merged in: `validLead()` plus an update rule that keeps `created_at` fixed. Fields `updated_at`, `dm_at`, `remind_at`, `whatsapp_at` replaced the single `action` field.
- Leads page reworked: badges per action, "Message" on WhatsApp, Instagram DM hint, sorted by `updated_at`.

### v2.0 (`699d0d1`, 2026-12-09): sample link for prospects
- New **Leads** page (`/dashboard/leads`, admin) and sidebar entry.
- New `leads/{id}` rules: anyone may create a small, validated lead; admins read and delete.
- Customer-selection gate skips `/dashboard/leads`.

### v1.91 (`7b32a13`, 2026-12-09): auto resizing
- Event cards in SaloniJay, WeddingElegant and Anniversary now size to their content (grid stack, `minHeight: 18rem`) instead of fixed heights per event or dress code.
- Sign-in page simplified to Google only (about 115 lines removed).

### v1.9 (`ad0f65e`, 2026-12-08): organized the sidebar
- Editor split into URL-addressable sections (`editorSections.ts`, `?section=`, `&event=`), nested under "My Invitation" in the sidebar, with each event listed as a sub-link.

### v1.83* (`4809097`, 2026-12-07; *the commit had no version, number assigned here): customer form import, downloadable sheets, configurable seat count
- **Fill from form:** `SheetImportPanel` + `invitationSheet.ts` read `Customer-Details-Form.xlsx` into the draft and customer.
- **Dependency-free .xlsx reader** (`xlsxToCsv.ts`); the guest import accepts `.xlsx`.
- Downloadable `public/Customer-Details-Form.xlsx` and `public/Invite-Format.xlsx`.
- **`show_seat_counts`** toggle ("Show seats per event").
- `scripts/check-invitation-sheet.mjs` + fixture.

### v1.82 (`8c7d86c`, 2026-11-24): removed motif
- Removed a decorative motif from `RoyalInvites_v1`.

### v1.81 (`80be1a8`, 2026-11-16): fixed URL
- `buildMagicLink` fix for the new secret link format.

### v1.8 (`b2c03f7`, 2026-11-16): secret guest URL
- New route `/{slug}/{secret}/{guest_slug}`, with `Guest.link_key` checked against the URL.
- `link_key` rotates on every guest edit, so old links stop working.
- **Guest localStorage cache** (`guestCache.ts`, 60-day TTL) + `scripts/check-guest-cache.mjs`.
- `/{slug}/{guest_slug}` only opens for guests without a `link_key`.

### v1.7 (`11273fe`, 2026-11-15): expiry, keepsake, reports, Delete data
- **Wedding end date** (`end_date`, `expiry.ts`, `expire_at` stamped on live docs) + `scripts/check-expiry.mjs`.
- **`wedding_archives/{slug}`** keepsake. Expired personal links redirect to `/{slug}` and show the name prompt.
- **`wedding_reports/{slug}`** + `reportService.ts` + **Insights** page + `ReportView`.
- **Public report** `/report/{token}` through **firebase-admin** (`firebaseAdmin.ts`, `FIREBASE_SERVICE_ACCOUNT`).
- **Delete data** (freeze report, then delete guests, live doc and draft).
- **Deleted** `/api/rsvp` and `/api/chat` API routes and the `planner` page. RSVPs now go straight to Firestore.
- Rules: `notExpired`, archives, reports.

### v1.63 (`5344385`, 2026-11-11): configurable dress code
- Dress code size sliders (title, swatch, text), show/hide shades.

### v1.62 (`04d5468`, 2026-11-08): dress code + Our Story
- `DressCodeBlock` on event cards in all templates.
- `StorySection` (swipeable "Our Story") in all templates.

### v1.61 (`2f37147`, 2026-11-08): RSVP base URL fix

### v1.6* (`bf3535d`, 2026-11-08; *the commit had no version, number assigned here): WebP + RSVP in all templates
- All `public/` images converted to **WebP** (`convert-public-images-to-webp.mjs`).
- **`RsvpSection`** added to all four templates; `rsvp_enabled` toggle; guest RSVP update rule.
- **Cloudinary helpers** (`cloudinary.ts`) used by every template.
- `TemplateAmbientBackground` consolidated and memoized.

### v1.52 (`394dea8`, 2026-10-21)
- Share page and `guestService` link fixes (public-domain links).

### v1.51 (`dc32aa7`, 2026-10-20): "not fixed"
- Default asset tweaks (`defaultAssets.ts`); intro video handling in templates.

### v1.5 (`abc816e`, 2026-10-20): build fix + CSV import
- **CSV import rewrite:** any name column, events matched by name, re-map or skip columns, Family/number/Y/N cells, two-step wizard.

### v1.4 (`34e5e27`, 2026-10-20)
- `basePath` exposed via `NEXT_PUBLIC_BASE_PATH`; root `/` → `/i` redirect; server-action origins.
- `defaultAssets.ts` (Vercel Blob intro video/bg). Firebase env-var validation; no hardcoded keys.

### v1.3 (`ec1e046`, 2026-10-01)
- `.npmrc legacy-peer-deps`; added `use-toast`, `use-mobile` hooks.

### v1.2 (`b8bd668`, 2026-10-01)
- `basePath.ts` / `withBasePath()` for raw asset URLs under `/i`.

### v1.1 (`0421439`, 2026-10-01)
- Build fix in `ui/chart.tsx`.

### v1.0 (`ef14a48`, 2026-10-01): initial deployment
- Next.js app with dashboard, 4 templates, multi-customer admin model, guest list, CSV import, publish to `weddings/{slug}`, magic links, Firestore rules, shadcn/ui.

### v0 (`3bc8875`, 2026-04-13)
- `create-next-app` scaffold.

---

## 14. Known gaps & risks

Found while writing this doc. Each needs a decision or a fix.

1. **🔴 Security (uncommitted change):** public guest docs are keyed by the **guessable** guest slug (`priya-aunty`), `get` is open to anyone, and **the doc itself contains `link_key`**. Anyone who guesses `/{slug}` + a name can read that guest's doc, including the secret, their events, seats and personal note, and can RSVP for them. The `link_key` check runs in the browser only. v2.2's `{link_key}_{guest_slug}` id fixed this; the working tree undoes it. To keep slug ids safely, at least stop writing `link_key` (and `guest_token`) to the public doc and enforce the secret elsewhere.
2. **On-demand revalidation doesn't exist.** `[slug]/page.tsx` mentions `/api/revalidate?slug=` and `getWeddingData` mentions `revalidateTag`, but neither is implemented (there is no `src/app/api/`). After a republish or Delete data, visitors can see stale content for up to 5 min.
3. **Legacy `?t=` links without `gid`** query the guest collection (`getDocs` with `where`). That is a `list`, which is admin-only now, so those links no longer personalize.
4. **Deleting a customer** (Customers page) deletes only the root doc. The draft, guests, live wedding, archive and report stay behind. Run Insights → Delete data first.
5. **`isAdmin()` costs a read** on every rule evaluation that uses it. Custom auth claims would avoid that.
6. **Timezone:** expiry uses the publishing device's local time.
7. **Changing a published slug** leaves the old live doc, archive and report orphaned.
8. **Share page fallback:** with no slug it shows `saloni-jay-demo`.
9. **Cosmetic and unused code:** the "Draft · Free Plan" badge is hardcoded; the Music "on open" toggle does nothing (`onChange={() => {}}`); `RegionContext` and `components/AmbientBackground.tsx` are unused; `CLOUDINARY_API_KEY/SECRET` are set but unused; `README.md` now just points to this file.
10. **Rules have no emulator tests.**
11. **Large media files in the repo root** (`*.MOV`, `*.mp4`, about 36 MB) are not git-ignored.

---

## 15. Deploy checklist

1. `npm run build` passes locally.
2. Run the self-check scripts (§12) if you touched `expiry`, `guestCache` or `invitationSheet`.
3. **Firestore rules changed?** Publish them in the Firebase console **at the same time** as the app deploy. Old rules + new code (or the reverse) breaks publishing and RSVPs.
4. New env var? Add it in Vercel for **Production and Preview**, then redeploy.
5. Push → Vercel deploys `yours-truly`.
6. Changed the guest doc id, link format, or archive/report shape? **Republish every live wedding.**
7. Smoke test: sign in → open a customer → publish → open a personal link → RSVP → check Guest List and Insights → open the share report.
8. Add a change-log entry here (§16).

---

## 16. How to add a change-log entry

Copy this to the top of §13 and fill it in:

```markdown
### vX.Y (`<short sha>`, YYYY-MM-DD): <one-line title>
- **What changed:** …
- **Why:** …
- **Files:** `path/a.ts`, `path/b.tsx`
- **Rules changed?** yes/no. If yes, what, and whether they're deployed
- **Data migration / republish needed?** yes/no
- **Env vars added?** …
```

Also update the sections above when the change touches them: data model (§7), rules (§8), flows (§9), features (§10) and known gaps (§14).
