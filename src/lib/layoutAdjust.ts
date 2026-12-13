/**
 * Moving and resizing invitation elements. Templates mark what can be adjusted with
 * data-adj="{key}"; the dashboard preview stores {x, y, s} per key in wedding.layout,
 * and layoutCss() turns that into the CSS used by both the preview and the live invite.
 * Self-check: node scripts/check-layout-adjust.mjs
 */
import type { InvitationLayout, LayoutAdjustment, LayoutDevice, WeddingData } from "./types";

type TemplateId = WeddingData["template_id"];

/** Smallest first: each device inherits the one before it until it is adjusted itself. */
export const DEVICES: { id: LayoutDevice; label: string; width: number; height: number; min: number }[] = [
  { id: "phone", label: "Phone", width: 390, height: 844, min: 0 },
  { id: "tablet", label: "Tablet", width: 820, height: 1180, min: 768 },
  { id: "desktop", label: "Desktop", width: 1280, height: 800, min: 1024 },
];

export const MIN_SIZE = 0.3, MAX_SIZE = 3, MAX_MOVE = 200;
const NONE: LayoutAdjustment = { x: 0, y: 0, s: 1 };

/** One unit of x / y: 1% of the screen width, capped so a phone's nudge stays a nudge on a laptop. */
const UNIT = "min(1vw, 4.8px)";
export const unitPx = (screenWidth: number) => Math.min(screenWidth / 100, 4.8);

/** Numbers in range, rounded (keeps the Firestore doc small). Bad values fall back to "as designed". */
export function cleanAdjustment(a: Partial<LayoutAdjustment>): LayoutAdjustment {
  const fit = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v)) * 100) / 100 : fallback;
  return { x: fit(a.x, -MAX_MOVE, MAX_MOVE, 0), y: fit(a.y, -MAX_MOVE, MAX_MOVE, 0), s: fit(a.s, MIN_SIZE, MAX_SIZE, 1) };
}

/** What applies to `key` on `device`, inherited values included. */
export function getAdjustment(layout: InvitationLayout | undefined, template: TemplateId, device: LayoutDevice, key: string): LayoutAdjustment {
  let found = NONE;
  for (const d of DEVICES) {
    found = layout?.[template]?.[d.id]?.[key] ?? found;
    if (d.id === device) break;
  }
  return found;
}

/** New layout with `key` set on `device`; null removes it, so the inherited value applies again. */
export function setAdjustment(layout: InvitationLayout | undefined, template: TemplateId, device: LayoutDevice, key: string, value: LayoutAdjustment | null): InvitationLayout {
  const keys = { ...layout?.[template]?.[device] };
  if (value) keys[key] = cleanAdjustment(value);
  else delete keys[key];
  return { ...layout, [template]: { ...layout?.[template], [device]: keys } };
}

/**
 * `translate` and `zoom` are separate from `transform`, so framer-motion's animations keep working.
 * zoom (not scale) makes bigger text wrap inside its column. It also multiplies the element's own translate, hence the division.
 * "-art" keys use scale: those pictures are sized in % of their card, which zoom leaves unchanged.
 * shortcut: Firefox ignores zoom on text sized in cqw (painted templates' names), so it keeps the designed size there; revisit if Firefox guests matter.
 */
export function layoutCss(layout: InvitationLayout | undefined, template: TemplateId): string {
  return DEVICES.map(({ id, min }) => {
    const rules = Object.entries(layout?.[template]?.[id] ?? {})
      .filter(([key]) => /^[a-z-]+$/.test(key)) // goes into a <style> on a public page
      .map(([key, value]) => {
        const { x, y, s } = cleanAdjustment(value);
        return key.endsWith("-art")
          ? `[data-adj="${key}"]{translate:calc(${UNIT}*${x}) calc(${UNIT}*${y});scale:${s}}`
          : `[data-adj="${key}"]{translate:calc(${UNIT}*${x}/${s}) calc(${UNIT}*${y}/${s});zoom:${s}}`;
      }).join("");
    return rules && min ? `@media (min-width:${min}px){${rules}}` : rules;
  }).join("");
}
