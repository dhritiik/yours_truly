/**
 * Colours of the invitation's lines and the font of the couple's names, chosen in the dashboard.
 * Self-check: node scripts/check-text-style.mjs
 */
import type { WeddingData } from "./types";

/** Google Fonts, fetched only by an invitation that uses one (InvitationStyle). Cinzel, Cormorant Garamond, Playfair Display and Montserrat stay out: the templates name them without loading them, so loading one here would change the rest of the invitation too. */
export const NAME_FONTS = [
  "Imperial Script", "Pinyon Script", "Italianno", "Great Vibes", "Allura", "Alex Brush", "Tangerine", "Dancing Script",
  "Cinzel Decorative", "Cormorant Upright", "Cormorant SC", "Cormorant Infant", "EB Garamond", "Libre Caslon Display", "Playfair Display SC", "Bodoni Moda",
  "DM Serif Display", "Gilda Display", "Yeseva One", "Marcellus", "Italiana", "Forum", "Bellefair", "Tenor Sans", "Josefin Sans", "Jost",
];

/** Fallback while a font loads: the plain sans fonts and the scripts differ from the serifs. */
const fallback = (font: string) => /^(Tenor Sans|Josefin Sans|Jost)$/.test(font) ? "sans-serif"
  : /Script|Italianno|Great Vibes|Allura|Alex Brush|Tangerine|Dancing/.test(font) ? "cursive" : "serif";

/** Everywhere the couple's names stand on their own. */
export const NAME_KEYS = ["hero-names", "bride-name", "groom-name", "footer-names", "intro-names"];

/** Everywhere the guest's own name stands on its own. */
export const GUEST_KEYS = ["hero-guest", "guest-name"];

/** Parts of an event card and its heading: each event has its own colours. */
export const isPerEvent = (key: string) => /^(event-|dress-code|flip-hint)/.test(key);

/** No text, or (the last four) a colour setting of its own in the editor. */
export const hasColor = (key: string) =>
  !/-(art|logo|card|buttons|flower)$|^(flute|blessing-intro|main-invite|closing-message|religious-header)$/.test(key);

/** `item`: the event id(s), space-separated, for keys that are per event. */
export const getColor = (w: WeddingData, key: string, item = "") =>
  (isPerEvent(key) ? w.events.find((e) => item.split(" ").includes(e.event_id))?.colors : w.text_colors)?.[key];

/** `hex` null = back to the template's own colour. */
export function setColor(w: WeddingData, key: string, item = "", hex: string | null): WeddingData {
  const put = (colors?: Record<string, string>) => {
    const next = { ...colors };
    if (hex) next[key] = hex;
    else delete next[key];
    return next;
  };
  if (!isPerEvent(key)) return { ...w, text_colors: put(w.text_colors) };
  return { ...w, events: w.events.map((e) => (item.split(" ").includes(e.event_id) ? { ...e, colors: put(e.colors) } : e)) };
}

/** !important: the templates colour many of these through a parent or an inner span. */
export function textStyleCss({ text_colors, events, names_font, guest_font }: WeddingData): string {
  // Everything here goes into a <style> on a public page, so only known shapes get through.
  const rules = (colors: Record<string, string> | undefined, within = "") => Object.entries(colors ?? {})
    .filter(([key, hex]) => /^[a-z-]+$/.test(key) && /^#[0-9a-f]{6}$/i.test(hex))
    .map(([key, hex]) => {
      const el = `[data-adj="${key.replace(/-bg$/, "")}"]${within}`;
      return key.endsWith("-bg") ? `${el}{background:${hex}!important}` : `${el},${el} :not([data-adj]){color:${hex}!important}`;
    }).join("");
  const fontRule = (keys: string[], font?: string) => {
    const el = `:is(${keys.map((key) => `[data-adj="${key}"]`).join()})`;
    return font && NAME_FONTS.includes(font) ? `${el},${el} *{font-family:"${font}",${fallback(font)}!important}` : "";
  };
  return rules(text_colors)
    + events.filter((e) => /^[\w-]+$/.test(e.event_id)).map((e) => rules(e.colors, `:is([data-item~="${e.event_id}"],[data-item~="${e.event_id}"] *)`)).join("")
    + fontRule(NAME_KEYS, names_font) + fontRule(GUEST_KEYS, guest_font);
}
