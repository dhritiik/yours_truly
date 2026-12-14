"use client";

/**
 * Optional RSVP block shared by all templates. Rendered only when
 * `wedding.rsvp_enabled` is true and the visitor arrived via a personal link
 * (we need a guest identity). Styling follows the template via `variant`.
 * Responses are written directly to Firestore and show up in the dashboard guest list.
 */

import { useState } from "react";
import { updateDoc, increment } from "firebase/firestore";
import type { WeddingData, Guest } from "@/lib/types";
import { patchCachedGuest } from "@/lib/guestCache";
import { publicGuestId, publicGuestPath, RSVP_MAX_ANSWERS } from "@/lib/guestService";
import { Wording } from "@/components/Wording";

type Variant = "classic" | "royal" | "lotus" | "rose" | "zardozi" | "haveli" | "peacock" | "rajwada" | "baraat" | "eternity";

const STYLES: Record<Variant, {
  section: string; card: string; eyebrow: string; title: string; body: string;
  yes: string; no: string; note: string; changeBtn: string;
}> = {
  classic: {
    section: "relative bg-cream-light paper-texture py-12 md:py-16 overflow-hidden",
    card: "container max-w-md mx-auto px-4 text-center relative z-10",
    eyebrow: "font-body text-gold uppercase tracking-widest text-xs font-bold mb-2",
    title: "font-display text-3xl text-sage-dark mb-2",
    body: "font-body text-black/70 text-base mb-6",
    yes: "flex-1 rounded-full bg-sage text-cream-light font-body font-bold py-3 px-6 hover:opacity-90 disabled:opacity-50 transition",
    no: "flex-1 rounded-full border-2 border-sage text-sage-dark font-body font-bold py-3 px-6 hover:bg-sage/10 disabled:opacity-50 transition",
    note: "font-body text-sm text-black/60 mt-4",
    changeBtn: "underline font-body text-sm text-sage-dark mt-3",
  },
  royal: {
    section: "relative py-14 bg-[#1e132a]",
    card: "container max-w-md mx-auto px-4 text-center relative z-10",
    eyebrow: "text-[#c79b4a] uppercase tracking-widest text-xs mb-2 font-bold",
    title: "font-serif text-3xl italic text-[#fdfbf7] mb-2",
    body: "font-serif text-[#e8d9bd]/80 text-sm italic mb-6",
    yes: "flex-1 rounded-full bg-[#c79b4a] text-[#2c1a0e] font-serif font-bold py-3 px-6 hover:opacity-90 disabled:opacity-50 transition",
    no: "flex-1 rounded-full border border-[#c79b4a] text-[#c79b4a] font-serif py-3 px-6 hover:bg-[#c79b4a]/10 disabled:opacity-50 transition",
    note: "font-serif text-sm text-[#e8d9bd]/70 mt-4 italic",
    changeBtn: "underline font-serif text-sm text-[#c79b4a] mt-3",
  },
  lotus: {
    section: "relative bg-[#fff8ee] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body italic text-[#8c2f55] text-xl mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#3b1f33] mb-3",
    body: "font-body text-[#3b1f33] text-xl mb-6",
    yes: "flex-1 rounded-full bg-[#a32f5d] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#8c2f55] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-full border border-[#a32f5d] text-[#8c2f55] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#a32f5d]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#6b4a5c] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#8c2f55]",
  },
  rose: {
    section: "relative bg-[#fbf7ec] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body italic text-[#8a3a45] text-xl mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#3d4b33] mb-3",
    body: "font-body text-[#3d4b33] text-xl mb-6",
    yes: "flex-1 rounded-full bg-[#4e5d43] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#3d4b33] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-full border border-[#4e5d43] text-[#3d4b33] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#4e5d43]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#5d6852] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#8a3a45]",
  },  zardozi: {
    section: "relative bg-[#fdf0dc] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body italic text-[#9e2b3a] text-xl mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#3a1a22] mb-3",
    body: "font-body text-[#3a1a22] text-xl mb-6",
    yes: "flex-1 rounded-full bg-[#9e2b3a] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#7d1f2d] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-full border-2 border-dashed border-[#9e2b3a] text-[#9e2b3a] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#9e2b3a]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#6d4650] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#9e2b3a]",
  },
  haveli: {
    section: "relative bg-[#f5e6c8] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body italic text-[#8f2a26] text-xl mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#1d3a58] mb-3",
    body: "font-body text-[#3a1d16] text-xl mb-6",
    yes: "flex-1 rounded-md bg-[#1d3a58] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#152a42] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-md border-2 border-[#1d3a58] text-[#1d3a58] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#1d3a58]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#6b4a3a] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#8f2a26]",
  },
  peacock: {
    section: "relative bg-[#eef3e2] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body italic text-[#1d3f9c] text-xl mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#0f5563] mb-3",
    body: "font-body text-[#123440] text-xl mb-6",
    yes: "flex-1 rounded-full bg-[#0f5563] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#0c3f4b] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-full border-2 border-[#0f5563] text-[#0f5563] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#0f5563]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#3f6468] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#1d3f9c]",
  },
  rajwada: {
    section: "relative bg-[#faf4e6] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body italic text-[#a2503f] text-xl mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#8a4542] mb-3",
    body: "font-body text-[#4f332b] text-xl mb-6",
    yes: "flex-1 rounded-full bg-[#8a4542] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#6f3432] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-full border-2 border-[#8a4542] text-[#8a4542] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#8a4542]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#7a5a4c] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#a2503f]",
  },
  baraat: {
    section: "relative bg-[#fdf1da] py-16 md:py-24 overflow-hidden",
    card: "max-w-md mx-auto px-5 text-center relative z-10",
    eyebrow: "font-body text-[#8c1230] text-lg mb-1",
    title: "font-[family-name:var(--tpl-display)] text-4xl md:text-5xl text-[#0f5f66] mb-3",
    body: "font-body text-[#43211c] text-lg mb-6",
    yes: "flex-1 rounded-full bg-[#8c1230] text-white font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#6d0c24] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-full border-2 border-[#8c1230] text-[#8c1230] font-body font-semibold text-lg leading-tight py-3 px-4 hover:bg-[#8c1230]/10 disabled:opacity-50 transition-colors",
    note: "font-body text-lg text-[#6f4a40] mt-4",
    changeBtn: "underline underline-offset-4 font-body text-lg text-[#8c1230]",
  },
  eternity: {
    section: "relative bg-[#f2f1f1] py-24 md:py-36 overflow-hidden",
    card: "max-w-lg mx-auto px-6 text-center relative z-10",
    eyebrow: "font-body text-[#6d6265] text-lg mb-2",
    title: "font-[family-name:var(--tpl-display)] text-6xl md:text-7xl text-[#5d0f1e] mb-5",
    body: "font-body text-[#211a1c] text-lg mb-8",
    yes: "flex-1 rounded-[3px] bg-[#5d0f1e] text-white font-body font-medium text-base leading-tight py-4 px-4 hover:bg-[#7a1a2c] disabled:opacity-50 transition-colors",
    no: "flex-1 rounded-[3px] border border-[#5d0f1e] text-[#5d0f1e] font-body font-medium text-base leading-tight py-4 px-4 hover:bg-[#5d0f1e]/5 disabled:opacity-50 transition-colors",
    note: "font-body text-base text-[#6d6265] mt-5",
    changeBtn: "underline underline-offset-4 font-body text-base text-[#5d0f1e]",
  },

};

export default function RsvpSection({ wedding, guest, variant = "classic" }: {
  wedding: WeddingData; guest?: Guest | null; variant?: Variant;
}) {
  const s = STYLES[variant];
  const [status, setStatus] = useState<Guest["rsvp_status"]>(guest?.rsvp_status ?? "Pending");
  const [count, setCount] = useState(guest?.rsvp_count ?? 0); // answers given so far
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!wedding.rsvp_enabled) return null;

  const submit = async (choice: "Accepted" | "Declined") => {
    if (!guest) return;
    // Re-picking the current answer isn't a change — don't use one up.
    if (choice === status) { setEditing(false); return; }
    setBusy(true); setError("");
    try {
      // Straight to Firestore (no API route). firestore.rules lets anyone change
      // only rsvp_status / rsvp_updated_at on an unexpired guest doc, and
      // rsvp_count must go up by 1 (capped there, so the limit can't be skipped).
      // The report counts follow from these docs (see reportService.ts).
      const now = new Date().toISOString();
      const id = publicGuestId(guest);
      await updateDoc(publicGuestPath(wedding.slug, id), {
        rsvp_status: choice, rsvp_updated_at: now, rsvp_count: increment(1),
      });
      // Else a reload would show the old answer / old change count.
      patchCachedGuest(wedding.slug, id, { rsvp_status: choice, rsvp_updated_at: now, rsvp_count: count + 1 });
      setStatus(choice); setCount(count + 1); setEditing(false);
    } catch {
      setError("Sorry, we couldn't save your response. Please try again.");
    } finally { setBusy(false); }
  };

  const answered = status !== "Pending" && !editing;
  // Answers before this limit existed have no count: treat them as the first answer.
  const changesLeft = Math.max(0, RSVP_MAX_ANSWERS - Math.max(count, 1));
  const first = guest?.name.split(" ")[0] ?? "";

  return (
    <section id="rsvp" className={s.section}>
      <div className={s.card}>
        <p data-adj="rsvp-eyebrow" className={s.eyebrow}><Wording k="rsvp-eyebrow">Kindly Reply</Wording></p>
        <h2 data-adj="rsvp-title" className={s.title}><Wording k="rsvp-title">RSVP</Wording></h2>
        {answered ? (
          <>
            <p data-adj="rsvp-text" className={s.body}>
              {status === "Accepted"
                ? `Thank you, ${first}! We can't wait to celebrate with you.`
                : `Thank you for letting us know, ${first}. You will be missed.`}
            </p>
            {changesLeft > 0 ? (
              <>
                <button className={s.changeBtn} onClick={() => setEditing(true)}>Change my response</button>
                <p className={s.note}>
                  You can change it {changesLeft} more {changesLeft === 1 ? "time" : "times"}.
                </p>
              </>
            ) : (
              <p className={s.note}>Your response is final.</p>
            )}
          </>
        ) : (
          <>
            <p data-adj="rsvp-text" className={s.body}>{first ? `${first}, will you be joining us?` : "Will you be joining us?"}</p>
            <div data-adj="rsvp-buttons" className="flex gap-3">
              <button data-adj="rsvp-accept" className={s.yes} disabled={busy || !guest} onClick={() => submit("Accepted")}><Wording k="rsvp-accept">Joyfully Accept</Wording></button>
              <button data-adj="rsvp-decline" className={s.no} disabled={busy || !guest} onClick={() => submit("Declined")}><Wording k="rsvp-decline">Regretfully Decline</Wording></button>
            </div>
          </>
        )}
        {!guest && <p className={s.note}>Open your personal invitation link to respond.</p>}
        {error && <p className={s.note} role="alert">{error}</p>}
      </div>
    </section>
  );
}
