"use client";

import { NAME_FONTS } from "@/lib/textStyle";
import type { WeddingData } from "@/lib/types";

/** Font of the couple's names, wherever they stand on their own in the invitation. */
export default function NamesFont({ wedding, onChange }: { wedding: WeddingData; onChange: (wedding: WeddingData) => void }) {
  return (
    <select
      aria-label="Font of the names" title="Font of both names, everywhere on the invitation" value={wedding.names_font ?? ""}
      onChange={(e) => onChange({ ...wedding, names_font: e.target.value })}
      className="h-8 rounded border border-[#E8E0D8] bg-white px-2 font-sans text-xs"
    >
      <option value="">Design font</option>
      {NAME_FONTS.map((f) => <option key={f}>{f}</option>)}
    </select>
  );
}
