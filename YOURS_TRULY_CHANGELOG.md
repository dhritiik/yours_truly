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
    │   ├── dashboard/  DashboardShell, InvitationEditor, editorSections, PhonePreview, AdjustOverlay,
    │   │               TemplatePicker, ImageUploader, SheetImportPanel, TextColor
    │   ├── Envelope, RsvpSection, StorySection, DressCodeBlock, RenderCustomText, Wording,
    │   │   ReportView, TemplateAmbientBackground (shared by all templates)
    │   ├── FilmIntro.tsx                    Tap-to-open film + music button (every template since Lotus Lake)
    │   ├── AmbientBackground.tsx            (not imported anywhere; legacy)
    │   └── ui/                              shadcn/ui primitives
    ├── contexts/   AuthContext, CustomerContext, WeddingContext, RegionContext (unused)
    ├── hooks/      useInvitationStore (draft load/save/publish), use-toast, use-mobile,
    │               use-countdown
    ├── lib/        types, layoutAdjust, textStyle, invitationText, firebase, firebaseAdmin, basePath, cloudinary, defaultAssets,
    │               defaults, expiry, customerService, guestService, guestCache,
    │               reportService, userService, getWeddingData, csvImporter,
    │               invitationSheet, xlsxToCsv, utils, templateEvents
    └── templates/  SaloniJay_v1, WeddingElegant_v2, Anniversary_v3, RoyalInvites_v1,
                    LotusLake_v1, RoseCourt_v1,
                    Zardozi_v1, HaveliGate_v1,
                    MorPankh_v1, Rajwada_v1, RoyalBaraat_v1, Eternity_v1 (the last eight each with a .module.css)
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
| `/dashboard/leads` | Client | admin | Leads list (50 per page, newest activity first) |
| `/{slug}` | ISR (300 s) + client | public | Generic invite. If the wedding expired or was deleted, serves the archive and asks for a name |
| `/{slug}/{guest-slug}` | ISR + client | guest | Legacy personal link. Only opens for guests with **no** `link_key` |
| `/{slug}/{secret}/{guest-slug}` | ISR + client | guest | **Current** personal link. `secret` must equal the guest doc's `link_key` |
| `/{slug}?t={token}&gid={guest_id}` | ISR + client | guest | Oldest link format (token check) |
| `/preview-frame` | Client | dashboard | The screen inside the editor's preview iframe. Gets the draft by `postMessage`, reads nothing from Firestore. Only a spinner when opened directly |
| `/report/{token}` | Server (dynamic) | couple | Read-only report, `noindex` |

`report` and `preview-frame` are **reserved slugs**. Publishing refuses them.

Demo slugs served from hardcoded mock data in `getWeddingData`: `saloni-jay-demo`, `priya-rahul-demo`, `ayesha-vikram-demo`, `lotus-lake-demo`, `rose-court-demo`, `zardozi-demo`, `haveli-gate-demo`, `mor-pankh-demo`, `rajwada-demo`, `royal-baraat-demo`, `eternity-demo`.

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
`customer_id (UUID), bride_name, groom_name, display_name ("Bride & Groom"), created_by (admin uid), created_at, status, contact_name?, contact_email?, contact_phone?, wedding_date? (YYYY-MM-DD), notes?, owner_uid?, invitation_slug? (set on publish), end_date? ("DD/MM/YYYY"), deletion? ("started"|"done"), guests_synced? (see §9.4)`

### `WeddingData` (draft, live, and archive share this shape)
| Field | Meaning |
|---|---|
| `wedding_id` | = customer id |
| `slug` | URL path, sanitized to `[a-z0-9_-]`. `-` and `_` at the start or end are trimmed on Publish |
| `template_id` | `SaloniJay_v1` \| `WeddingElegant_v2` \| `Anniversary_v3` \| `RoyalInvites_v1` \| `LotusLake_v1` \| `RoseCourt_v1` \| `Zardozi_v1` \| `HaveliGate_v1` \| `MorPankh_v1` \| `Rajwada_v1` \| `RoyalBaraat_v1` \| `Eternity_v1` |
| `couple` | `bride, groom, bride_parents?, groom_parents?, story_text?, blessing_families[], signoff_names[]` |
| `assets` | `hero_image, logo_image, intro_video?, intro_bg?, audio_url?, ambient_particle_url?` |
| `events[]` | `WeddingEvent` (below) |
| `religious_header`, `religious_header_style {fontSize,color}` | e.g. "॥ श्री गणेशाय नमः ॥" |
| `occasion_label` | e.g. "wedding ceremony", "50th Anniversary Celebration" |
| `theme_texts` | `{ blessing_intro, main_invite, closing_message }`, each a `CustomTextSection {text,fontFamily,fontSize,color,isItalic,isCustomized?}` |
| `story_enabled`, `story_heading`, `story_cards[] {id,date,title?,image_url,description}` | "Our Story" section |
| `wording` | `{key: text}`: lines the templates write themselves ("We cordially invite"), reworded in the dashboard. Missing or empty = the template's own. Shared by all templates |
| `text_colors` | `{key: "#rrggbb"}` per `data-adj` key; `{key}-bg` = what is behind it (buttons). Missing = the template's own colour. Lines on an event card are in `events[].colors` instead, same shape |
| `names_font` | Font of the couple's names, one of `NAME_FONTS` (`src/lib/textStyle.ts`). Missing or empty = the template's own |
| `layout` | `{template_id: {phone\|tablet\|desktop: {key: {x, y, s, z?, h?}}}}`: moves and resizes made in the preview. `x`, `y` in % of a phone's width, `s` = size (1 = as designed), `z` = brought to the front (1 to 15), `h` = extra length of the event cards (0 to 200, same unit as `y`). Tablet inherits phone and desktop inherits tablet until adjusted |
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
| IndexedDB `firestore/[DEFAULT]/…` | **Dashboard and sign-in only:** Firestore's own cache of everything the dashboard read, **including guest phone numbers**. Deleted on sign-out. Never created on invite pages |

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
   └ DashboardGuard ── not signed in (or signed out in any tab)
                        → clearDashboardCache() → full page load of /sign-in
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
3. **One transaction** reads `weddings/{slug}`, `wedding_archives/{slug}` and `customers/{id}` from the server, then writes **only the top-level fields that differ** (`changedFields()` in `src/lib/changedFields.ts`). A doc that already matches is not written. All saved or none.
4. **Slug collision guard:** if either invite doc exists with a different `owner_uid` or `wedding_id`, refuse.
5. Wanted state of `wedding_archives/{slug}` = draft + `rsvp_enabled: false` (no expiry). Of `weddings/{slug}` = draft + `owner_uid`, `expire_at`. `published_at` moves only together with a real change.
6. Merge `published_at`, `slug` into the draft, if they moved.
7. `customers/{id}`: `invitation_slug`, `end_date`, and **clear `deletion`** (a republish revives the customer).
8. **Guest sync, only if needed.** Compare `customers/{id}.guests_synced` with `guestsSyncMark(slug, end_date)`:
   - **Same:** nothing to do. The live guest docs depend only on the slug, the end date and the guest list, and guest changes go live on their own. **0 guest reads.**
   - **Different or missing** (first publish, new slug, new end date, after Delete data, after an interrupted bulk change): set `guests_synced: ""`, then `publishGuestList()` mirrors private guests to public (below). About 2 reads per guest.
9. `saveReportChanges()` (1 read, writes only what differs): `event_list` names captured and `final: false`. Counts are rewritten from the guests step 8 just synced. If step 8 was skipped, the stored counts stay.
10. If step 8 synced, set `guests_synced` to the new mark. This is last, so a publish that fails halfway compares every guest again next time and sends what is missing.

The editor says "Already up to date" when nothing was written. `events` is one list in the doc, so editing one event sends the whole list.

### 9.4 Guest list sync (private ⇄ public)

| Action | Private write | Public write | Report |
|---|---|---|---|
| Add guest (modal) | `saveGuest`: one batch, private + public | (same batch) | `bumpReport(undefined, g)` |
| Edit guest | `saveGuest(…, previous)` with a **new `link_key`**: one batch, private + public | (same batch); deletes the old doc if its id changed | `bumpReport(before, after)` |
| Delete guest | batch delete private + public | (same batch) | `bumpReport(g, undefined)` |
| Clear all | `clearGuests` (chunked) | public cleared too | `saveReport(zeros)` |
| Import, **append** | `importGuests` (new slugs avoid taken ones) | `addGuestsToPublic` (new guests only) | `saveReport(countGuests(all))` |
| Import, **replace** | `clearGuests` + `importGuests` | public cleared too, then `addGuestsToPublic` | `saveReport(countGuests(imported))` |
| Publish | (back-fills missing `guest_slug`/`link_key`) | `publishGuestList`: add missing docs, send only the changed fields of the others, delete unwanted ones, **keep RSVPs**. Skipped when `guests_synced` still matches (§9.3) | recount from the synced guests, or unchanged if skipped |
| **Re-sync guests** (button) | (same back-fill) | `publishGuestList`, always | `saveReport(countGuests(synced))` |

**`customers/{id}.guests_synced`** is the mark that lets Publish skip the guest sync. Its value is `v1|{slug}|{expiry ISO}`.
- Set only after a complete sync. Empty or missing means "sync everything on the next Publish".
- Clear all, import and Re-sync set it to `""` first and put it back when they finish (`bulkGuestChange`), so an interrupted one is repaired by the next Publish.
- A single add, edit or delete made while the draft's slug or end date differs from the mark clears it in the same batch (`dropStaleSyncMark`).
- **Changing the shape or id of the public guest doc? Bump `v1` in `guestsSyncMark()`**, or republishing will not rewrite existing guests.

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
  - **Refresh:** `recountGuests` (reads the private guests + only the answered public ones) → `saveReport`.
  - **Copy share link:** `getShareLink` creates a `share_token` UUID on first use → `https://yourstrulyinvites.com/i/report/{token}`.
  - **Delete data** (irreversible, `deleteCustomerData`): set `deletion: "started"` → freeze the report (`final: true`, recounted unless already frozen) → clear private + public guests → delete `weddings/{slug}` → delete the draft → `deletion: "done"`. Safe to re-run. What remains: the customer doc, the report, the share link, and the archive.
- **Status badge** (`reportStatus`): Delete incomplete → Wedding complete (final) → Expired (`expires_at` passed) → Live.
- **Shared report** `/report/{token}`: token must match the UUID regex; read via admin SDK. If not final, counts **live from public guest docs** on every view.

### 9.8 Leads
The landing scrapbook creates one `leads/{randomId}` per prospect and merges `dm_at` / `remind_at` / `whatsapp_at` as they act. Dashboard → Leads shows badges, a "Message" button (`wa.me`, adds `91` to 10-digit numbers), and delete. It loads 50 per page (51 the first time, to know if there is a next page) with **Previous / Next**. Pages already seen are kept in memory, so going back reads nothing.

---

## 10. Features in detail

### Invitation editor (`/dashboard`, sidebar "My Invitation")
Sections, each its own URL `?section=`:

| Section | Contents |
|---|---|
| **Fill from form** *(admin)* | Upload the couple's filled `Customer-Details-Form.xlsx`. Preview shows "will be filled", "check these" and "must fix". Apply fills the draft and the customer's contact details. Nothing is published. |
| **Design Template** | Template picker (12 templates) |
| **Couple Details** | Names, parents (toggle), blessing families, religious header + size/colour, RSVP toggle, seats-per-event toggle, occasion label, **URL slug**, **end date (DD/MM/YYYY)** |
| **Text & Wording** | Blessing intro, main invite, closing message: text, font, size, colour, italic, revert to default |
| **Events** | Add, remove, reorder. Group title, sub-event name, time, date, venue, cover photo, Maps URL, description (auto default + revert), ambient effect, custom particle image, **dress code** (heading, theme, hex shades, show/hide circles, size sliders, note, illustration) |
| **Our Story** | Toggle, heading, cards (date, title, photo, description) |
| **Photos & Video** | Hero, logo/monogram, global particle image, intro video URL, intro fallback background |
| **Music** | Audio URL (opt-in; no default track) |

- Events appear as sub-links in the sidebar (`&event=`).
- Header shows Saving… / Saved, **Share Draft**, and **Publish**.
- **Preview** on the right (desktop only) renders the real template with `skipEnvelope`, on a phone, tablet or desktop screen. **Adjust & edit text** edits it directly (`layoutAdjust.ts`, `invitationText.ts`):
  - To make something adjustable, add `data-adj="{key}"` to it (lowercase letters and `-`). Keys ending in `-art` or `-card` are scaled as a whole: use them for anything whose width is a % of what it sits in. Renaming a key drops the adjustments saved under it.
  - Screens from 768 px use the tablet layout, from 1024 px the desktop one.
  - Clicking the selected element again picks the one underneath, or the group around it (both blessing families, the whole guest line).
  - Clicking also opens the matching section on the left, with its field outlined. `invitationText.ts` maps each `data-adj` key to its field; the input there carries the same id in `data-field`. Event cards and story cards carry `data-item`, so the right one opens.
  - Text a template writes itself goes in `<Wording k="{key}">`, with `k` the same as the `data-adj` around it, and is listed in `WordingKey` and `WORDING`. `check-invitation-text.mjs` fails on a key that is not mapped.
  - `InvitationStyle` writes all of this as CSS for both the preview and the live invite: `layoutCss` (position, size, length), `textStyleCss` (colours, names font).
  - Event cards get longer through `data-panel`, the element holding the card's text. A new template needs one, plus its line in `eventColors()`; `check-invitation-text.mjs` checks both.
- **ImageUploader:** drag-drop or click → Cloudinary unsigned upload (≤ 10 MB), with a manual URL fallback.

### Templates
| ID | Name | Look | RSVP variant |
|---|---|---|---|
| `SaloniJay_v1` | Saloni & Jay | Indian wedding: marigolds, reds, gold; flip event cards | classic |
| `WeddingElegant_v2` | Elegant | Minimalist, soft florals | classic |
| `Anniversary_v3` | Anniversary | Deep blues and champagne | classic |
| `RoyalInvites_v1` | Royal Invites | Courtyard arch, **rope-pull envelope**, unrolling "farman" scroll timeline | royal |
| `LotusLake_v1` | Lotus Lake | Painted lake palace: a lotus blooms open, each event is a flower, countdown on floating diyas, guests float a lamp at dusk | lotus |
| `RoseCourt_v1` | Rose Court | Sage and ivory garden: a flower curtain parts, petals are brushed off the date, events climb a vine, guests shower petals | rose |
| `Zardozi_v1` | Zardozi | Embroidery: velvet unlaces onto a stitched garden, events sewn into hoops, stitched calendar, lantern night | zardozi |
| `HaveliGate_v1` | Haveli Gate | Painted haveli doors open onto a palace at dusk, events behind jharokha shutters, countdown in niches | haveli |
| `MorPankh_v1` | Mor Pankh | Krishna's peacock feather: plumes part onto the moonlit Yamuna, events in tail fans, countdown in feather eyes, guests play a flute | peacock |
| `Rajwada_v1` | Rajwada | Walk through palace arches to a pink Rajasthani palace, events on royal banners with tassels, guests light the palace | rajwada |
| `RoyalBaraat_v1` | Royal Baraat | The couple drive through the palace gate, events on velvet scrolls that unroll with the scroll while the car drives beside them, countdown on gold seals | baraat |
| `Eternity_v1` | Eternity | Modern couple: linked gold and diamond bands on bordeaux lacquer, events led by large hairline dates, rings the guest can turn | eternity |

All twelve share: `TemplateAmbientBackground` (petals / lights / rice & roses / stars / custom particle, memoized), `StorySection` (swipeable card stack), `DressCodeBlock`, `RenderCustomText`, `RsvpSection`, and the Cloudinary helpers. Event cards auto-size to their content (v1.91). The first four open with `Envelope`; Lotus Lake, Rose Court, Zardozi, Haveli Gate, Mor Pankh, Rajwada, Royal Baraat and Eternity open with `FilmIntro` (a custom intro video or background still overrides it), and read events through `lib/templateEvents.ts`. Those eight use container queries, so the phone preview shows the real phone layout.

**Event masking:** a guest with `event_seats` sees only events where seats > 0. With no guest, every event shows.

**Defaults** (`src/lib/defaults.ts`): event descriptions and ambient effects keyed by event name (mandap, mameru, haldi, mehendi, bhakti sandhya, jaan aagman/baraat, hast melap/wedding, reception, sangeet…), with fuzzy matching.

### Guest List (`/dashboard/guests`)
- Stats (total / pending / accepted / declined / total seats), search, status filter.
- **Import wizard:** Step 1 confirms events (no blanks or duplicates). Step 2 takes the file (.xlsx or .csv), auto-maps columns to events, lets you re-map or skip columns, previews rows, then **append** (default; optionally skip names already on the list) or **replace** (with a warning that it kills sent links and RSVPs).
- **Seat cells:** `Family` → 4 · a number → exact · `Y/Yes/x/✓/true` → 1 · `N/No/-/blank/0` → not invited.
- Download sample sheet `Invite-Format.xlsx`.
- **Export links (.xlsx):** your imported sheet's columns + `Invite Link` + `RSVP` at the end. Available once published.
- **Re-sync guests:** compares every live guest link with the private list, repairs the ones that differ and keeps RSVPs. A repair button for when a guest's link shows old details. Disabled when the slug or end date has unpublished changes, because Publish then syncs everyone itself.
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
| `unstable_cache` (300 s, tag `wedding-data`) | `getWeddingData` | One Firestore read per slug per 5 min or Publish, shared by page + metadata + all guest routes |
| Dynamic template imports (`ssr:false`) | WeddingPage, preview-frame | Only the chosen template's JS loads |
| Guest localStorage cache (60 days, keyed by `link_key`) | `guestCache.ts` | Repeat visits make zero guest reads |
| Debounced draft save (4 s) + dirty flag | `useInvitationStore` | One write per pause, none if unchanged |
| Profile upsert throttle (24 h) | `userService` | |
| Single auth listener | `AuthContext` | Replaced 4 separate listeners |
| Report increments, not recounts | `bumpReport` | O(1) per guest change |
| Only answered RSVPs are read | `answeredGuestsQuery` (Guest List, Insights → Refresh, Delete data) | 1 read per guest + 1 per answer, instead of 2 per guest |
| Dashboard browser cache | `firebase.ts` (`persistentLocalCache`, multi-tab) | Reopening a page within 30 min reads only changed docs. After 30 min Firestore bills it as new |
| Publish skips unchanged guests | `guests_synced` (§9.4) | 0 guest reads for a design-only publish |
| Publish writes only what changed | `changedFields` (§9.3) | 0 writes when nothing changed; a guest doc is written only if it differs |
| Leads pagination | `/dashboard/leads` | 51 reads instead of up to 300 |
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
| `scripts/check-dashboard-reads.mjs` | `node scripts/check-dashboard-reads.mjs` | Runs the real publish, guest-edit and report code on an in-memory Firestore (`fixtures/fake-firestore.mjs`) that counts reads and writes: which fields Publish sends, when it may skip the guest sync, RSVPs kept, interrupted syncs repeated, phone numbers never public |
| `scripts/check-template-events.mjs` | `node scripts/check-template-events.mjs` | Painted templates: which events a guest sees, grouping, countdown date parsing, event emblems |
| `scripts/check-invitation-text.mjs` | `node scripts/check-invitation-text.mjs` | Text editing in the preview: every field reads back what was typed, edits reach only the right event or card, every `data-adj` key is mapped |
| `scripts/check-layout-adjust.mjs` | `node scripts/check-layout-adjust.mjs` | Move & resize: device inheritance, reset, per-template layouts, event card length, the generated CSS, bad values kept out of it |
| `scripts/check-crop.mjs` | `node scripts/check-crop.mjs` | Crop rectangle stays inside the picture and keeps its shape; the crop in a Cloudinary URL is kept by the size presets, replaced, removed |
| `scripts/check-text-style.mjs` | `node scripts/check-text-style.mjs` | Colours per event and per invitation, reset, names font, bad values kept out of the public CSS |
| `scripts/make-test-guests.mjs` | `node scripts/make-test-guests.mjs` | Writes `scripts/fixtures/test-350-guests.xlsx` and prints the expected totals |
| `scripts/open-invite-tabs.mjs` | `node scripts/open-invite-tabs.mjs <links.xlsx> [--batch 35] [--limit N] [--base URL]` | Load test (Mac, needs Chrome): opens every link from an Export-links file in real tabs, 35 per incognito window; windows stay open. Prints how many guests each window read from Firestore |
| `scripts/convert-public-images-to-webp.mjs` | `node scripts/convert-public-images-to-webp.mjs [--dry-run]` | One-time: converts `public/` jpg/png to WebP and deletes the originals |

There is no unit-test framework. The rules have no automated tests.

---

## 13. Change log

### Unreleased (2026-12-15): resized elements no longer overlap on iPhones
- **What was wrong:** resizing in the preview uses CSS `zoom`, and iPhones apply it differently: the logo kept its original size, text inside a resized group was not resized, and moves landed too short. So an adjusted invite overlapped on iPhones while Chrome and the preview looked right. All templates.
- **Fix:** on Apple browsers the live invite no longer uses `zoom`. `src/lib/appleZoom.ts`, started by `WeddingPage`, sets the resulting sizes and moves directly. Chrome, Android and the dashboard preview are unchanged.
- **Limit:** iPhones older than iOS 16.4 still use `zoom`.
- **Tested:** the overlap was reproduced in the Mac's WebKit with its "evaluation time zoom" setting off, and is gone with the fix; positions match Chrome on SaloniJay, Rose Court and Zardozi. **Not tested:** a real iPhone.
- **Rules changed?** No. **Env vars added?** None. **Data migration / republish needed?** No.

### Unreleased (2026-12-15): new version shows at once, and laptops keep their own cover
- **Publish now refreshes the live invite at once.** Guests could get the previous version for 5 minutes, and the first visitor after that too, The editor calls `refreshInvites()` (`src/app/actions.ts`), which checks that the caller is an admin and clears the `wedding-data` cache tag. If that fails, the publish still counts and the editor says guests may see the old version for a few minutes. Pages already open need a reload.
- **Phone adjustments to the cover (`hero-*`, `scroll-hint`) no longer apply to tablet and desktop** (`ownCover` in `layoutAdjust.ts`). The type and logo are much larger there, so a phone's moves pushed the logo off the top. Everything below the cover still inherits.
- **Check after deploying:** published invites whose cover was adjusted only for phones go back to the designed cover on tablets and laptops.
- **Rules changed?** No. **Env vars added?** None, but `FIREBASE_SERVICE_ACCOUNT` is now also needed for the refresh. **Data migration / republish needed?** No.
- **Not tested:** the refresh with a real admin login.

### Unreleased (2026-12-15): Publish sends only what changed
- **What changed:** Publish compares the draft with the live docs and writes only the fields that were added, changed or removed. Re-sync guests does the same per guest. If nothing differs, the editor says "Already up to date".
- **350 guests, counted by the self-check's fake Firestore** (before → now, writes): nothing changed 5 → 0; one text changed 6 → 4 (draft save included); re-sync with nothing to repair 350 → 0; new end date 357 → 356, but each guest update holds only `expire_at`. One extra read per Publish (the report).
- **Fixed:** an RSVP sent while Publish was syncing guests could be overwritten.
- **Fixed:** the live invite, archive, draft and customer are now saved in one transaction, so a failed Publish can't leave them different from each other.
- **"Last live"** in the editor is now the last Publish that changed the invite.
- **Files:** new `src/lib/changedFields.ts`. Changed `useInvitationStore.ts`, `guestService.ts`, `reportService.ts`, `InvitationEditor.tsx`, `scripts/check-dashboard-reads.mjs`, `scripts/fixtures/fake-firestore.mjs`.
- **Rules changed?** No. **Env vars added?** None. **Data migration / republish needed?** No.
- **Not tested:** signed in against the live project.

### Unreleased (2026-12-15): phones show the same layout as the preview
- **What changed:** an adjusted invite no longer overlaps on a real phone when it looked right in the preview.
- **Why:** the preview is a 390 × 844 screen. Real phones are 360–430 wide and, with browser bars, about 550–750 tall, so names wrapped differently and the first section's bottom slid up into what had been moved. The preview was also 6px narrower because of its scrollbar.
- **How:** on upright phones `WeddingPage` sets the viewport meta to `width=390`, so the browser scales the preview's layout to the phone (`phoneViewport`). Once a template has any phone adjustment, `screenCss` also fixes the first section at 844px. Templates must size the first section with `calc(N * var(--cqh, 1cqh))` or `var(--screen-h, 100vh)`, never plain `cqh` / `vh`.
- **Limit:** on an adjusted invite the bottom of the first section (often the guest's name) is below the fold on a short phone. Tablets and desktops still use their own real size.
- **Files:** `src/lib/layoutAdjust.ts`, `InvitationStyle.tsx`, `WeddingPage.tsx`, all 12 templates, `scripts/check-layout-adjust.mjs`
- **Rules changed?** no. **Data migration / republish needed?** no, only a deploy

Newest first. Dates are commit dates (IST).

### [Unreleased]: working tree, not yet committed
**Edit text and colours in the preview**

- **What changed:** **Move & resize** is now **Adjust & edit text**. Clicking an element shows its text above the preview, ready to edit, and opens the same field on the left.
- Lines the templates write themselves ("We cordially invite", "Scroll for more", headings, buttons) can be reworded. They are listed under **Text & Wording → Other Lines**. Saved in `WeddingData.wording`.
- "We cordially invite", the guest's name and "to grace the … of" are separate elements on their own lines. So are the two blessing families. Adjustments saved on the old combined block still apply to the group.
- **Colours:** any line can be recoloured in the preview, and the fill behind it when it has one (the event name's button, the map button). Both sets of parents and both blessing families also have a picker under Couple Details. Event lines have theirs under **Events → Colours**, one set per event, with "Use these colours on every event".
- **Font of the names:** 14 fonts, under Couple Details or in the preview. One choice for the cover, the two name headings and the footer. Only the chosen font is downloaded.
- **Event card length:** drag the selected card's bottom edge, or use the Length slider. Applies to every card; never shorter than the text.
- **Crop photos:** select a logo, event photo, story photo or dress-code picture and press **Crop photo**; with nothing selected, **Crop cover photo**. The crop is part of the Cloudinary URL (`c_crop,…`, written by `setCrop`), so nothing else is stored and the upload stays whole. Where the design fills a frame, the crop keeps that frame's shape. Only uploaded (Cloudinary) pictures can be cropped.
- Names typed over several lines stay on one line in link previews and reports.
- New fields on the left: sign-off names and the event's parking note, which only the form import could fill before.
- **Event cards** can be moved and resized as a whole (`event-card`). Like other event changes, this applies to every card. Clicking a selected flip card again turns it over.
- **Line breaks:** Enter starts a new line in any invitation text (`white-space: pre-line` on `[data-adj]`, in `InvitationStyle`). Blank lines in event descriptions now show on the first four templates too.
- **Overlap:** **Bring to front** puts an element above its neighbours and lets it cross into the next section. `layerCss` lifts the section's `overflow: hidden` and `content-visibility` only where it is used.
- Fixed: with several event cards, the selection box could jump to the first card.
- **Slug:** `-` can be typed again (it was trimmed on every keystroke) and `_` is allowed.
- **Files:** new `src/lib/invitationText.ts`, `src/lib/textStyle.ts`, `src/components/Wording.tsx`, `src/components/InvitationStyle.tsx`, `src/components/dashboard/TextColor.tsx`, `NamesFont.tsx`, `scripts/check-invitation-text.mjs`, `scripts/check-text-style.mjs`, `src/lib/crop.ts`, `src/components/dashboard/CropDialog.tsx`, `scripts/check-crop.mjs`. Changed `PhonePreview.tsx`, `AdjustOverlay.tsx`, `InvitationEditor.tsx`, `preview-frame/page.tsx`, `WeddingPage.tsx`, `layoutAdjust.ts`, `useInvitationStore.ts`, `types.ts`, all 12 templates, `StorySection`, `RsvpSection`.
- **Rules changed?** No. **Env vars added?** None. **Data migration / republish needed?** No. On deploy, live invites on the first three templates show the guest's name on its own line.

**Move & resize anything in the preview**

- **What changed:** the dashboard preview has Phone / Tablet / Desktop buttons and a **Move & resize** mode: drag an element to move it, drag its corner or pinch on a trackpad to resize, or use the size slider and the Right / Down boxes. Saved in `WeddingData.layout`, live after Publish. All 12 templates.
- The preview is now an iframe (`/preview-frame`) with a real 390, 820 or 1280 px screen. Before, the first four templates showed their desktop sizes inside the phone frame, because their breakpoints followed the laptop's window.
- The preview shows a sample guest ("Guest Name", 2 seats per event), so lines only a personal link shows can be placed. RSVP clicks are blocked there.
- **Cost:** no extra documents or reads. `layout` is part of the draft, the live doc and the archive, and uses the same 4 s debounced save.
- **Files:** new `src/lib/layoutAdjust.ts`, `src/app/preview-frame/page.tsx`, `src/components/dashboard/AdjustOverlay.tsx`, `scripts/check-layout-adjust.mjs`. Changed `PhonePreview.tsx`, `InvitationEditor.tsx`, `WeddingPage.tsx`, `useInvitationStore.ts`, `types.ts`, `globals.css`, and `data-adj` attributes in every template and in `StorySection`, `RsvpSection`, `DressCodeBlock`, `RenderCustomText`.
- **Rules changed?** No. **Env vars added?** None. **Data migration / republish needed?** No. Invites without `layout` look the same.

**Fewer Firestore reads from the dashboard**

For 350 guests, counted from the code:

| Action | Before | Now |
|---|---|---|
| Open Guest List | ~700 | 350 + 1 per guest who answered |
| Reopen it within 30 min | ~700 | only the guests that changed |
| Publish, design change only | ~1,400 | ~3 |
| Publish, new slug or end date | ~1,400 | ~700 |
| First publish | ~1,050 | ~350 |
| Insights → Refresh | ~700 | 350 + 1 per answer |
| Import, replace | extra ~700 for a full re-sync | no re-sync reads |
| Open Leads | up to 300 | 51, then 50 per new page |

- **1. Only answered RSVPs are read.** `subscribeToPublicRsvps` and `recountGuests` use the new `answeredGuestsQuery` (`rsvp_status in [Accepted, Declined]`). "Pending" public docs were loaded and then ignored.
- **2. Browser cache, dashboard only.** `firebase.ts` turns on Firestore's persistent cache when the page is `/dashboard*` or `/sign-in`. Invite pages are unchanged and store nothing.
  - The cache holds guest phone numbers, so `DashboardGuard` deletes it on sign-out (`clearDashboardCache`), also when the sign-out happened in another tab. The sidebar button now only signs out; the guard does the rest with a full page load.
  - The Guest List waits for the server before showing the list, so a stale cached list is never exported, edited or counted into the report.
  - Publish, Clear all, recounts and Delete data use `getDocsFromServer`. Offline they now stop with an error instead of acting on an old or empty list.
- **3. Publish no longer counts twice.** `publishGuestList` returns the guests it synced and the report is counted from those.
- **4. Publish skips the guest sync when no guest doc would change**, using the new field `customers/{id}.guests_synced` (§9.3, §9.4). New **Re-sync guests** button on the Guest List as a manual repair.
  - Single add/edit now writes the private and public copy in **one batch** (`saveGuest`; `updateGuest` and `syncSingleGuestToPublic` are gone), so the two can't drift apart.
  - A design-only Publish no longer refreshes the Accepted/Declined numbers in Insights. Opening the Guest List or pressing Refresh does, as before. The shared report page always counts live.
- **5. Leads are paginated:** 50 per page, Previous / Next.
- **Import, replace** adds the new guests straight to the emptied public list instead of running a full sync.
- **Fixed:** adding a guest by hand **without a phone number** failed, because Firestore rejects `undefined` values. The field is now left out.
- **Fixed:** the Guest List could crash if the guests loaded before the invitation draft. It now shows the spinner until both are there.
- **Files:** `src/lib/firebase.ts`, `src/lib/guestService.ts`, `src/lib/reportService.ts`, `src/lib/types.ts`, `src/hooks/useInvitationStore.ts`, `src/app/dashboard/layout.tsx`, `src/app/dashboard/guests/page.tsx`, `src/app/dashboard/leads/page.tsx`, `src/app/dashboard/analytics/page.tsx` (comment), `src/components/dashboard/DashboardShell.tsx`, `scripts/check-dashboard-reads.mjs`, `scripts/fixtures/fake-firestore.mjs`.
- **Rules changed?** No. **Env vars added?** None.
- **Data migration / republish needed?** No extra step. No wedding has `guests_synced` yet, so the first Publish of each one after this ships does a full sync (~700 reads), which also moves v2.2-style guest docs back to slug ids. Later ones skip.
- **Tested:** self-check (§12), production build, and the cache in Chrome (on for the dashboard, absent on invite pages, deleted on sign-out). **Not tested:** signed in against the live project. Check the Firebase usage graph after deploying.

**New template: Eternity**
- **What changed:** `Eternity_v1`, for modern couples: the camera pulls back from two linked wedding bands (gold, and platinum set with diamonds) on bordeaux lacquer; each event is led by its date in large hairline numerals; the guest can drag to turn the rings at the end. Same fields as the other film-intro templates. Demo: `/eternity-demo` (the one painted demo without petals).
- **Fixed:** story photo captions fell back to Times in Lotus Lake, Rose Court, Mor Pankh and Rajwada, because `.font-display` in `globals.css` names a font that does not load. They now use each template's display font.
- **Artwork:** original 3D renders, `public/eternity-*`.
- **Files:** `src/templates/Eternity_v1.*`. Registered in the same files as below; `eternity` variant added to `RsvpSection`, `StorySection`, `DressCodeBlock`.
- **Rules changed?** No. **Data migration / republish needed?** No. **Env vars added?** None.

**New template: Royal Baraat. Brighter Haveli Gate and Zardozi**
- **What changed:** `RoyalBaraat_v1`: the gate opens and the couple's flower-decked car drives up to the palace; each event is a velvet scroll that unrolls as the guest scrolls, and the car drives down a winding road beside them (road on the left on phones, in the middle with alternating scrolls from 760px). Same fields as the other painted templates. Demo: `/royal-baraat-demo`.
- **Haveli Gate:** new opening film and hero, a brighter sunset with sun rays behind the palace, lighter overlay.
- **Zardozi:** the beige checked linen is gone. Hero is an embroidered sunrise, the invitation sits on ivory satin with a gold flower trellis, the story on blush, the calendar on green silk. Film and event emblems re-rendered to match.
- **Artwork:** original, generated in code, `public/royal-baraat-*` (opening films 1.3–1.4 MB).
- **Files:** `src/templates/RoyalBaraat_v1.*`, `src/templates/HaveliGate_v1.module.css`, `src/templates/Zardozi_v1.*`, `public/haveli-gate-*`, `public/zardozi-*`. Registered in the same files as below; `baraat` variant added to `RsvpSection`, `StorySection`, `DressCodeBlock`.
- **Rules changed?** No. **Data migration / republish needed?** No. **Env vars added?** None.

**Two more painted templates: Mor Pankh and Rajwada**

- **What changed:** `MorPankh_v1` (peacock feathers: plume-fan opening, events in tail fans, flute that plays in the browser) and `Rajwada_v1` (Rajasthani palace: arch walk-through, events on hanging royal banners that grow with their text, palace the guest can light). Same fields as the other painted templates. Demos: `/mor-pankh-demo`, `/rajwada-demo`.
- **Fixed:** RSVP and story text fell back to Times in Lotus Lake, Rose Court, Mor Pankh and Rajwada, because `.font-body` in `globals.css` names a font that does not load. These four now use their own body font there.
- **Artwork:** `public/mor-pankh-*` and `public/rajwada-*` (each opening film is under 1 MB). Scenery is generated in code. The peacocks, feathers and elephants are real photographs, all CC0 or public domain, so no credit is required:
  - Perched peacock: https://wordpress.org/photos/photo/13669e510c/
  - Peacock with open tail: https://www.rawpixel.com/image/6033567/photo-image-background-public-domain-blue
  - Feather: https://commons.wikimedia.org/wiki/File:Pavo_cristatus_feather-scan.jpg
  - Feather eye: https://www.rawpixel.com/image/5913589/image-background-public-domain-blue
  - Elephant: https://www.rawpixel.com/image/6030783/photo-image-public-domain-nature-wedding
- **Files:** `src/templates/MorPankh_v1.*`, `src/templates/Rajwada_v1.*`. Registered in the same files as below; `peacock` / `rajwada` variants added to `RsvpSection`, `StorySection`, `DressCodeBlock`.

**Two more templates: Zardozi and Haveli Gate**
- **What changed:** `Zardozi_v1` (embroidery: velvet unlaces onto a stitched garden, events in hoops, stitched calendar) and `HaveliGate_v1` (painted doors open onto a palace at dusk, events behind jharokha shutters, countdown in wall niches). Same fields as Lotus Lake and Rose Court. Demos: `/zardozi-demo`, `/haveli-gate-demo`.
- **Artwork:** original, generated in code, `public/zardozi-*` and `public/haveli-gate-*` (about 8 MB in all; each opening film is 1.2–1.5 MB, portrait and landscape).
- **Files:** `src/templates/Zardozi_v1.*`, `src/templates/HaveliGate_v1.*`. Registered in `types.ts`, `WeddingPage.tsx`, `PhonePreview.tsx`, `TemplatePicker.tsx`, `useInvitationStore.ts`, `getWeddingData.ts`; `zardozi` / `haveli` variants added to `RsvpSection`, `StorySection`, `DressCodeBlock`.
- **Rules changed?** No. **Data migration / republish needed?** No. **Env vars added?** None.

**Two new templates: Lotus Lake and Rose Court**
- **What changed:** `LotusLake_v1` and `RoseCourt_v1`, selectable in the template picker. They support the same fields as the other templates: names, guest name, event masking and seat counts, event groups, story, dress code, RSVP, custom wording, personal note, parking note, hero photo, logo, music, intro video. Demos: `/lotus-lake-demo`, `/rose-court-demo`.
- **Artwork:** original, painted in code and exported to `public/lotus-lake-*`, `public/rose-court-*`, `public/invite-emblem-*` (opening films are about 1.1–1.3 MB each, with separate portrait and landscape versions).
- **Files:** `src/templates/LotusLake_v1.*`, `src/templates/RoseCourt_v1.*`, `src/components/FilmIntro.tsx`, `src/hooks/use-countdown.ts`, `src/lib/templateEvents.ts`, `scripts/check-template-events.mjs`. Registered in `types.ts`, `WeddingPage.tsx`, `PhonePreview.tsx`, `TemplatePicker.tsx`, `useInvitationStore.ts`, `getWeddingData.ts`; `lotus` / `rose` variants added to `RsvpSection`, `StorySection`, `DressCodeBlock`.
- **Rules changed?** No. **Data migration / republish needed?** No. **Env vars added?** None.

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
- New `scripts/open-invite-tabs.mjs`: load-test helper, run from Terminal. Reads the links from an exported .xlsx (also after an Excel re-save) and opens them 35 tabs per incognito window. When all guests in a window are read (or after 120 s) it waits 10 s for the invites to finish loading, then opens the next window. Windows are never closed: if free memory drops below 25% it pauses until some are closed by hand. At the end it lists any link that was not read. Close all its windows with `pkill -f yt-tabs-`. Each window is a separate Chrome with an empty profile, because the invite page skips Firestore for a guest it has already saved. Expect 1 guest read per link. Tested on production with 140 links: 140 read, 4 windows of 35 open together on a 16 GB Mac. It replaces an earlier console script whose tabs all shared one Chrome process and ran out of memory.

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
2. ~~On-demand revalidation doesn't exist.~~ Fixed: Publish calls `refreshInvites()` (`src/app/actions.ts`).
3. **Legacy `?t=` links without `gid`** query the guest collection (`getDocs` with `where`). That is a `list`, which is admin-only now, so those links no longer personalize.
4. **Deleting a customer** (Customers page) deletes only the root doc. The draft, guests, live wedding, archive and report stay behind. Run Insights → Delete data first.
5. **`isAdmin()` costs a read** on every rule evaluation that uses it. Custom auth claims would avoid that.
6. **Timezone:** expiry uses the publishing device's local time.
7. **Changing a published slug** leaves the old live doc, archive and report orphaned.
8. **Share page fallback:** with no slug it shows `saloni-jay-demo`.
9. **Cosmetic and unused code:** the "Draft · Free Plan" badge is hardcoded; the Music "on open" toggle does nothing (`onChange={() => {}}`); `RegionContext` and `components/AmbientBackground.tsx` are unused; `CLOUDINARY_API_KEY/SECRET` are set but unused; `README.md` now just points to this file.
10. **Rules have no emulator tests.**
11. **Large media files in the repo root** (`*.MOV`, `*.mp4`, about 36 MB) are not git-ignored.
12. **Most Google Fonts never load.** The build keeps only one of the three font `@import`s at the top of `globals.css`, so Cinzel, Cormorant Garamond, Playfair and Montserrat fall back to Times in the first four templates. Merging the three URLs into one should fix it, but live invites will look different. The four painted templates load their own fonts and are not affected.

13. **Clearing an optional media field stops all saving.** Emptying the intro video URL, intro background or global particle image stores `undefined`, which Firestore rejects. Every later save of that draft fails until the page is reloaded, while the header still says "Saved". Fix: `ignoreUndefinedProperties: true` in `firebase.ts`.
14. **Move & resize limits:** Firefox ignores the size (not the position) of text sized in `cqw`, e.g. the names in the painted templates. The tap-to-open intro screen and background photos can't be adjusted. Lines filled in per guest or joined to a name ("Daughter of …", seat counts, the RSVP question) can be moved but not reworded. Royal Invites' general link, without a guest, keeps its own sentence.

---

## 15. Deploy checklist

1. `npm run build` passes locally.
2. Run the self-check scripts (§12) if you touched `expiry`, `guestCache` or `invitationSheet`.
3. **Firestore rules changed?** Publish them in the Firebase console **at the same time** as the app deploy. Old rules + new code (or the reverse) breaks publishing and RSVPs.
4. New env var? Add it in Vercel for **Production and Preview**, then redeploy.
5. Push → Vercel deploys `yours-truly`.
6. Changed the guest doc id, link format, or archive/report shape? **Republish every live wedding**, and for the guest doc also bump `v1` in `guestsSyncMark()` first, or Publish skips the guests.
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
