/**
 * Rows for "Export links" on the Guest List. Imported guests get their own
 * sheet's columns back, in the same order, followed by the link columns:
 *   - the name column and event columns show the CURRENT name and seats
 *     (both can be edited after import); every other column is as imported;
 *   - events that no imported column covers get a seat column of their own;
 *   - guests added by hand fill the name and event columns, the rest blank.
 * Blank seats = not invited, so the file can be imported again as is.
 * Checked by scripts/check-guest-export.mjs.
 */
import type { Guest, WeddingEvent } from "@/lib/types";
import type { XlsxCell } from "@/lib/xlsxWriter";
import { NAME_COLUMN } from "@/lib/csvImporter";

const LINK = "Invite Link", RSVP = "RSVP", PHONE = "Phone (dashboard)";

/** Same label the report uses: "Sangeet · Dinner and Dancing", or just the name. */
const eventLabel = (e: WeddingEvent) =>
  e.event_group?.trim() && e.event_group.trim() !== e.event_name.trim()
    ? `${e.event_group.trim()} · ${e.event_name}` : e.event_name;

export function buildLinksSheet(
  guests: Guest[],
  events: WeddingEvent[],
  linkFor: (g: Guest) => string
): XlsxCell[][] {
  const eventIds = new Set(events.map((e) => e.event_id));
  const seats = (g: Guest, id: string) => g.event_seats?.[id] || "";

  // Imported columns in first-seen order; a column keeps the role its first
  // import gave it. Link and RSVP columns from a re-imported export are
  // dropped and written fresh below, so they never go stale or appear twice.
  const roles = new Map<string, string | undefined>();
  for (const g of guests) {
    for (const c of g.sheet_row ?? []) {
      if (!roles.has(c.col) && c.col !== LINK && c.col !== RSVP) roles.set(c.col, c.map);
    }
  }

  const verbatim = (g: Guest, header: string) => g.sheet_row?.find((c) => c.col === header)?.value ?? "";
  const cols: { header: string; cell: (g: Guest) => XlsxCell }[] = [...roles].map(([header, role]) => ({
    header,
    cell: role === NAME_COLUMN ? (g) => g.name
      : role && eventIds.has(role) ? (g) => seats(g, role)
      // A re-imported export: the dashboard number wins, else keep what the file had.
      : header === PHONE ? (g) => g.phone_number || verbatim(g, header)
      // Verbatim — includes columns of events deleted since the import.
      : (g) => verbatim(g, header),
  }));

  if (![...roles.values()].includes(NAME_COLUMN)) cols.unshift({ header: "Guest Name", cell: (g) => g.name });
  const covered = new Set(roles.values());
  for (const e of events) {
    if (!covered.has(e.event_id)) cols.push({ header: eventLabel(e), cell: (g) => seats(g, e.event_id) });
  }
  if (!roles.has(PHONE) && guests.some((g) => g.phone_number)) cols.push({ header: PHONE, cell: (g) => g.phone_number ?? "" });
  cols.push({ header: LINK, cell: linkFor }, { header: RSVP, cell: (g) => g.rsvp_status });

  return [cols.map((c) => c.header), ...guests.map((g) => cols.map((c) => c.cell(g)))];
}
