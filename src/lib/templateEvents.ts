/**
 * Event logic shared by the painted templates (LotusLake_v1, RoseCourt_v1):
 * which events a guest sees, which one is the main event and when it is, and
 * the artwork / ambient effect that goes with them.
 * Self-check: node scripts/check-template-events.mjs
 */
import type { Guest, WeddingData, WeddingEvent } from "./types";

/** Seats for this guest: undefined = no guest list info, 0 = not invited. */
export function getGuestEventSeats(event: WeddingEvent, guest?: Guest | null): number | undefined {
  if (!guest) return undefined;
  const seats = guest.event_seats?.[event.event_id];
  if (typeof seats === "number") return seats;
  if (guest.event_seats && Object.keys(guest.event_seats).length > 0) return 0;
  return guest.invited_events?.includes(event.event_id) ? 1 : undefined;
}

/** Event masking, same rule as the other templates: a guest with seats sees only those events. */
export function getVisibleEvents(events: WeddingEvent[], guest?: Guest | null): WeddingEvent[] {
  if (!guest || !(guest.event_seats || guest.invited_events?.length)) return events;
  return events.filter((e) => (getGuestEventSeats(e, guest) ?? 0) > 0);
}

/** Consecutive events sharing an event_group go under one heading. */
export function groupEvents(events: WeddingEvent[]): { title: string; events: WeddingEvent[] }[] {
  const groups: { title: string; events: WeddingEvent[] }[] = [];
  for (const event of events) {
    const title = event.event_group?.trim() ?? "";
    const last = groups.at(-1);
    if (title && last?.title.toLowerCase() === title.toLowerCase()) last.events.push(event);
    else groups.push({ title, events: [event] });
  }
  return groups;
}

const MAIN = /wedding|shaadi|vivah|hast|phera|nikah|anniversary/i;

/** The event the invite is really about; the first visible one if none looks like the wedding. */
export function getMainEvent(events: WeddingEvent[]): WeddingEvent | undefined {
  return events.find((e) => MAIN.test(e.event_name)) ?? events.find((e) => MAIN.test(e.event_group ?? "")) ?? events[0];
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * When the event starts, read from what the guest sees ("Sunday, 8th March", "7:30 PM").
 * `timestamp` is not trusted on its own: the dashboard fills it with the moment the
 * event was added. It only supplies the year, and only if its day matches. With no
 * year anywhere, it's the first such date after the invitation was created.
 */
export function getEventDate(event: WeddingEvent, createdAt?: string): Date | null {
  const text = event.date_display ?? "";
  let day = 0, month = -1, year = 0;
  const num = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text); // day first, like the rest of the app
  const dm = /(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,})\.?,?\s*(\d{4})?/i.exec(text);
  const md = /([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b,?\s*(\d{4})?/i.exec(text);
  const monthOf = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
  if (num) [day, month, year] = [+num[1], +num[2] - 1, +num[3]];
  else if (dm && monthOf(dm[2]) >= 0) [day, month, year] = [+dm[1], monthOf(dm[2]), +(dm[3] ?? 0)];
  else if (md && monthOf(md[1]) >= 0) [day, month, year] = [+md[2], monthOf(md[1]), +(md[3] ?? 0)];
  else return null;

  // shortcut: uses the guest's own timezone, add a venue timezone if guests abroad need the exact hour.
  const t = /(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m/i.exec(event.time_display ?? "") ?? /(\d{1,2}):(\d{2})/.exec(event.time_display ?? "");
  const hours = t ? (t[3] ? (+t[1] % 12) + (t[3].toLowerCase() === "p" ? 12 : 0) : +t[1]) : 0;
  const at = (y: number) => new Date(y, month, day, hours, t ? +(t[2] ?? 0) : 0);

  if (!year) {
    const stamp = new Date(event.timestamp);
    if (stamp.getDate() === day && stamp.getMonth() === month) year = stamp.getFullYear();
    else {
      const created = createdAt && !isNaN(+new Date(createdAt)) ? new Date(createdAt) : new Date();
      year = created.getFullYear();
      if (at(year) < created) year++;
    }
  }
  const date = at(year);
  return date.getDate() === day && date.getMonth() === month ? date : null; // rejects 31 February
}

const EMBLEMS: [RegExp, string][] = [
  [/me[hn]+[ea]?n?di|henna/i, "mehendi"],
  [/haldi|pithi/i, "haldi"],
  [/sangeet|garba|dandiya|danc|music/i, "dhol"],
  [/baraa?t|jaan|procession/i, "turban"],
  [/bhakti|sandhya|pooja|puja|katha|kirtan|aarti/i, "lamp"],
  [/muhurat|mandap|mameru|ganesh|tilak/i, "kalash"],
  [/wedding|shaadi|vivah|hast|phera|nikah|ceremony/i, "mandap"],
  [/reception|dinner|gala|cocktail|party|lunch/i, "jhumar"],
];

/** Painted emblem for an event with no cover photo: public/invite-emblem-{name}.webp */
export function getEventEmblem(event: WeddingEvent, fallback: "lotus" | "rose"): string {
  for (const text of [event.event_name, event.event_group ?? ""])
    for (const [re, name] of EMBLEMS) if (re.test(text)) return name;
  return fallback;
}

/** One ambient effect for the whole invite: the first event that sets one wins. */
export function getAmbient(wedding: WeddingData): { theme: "default" | "mayra" | "bhakti" | "wedding" | "reception"; particleUrl?: string } {
  const event = wedding.events.find((e) => e.ambient_effect && e.ambient_effect !== "none");
  const theme = ({ petals: "mayra", lights: "bhakti", rice_roses: "wedding", stars: "reception", none: "default" } as const)[event?.ambient_effect ?? "none"];
  return { theme, particleUrl: event?.particle_image_url || wedding.assets.ambient_particle_url };
}
