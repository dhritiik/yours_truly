/**
 * Cloudinary URL transformation helpers.
 *
 * Every template renders user-uploaded assets (hero/logo/event-card images,
 * ambient particles, intro video, background audio) via these two helpers so
 * that:
 *   1. Images are served auto-optimized (format + quality + responsive size)
 *      instead of the raw uploaded file, cutting bandwidth drastically.
 *   2. Presets are centralized here — one place to tune per-use-case sizing
 *      instead of hunting across 4 near-identical templates.
 *
 * `cldImagePreset` / `cldVideo` are no-ops (return the URL unchanged) for any
 * non-Cloudinary URL (Vercel Blob defaults, Unsplash/Pexels placeholders,
 * manually pasted URLs), so they're always safe to call.
 */

import type { Crop } from "./crop";

type ImagePreset = "hero" | "logo" | "card" | "particle";

// width/height are upper bounds — `c_limit` never upscales smaller sources.
// f_auto negotiates AVIF/WebP per-browser; q_auto picks the best quality for
// the smallest byte size. dpr_auto adapts to the device pixel ratio.
const IMAGE_PRESETS: Record<ImagePreset, string> = {
  hero: "f_auto,q_auto,dpr_auto,c_limit,w_1600",
  logo: "f_auto,q_auto,dpr_auto,c_limit,w_400",
  card: "f_auto,q_auto,dpr_auto,c_limit,w_800",
  // Particles are small repeating PNGs with transparency — keep PNG-capable
  // f_auto but cap size aggressively since they're tiled/animated sprites.
  particle: "f_auto,q_auto,dpr_auto,c_limit,w_200",
};

// Matches ".../upload/" (optionally followed by existing transformations or
// a version segment like "v1700000000/") in any res.cloudinary.com URL.
const CLOUDINARY_UPLOAD_RE = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video)\/upload)\/(?:[^/]+\/)*?(v\d+\/.*)$/i;

function isCloudinaryUrl(url: string): boolean {
  return /^https?:\/\/res\.cloudinary\.com\//i.test(url);
}

/**
 * Inserts a transformation string right after `/upload/` in a Cloudinary
 * delivery URL, stripping any transformations that may already be present
 * (e.g. if the stored URL was saved with ad-hoc params by an older upload),
 * except a crop chosen in the dashboard, which goes first.
 * Falls back to the original URL unchanged if it doesn't match the expected
 * Cloudinary shape (e.g. it's a non-Cloudinary URL, or missing a version
 * segment).
 */
function injectTransform(url: string, transform: string): string {
  const match = url.match(CLOUDINARY_UPLOAD_RE);
  if (!match) return url;
  const [, base, rest] = match;
  return [base, url.match(CROP_RE)?.[0], transform, rest].filter(Boolean).join("/");
}

/** True for uploads whose URL can carry a crop. */
export const isCloudinaryUpload = (url: string) => CLOUDINARY_UPLOAD_RE.test(url);

// Written by setCrop only. Fractions of the original picture, always with a decimal point: Cloudinary reads "1" as one pixel.
const CROP_RE = /c_crop,g_north_west,w_([\d.]+),h_([\d.]+),x_([\d.]+),y_([\d.]+)/;

/** The crop stored in an image URL, if any. */
export function getCrop(url: string): Crop | null {
  const m = url.match(CROP_RE);
  return m && { w: +m[1], h: +m[2], x: +m[3], y: +m[4] };
}

/** The URL showing only `crop` of the original picture; null or all of it = the original URL. */
export function setCrop(url: string, crop: Crop | null): string {
  const match = url.match(CLOUDINARY_UPLOAD_RE);
  if (!match) return url;
  const [, base, rest] = match;
  if (!crop || (crop.w > 0.999 && crop.h > 0.999)) return `${base}/${rest}`;
  const [w, h, x, y] = [crop.w, crop.h, crop.x, crop.y].map((n) => Math.max(0, n).toFixed(4));
  return `${base}/c_crop,g_north_west,w_${w},h_${h},x_${x},y_${y}/${rest}`;
}

/**
 * Applies a named optimization preset to a Cloudinary image URL. Returns the
 * input unchanged (including `undefined`/empty) for non-Cloudinary URLs so it
 * can always be called with `wedding.assets.hero_image` etc. directly.
 */
export function cldImagePreset(url: string | undefined | null, preset: ImagePreset): string {
  if (!url) return "";
  if (!isCloudinaryUrl(url)) return url;
  return injectTransform(url, IMAGE_PRESETS[preset]);
}

// Video/audio: q_auto picks an efficient bitrate; f_auto negotiates codec
// container (e.g. mp4/webm) per requesting browser. No width cap — intro
// videos are already uploaded at delivery resolution.
const VIDEO_TRANSFORM = "f_auto,q_auto";

/**
 * Applies streaming-friendly optimization to a Cloudinary video/audio URL.
 * Non-Cloudinary URLs (e.g. Vercel Blob default intro video, plain audio
 * links) pass through unchanged.
 */
export function cldVideo(url: string | undefined | null): string {
  if (!url) return "";
  if (!isCloudinaryUrl(url)) return url;
  return injectTransform(url, VIDEO_TRANSFORM);
}
