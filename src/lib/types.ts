// Core multi-tenant data types for the YoursTruly platform

export interface DressCode {
  enabled: boolean;
  label?: string;        // brush title, default "Dresscode"
  theme?: string;        // e.g. "Shades of Yellow"
  shades: string[];      // hex colours shown as swatches
  note?: string;         // free text, e.g. "Suit for men · lehenga or saree for women"
  image_url?: string;    // optional illustration shown beside the text
  show_shades?: boolean; // hide the colour circles when false (default true)
  title_size?: number;   // % of default heading size (default 100)
  swatch_size?: number;  // % of default circle size (default 100)
  text_size?: number;    // % of default theme/note size (default 100)
}

export interface WeddingEvent {
  event_id: string;
  event_name: string;        // e.g., "Dinner and Dancing"
  event_group?: string;      // e.g., "Sangeet" (optional, main header)
  timestamp: string;         // ISO string or human-readable
  time_display: string;      // e.g., "7:30 PM"
  date_display: string;      // e.g., "Sunday, 8th March"
  location_details: string;  // Full venue name + address
  maps_url: string;
  description: string;
  image_url?: string;        // Cloudinary URL
  parking_note?: string;
  // Customization fields
  ambient_effect?: 'petals' | 'lights' | 'rice_roses' | 'stars' | 'none'; // Background effect
  particle_image_url?: string; // Custom image URL for falling particles (PNG with transparency)
  dress_code?: DressCode;     // Optional dress-code block on the event card
  colors?: Record<string, string>; // "#rrggbb" per data-adj key on this event's card, "{key}-bg" for what is behind it
  isDescriptionCustomized?: boolean;  // Track if user customized description
}

export interface StoryCard {
  id: string;
  date: string;          // free text shown above the photo, e.g. "June 2019"
  title?: string;        // optional short heading, e.g. "The First Hello"
  image_url: string;     // Cloudinary URL (optional visually — placeholder if empty)
  description: string;
}

/** One cell of the row a guest came from in an imported sheet. */
export interface SheetCell {
  col: string;   // column header as in the file
  value: string; // cell text as imported
  map?: string;  // what the import used it for: "__name__" (NAME_COLUMN) or an event_id; absent = kept for export only
}

export interface Guest {
  guest_id: string;
  wedding_id: string;
  name: string;
  phone_number?: string;         // E.164 format for WhatsApp, e.g. "+919876543210"
  guest_token: string;           // Unique magic-link token
  /**
   * Human-readable URL segment, e.g. "priya-aunty". Derived from `name` at
   * creation time and de-duplicated against sibling guests (see
   * generateGuestSlug in guestService.ts). This is what the public guest
   * document is keyed by (weddings/{slug}/guests/{guest_slug}) and what
   * appears in the personalized invite link: /{slug}/{link_key}/{guest_slug}.
   * Optional only for backward compat with guest docs created before this
   * field existed — those guests won't have a personalized path link.
   */
  guest_slug?: string;
  /**
   * Random secret in the invite link: /{slug}/{link_key}/{guest_slug}. The
   * guest page refuses a link whose secret doesn't match, and caches the
   * guest doc in localStorage under it (src/lib/guestCache.ts). Rotated on
   * every dashboard edit, which invalidates the previously sent link.
   */
  link_key?: string;
  // Per-event seat map: key = event_id, value = seat count (0 means not invited)
  event_seats: Record<string, number>;
  /**
   * @deprecated Do not write this field in new code.
   * It is always derivable from event_seats:
   *   Object.keys(event_seats).filter(id => event_seats[id] > 0)
   * Kept optional for backward compat with existing Firestore documents.
   */
  invited_events?: string[];
  rsvp_status: "Pending" | "Accepted" | "Declined";
  custom_note?: string;          // Personal message shown on their invite
  rsvp_updated_at?: string;      // ISO timestamp of the guest's last RSVP response
  rsvp_count?: number;           // How many times the guest has answered (public doc; capped by firestore.rules)
  created_at: string;
  imported_via?: "csv" | "manual";
  /**
   * The guest's original row from the imported sheet, in column order, so
   * "Export links" gives back the same columns plus the links
   * (src/lib/guestExport.ts). PRIVATE: may hold phone numbers, so
   * toPublicGuest strips it. Absent for guests added by hand or imported
   * before this field existed.
   */
  sheet_row?: SheetCell[];
}

// Represents a user account in the users/{uid} collection
export interface AppUser {
  uid: string;
  email: string;
  display_name?: string;
  photo_url?: string;
  created_at: string;         // ISO timestamp of account creation
  plan?: "free" | "pro";      // Stripe plan tier — never client-written (firestore.rules)
  invitation_slug?: string;   // Slug of their active invitation
  /**
   * "admin" — manages all customer (bride/groom) records from the dashboard.
   * "customer" — a couple who may optionally log in to view their own invite.
   * Defaults to "customer" on first write; only manually promoted accounts
   * (or the ADMIN_EMAILS allowlist) are treated as admin.
   */
  role?: "admin" | "customer";
}

// Represents one bride/groom couple managed by an admin.
// Each customer owns exactly one invitation draft + one guest list,
// stored at customers/{customer_id}/invitation/draft and
// customers/{customer_id}/guests/{guest_id}.
export interface Customer {
  customer_id: string;
  bride_name: string;
  groom_name: string;
  /** Convenience display label, e.g. "Saloni & Jay" */
  display_name: string;
  /** uid of the admin who created/manages this customer record */
  created_by: string;
  /**
   * Optional uid of the couple's own login, if they've been invited to
   * view/edit their own invitation directly. Null/undefined = admin-managed only.
   */
  owner_uid?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  /** ISO date string (YYYY-MM-DD), e.g. "2026-11-14". Used by the Planner section. */
  wedding_date?: string;
  notes?: string;
  created_at: string;
  status?: "active" | "archived";
  /** Set on publish: slug of the live invitation and its "DD/MM/YYYY" end date. */
  invitation_slug?: string;
  end_date?: string;
  /**
   * guestsSyncMark() of the last full guest sync, "" while the live guest docs
   * may be out of date. Publish skips the guest sync when it still matches.
   */
  guests_synced?: string;
  /**
   * Set by "Delete data" on the Insights page (deleteCustomerData):
   * "started" = report frozen, deletes in progress (or failed halfway — retry);
   * "done" = draft + guest data are gone. Cleared on the next publish.
   */
  deletion?: "started" | "done";
}

/** wedding_reports/{slug} — consolidated numbers for one published wedding. */
export interface WeddingReport {
  slug: string;
  customer_id: string;
  created_by: string;  // admin uid — Insights lists reports by this
  bride_name: string;
  groom_name: string;
  end_date: string;    // "DD/MM/YYYY", "" if none
  expires_at?: string; // ISO instant the links expire ("" if none) — exact, unlike end_date
  invites: number;     // guest records = personal links created
  accepted: number;
  declined: number;
  pending: number;
  /** Seats reserved per event: event_id -> sum of every invite's seats for it. */
  event_seats?: Record<string, number>;
  /** Events in invitation order, captured at publish (names survive data deletion). */
  event_list?: { event_id: string; name: string }[];
  /** Secret id for the public read-only page /report/{share_token}. */
  share_token?: string;
  updated_at: string;  // ISO
  final?: boolean;     // frozen: guest data deleted, numbers can no longer change
}

export type LayoutDevice = "phone" | "tablet" | "desktop";

/** Move / resize of one `data-adj` element. x, y: % of a phone's width. s: size, 1 = as designed. z: brought to the front, highest on top. h: event cards only, how much longer than its content. */
export interface LayoutAdjustment { x: number; y: number; s: number; z?: number; h?: number }

/** Set by dragging in the dashboard preview (src/lib/layoutAdjust.ts). Kept per template, so trying another design loses nothing. */
export type InvitationLayout = Partial<Record<WeddingData["template_id"], Partial<Record<LayoutDevice, Record<string, LayoutAdjustment>>>>>;

/** data-adj keys whose text is written by the templates (wrapped in <Wording>). */
export type WordingKey =
  | "hero-intro" | "hero-guest-line" | "hero-button" | "scroll-hint" | "invite-line" | "occasion-line"
  | "families-heading" | "signoff-heading" | "love-heading" | "date-heading" | "story-eyebrow" | "story-hint"
  | "events-eyebrow" | "events-heading" | "flip-hint" | "event-map" | "countdown-heading"
  | "rsvp-eyebrow" | "rsvp-title" | "rsvp-accept" | "rsvp-decline"
  | "footer-blessing" | "footer-button" | "footer-love" | "intro-line" | "intro-tap" | "intro-button";

export interface WeddingData {
  wedding_id: string;
  slug: string;              // e.g., "saloni-jay-2025"
  template_id: "Epistle_v1" | "WeddingElegant_v2" | "Anniversary_v3" | "Noor_v1" | "Pushkar_v1" | "Dilruba_v1" | "Zardozi_v1" | "Attalika_v1" | "Mor_v1" | "Rajwada_v1" | "Rajbari_v1" | "Eternity_v1";
  couple: {
    bride: string;
    groom: string;
    bride_parents?: string;
    groom_parents?: string;
    story_text?: string;
    blessing_families?: string[];
    signoff_names?: string[];
    love_names?: string[]; // optional second sign-off, "With love"
    first?: "bride" | "groom"; // whose name, parents and family come first (src/lib/coupleOrder.ts). Missing = the template's own order
  };
  assets: {
    hero_image: string;     // Cloudinary URL
    logo_image: string;     // Cloudinary URL
    intro_video?: string;   // Cloudinary URL
    intro_bg?: string;      // Cloudinary URL (fallback image)
    audio_url?: string;     // Background music URL
    ambient_particle_url?: string; // Global custom particle image (overridden per-event by particle_image_url)
  };
  events: WeddingEvent[];
  religious_header?: string;
  religious_header_style?: {
    fontSize: string;       // e.g. "text-xl", "text-2xl"
    color: string;          // e.g. "text-gold", "text-black"
  };
  story_enabled?: boolean;   // Optional swipeable "Our Story" section (default off)
  story_heading?: string;    // Defaults to "Our Story"
  story_cards?: StoryCard[];
  rsvp_enabled?: boolean;    // Optional: show RSVP section on the invite (default off)
  show_seat_counts?: boolean; // "N seats reserved" on each event for the guest (default on)
  occasion_label?: string;   // e.g., "wedding ceremony" or "50th Anniversary Celebration"
  theme_texts?: Record<string, CustomTextSection>;
  /** Lines the templates write themselves ("We cordially invite"), reworded in the dashboard. Missing = the template's own, "" = not shown. */
  wording?: Partial<Record<WordingKey, string>>;
  /** "#rrggbb" per data-adj key, "{key}-bg" for what is behind it. Missing = the template's own colour. Event cards: see WeddingEvent.colors. */
  text_colors?: Record<string, string>;
  /** One of NAME_FONTS (src/lib/textStyle.ts), for the couple's names. Missing = the template's own. */
  names_font?: string;
  guest_font?: string;   // font of the guest's name, from the same list
  layout?: InvitationLayout;
  created_at: string;
  published_at?: string;     // Set when user explicitly publishes — null means draft-only
  end_date?: string;         // "DD/MM/YYYY" — invite links expire at the end of this day (see lib/expiry.ts)
  expired?: boolean;         // Never stored: set by getWeddingData when serving wedding_archives/{slug}
  owner_uid?: string;        // The uid of the user who owns this invitation
}


export interface CustomTextSection {
  text: string;
  fontFamily: string; // e.g. "font-body", "font-display"
  fontSize: string; // e.g. "text-xl", "text-sm", "text-base"
  color: string; // e.g. "text-gold", "text-sage-dark", "text-black", "text-red-500"
  isItalic: boolean;
  isCustomized?: boolean; // Track if user has customized this section
}

// Default templates collection - stores default values for fast retrieval
export interface DefaultEventDescriptions {
  [eventNameLower: string]: string; // e.g., { "haldi": "As turmeric's golden...", ... }
}

export interface DefaultThemeTexts {
  blessing_intro: CustomTextSection;
  main_invite: CustomTextSection;
  closing_message: CustomTextSection;
  [key: string]: CustomTextSection;
}

export interface DefaultsCollection {
  event_descriptions: DefaultEventDescriptions;
  theme_texts: DefaultThemeTexts;
  ambient_effects: {
    [eventType: string]: 'petals' | 'lights' | 'rice_roses' | 'stars' | 'none';
  };
}
