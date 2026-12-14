"use client";

/**
 * Optional "Our Story" section shared by all templates.
 *
 * A swipeable card stack: drag the front card left/right (or tap a side card,
 * use the arrows, or the arrow keys) to move through the couple's story. The
 * date shows above the photo and the description below, and both cross-fade
 * as the card changes. Fully responsive — card and typography scale from
 * phones through tablets to laptops. Styling follows the template via `variant`.
 */

import { useCallback, useState } from "react";
import { motion, AnimatePresence, type PanInfo } from "framer-motion";
import type { WeddingData, StoryCard } from "@/lib/types";
import { cldImagePreset } from "@/lib/cloudinary";
import { Wording } from "@/components/Wording";

type Variant = "classic" | "royal" | "lotus" | "rose" | "zardozi" | "haveli" | "peacock" | "rajwada" | "baraat" | "eternity";

const THEME: Record<Variant, {
  section: string; eyebrow: string; heading: string; date: string; title: string;
  desc: string; frame: string; placeholder: string; dotOn: string; dotOff: string;
  arrow: string; hint: string;
}> = {
  classic: {
    section: "relative bg-cream-light paper-texture py-16 md:py-24 overflow-hidden",
    eyebrow: "font-body text-gold uppercase tracking-[0.3em] text-xs font-bold",
    heading: "font-display text-3xl sm:text-4xl md:text-5xl text-sage-dark",
    date: "font-display text-gold text-lg sm:text-xl md:text-2xl tracking-wide",
    title: "font-display text-sage-dark text-xl sm:text-2xl md:text-3xl",
    desc: "font-body text-black/70 text-sm sm:text-base md:text-lg leading-relaxed",
    frame: "bg-white p-2 sm:p-2.5 shadow-[0_18px_40px_-12px_rgba(60,60,40,0.45)] border border-gold/30",
    placeholder: "bg-gradient-to-br from-sage/30 via-cream to-gold/30 text-gold",
    dotOn: "bg-gold w-6",
    dotOff: "bg-sage/30 w-2",
    arrow: "border-gold/50 text-sage-dark hover:bg-gold/10",
    hint: "font-body text-black/40 text-xs tracking-widest uppercase",
  },
  royal: {
    section: "relative py-16 md:py-24 overflow-hidden bg-gradient-to-b from-[#2c1a0e] via-[#241530] to-[#1e132a]",
    eyebrow: "text-[#c79b4a] uppercase tracking-[0.3em] text-xs font-bold",
    heading: "font-serif italic text-3xl sm:text-4xl md:text-5xl text-[#fdfbf7]",
    date: "font-serif italic text-[#c79b4a] text-lg sm:text-xl md:text-2xl tracking-wide",
    title: "font-serif text-[#fdfbf7] text-xl sm:text-2xl md:text-3xl",
    desc: "font-serif italic text-[#e8d9bd]/80 text-sm sm:text-base md:text-lg leading-relaxed",
    frame: "bg-[#fdfbf7] p-2 sm:p-2.5 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] border border-[#c79b4a]/60",
    placeholder: "bg-gradient-to-br from-[#863745]/60 via-[#3a2150] to-[#c79b4a]/50 text-[#c79b4a]",
    dotOn: "bg-[#c79b4a] w-6",
    dotOff: "bg-[#c79b4a]/30 w-2",
    arrow: "border-[#c79b4a]/60 text-[#c79b4a] hover:bg-[#c79b4a]/10",
    hint: "font-serif italic text-[#e8d9bd]/40 text-xs tracking-widest",
  },
  lotus: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#fbe4dc]",
    eyebrow: "font-body italic text-[#8c2f55] text-xl",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#3b1f33]",
    date: "font-[family-name:var(--tpl-display)] italic text-[#8c2f55] text-xl md:text-2xl",
    title: "font-[family-name:var(--tpl-display)] text-[#3b1f33] text-2xl md:text-3xl",
    desc: "font-body text-[#3b1f33] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fff8ee] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(140,47,85,0.45)] border border-[#b98a3a]/50",
    placeholder: "bg-gradient-to-br from-[#f3a9b9] via-[#fdeee0] to-[#b9d3c2] text-[#a32f5d]",
    dotOn: "bg-[#a32f5d] w-6",
    dotOff: "bg-[#a32f5d]/30 w-2",
    arrow: "border-[#a32f5d]/60 text-[#8c2f55] text-2xl hover:bg-[#a32f5d]/10",
    hint: "font-body italic text-[#6b4a5c] text-lg",
  },
  rose: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#f3e9da]",
    eyebrow: "font-body italic text-[#8a3a45] text-xl",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#3d4b33]",
    date: "font-[family-name:var(--tpl-display)] text-[#8a3a45] text-xl md:text-2xl",
    title: "font-[family-name:var(--tpl-display)] text-[#3d4b33] text-2xl md:text-3xl",
    desc: "font-body text-[#3d4b33] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fbf7ec] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(61,75,51,0.45)] border border-[#b08d4a]/50",
    placeholder: "bg-gradient-to-br from-[#c3cdb0] via-[#fbf7ec] to-[#f1bfb6] text-[#8a3a45]",
    dotOn: "bg-[#8a3a45] w-6",
    dotOff: "bg-[#8a3a45]/30 w-2",
    arrow: "border-[#4e5d43]/60 text-[#3d4b33] text-2xl hover:bg-[#4e5d43]/10",
    hint: "font-body italic text-[#5d6852] text-lg",
  },  zardozi: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#f9d9d2]",
    eyebrow: "font-body italic text-[#9e2b3a] text-xl",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#3a1a22]",
    date: "font-[family-name:var(--tpl-display)] text-[#9e2b3a] text-xl md:text-2xl",
    title: "font-[family-name:var(--tpl-display)] text-[#3a1a22] text-2xl md:text-3xl",
    desc: "font-body text-[#3a1a22] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fdf0dc] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(84,24,43,0.5)] border-2 border-dashed border-[#c8993a]",
    placeholder: "bg-gradient-to-br from-[#eebcb2] via-[#fdf0dc] to-[#b9ccb4] text-[#9e2b3a]",
    dotOn: "bg-[#9e2b3a] w-6",
    dotOff: "bg-[#9e2b3a]/30 w-2",
    arrow: "border-[#9e2b3a]/60 text-[#9e2b3a] text-2xl hover:bg-[#9e2b3a]/10",
    hint: "font-body italic text-[#6d4650] text-lg",
  },
  haveli: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#ecd5a8]",
    eyebrow: "font-body italic text-[#8f2a26] text-xl",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#1d3a58]",
    date: "font-[family-name:var(--tpl-display)] text-[#8f2a26] text-xl md:text-2xl",
    title: "font-[family-name:var(--tpl-display)] text-[#1d3a58] text-2xl md:text-3xl",
    desc: "font-body text-[#3a1d16] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fff7e4] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(58,29,22,0.5)] border-2 border-[#d99a34]",
    placeholder: "bg-gradient-to-br from-[#e9a58a] via-[#f5e6c8] to-[#9db6cc] text-[#8f2a26]",
    dotOn: "bg-[#8f2a26] w-6",
    dotOff: "bg-[#8f2a26]/30 w-2",
    arrow: "border-[#1d3a58]/60 text-[#1d3a58] text-2xl hover:bg-[#1d3a58]/10",
    hint: "font-body italic text-[#6b4a3a] text-lg",
  },
  peacock: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#d5e6dc]",
    eyebrow: "font-body italic text-[#1d3f9c] text-xl",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#0f5563]",
    date: "font-[family-name:var(--tpl-display)] text-[#1d3f9c] text-xl md:text-2xl",
    title: "font-[family-name:var(--tpl-display)] text-[#0f5563] text-2xl md:text-3xl",
    desc: "font-body text-[#123440] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fbfdf2] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(58,29,22,0.5)] border-2 border-[#c9a14a]",
    placeholder: "bg-gradient-to-br from-[#7cc7bf] via-[#eef3e2] to-[#8ea6dd] text-[#1d3f9c]",
    dotOn: "bg-[#1d3f9c] w-6",
    dotOff: "bg-[#1d3f9c]/30 w-2",
    arrow: "border-[#0f5563]/60 text-[#0f5563] text-2xl hover:bg-[#0f5563]/10",
    hint: "font-body italic text-[#3f6468] text-lg",
  },
  rajwada: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#f3d9cb]",
    eyebrow: "font-body italic text-[#a2503f] text-xl",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#8a4542]",
    date: "font-[family-name:var(--tpl-display)] text-[#a2503f] text-xl md:text-2xl",
    title: "font-[family-name:var(--tpl-display)] text-[#8a4542] text-2xl md:text-3xl",
    desc: "font-body text-[#4f332b] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fffaf0] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(58,29,22,0.5)] border-2 border-[#d99a34]",
    placeholder: "bg-gradient-to-br from-[#e9a58a] via-[#faf4e6] to-[#f0cfc4] text-[#a2503f]",
    dotOn: "bg-[#a2503f] w-6",
    dotOff: "bg-[#a2503f]/30 w-2",
    arrow: "border-[#8a4542]/60 text-[#8a4542] text-2xl hover:bg-[#8a4542]/10",
    hint: "font-body italic text-[#7a5a4c] text-lg",
  },
  baraat: {
    section: "relative py-16 md:py-24 overflow-hidden bg-[#cfe6df]",
    eyebrow: "font-body text-[#8c1230] text-lg",
    heading: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#0f5f66]",
    date: "font-[family-name:var(--tpl-display)] text-[#8c1230] text-2xl md:text-3xl",
    title: "font-[family-name:var(--tpl-display)] text-[#0f5f66] text-3xl md:text-4xl",
    desc: "font-body text-[#43211c] text-lg md:text-xl leading-relaxed",
    frame: "bg-[#fffaf0] p-2 sm:p-2.5 shadow-[0_18px_40px_-14px_rgba(67,33,28,0.5)] border-2 border-[#d9a441]",
    placeholder: "bg-gradient-to-br from-[#e58a94] via-[#fdf1da] to-[#7fc0bb] text-[#8c1230]",
    dotOn: "bg-[#8c1230] w-6",
    dotOff: "bg-[#8c1230]/30 w-2",
    arrow: "border-[#0f5f66]/60 text-[#0f5f66] text-2xl hover:bg-[#0f5f66]/10",
    hint: "font-body text-[#4b5f5b] text-lg",
  },
  eternity: {
    section: "relative py-24 md:py-36 overflow-hidden bg-[#e4e1e1]",
    eyebrow: "font-body text-[#6d6265] text-lg",
    heading: "font-[family-name:var(--tpl-display)] text-5xl md:text-7xl text-[#5d0f1e]",
    date: "font-body text-[#6d6265] text-lg",
    title: "font-[family-name:var(--tpl-display)] text-[#5d0f1e] text-3xl md:text-4xl",
    desc: "font-body text-[#211a1c] text-lg leading-relaxed",
    frame: "bg-white p-0 shadow-[0_30px_60px_-30px_rgba(43,6,13,0.55)]",
    placeholder: "bg-[radial-gradient(120%_110%_at_75%_10%,#7a1a2c,#2b060d_70%)] text-[#e8cfa2]",
    dotOn: "bg-[#5d0f1e] w-6",
    dotOff: "bg-[#5d0f1e]/25 w-2",
    arrow: "border-[#5d0f1e]/50 text-[#5d0f1e] text-2xl hover:bg-[#5d0f1e]/5",
    hint: "font-body text-[#6d6265] text-base",
  },

};

const SWIPE_DISTANCE = 70;
const SWIPE_VELOCITY = 450;

export default function StorySection({ wedding, variant = "classic" }: {
  wedding: WeddingData; variant?: Variant;
}) {
  const t = THEME[variant];
  const cards: StoryCard[] = wedding.story_cards ?? [];
  const [index, setIndex] = useState(0);

  const go = useCallback((next: number) => {
    setIndex((i) => Math.min(cards.length - 1, Math.max(0, next === i ? i : next)));
  }, [cards.length]);

  if (!wedding.story_enabled || cards.length === 0) return null;

  const safeIndex = Math.min(index, cards.length - 1);
  const active = cards[safeIndex];

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_DISTANCE || info.velocity.x < -SWIPE_VELOCITY) go(safeIndex + 1);
    else if (info.offset.x > SWIPE_DISTANCE || info.velocity.x > SWIPE_VELOCITY) go(safeIndex - 1);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") go(safeIndex + 1);
    if (e.key === "ArrowLeft") go(safeIndex - 1);
  };

  return (
    <section id="story" className={t.section} aria-roledescription="carousel" aria-label="Our story">
      <div data-item={active.id} className="container max-w-5xl mx-auto px-4 sm:px-6 relative z-10">
        <motion.div
          className="text-center mb-8 md:mb-12"
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.7 }}
        >
          <p data-adj="story-eyebrow" className={`${t.eyebrow} mb-2`}><Wording k="story-eyebrow">How It All Began</Wording></p>
          <h2 data-adj="story-heading" className={t.heading}>{wedding.story_heading || "Our Story"}</h2>
        </motion.div>

        {/* Date above the photo */}
        <div data-adj="story-date" className="h-9 md:h-11 mb-4 md:mb-6 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.p
              key={active.id + "-date"} className={t.date}
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.25 }}
            >
              {active.date}
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Card stack */}
        <div
          data-adj="story-photos" className="relative mx-auto flex items-center justify-center outline-none
                     w-full h-[min(430px,95vw)] sm:h-[480px] md:h-[560px] lg:h-[600px]"
          tabIndex={0} onKeyDown={onKey}
        >
          {/* Desktop/tablet arrows */}
          <button
            aria-label="Previous"
            onClick={() => go(safeIndex - 1)} disabled={safeIndex === 0}
            className={`hidden md:flex absolute left-0 lg:left-8 z-30 h-12 w-12 items-center justify-center rounded-full border backdrop-blur-sm transition disabled:opacity-20 ${t.arrow}`}
          >‹</button>
          <button
            aria-label="Next"
            onClick={() => go(safeIndex + 1)} disabled={safeIndex === cards.length - 1}
            className={`hidden md:flex absolute right-0 lg:right-8 z-30 h-12 w-12 items-center justify-center rounded-full border backdrop-blur-sm transition disabled:opacity-20 ${t.arrow}`}
          >›</button>

          {cards.map((c, i) => {
            const off = i - safeIndex;
            if (Math.abs(off) > 2) return null;
            const isFront = off === 0;
            return (
              <motion.div
                key={c.id}
                className={`absolute rounded-2xl ${t.frame} ${isFront ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}
                            w-[68vw] max-w-[300px] sm:max-w-[340px] md:max-w-[380px] lg:max-w-[420px]`}
                style={{ zIndex: 10 - Math.abs(off), touchAction: "pan-y" }}
                initial={false}
                animate={{
                  x: `${off * 38}%`,
                  scale: 1 - Math.abs(off) * 0.1,
                  rotate: off * 5,
                  opacity: Math.abs(off) === 2 ? 0.35 : Math.abs(off) === 1 ? 0.75 : 1,
                }}
                transition={{ type: "spring", stiffness: 260, damping: 28 }}
                drag={isFront ? "x" : false}
                dragSnapToOrigin
                dragElastic={0.6}
                onDragEnd={isFront ? onDragEnd : undefined}
                onClick={!isFront ? () => go(i) : undefined}
                aria-hidden={!isFront}
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl">
                  {c.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cldImagePreset(c.image_url, "card")} alt={c.title || c.date}
                      draggable={false} loading="lazy"
                      className="h-full w-full object-cover select-none pointer-events-none"
                    />
                  ) : (
                    <div className={`h-full w-full flex items-center justify-center text-6xl ${t.placeholder}`}>♥</div>
                  )}
                  {c.title && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-12 pb-4">
                      <p className="font-display text-white text-xl sm:text-2xl drop-shadow">{c.title}</p>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Description below the photo */}
        <div className="mx-auto max-w-xl text-center mt-6 md:mt-8 min-h-[7rem]">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id + "-desc"}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}
            >
              {active.title && <p data-adj="story-title" className={`${t.title} mb-2`}>{active.title}</p>}
              <p data-adj="story-text" className={t.desc}>{active.description}</p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Dots + hint */}
        <div className="mt-6 flex flex-col items-center gap-3">
          <div className="flex items-center gap-2">
            {cards.map((c, i) => (
              <button
                key={c.id} aria-label={`Go to story ${i + 1}`} onClick={() => go(i)}
                className={`h-2 rounded-full transition-all duration-300 ${i === safeIndex ? t.dotOn : t.dotOff}`}
              />
            ))}
          </div>
          {cards.length > 1 && <p data-adj="story-hint" className={t.hint}><Wording k="story-hint">Swipe to continue the story</Wording></p>}
        </div>
      </div>
    </section>
  );
}
