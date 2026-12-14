/**
 * Cropping rectangles for the dashboard, in fractions of the whole picture (0 to 1).
 * Self-check: node scripts/check-crop.mjs
 */
export interface Crop { x: number; y: number; w: number; h: number }

export const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.05;
const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** `shape`: width ÷ height the crop must keep, in these fractions. Null = any shape. */
export type Shape = number | null;

/** The largest crop of that shape, in the middle. */
export function largestCrop(shape: Shape): Crop {
  if (!shape) return WHOLE;
  const w = Math.min(1, shape), h = w / shape;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

export const moveCrop = (c: Crop, dx: number, dy: number): Crop =>
  ({ ...c, x: within(c.x + dx, 0, 1 - c.w), y: within(c.y + dy, 0, 1 - c.h) });

/** Drags one corner (right / bottom: which one) to px, py; the opposite corner stays put. */
export function resizeCrop(c: Crop, right: boolean, bottom: boolean, px: number, py: number, shape: Shape): Crop {
  const ax = right ? c.x : c.x + c.w, ay = bottom ? c.y : c.y + c.h;
  const roomX = right ? 1 - ax : ax, roomY = bottom ? 1 - ay : ay;
  let w = within(right ? px - ax : ax - px, MIN, roomX);
  let h = within(bottom ? py - ay : ay - py, MIN, roomY);
  if (shape) {
    w = Math.min(Math.max(w, h * shape), roomX, roomY * shape);
    h = w / shape;
  }
  return { x: right ? ax : ax - w, y: bottom ? ay : ay - h, w, h };
}
