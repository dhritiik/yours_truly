/**
 * iPhones disagree on CSS `zoom`, which layoutCss() resizes with: some iOS versions do not pass it on to
 * the text inside an element, or skip pictures and the element's own `translate`. So on Apple browsers
 * the live invite does not use it. This sets the sizes zoom stands for (every px length × the zoom of the
 * element and all it sits in) as inline styles. Chrome, Android and the dashboard preview keep using zoom.
 * shortcut: iOS before 16.4 (no computedStyleMap) also keeps it; revisit if such phones matter.
 */
import { DEVICES, getAdjustment, unitPx } from "./layoutAdjust";
import type { InvitationLayout, WeddingData } from "./types";

const SIDES = ["top", "right", "bottom", "left"];
const LENGTHS = [
  "font-size", "line-height", "letter-spacing", "word-spacing", "text-indent", "row-gap", "column-gap", "flex-basis",
  "width", "height", "min-width", "min-height", "max-width", "max-height",
  ...SIDES, ...SIDES.flatMap((s) => [`margin-${s}`, `padding-${s}`, `border-${s}-width`]),
];

/** True for Safari and every browser on an iPhone or iPad (they all run on WebKit). */
export const needsAppleZoom = () => "GestureEvent" in window && "computedStyleMap" in Element.prototype;

/** Starts applying the sizes and keeps them up as the page changes. Returns the stop function. */
export function startAppleZoom(layout: InvitationLayout | undefined, template: WeddingData["template_id"]): () => void {
  if (!layout?.[template]) return () => {};
  let undo: (() => void)[] = [];
  const set = (el: HTMLElement, name: string, value: string) => {
    const before = el.style.getPropertyValue(name);
    undo.push(() => (before ? el.style.setProperty(name, before) : el.style.removeProperty(name)));
    el.style.setProperty(name, value);
  };
  // Sizes must be read and set at once, not halfway through a transition.
  const still = document.createElement("style");
  still.textContent = "[data-adj],[data-adj] *{transition:none!important}";

  const apply = () => {
    document.head.append(still);
    undo.reverse().forEach((f) => f());
    undo = [];
    const device = DEVICES.findLast((d) => window.matchMedia(`(min-width:${d.min}px)`).matches)!.id;
    const unit = unitPx(window.innerWidth);
    const changes: [HTMLElement, string, string][] = [];
    // First what zoom must not add on top, so everything below is read as designed.
    const adjusted = [...document.querySelectorAll<HTMLElement>("[data-adj]")];
    adjusted.forEach((el) => set(el, "zoom", "normal"));

    const visit = (el: HTMLElement, outer: number) => {
      let zoom = outer;
      const key = el.dataset.adj;
      if (key) {
        const { x, y, s } = getAdjustment(layout, template, device, key);
        if (x || y) changes.push([el, "translate", `${x * unit * outer}px ${y * unit * outer}px`]);
        if (!/-(art|card)$/.test(key)) zoom *= s; // those use scale, see layoutCss
      }
      if (zoom !== 1) {
        const style = el.computedStyleMap();
        for (const name of LENGTHS) {
          const v = style.get(name);
          if (v instanceof CSSUnitValue && v.unit === "px" && v.value) changes.push([el, name, `${v.value * zoom}px`]);
        }
      }
      // An svg is sized as a whole; its shapes follow.
      if (el.tagName !== "svg") for (const child of el.children) visit(child as HTMLElement, zoom);
    };
    adjusted.filter((el) => !el.parentElement!.closest("[data-adj]")).forEach((el) => visit(el, 1));
    changes.forEach(([el, name, value]) => set(el, name, value));
    void document.body.offsetHeight; // settle before transitions are allowed again
    still.remove();
  };

  // Templates load, cards flip open and story photos change later. Drifting petals are not our business.
  const observer = new MutationObserver((records) => {
    if (records.some(({ target, addedNodes }) =>
      (target as Element).closest("[data-adj]") ||
      [...addedNodes].some((n) => n instanceof Element && (n.matches("[data-adj]") || n.querySelector("[data-adj]"))))) apply();
  });
  apply();
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", apply);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", apply);
    undo.reverse().forEach((f) => f());
  };
}
