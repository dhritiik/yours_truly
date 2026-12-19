"use client";

import { NAME_FONTS } from "@/lib/textStyle";
import type { WeddingData } from "@/lib/types";

/** Font of the couple's names (or, with field="guest_font", of the guest's name), wherever they stand on their own in the invitation. */
export default function NamesFont({ wedding, onChange, field = "names_font" }: { wedding: WeddingData; onChange: (wedding: WeddingData) => void; field?: "names_font" | "guest_font" }) {
  return (
    <select
      aria-label={field === "guest_font" ? "Font of the guest name" : "Font of the names"} title={field === "guest_font" ? "Font of the guest's name, everywhere on the invitation" : "Font of both names, everywhere on the invitation"} value={wedding[field] ?? ""}
      onChange={(e) => onChange({ ...wedding, [field]: e.target.value })}
      className="h-8 rounded border border-[#E8E0D8] bg-white px-2 font-sans text-xs"
    >
      <option value="">Design font</option>
      {NAME_FONTS.map((f) => <option key={f}>{f}</option>)}
    </select>
  );
}
