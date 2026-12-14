"use client";

/**
 * Direct editing inside the preview frame: drag an element to move it, drag its corner or
 * pinch on a trackpad to resize it, drag an event card's bottom edge to lengthen it. Works on anything a template marks with data-adj.
 * Clicking the selected element again picks the one underneath (logos have wide clear edges).
 */

import { useEffect, useRef } from "react";
import type { Selection } from "@/lib/invitationText";
import { cleanAdjustment, unitPx } from "@/lib/layoutAdjust";
import type { LayoutAdjustment } from "@/lib/types";

interface AdjustOverlayProps {
  selected: string | null;
  valueOf: (key: string) => LayoutAdjustment;
  onSelect: (selection: Selection | null) => void;
  onLive: (key: string, value: LayoutAdjustment) => void;
  onCommit: (key: string, value: LayoutAdjustment) => void;
}

const STYLE = `
[data-adj]{cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
[data-adj]:hover{outline:2px dashed #2563eb;outline-offset:2px}`;

/** Has a fill of its own (buttons, the pill behind an event's name), whose colour can be changed too. */
const isFilled = (el: HTMLElement) => {
  const { backgroundColor, backgroundImage } = getComputedStyle(el);
  return backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor);
};

export default function AdjustOverlay(props: AdjustOverlayProps) {
  const latest = useRef(props);
  const boxRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const lengthRef = useRef<HTMLDivElement>(null);
  // The element clicked: one key can match several (every event card has an "event-name").
  const target = useRef<HTMLElement | null>(null);

  useEffect(() => { latest.current = props; });

  useEffect(() => {
    /** Adjustable elements under the pointer, topmost first, looking through decoration laid over them. */
    const under = (x: number, y: number) =>
      [...new Set(document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>("[data-adj]")))].filter((el) => el !== null);

    let gesture: ((e: PointerEvent) => LayoutAdjustment) | null = null;
    let from = { x: 0, y: 0 };
    let key = "";
    let value: LayoutAdjustment | null = null; // set once something actually changed
    let pinchTimer: ReturnType<typeof setTimeout> | undefined;
    let next: HTMLElement | null = null; // what a click, rather than a drag, moves the selection on to
    let handled = false; // the press was ours, so the click after it is too

    const show = (next: LayoutAdjustment) => {
      value = cleanAdjustment(next);
      latest.current.onLive(key, value);
    };
    const commit = () => {
      clearTimeout(pinchTimer);
      gesture = null;
      if (value) latest.current.onCommit(key, value);
      value = null;
    };
    const select = (el: HTMLElement | null) => {
      target.current = el;
      latest.current.onSelect(el && {
        key: el.dataset.adj!,
        item: el.closest<HTMLElement>("[data-item]")?.dataset.item,
        text: el.textContent.trim(),
        filled: isFilled(el),
        photos: [el, ...el.querySelectorAll("img")].filter((x) => x instanceof HTMLImageElement).map((img) => ({
          src: img.src,
          ratio: getComputedStyle(img).objectFit === "cover" && img.clientHeight ? img.clientWidth / img.clientHeight : null,
        })),
      });
    };
    const onUp = (e: PointerEvent) => {
      if (gesture && !value && next) {
        // A second click on a bare event card reaches the invite, so the cards that flip still do.
        // Passed on by hand: after the pointer capture below, the browser's own click goes to the page instead.
        if (next === target.current && next.dataset.adj === "event-card") {
          handled = false;
          (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.click();
          handled = true;
        }
        select(next);
      }
      commit();
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      commit(); // a pinch still waiting for its timer
      const resizing = e.target === handleRef.current && !!target.current;
      const lengthening = e.target === lengthRef.current && !!target.current;
      const stack = resizing || lengthening ? [] : under(e.clientX, e.clientY);
      const again = latest.current.selected && target.current ? stack.indexOf(target.current) : -1;
      const el = resizing || lengthening || again >= 0 ? target.current : stack[0];
      next = again >= 0 ? stack[(again + 1) % stack.length] : null;
      handled = !!el;
      if (!el) return select(null); // blank area: taps reach the invite
      e.preventDefault();
      e.stopPropagation();
      key = el.dataset.adj!;
      select(el);

      const start = latest.current.valueOf(key);
      const { clientX, clientY } = e;
      from = { x: clientX, y: clientY };
      if (resizing) {
        const box = el.getBoundingClientRect();
        const reach = (p: PointerEvent) => Math.hypot(p.clientX - box.left, p.clientY - box.top);
        const startReach = Math.max(reach(e), 1);
        gesture = (p) => ({ ...start, s: start.s * (reach(p) / startReach) });
      } else {
        let unit = unitPx(window.innerWidth);
        // Inside something resized (a name in the guest line, a line on an event card), that size stretches this move too.
        for (let group = el.parentElement; group; group = group.parentElement) {
          const { zoom, scale } = getComputedStyle(group);
          unit *= (parseFloat(zoom) || 1) * (parseFloat(scale) || 1);
        }
        gesture = lengthening
          ? (p) => ({ ...start, h: (start.h ?? 0) + (p.clientY - clientY) / unit / start.s })
          : (p) => ({ ...start, x: start.x + (p.clientX - clientX) / unit, y: start.y + (p.clientY - clientY) / unit });
      }
      document.documentElement.setPointerCapture(e.pointerId); // keep following outside the frame
    };
    const onMove = (e: PointerEvent) => {
      if (!gesture) return;
      e.stopPropagation();
      if (!value && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4) return; // a click, not a drag
      show(gesture(e));
    };
    const onClick = (e: MouseEvent) => {
      if (handled) { e.preventDefault(); e.stopPropagation(); }
    };
    // Trackpad pinch arrives as ctrl + wheel.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (gesture || !latest.current.selected) return;
      key = latest.current.selected;
      const now = value ?? latest.current.valueOf(key);
      show({ ...now, s: now.s * Math.exp(-e.deltaY * 0.01) });
      clearTimeout(pinchTimer);
      pinchTimer = setTimeout(commit, 300);
    };
    const onDragStart = (e: DragEvent) => e.preventDefault();

    // Follow the element every frame: it also moves with scrolling, reflow and the template's animations.
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const box = boxRef.current;
      if (!box) return;
      const { selected } = latest.current;
      // Only when React replaced it: until the dashboard confirms a click, `selected` still names the previous element.
      if (selected && !target.current?.isConnected)
        target.current = document.querySelector<HTMLElement>(`[data-adj="${selected}"]`);
      const r = selected ? target.current?.getBoundingClientRect() : undefined;
      box.style.display = r ? "block" : "none";
      if (r) Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };
    follow();

    // Capture phase, so the template's own taps, swipes and links stay quiet.
    const on = { capture: true, passive: false } as const;
    document.addEventListener("pointerdown", onDown, on);
    document.addEventListener("pointermove", onMove, on);
    document.addEventListener("pointerup", onUp, on);
    document.addEventListener("pointercancel", commit, on);
    document.addEventListener("click", onClick, on);
    document.addEventListener("wheel", onWheel, on);
    document.addEventListener("dragstart", onDragStart, on);
    return () => {
      commit();
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onDown, on);
      document.removeEventListener("pointermove", onMove, on);
      document.removeEventListener("pointerup", onUp, on);
      document.removeEventListener("pointercancel", commit, on);
      document.removeEventListener("click", onClick, on);
      document.removeEventListener("wheel", onWheel, on);
      document.removeEventListener("dragstart", onDragStart, on);
    };
  }, []);

  return (
    <>
      <style>{STYLE}</style>
      <div ref={boxRef} className="fixed z-[100] pointer-events-none border-2 border-blue-600" style={{ display: "none" }}>
        <div
          ref={handleRef}
          className="absolute -right-3 -bottom-3 h-6 w-6 rounded-full border-2 border-white bg-blue-600 shadow pointer-events-auto cursor-nwse-resize"
          style={{ touchAction: "none" }}
        />
        {props.selected === "event-card" && (
          <div
            ref={lengthRef} title="Drag to make the cards longer"
            className="absolute -bottom-2.5 left-1/2 -ml-8 h-5 w-16 rounded-full border-2 border-white bg-blue-600 shadow pointer-events-auto cursor-ns-resize"
            style={{ touchAction: "none" }}
          />
        )}
      </div>
    </>
  );
}
