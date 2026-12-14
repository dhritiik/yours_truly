"use client";

import { useId } from "react";
import { getColor, setColor } from "@/lib/textStyle";
import type { WeddingData } from "@/lib/types";

/** The invitation's own gold, sage, rose and black, then common wedding colours. */
const PRESETS = ["#dfa920", "#618547", "#eb476b", "#000000", "#ffffff", "#863745", "#c0392b", "#f74862", "#e67e22", "#facc15", "#1f6f5c", "#0f5f66", "#6a9dfc", "#0c0f4a", "#9d56f5", "#5b3a30"];

/** Colour of one line of the invitation, with the way back to the design's own colour. */
export default function TextColor({ name, item, label = "Text colour", wedding, onChange }: {
  /** data-adj key, or "{key}-bg" for what is behind it. */
  name: string;
  /** Event id(s), for a line on an event card. */
  item?: string;
  label?: string; wedding: WeddingData; onChange: (wedding: WeddingData) => void;
}) {
  const presets = useId();
  const hex = getColor(wedding, name, item);
  return (
    <span className="flex shrink-0 items-center gap-1.5 font-sans text-[11px] text-muted-foreground">
      <input
        type="color" list={presets} value={hex ?? "#000000"} aria-label={label} title={label}
        className="h-8 w-14 cursor-pointer rounded border border-[#E8E0D8] bg-white p-0.5"
        onChange={(e) => onChange(setColor(wedding, name, item, e.target.value))}
      />
      <datalist id={presets}>{PRESETS.map((c) => <option key={c} value={c} />)}</datalist>
      {hex
        ? <button type="button" className="text-blue-700" onClick={() => onChange(setColor(wedding, name, item, null))}>Reset colour</button>
        : "Design colour"}
    </span>
  );
}
