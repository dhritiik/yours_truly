"use client";

/**
 * Optional "Dress Code" block for an event card (all templates).
 * Brush-stroke title + theme line, colour swatches, a free-text note
 * (e.g. "Suit for men · lehenga or saree for women"), and an optional
 * illustration (the couple/figure image the host uploads) beside the text.
 * Everything comes from `event.dress_code`, edited in the dashboard.
 */

import type { DressCode } from "@/lib/types";
import { cldImagePreset } from "@/lib/cloudinary";

type Variant = "classic" | "royal" | "lotus" | "rose" | "zardozi" | "haveli" | "peacock" | "rajwada" | "baraat" | "eternity";

const T: Record<Variant, {
  label: string; theme: string; note: string; ring: string; stroke: (c: string) => React.CSSProperties; titleRem: number;
}> = {
  classic: {
    label: "font-imperial leading-none text-sage-dark",
    theme: "font-display font-bold uppercase tracking-wide text-sage-dark text-xs sm:text-sm md:text-base",
    note: "font-body italic text-sage-dark/80 text-xs sm:text-sm leading-snug",
    ring: "ring-2 ring-white shadow-md",
    titleRem: 1.5,
    stroke: (c) => ({ background: `linear-gradient(100deg, ${c}00 0%, ${c}88 8%, ${c}cc 50%, ${c}88 92%, ${c}00 100%)` }),
  },
  royal: {
    label: "font-serif italic leading-none text-[#863745]",
    theme: "font-serif font-bold uppercase tracking-widest text-[#3b4435] text-[11px] sm:text-sm",
    note: "font-serif italic text-[#4f5348] text-xs sm:text-sm leading-snug",
    ring: "ring-2 ring-[#fdfbf7] shadow-md",
    titleRem: 1.25,
    stroke: (c) => ({ background: `linear-gradient(100deg, ${c}00 0%, ${c}66 10%, ${c}99 50%, ${c}66 90%, ${c}00 100%)` }),
  },
  // Sits on the dark jade event section, so the text is light.
  lotus: {
    label: "font-[family-name:var(--tpl-display)] italic leading-none text-[#fff8ee]",
    theme: "font-body font-semibold text-[#fff8ee] text-lg",
    note: "font-body italic text-[#f6e3d6] text-lg leading-snug",
    ring: "ring-2 ring-[#fff8ee] shadow-md",
    titleRem: 1.4,
    stroke: () => ({}),
  },
  rose: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#8a3a45]",
    theme: "font-body font-semibold text-[#3d4b33] text-lg",
    note: "font-body italic text-[#4e5d43] text-lg leading-snug",
    ring: "ring-2 ring-white shadow-md",
    titleRem: 1.5,
    stroke: (c) => ({ background: `linear-gradient(100deg, ${c}00 0%, ${c}44 12%, ${c}66 50%, ${c}44 88%, ${c}00 100%)` }),
  },  // Both sit on dark event sections, so the text is light.
  zardozi: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#fbf1df]",
    theme: "font-body font-semibold text-[#fbf1df] text-lg",
    note: "font-body italic text-[#f0dcc8] text-lg leading-snug",
    ring: "ring-2 ring-[#f0cf86] shadow-md",
    titleRem: 1.4,
    stroke: () => ({}),
  },
  haveli: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#fdf0d6]",
    theme: "font-body font-semibold text-[#fdf0d6] text-lg",
    note: "font-body italic text-[#e8d9bd] text-lg leading-snug",
    ring: "ring-2 ring-[#f5e6c8] shadow-md",
    titleRem: 1.3,
    stroke: () => ({}),
  },
  peacock: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#fbeec4]",
    theme: "font-body font-semibold text-[#fbeec4] text-lg",
    note: "font-body italic text-[#d3e6dc] text-lg leading-snug",
    ring: "ring-2 ring-[#f5e6c8] shadow-md",
    titleRem: 1.3,
    stroke: () => ({}),
  },
  rajwada: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#5b3a30]",
    theme: "font-body font-semibold text-[#5b3a30] text-lg",
    note: "font-body italic text-[#7a5a4c] text-lg leading-snug",
    ring: "ring-2 ring-[#ffffff] shadow-md",
    titleRem: 1.3,
    stroke: () => ({}),
  },
  baraat: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#ffe2a0]",
    theme: "font-body font-semibold text-[#fff1d8] text-lg",
    note: "font-body text-[#ffd9cc] text-base leading-snug",
    ring: "ring-2 ring-[#ffe2a0] shadow-md",
    titleRem: 1.4,
    stroke: () => ({}),
  },
  eternity: {
    label: "font-[family-name:var(--tpl-display)] leading-none text-[#5d0f1e]",
    theme: "font-body font-medium text-[#211a1c] text-base",
    note: "font-body text-[#6d6265] text-base leading-snug",
    ring: "ring-1 ring-black/10",
    titleRem: 1.5,
    stroke: () => ({}),
  },

};

export default function DressCodeBlock({ dressCode, variant = "classic" }: {
  dressCode?: DressCode; variant?: Variant;
}) {
  if (!dressCode?.enabled) return null;
  const t = T[variant];
  const shades = dressCode.show_shades === false ? [] : (dressCode.shades ?? []).filter(Boolean);
  const pct = (v?: number) => (v ?? 100) / 100;
  const hasImage = !!dressCode.image_url;
  const first = dressCode.shades?.find(Boolean) ?? "#FACC15"; // brush stroke keeps the theme colour even if circles are hidden

  const text = (
    <div className={`flex flex-col items-center text-center gap-2 ${hasImage ? "" : "w-full"}`}>
      <div className="px-5 py-2 -rotate-1 w-full max-w-[16rem]" style={t.stroke(first)}>
        <p className={t.label} style={{ fontSize: `${t.titleRem * pct(dressCode.title_size)}rem` }}>{dressCode.label || "Dresscode"}</p>
        {dressCode.theme && <p className={`${t.theme} mt-1`} style={{ zoom: pct(dressCode.text_size) }}>{dressCode.theme}</p>}
      </div>
      {shades.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {shades.map((c, i) => (
            <span key={i} className={`rounded-full ${t.ring}`} style={{ backgroundColor: c, width: 26 * pct(dressCode.swatch_size), height: 26 * pct(dressCode.swatch_size) }} aria-label={`Shade ${c}`} />
          ))}
        </div>
      )}
      {dressCode.note && <p className={`${t.note} max-w-[16rem] whitespace-pre-line`} style={{ zoom: pct(dressCode.text_size) }}>{dressCode.note}</p>}
    </div>
  );

  return (
    <div data-adj="dress-code" className="w-full my-3 border-y border-current/10 py-3">
      {hasImage ? (
        <div className="grid grid-cols-[36%_1fr] sm:grid-cols-[40%_1fr] items-center gap-2 sm:gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cldImagePreset(dressCode.image_url, "card")} alt="Dress code illustration" loading="lazy" draggable={false}
               className="w-full max-h-48 sm:max-h-56 object-contain" />
          {text}
        </div>
      ) : text}
    </div>
  );
}
