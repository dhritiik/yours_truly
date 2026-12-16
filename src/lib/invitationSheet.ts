/**
 * Reads the couple's filled-in Customer-Details-Form.xlsx (public/) and turns
 * its "Invite Details" tab into changes for that customer's invitation
 * draft. Pure — no Firestore, no DOM — checked by
 * scripts/check-invitation-sheet.mjs.
 *
 * Form layout: rows of  # | Detail | Example | Your Answer , grouped under
 * section rows (BRIDE, GROOM, …, "EVENT 1 – HALDI", …, OUR STORY). Labels are
 * matched loosely ("*" and "(…)" ignored), the answer column is found from
 * the header row, so reordering rows or adding columns doesn't break it.
 *
 * Rules:
 *   - A blank answer never erases anything: the current value is kept.
 *   - Filled-in events REPLACE the event list. An event whose name matches an
 *     existing one keeps that event's id, so guests' seat counts (keyed by
 *     event id) still point at the right event.
 *   - Photos/media, name order, preferred design and special requests are
 *     shown in the preview but not applied.
 *   - `errors` block applying; `warnings` don't.
 */

import type { Customer, CustomTextSection, DressCode, StoryCard, WeddingData, WeddingEvent } from "@/lib/types";
import { DEFAULT_THEME_TEXTS, getDefaultAmbientEffectForEvent, getDefaultDescriptionForEvent } from "@/lib/defaults";

export interface SheetData {
  name: string;
  rows: string[][];
}

export interface SheetImportResult {
  wedding: WeddingData;            // the draft after applying the sheet
  customer: Partial<Customer>;     // names, contact, wedding date for the customer record
  changes: string[];               // human-readable summary for the preview
  warnings: string[];
  errors: string[];
}

// ── Small helpers ─────────────────────────────────────────────────────────────

/** "Contact phone (WhatsApp) *" → "contact phone"; "Bride's" → "bride s". */
const norm = (s: string) =>
  s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
const clean = (s: string | undefined) => (s ?? "").trim();
const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s);

/** Split a list answer on new lines or ";" — not commas, which appear inside names. */
const splitList = (s: string) => s.split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Calendar date (no time zone games): year, month 1–12, day. */
type Ymd = { y: number; m: number; d: number };

function validYmd(y: number, m: number, d: number): Ymd | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? { y, m, d } : null;
}

/**
 * Dates as typed in India: DD/MM/YYYY (also - or .), "8 March 2026",
 * "8th Mar 2026", "March 8, 2026", ISO YYYY-MM-DD, or an Excel date serial.
 * Never MM/DD — a US-style date would silently land on the wrong day.
 */
export function parseSheetDate(raw: string): Ymd | null {
  const s = clean(raw);
  if (!s) return null;
  // Excel serial (days since 1899-12-30); a fraction is the time of day.
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);

  const words = s.toLowerCase().replace(/,/g, " ").replace(/(\d+)(st|nd|rd|th)\b/g, "$1").split(/\s+/)
    .filter((w) => !DAYS.some((d) => d.toLowerCase().startsWith(w) && w.length >= 3));
  const monthIdx = words.findIndex((w) => w.length >= 3 && MONTHS.some((mo) => mo.startsWith(w)));
  if (monthIdx < 0) return null;
  const month = MONTHS.findIndex((mo) => mo.startsWith(words[monthIdx])) + 1;
  const nums = words.filter((w) => /^\d+$/.test(w)).map(Number);
  const day = nums.find((n) => n >= 1 && n <= 31);
  const year = nums.find((n) => n >= 1000);
  return day && year ? validYmd(year, month, day) : null;
}

/** "7:00 PM", "7 pm", "7.30pm", "19:00", or an Excel time fraction → hours/minutes. */
export function parseSheetTime(raw: string): { h: number; min: number } | null {
  const s = clean(raw).toLowerCase();
  if (!s) return null;
  if (/^0?\.\d+$/.test(s) || /^\d{5}\.\d+$/.test(s)) {
    const mins = Math.round((Number(s) % 1) * 24 * 60);
    return { h: Math.floor(mins / 60) % 24, min: mins % 60 };
  }
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const ap = m[3]?.replace(/\./g, "");
  if (min > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (!ap && !m[2]) return null; // a bare "7" is too ambiguous
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return { h, min };
}

const ordinal = (n: number) =>
  n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");

/** Same shape the editor's defaults use: "Sunday, 8th March". */
export function formatDateDisplay({ y, m, d }: Ymd): string {
  const month = MONTHS[m - 1];
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${ordinal(d)} ${month[0].toUpperCase()}${month.slice(1)}`;
}

export function formatTimeDisplay({ h, min }: { h: number; min: number }): string {
  return `${h % 12 || 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toDdMmYyyy = ({ y, m, d }: Ymd) => `${pad(d)}/${pad(m)}/${y}`;
const toIsoDate = ({ y, m, d }: Ymd) => `${y}-${pad(m)}-${pad(d)}`;

// Wedding-wear colour names people actually write, on top of plain hex.
const COLOURS: Record<string, string> = {
  yellow: "#FACC15", "light yellow": "#FDE68A", "pale yellow": "#FEF08A", lemon: "#FDE047", mustard: "#D4A017",
  gold: "#D4A017", golden: "#D4A017", champagne: "#F1DDBF", orange: "#F59E0B", marigold: "#F59E0B", saffron: "#F4A300",
  peach: "#FFCBA4", coral: "#FF7F50", rust: "#B7410E",
  red: "#DC2626", maroon: "#800000", wine: "#722F37", burgundy: "#800020",
  pink: "#F9A8D4", "baby pink": "#F4C2C2", "light pink": "#FBCFE8", blush: "#DE98AB", "rani pink": "#E0115F", magenta: "#D946EF", fuchsia: "#D946EF",
  lavender: "#DDD6FE", lilac: "#C8A2C8", purple: "#7E22CE", violet: "#8B5CF6",
  blue: "#3B82F6", "light blue": "#BFDBFE", "sky blue": "#87CEEB", "powder blue": "#B0E0E6", navy: "#1E3A8A", "royal blue": "#4169E1", teal: "#0D9488",
  green: "#22C55E", "light green": "#BBF7D0", mint: "#A7F3D0", sage: "#9CAF88", olive: "#808000", emerald: "#047857", "bottle green": "#006A4E",
  white: "#FFFFFF", "off white": "#FAF3E0", ivory: "#FFFFF0", cream: "#FFFDD0", beige: "#E8D9BD",
  silver: "#C0C0C0", grey: "#9CA3AF", gray: "#9CA3AF", black: "#111111", brown: "#8B5A2B",
  pastel: "#FBCFE8", pastels: "#FBCFE8",
};

/** "yellow, mustard, #F59E0B" → hex list; unknown names come back in `unknown`. */
export function parseColours(raw: string): { hex: string[]; unknown: string[] } {
  const hex: string[] = [], unknown: string[] = [];
  for (const part of raw.split(/[,;/\n]|\band\b|&/i).map((p) => p.trim()).filter(Boolean)) {
    if (/^#?[0-9a-f]{6}$/i.test(part)) hex.push(`#${part.replace("#", "").toUpperCase()}`);
    else if (/^#[0-9a-f]{3}$/i.test(part)) hex.push(`#${[...part.slice(1)].map((c) => c + c).join("").toUpperCase()}`);
    else {
      const key = part.toLowerCase().replace(/^shades? of\s+/, "").replace(/\s+/g, " ");
      if (COLOURS[key]) hex.push(COLOURS[key]);
      else unknown.push(part);
    }
  }
  return { hex: hex.slice(0, 6), unknown }; // the dress-code editor allows 6 swatches
}

// ── Form layout ───────────────────────────────────────────────────────────────

/** Labels outside event / story sections → key. Compared after norm(). */
const FIELDS: Record<string, string> = {
  "bride s full name": "bride",
  "bride s father s name": "bride_father",
  "bride s mother s name": "bride_mother",
  "bride s grandparents": "bride_blessing",
  "groom s full name": "groom",
  "groom s father s name": "groom_father",
  "groom s mother s name": "groom_mother",
  "groom s grandparents": "groom_blessing",
  "name order on invite": "name_order",
  "religious header": "religious_header",
  "occasion": "occasion",
  "invited by": "signoff",
  "opening blessing line": "blessing_intro",
  "main invitation line": "main_invite",
  "closing message": "closing_message",
  "contact person name": "contact_name",
  "contact phone": "phone",
  "contact email": "email",
  "main wedding date": "wedding_date",
  "invite links valid until": "end_date",
  "main cover photo of couple": "photo",
  "logo monogram": "photo",
  "intro video": "photo",
  "background music": "music",
  "falling effect": "effect",
  "preferred design template": "template",
  "show rsvp on invite": "rsvp",
  "show our story section": "story_show",
  "section heading": "story_heading",
  "special requests notes": "notes",
};

const EVENT_FIELDS: Record<string, string> = {
  "event name": "name",
  "sub heading": "sub",
  "date": "date",
  "time": "time",
  "venue name": "venue",
  "venue full address": "address",
  "google maps link": "maps",
  "short description": "description",
  "dress code theme": "dc_theme",
  "dress code colours": "dc_colours",
  "dress code colors": "dc_colours",
  "dress code note": "dc_note",
  "parking note": "parking",
  "event photo": "photo",
};

const STORY_FIELDS: Record<string, keyof StoryCard | "photo"> = {
  "date": "date",
  "title": "title",
  "1 2 lines": "description",
  "photo": "photo",
};

const REQUIRED: Record<string, string> = {
  bride: "Bride's full name", groom: "Groom's full name",
  bride_father: "Bride's father's name", bride_mother: "Bride's mother's name",
  groom_father: "Groom's father's name", groom_mother: "Groom's mother's name",
  signoff: "Invited by (sign-off names)", contact_name: "Contact person name", phone: "Contact phone",
  wedding_date: "Main wedding date", end_date: "Invite links valid until", rsvp: "Show RSVP on invite?",
};

const EFFECTS: Record<string, WeddingEvent["ambient_effect"]> = {
  petals: "petals", lights: "lights", "rice roses": "rice_roses", "rice and roses": "rice_roses",
  rice: "rice_roses", roses: "rice_roses", stars: "stars", none: "none", no: "none",
};

const YES = new Set(["yes", "y", "true", "1", "on"]);
const NO = new Set(["no", "n", "false", "0", "off"]);

type EventBlock = { title: string; row: number; v: Record<string, string> };

/** Finds the details tab and its Detail / Your Answer columns. */
function locate(sheets: SheetData[]) {
  for (const sheet of [...sheets].sort((a, b) => +(norm(b.name) === "invite details") - +(norm(a.name) === "invite details"))) {
    const headerIdx = sheet.rows.findIndex((r) => r.some((c) => norm(c ?? "") === "detail") && r.some((c) => norm(c ?? "") === "your answer"));
    if (headerIdx >= 0) {
      const h = sheet.rows[headerIdx].map((c) => norm(c ?? ""));
      return { sheet, start: headerIdx + 1, labelCol: h.indexOf("detail"), answerCol: h.indexOf("your answer") };
    }
  }
  return null;
}

// ── Main entry ────────────────────────────────────────────────────────────────

export function applyInvitationSheet(sheets: SheetData[], current: WeddingData): SheetImportResult {
  const wedding: WeddingData = structuredClone(current);
  const customer: Partial<Customer> = {};
  const changes: string[] = [], warnings: string[] = [], errors: string[] = [];
  const done = () => ({ wedding, customer, changes, warnings, errors });

  const found = locate(sheets);
  if (!found) {
    errors.push(`This isn't the invite details form: no tab has "Detail" and "Your Answer" columns (tabs in file: ${sheets.map((s) => s.name).join(", ")}). Use the form from "Blank form".`);
    return done();
  }
  const { sheet, start, labelCol, answerCol } = found;

  // ── Read the form into: top-level answers, event blocks, story cards ──
  const v: Record<string, string> = {};
  const events: EventBlock[] = [];
  const stories = new Map<number, Record<string, string>>();
  const media: string[] = [];
  let section = "";

  for (let i = start; i < sheet.rows.length; i++) {
    const cells = sheet.rows[i] ?? [];
    const label = clean(cells[labelCol]);
    const answer = clean(cells[answerCol]);
    if (!label) continue;
    const n = norm(label);

    // Section rows have a label but no "#" number in column A.
    if (!clean(cells[0]) && !answer) {
      section = n;
      if (/^event \d+/.test(n)) events.push({ title: label, row: i + 1, v: {} });
      continue;
    }

    if (/^event \d+/.test(section)) {
      const key = EVENT_FIELDS[n];
      if (key && answer) {
        if (key === "photo") media.push(`${events.at(-1)!.title}: ${answer}`);
        else events.at(-1)!.v[key] = answer;
      }
      continue;
    }

    const story = n.match(/^story (\d+) (.+)$/);
    if (story) {
      const key = STORY_FIELDS[story[2]];
      if (key && answer) {
        if (key === "photo") media.push(`Story ${story[1]} photo: ${answer}`);
        else stories.set(+story[1], { ...stories.get(+story[1]), [key]: answer });
      }
      continue;
    }

    const key = FIELDS[n];
    if (!key || !answer) continue;
    if (key === "photo" || key === "music") media.push(`${label.replace(/\s*\*$/, "")}: ${answer}`);
    else v[key] = answer;
  }

  // ── Couple & wording ──
  const set = (label: string, value: string) => changes.push(`${label}: ${value}`);
  if (v.bride) { wedding.couple.bride = customer.bride_name = v.bride; set("Bride", v.bride); }
  if (v.groom) { wedding.couple.groom = customer.groom_name = v.groom; set("Groom", v.groom); }
  for (const side of ["bride", "groom"] as const) {
    const parents = [v[`${side}_father`], v[`${side}_mother`]].filter(Boolean).join(" & ");
    if (parents) { wedding.couple[`${side}_parents`] = parents; set(`${side === "bride" ? "Bride" : "Groom"}'s parents`, parents); }
  }
  if (v.bride_blessing || v.groom_blessing) {
    const prev = current.couple.blessing_families ?? [];
    wedding.couple.blessing_families = [
      v.bride_blessing || prev[0] || "The Bride's Family",
      v.groom_blessing || prev[1] || "The Groom's Family",
      ...prev.slice(2),
    ];
    set("Blessings", wedding.couple.blessing_families.join(" · "));
  }
  if (v.signoff) { wedding.couple.signoff_names = splitList(v.signoff); set("Invited by", wedding.couple.signoff_names.join(" · ")); }
  if (v.religious_header) { wedding.religious_header = v.religious_header; set("Religious header", v.religious_header); }
  if (v.occasion) { wedding.occasion_label = v.occasion; set("Occasion", v.occasion); }

  const texts: [string, keyof typeof DEFAULT_THEME_TEXTS, string][] = [
    ["blessing_intro", "blessing_intro", "Opening blessing line"],
    ["main_invite", "main_invite", "Main invitation line"],
    ["closing_message", "closing_message", "Closing message"],
  ];
  for (const [key, section, label] of texts) {
    if (!v[key]) continue;
    const base: CustomTextSection = current.theme_texts?.[section] ?? DEFAULT_THEME_TEXTS[section];
    wedding.theme_texts = { ...wedding.theme_texts, [section]: { ...base, text: v[key], isCustomized: true } };
    set(label, v[key]);
  }

  const first = v.name_order?.match(/bride|groom/i)?.[0].toLowerCase() as "bride" | "groom" | undefined;
  if (first) { wedding.couple.first = first; set("Comes first on the invite", first === "bride" ? "Bride" : "Groom"); }

  // ── Contact & dates ──
  if (v.contact_name) { customer.contact_name = v.contact_name; set("Contact person", v.contact_name); }
  if (v.phone) {
    const digits = v.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) errors.push(`Contact phone "${v.phone}" doesn't look like a phone number.`);
    else { customer.contact_phone = v.phone; set("Contact phone", v.phone); }
  }
  if (v.email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.push(`Contact email "${v.email}" isn't a valid email address.`);
    else { customer.contact_email = v.email; set("Contact email", v.email); }
  }

  const weddingDate = v.wedding_date ? parseSheetDate(v.wedding_date) : null;
  if (v.wedding_date && !weddingDate) errors.push(`Main wedding date "${v.wedding_date}" isn't a date. Write it like 14 Nov 2026 or 14/11/2026.`);
  if (weddingDate) { customer.wedding_date = toIsoDate(weddingDate); set("Wedding date", toDdMmYyyy(weddingDate)); }

  const endDate = v.end_date ? parseSheetDate(v.end_date.replace(/\(.*\)/, "")) : null;
  if (v.end_date && !endDate) errors.push(`"Invite links valid until" "${v.end_date}" isn't a date. Write it like 16 Nov 2026.`);
  if (endDate) {
    wedding.end_date = toDdMmYyyy(endDate);
    set("Invite links valid until", wedding.end_date);
  }

  // ── Events ──
  const effect = v.effect ? EFFECTS[norm(v.effect)] : undefined;
  if (v.effect && !effect) errors.push(`Falling effect "${v.effect}" must be one of Petals, Lights, Rice & Roses, Stars, None.`);
  else if (effect) set("Falling effect (all events)", v.effect);

  const filled = events.filter((e) => Object.keys(e.v).length);
  if (filled.length) {
    const unmatched = [...current.events];
    const takeExisting = (name: string, group: string) => {
      const exact = unmatched.findIndex((e) => norm(e.event_name) === norm(name) && norm(e.event_group ?? "") === norm(group));
      const j = exact >= 0 ? exact : unmatched.findIndex((e) => norm(e.event_name) === norm(name));
      return j >= 0 ? unmatched.splice(j, 1)[0] : undefined;
    };
    const usedIds = new Set<string>();
    const list: WeddingEvent[] = [];

    for (const { title, v: e } of filled) {
      const where = e.name ? `${title} (${e.name})` : title;
      if (!e.name) { errors.push(`${where}: Event name is missing.`); continue; }
      const date = e.date ? parseSheetDate(e.date) : null;
      if (!e.date) errors.push(`${where}: Date is missing.`);
      else if (!date) errors.push(`${where}: "${e.date}" isn't a date. Write it like Fri, 13 Nov 2026.`);
      const time = e.time ? parseSheetTime(e.time) : null;
      if (!e.time) errors.push(`${where}: Time is missing.`);
      if (e.maps && !isUrl(e.maps)) errors.push(`${where}: Google Maps link "${e.maps}" isn't a link.`);
      if (!e.maps) warnings.push(`${where}: no Google Maps link.`);
      if (!e.venue && !e.address) warnings.push(`${where}: no venue.`);
      if (e.venue?.includes(",")) warnings.push(`${where}: the venue name contains a comma; invites show everything after the first comma as the address.`);

      // Form: "Event name" = the event (Sangeet), "Sub-heading" = the line under it
      // (Dinner & Dancing). In the invite that's event_group above event_name.
      const name = e.sub || e.name;
      const group = e.sub ? e.name : "";
      const existing = takeExisting(name, group);
      let id = existing?.event_id ?? "";
      if (!id || usedIds.has(id)) id = `e_${Date.now().toString(36)}_${list.length}`;
      usedIds.add(id);

      const location = [e.venue, e.address].filter(Boolean).join(", ");
      const ev: WeddingEvent = {
        ...(existing ?? { description: "", ambient_effect: getDefaultAmbientEffectForEvent(e.name), isDescriptionCustomized: false }),
        event_id: id,
        event_name: name,
        date_display: date ? formatDateDisplay(date) : existing?.date_display ?? "",
        time_display: time ? formatTimeDisplay(time) : e.time || existing?.time_display || "",
        timestamp: date
          ? new Date(date.y, date.m - 1, date.d, time?.h ?? 0, time?.min ?? 0).toISOString()
          : existing?.timestamp ?? new Date().toISOString(),
        location_details: location || existing?.location_details || "",
        maps_url: e.maps || existing?.maps_url || "",
      };
      if (group) ev.event_group = group; else delete ev.event_group;
      if (e.parking) ev.parking_note = e.parking;
      if (effect) ev.ambient_effect = effect;
      if (e.description) {
        ev.description = e.description;
        ev.isDescriptionCustomized = true;
      } else if (!existing?.isDescriptionCustomized) {
        ev.description = getDefaultDescriptionForEvent(e.name);
        ev.isDescriptionCustomized = false;
      }
      if (e.dc_theme || e.dc_colours || e.dc_note) {
        const { hex, unknown } = parseColours(e.dc_colours ?? "");
        if (unknown.length) warnings.push(`${where}: unknown dress-code colour(s) ${unknown.map((u) => `"${u}"`).join(", ")}; pick the shades in the editor.`);
        const prev: Partial<DressCode> = existing?.dress_code ?? {};
        ev.dress_code = {
          ...prev,
          enabled: true,
          label: prev.label || "Dresscode",
          shades: hex.length ? hex : prev.shades ?? [],
          ...(e.dc_theme ? { theme: e.dc_theme } : {}),
          ...(e.dc_note ? { note: e.dc_note } : {}),
        };
      }
      list.push(ev);
      changes.push(`${existing ? "Update" : "Add"} event: ${group ? `${group} → ` : ""}${name}, ${ev.date_display} ${ev.time_display}`);
    }
    wedding.events = list;
    for (const gone of unmatched) {
      warnings.push(`Event "${gone.event_name}" isn't in the form and will be removed. Guests invited to it will no longer see it.`);
    }
  } else if (effect) {
    wedding.events = wedding.events.map((e) => ({ ...e, ambient_effect: effect }));
  }

  if (weddingDate && endDate && toIsoDate(endDate) < toIsoDate(weddingDate)) {
    warnings.push(`Invite links stop working on ${toDdMmYyyy(endDate)}, before the wedding date ${toDdMmYyyy(weddingDate)}.`);
  }

  // ── RSVP & Our Story ──
  const yesNo = (raw: string, label: string) => {
    const r = raw.toLowerCase();
    if (YES.has(r)) return true;
    if (NO.has(r)) return false;
    errors.push(`${label} must be Yes or No, not "${raw}".`);
    return undefined;
  };
  if (v.rsvp) {
    const on = yesNo(v.rsvp, "Show RSVP on invite?");
    if (on !== undefined) { wedding.rsvp_enabled = on; set("RSVP", on ? "on" : "off"); }
  }
  const showStory = v.story_show ? yesNo(v.story_show, "Show 'Our Story' section?") : undefined;
  if (showStory !== undefined) { wedding.story_enabled = showStory; set("Our Story section", showStory ? "on" : "off"); }
  if (v.story_heading) { wedding.story_heading = v.story_heading; set("Story heading", v.story_heading); }
  const cards = [...stories.entries()].sort(([a], [b]) => a - b);
  if (cards.length) {
    wedding.story_cards = cards.map(([num, c], i) => {
      const prev = current.story_cards?.[i];
      if (!c.description) warnings.push(`Story ${num}: no 1–2 lines.`);
      return {
        id: prev?.id ?? `s_${Date.now().toString(36)}_${i}`,
        date: c.date ?? "",
        ...(c.title ? { title: c.title } : {}),
        image_url: prev?.image_url ?? "",
        description: c.description ?? "",
      };
    });
    if (showStory === undefined) wedding.story_enabled = true;
    set("Our Story cards", String(cards.length));
    if (showStory === false) warnings.push("Story cards are filled in but 'Show Our Story section?' is No, so they won't show.");
  }

  // ── Shown, not applied ──
  if (media.length) warnings.push(`Photos and media aren't imported — upload them in the editor: ${media.join("; ")}.`);
  if (v.template) warnings.push(`Preferred design: "${v.template}" — choose it in the editor's template picker.`);
  if (v.notes) warnings.push(`Special requests from the couple (not applied): ${v.notes}`);
  const missing = Object.entries(REQUIRED).filter(([k]) => !v[k]).map(([, label]) => label);
  if (missing.length) warnings.push(`Required answers left blank (current values kept): ${missing.join(", ")}.`);

  if (!changes.length && !errors.length) warnings.push("The form has no answers filled in yet.");
  return done();
}
