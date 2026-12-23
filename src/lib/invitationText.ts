/**
 * Which part of the invitation the text of a data-adj element comes from, so the dashboard
 * can show and edit it when it is clicked in the preview. A field's id starts with the
 * editor section it belongs to, and marks its input there (data-field="{id}").
 * Self-check: node scripts/check-invitation-text.mjs
 */
import { DEFAULT_THEME_TEXTS } from "@/lib/defaults";
import type { StoryCard, WeddingData, WeddingEvent, WordingKey } from "@/lib/types";

/** What was clicked in the preview. */
export interface Selection {
  key: string;   // its data-adj
  item?: string; // the event(s, space-separated) or story card it belongs to
  text: string;  // what it says
  filled?: boolean; // has a background of its own, like a button
  photos?: { src: string; ratio: number | null }[]; // pictures in it, with the shape of the frame when they are cut to fill one
}

export interface TextField {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  color?: string; // its data-adj, when the element clicked holds several with a colour each
  set: (text: string) => WeddingData;
  reset?: () => WeddingData; // back to the design's own wording, once changed
}

/** Keys showing text from the invitation's own fields. Keys in neither table are artwork, or filled in per guest. */
const FIELDS: Record<string, string[]> = {
  "hero-names": ["couple.bride", "couple.groom"],
  "footer-names": ["couple.bride", "couple.groom"],
  "intro-names": ["couple.bride", "couple.groom"],
  "bride-name": ["couple.bride"],
  "groom-name": ["couple.groom"],
  "bride-parents": ["couple.bride_parents"],
  "groom-parents": ["couple.groom_parents"],
  "families": ["couple.bride_family", "couple.groom_family"],
  "bride-family": ["couple.bride_family"],
  "groom-family": ["couple.groom_family"],
  "signoff": ["couple.signoff_names"],
  "love": ["couple.love_names"],
  "religious-header": ["couple.religious_header"],
  "blessing-intro": ["texts.blessing_intro"],
  "main-invite": ["texts.main_invite"],
  "closing-message": ["texts.closing_message"],
  "story-heading": ["story.heading"],
  "story-date": ["story.date"],
  "story-title": ["story.title"],
  "story-photos": ["story.title"],
  "story-text": ["story.description"],
  "event-group": ["events.event_group"],
  "event-name": ["events.event_name"],
  "event-when": ["events.date_display", "events.time_display"],
  "event-date": ["events.date_display"],
  "event-day": ["events.date_display"],
  "event-time": ["events.time_display"],
  "event-venue": ["events.location_details"],
  "event-address": ["events.location_details"],
  "event-description": ["events.description"],
  "event-parking": ["events.parking_note"],
  "dress-code": ["events.dress_label", "events.dress_theme", "events.dress_note"],
  "countdown-event": ["events.event_name", "events.date_display"],
  "hero-date": ["events.date_display"],
  "date-text": ["events.date_display"],
  "hero-venue": ["events.location_details"],
};

const WORDING: Record<WordingKey, string> = {
  "hero-intro": "Line above the names",
  "hero-guest-line": "Line before the guest's name (cover)",
  "hero-button": "Cover button",
  "scroll-hint": "Scroll hint",
  "invite-line": "Line before the guest's name",
  "occasion-line": "Line after the guest's name",
  "families-heading": "Families heading",
  "signoff-heading": "Sign-off heading",
  "love-heading": "\"With love\" heading",
  "date-heading": "Date heading",
  "story-eyebrow": "Line above the story heading",
  "story-hint": "Story hint",
  "events-eyebrow": "Line above the events heading",
  "events-heading": "Events heading",
  "flip-hint": "Hint under each event card",
  "event-map": "Map button",
  "countdown-heading": "Countdown heading",
  "rsvp-eyebrow": "Line above the RSVP heading",
  "rsvp-title": "RSVP heading",
  "rsvp-accept": "Accept button",
  "rsvp-decline": "Decline button",
  "footer-blessing": "Closing blessing",
  "footer-button": "Closing button",
  "footer-love": "Last line",
  "intro-line": "Line above the names (opening screen)",
  "intro-tap": "Tap hint (opening screen)",
  "intro-button": "Button (opening screen)",
};

/** Colours offered for an event in the editor, by data-adj key ("-bg" = behind it), in card order. */
const EVENT_COLORS: Record<string, string> = {
  "event-group": "Group title",
  "event-name": "Event name",
  "event-name-bg": "Button behind the name",
  "event-when": "Date and time",
  "event-date": "Date",
  "event-time": "Time",
  "event-description": "Description",
  "event-venue": "Venue",
  "event-address": "Address",
  "event-parking": "Parking note",
  "dress-code": "Dress code",
  "event-seats": "Seats",
  "event-map": "Map button text",
  "event-map-bg": "Map button",
  "flip-hint": "Flip hint",
};

/** Those the template has. */
export function eventColors(template: WeddingData["template_id"]): [key: string, label: string][] {
  const flips = ["Epistle_v1", "WeddingElegant_v2", "Anniversary_v3"].includes(template);
  const not = flips ? ["event-date", "event-time", "event-address", "event-parking", "event-map", "event-map-bg"]
    : template === "Noor_v1" ? ["event-group", "event-name-bg", "event-date", "event-time", "event-address", "event-parking", "event-map-bg", "flip-hint"]
    : template === "Rajwada_v1" ? ["event-when", "event-name-bg", "flip-hint"]
    : ["event-date", "event-time", "event-address", "event-name-bg", "flip-hint"];
  return Object.entries(EVENT_COLORS).filter(([key]) => !not.includes(key));
}

/** Same for elements without text of their own. */
const PLACES: Record<string, string> = {
  "hero-logo": "media.logo_image",
  "footer-logo": "media.logo_image",
  "event-art": "events.image_url",
  "event-card": "events.event_name",
  "event-seats": "couple.show_seat_counts",
  "rsvp-text": "couple.rsvp_enabled",
  "rsvp-buttons": "couple.rsvp_enabled",
};

/** The host's own picture shown in what was clicked. "hero-photo" is the cover background, which cannot be clicked. */
export function photoField(w: WeddingData, { key, item }: Pick<Selection, "key" | "item">): { url: string; set: (url: string) => WeddingData } | null {
  if (key === "hero-photo") return { url: w.assets.hero_image, set: (url) => ({ ...w, assets: { ...w.assets, hero_image: url } }) };
  if (key === "hero-logo" || key === "footer-logo") return { url: w.assets.logo_image, set: (url) => ({ ...w, assets: { ...w.assets, logo_image: url } }) };
  if (key === "story-photos") {
    const card = w.story_cards?.find((c) => c.id === item);
    return card ? { url: card.image_url, set: (url) => ({ ...w, story_cards: w.story_cards!.map((c) => (c.id === item ? { ...c, image_url: url } : c)) }) } : null;
  }
  const event = w.events.find((e) => e.event_id === item);
  const onEvent = (change: (url: string) => Partial<WeddingEvent>) => (url: string) =>
    ({ ...w, events: w.events.map((e) => (e.event_id === item ? { ...e, ...change(url) } : e)) });
  if (key === "event-art" || key === "event-card") return event?.image_url ? { url: event.image_url, set: onEvent((url) => ({ image_url: url })) } : null;
  const dress = event?.dress_code;
  if (key === "dress-code") return dress?.image_url ? { url: dress.image_url, set: onEvent((url) => ({ dress_code: { ...dress, image_url: url } })) } : null;
  return null;
}

const ENVELOPE = { "intro-line": "You've received an invitation", "intro-tap": "Tap to Open", "intro-button": "OPEN INVITATION" };
/** Each design's own opening-screen lines, as its template writes them. */
const OPENING: Record<WeddingData["template_id"], Partial<Record<WordingKey, string>>> = {
  Epistle_v1: ENVELOPE, WeddingElegant_v2: ENVELOPE, Anniversary_v3: ENVELOPE,
  Noor_v1: { "intro-tap": "Pull to light us up" },
  Zardozi_v1: { "intro-line": "An invitation from", "intro-tap": "Tap to unlace" },
  Attalika_v1: { "intro-line": "You are invited by", "intro-tap": "Tap to open the gate" },
  Dilruba_v1: { "intro-line": "You are invited by", "intro-tap": "Tap to part the flowers" },
  Mor_v1: { "intro-line": "You are invited by", "intro-tap": "Tap to open the plumes" },
  Eternity_v1: { "intro-line": "You are invited by", "intro-tap": "Open invitation" },
  Rajwada_v1: { "intro-line": "You are invited by", "intro-tap": "Enter the palace" },
  Pushkar_v1: { "intro-line": "You are invited by", "intro-tap": "Tap the lotus to open" },
  Rajbari_v1: { "intro-line": "Join the baraat of", "intro-tap": "Tap to open the gate" },
};

/** The editor's "Opening Screen" section: the lines this design's opening screen has. */
export function openingFields(w: WeddingData): TextField[] {
  return (Object.entries(OPENING[w.template_id] ?? {}) as [WordingKey, string][]).map(([k, text]) => wordingField(w, k, text));
}


const isWording = (key: string): key is WordingKey => Object.hasOwn(WORDING, key);

/** ids of the inputs for what was clicked, in the order shown. */
export function fieldIds(key: string): string[] {
  if (isWording(key)) return [`texts.wording.${key}`];
  return FIELDS[key] ?? (PLACES[key] ? [PLACES[key]] : []);
}

export function textFields(w: WeddingData, sel: Selection): TextField[] {
  if (isWording(sel.key)) return [wordingField(w, sel.key, sel.text)];
  return (FIELDS[sel.key] ?? []).flatMap((id) => field(w, id, sel.item) ?? []);
}

/** Template lines reworded so far, plus the one selected: the editor's "Other lines". */
export function wordingFields(w: WeddingData, sel: Selection | null): TextField[] {
  const keys = (Object.keys(WORDING) as WordingKey[]).filter((k) => !k.startsWith("intro-") && (w.wording?.[k] !== undefined || k === sel?.key));
  return keys.map((k) => wordingField(w, k, k === sel?.key ? sel.text : ""));
}

function wordingField(w: WeddingData, key: WordingKey, shown: string): TextField {
  const { [key]: own, ...others } = w.wording ?? {};
  return {
    id: `texts.wording.${key}`,
    label: WORDING[key],
    value: own ?? shown,
    placeholder: key === "rsvp-accept" || key === "rsvp-decline" ? "Empty = the design's own wording" : "Empty = not shown",
    set: (text) => ({ ...w, wording: { ...w.wording, [key]: text } }),
    reset: own === undefined ? undefined : () => ({ ...w, wording: others }),
  };
}

function field(w: WeddingData, id: string, item = ""): TextField | null {
  const [section, name] = id.split(".");

  if (section === "couple") {
    const couple = (key: "bride" | "groom" | "bride_parents" | "groom_parents", label: string, color?: string): TextField =>
      ({ id, label, color, value: w.couple[key] ?? "", set: (text) => ({ ...w, couple: { ...w.couple, [key]: text } }) });
    const family = (index: 0 | 1, label: string, color: string): TextField => ({
      id, label, color,
      value: w.couple.blessing_families?.[index] ?? "",
      set: (text) => {
        const names = [...(w.couple.blessing_families ?? ["The Bride's Family", "The Groom's Family"])];
        names[index] = text;
        return { ...w, couple: { ...w.couple, blessing_families: Array.from(names, (n) => n ?? "") } };
      },
    });
    switch (name) {
      case "bride": return couple("bride", "Bride");
      case "groom": return couple("groom", "Groom");
      case "bride_parents": return couple("bride_parents", "Bride's parents", "bride-parents");
      case "groom_parents": return couple("groom_parents", "Groom's parents", "groom-parents");
      case "bride_family": return family(0, "Bride's blessing family", "bride-family");
      case "groom_family": return family(1, "Groom's blessing family", "groom-family");
      case "signoff_names":
      case "love_names": return {
        id, label: `${name === "love_names" ? "With love" : "With best compliments"} (one name per line)`,
        value: (w.couple[name] ?? []).join("\n"),
        set: (text) => ({ ...w, couple: { ...w.couple, [name]: text ? text.split("\n") : [] } }),
      };
      case "religious_header": return { id, label: "Religious / blessing header", value: w.religious_header ?? "", set: (text) => ({ ...w, religious_header: text }) };
    }
  }

  if (section === "texts") {
    const key = name as keyof typeof DEFAULT_THEME_TEXTS;
    const now = w.theme_texts?.[key] ?? DEFAULT_THEME_TEXTS[key];
    return { id, label: "Text", value: now.text, set: (text) => ({ ...w, theme_texts: { ...w.theme_texts, [key]: { ...now, text } } }) };
  }

  if (section === "story") {
    if (name === "heading") return { id, label: "Heading", value: w.story_heading ?? "", set: (text) => ({ ...w, story_heading: text }) };
    const key = name as "date" | "title" | "description";
    const card = w.story_cards?.find((c: StoryCard) => c.id === item);
    return card ? {
      id, label: { date: "Date", title: "Title", description: "Description" }[key],
      value: card[key] ?? "",
      set: (text) => ({ ...w, story_cards: w.story_cards!.map((c) => (c.id === item ? { ...c, [key]: text } : c)) }),
    } : null;
  }

  // A heading over several events belongs to all of them, or renaming it would split the group.
  const ids = item.split(" ");
  const event = w.events.find((e) => e.event_id === ids[0]);
  if (!event) return null;
  const onEvent = (label: string, value: string | undefined, change: (text: string) => Partial<WeddingEvent>): TextField => ({
    id, label, value: value ?? "",
    set: (text) => ({ ...w, events: w.events.map((e) => (ids.includes(e.event_id) ? { ...e, ...change(text) } : e)) }),
  });
  const dress = event.dress_code ?? { enabled: true, shades: [] };
  switch (name) {
    case "event_group": return { ...onEvent("Group title", event.event_group, (t) => ({ event_group: t })), placeholder: event.event_name };
    case "event_name": return onEvent("Event", event.event_name, (t) => ({ event_name: t }));
    case "date_display": return onEvent("Date", event.date_display, (t) => ({ date_display: t }));
    case "time_display": return onEvent("Time", event.time_display, (t) => ({ time_display: t }));
    case "location_details": return onEvent("Venue, then address after a comma", event.location_details, (t) => ({ location_details: t }));
    case "description": return onEvent("Description", event.description, (t) => ({ description: t }));
    case "parking_note": return onEvent("Parking note", event.parking_note, (t) => ({ parking_note: t }));
    case "dress_label": return onEvent("Heading", dress.label, (t) => ({ dress_code: { ...dress, label: t } }));
    case "dress_theme": return onEvent("Theme", dress.theme, (t) => ({ dress_code: { ...dress, theme: t } }));
    case "dress_note": return onEvent("Note", dress.note, (t) => ({ dress_code: { ...dress, note: t } }));
  }
  return null;
}
