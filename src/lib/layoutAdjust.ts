/**
 * Moving and resizing invitation elements. Templates mark what can be adjusted with
 * data-adj="{key}"; the dashboard preview stores {x, y, s, z, h} per key in wedding.layout,
 * and layoutCss() turns that into the CSS used by both the preview and the live invite.
 * Self-check: node scripts/check-layout-adjust.mjs
 */
import type { InvitationLayout, LayoutAdjustment, LayoutDevice, WeddingData } from "./types";

type TemplateId = WeddingData["template_id"];

/** Smallest first: each device inherits the one before it until it is adjusted itself. Except the cover, see ownCover. */
export const DEVICES: { id: LayoutDevice; label: string; width: number; height: number; min: number }[] = [
  { id: "phone", label: "Phone", width: 390, height: 844, min: 0 },
  { id: "tablet", label: "Tablet", width: 820, height: 1180, min: 768 },
  { id: "desktop", label: "Desktop", width: 1280, height: 800, min: 1024 },
];

/**
 * Makes a phone lay the invite out on the preview's phone screen, so what was placed there cannot collide elsewhere.
 * The width comes from phoneViewport(). The height (first section, and what it sizes by height) is fixed only once
 * something was adjusted for phones: an untouched design still fits each phone's own height.
 * Scrollbars are hidden because a phone's take no room, while the preview's made the page 6px narrower.
 */
export function screenCss(layout: InvitationLayout | undefined, template: TemplateId): string {
  const { height } = DEVICES[0];
  return "@media (max-width:1023px){*{scrollbar-width:none}::-webkit-scrollbar{display:none}}"
    + (Object.keys(layout?.[template]?.phone ?? {}).length
      ? `@media (max-width:767px) and (orientation:portrait){:root{--cqh:${height / 100}px;--screen-h:${height}px;--crest:block}}` : "");
}

/** Content of the viewport meta tag: an upright phone is as wide as the preview's and scaled to fit; everything else is as it was. */
export const phoneViewport = (shortSide: number, portrait: boolean) =>
  portrait && shortSide < DEVICES[1].min ? `width=${DEVICES[0].width}` : "width=device-width, initial-scale=1";

export const MIN_SIZE = 0.3, MAX_SIZE = 3, MAX_MOVE = 200, MAX_LAYER = 15;
const NONE: LayoutAdjustment = { x: 0, y: 0, s: 1 };

/** One unit of x / y: 1% of the screen width, capped so a phone's nudge stays a nudge on a laptop. */
const UNIT = "min(1vw, 4.8px)";
export const unitPx = (screenWidth: number) => Math.min(screenWidth / 100, 4.8);

/** Numbers in range, rounded (keeps the Firestore doc small). Bad values fall back to "as designed". */
export function cleanAdjustment(a: Partial<LayoutAdjustment>): LayoutAdjustment {
  const fit = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v)) * 100) / 100 : fallback;
  const z = Math.round(fit(a.z, 0, MAX_LAYER, 0));
  const h = fit(a.h, 0, MAX_MOVE, 0);
  return { x: fit(a.x, -MAX_MOVE, MAX_MOVE, 0), y: fit(a.y, -MAX_MOVE, MAX_MOVE, 0), s: fit(a.s, MIN_SIZE, MAX_SIZE, 1), ...(z && { z }), ...(h && { h }) };
}

/**
 * The first screen is laid out by height and its type and logo are far bigger on a laptop, so a
 * phone's moves there push things off the page. Tablets and desktops start from the design instead.
 * Everything below flows down the page and still inherits.
 */
const ownCover = (key: string) => key.startsWith("hero-") || key === "scroll-hint";

/** What applies to `key` on `device`, inherited values included. */
export function getAdjustment(layout: InvitationLayout | undefined, template: TemplateId, device: LayoutDevice, key: string): LayoutAdjustment {
  let found = NONE;
  for (const d of DEVICES) {
    if (d.id !== "phone" || device === "phone" || !ownCover(key)) found = layout?.[template]?.[d.id]?.[key] ?? found;
    if (d.id === device) break;
  }
  return found;
}

/** The layer that puts an element above everything brought to the front so far, on any device. */
export const topLayer = (layout: InvitationLayout | undefined, template: TemplateId) =>
  Math.min(MAX_LAYER, 1 + Math.max(0, ...DEVICES.flatMap(({ id }) => Object.values(layout?.[template]?.[id] ?? {}).map((a) => a.z ?? 0))));

/**
 * Over its neighbours, and past the edge of its section, which normally cuts it off.
 * Sections go up to layer 25: above each other's content (10), below the music button (30).
 * :where() adds position only where the template sets none.
 */
const layerCss = (key: string, z: number) => {
  const el = `[data-adj="${key}"]`, sections = `:is(section,footer):has(${el})`;
  return `:where(${el},${sections}){position:relative}${el}{z-index:${z}}${sections}{z-index:${10 + z};content-visibility:visible}${sections},:is(section,footer) :has(${el}){overflow:visible}`;
};

/** New layout with `key` set on `device`; null removes it, so the inherited value applies again. */
export function setAdjustment(layout: InvitationLayout | undefined, template: TemplateId, device: LayoutDevice, key: string, value: LayoutAdjustment | null): InvitationLayout {
  const keys = { ...layout?.[template]?.[device] };
  if (value) keys[key] = cleanAdjustment(value);
  else delete keys[key];
  return { ...layout, [template]: { ...layout?.[template], [device]: keys } };
}

/**
 * A longer event card: space above and below the text inside the template's data-panel, so the text stays centred.
 * Panels with a min-height add --more to it themselves, or the first bit of length would change nothing.
 */
const LONGER = `[data-panel]::before,[data-panel]::after{content:"";display:block;flex:none;height:calc(var(--more)/2)}`;
const longerCss = (h = 0) => `${h ? LONGER : ""}[data-adj="event-card"]{--more:calc(${UNIT}*${h})}`;

/**
 * `translate` and `zoom` are separate from `transform`, so framer-motion's animations keep working.
 * zoom (not scale) makes bigger text wrap inside its column. It also multiplies the element's own translate, hence the division.
 * "-art" and "-card" keys use scale: their width is a % of what they sit in, which zoom leaves unchanged.
 * shortcut: Firefox ignores zoom on text sized in cqw (painted templates' names), so it keeps the designed size there; revisit if Firefox guests matter.
 */
export function layoutCss(layout: InvitationLayout | undefined, template: TemplateId): string {
  return DEVICES.map(({ id, min }) => {
    const rules = Object.entries(layout?.[template]?.[id] ?? {})
      .filter(([key]) => /^[a-z-]+$/.test(key)) // goes into a <style> on a public page
      .map(([key, value]) => {
        const { x, y, s, z, h } = cleanAdjustment(value);
        const css = (z ? layerCss(key, z) : "") + (key === "event-card" ? longerCss(h) : "") + (/-(art|card)$/.test(key)
          ? `[data-adj="${key}"]{translate:calc(${UNIT}*${x}) calc(${UNIT}*${y});scale:${s}}`
          : `[data-adj="${key}"]{translate:calc(${UNIT}*${x}/${s}) calc(${UNIT}*${y}/${s});zoom:${s}}`);
        return id === "phone" && ownCover(key) ? `@media (max-width:${DEVICES[1].min - 1}px){${css}}` : css;
      }).join("");
    return rules && min ? `@media (min-width:${min}px){${rules}}` : rules;
  }).join("");
}
