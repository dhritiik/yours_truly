import { Wording } from "@/components/Wording";
import type { WeddingData } from "@/lib/types";

/** "With best compliments" and the optional "With love", each with its names. */
export default function Signoff({ couple, className }: { couple: WeddingData["couple"]; className: string }) {
  const groups = [["signoff", "With best compliments", couple.signoff_names], ["love", "With love", couple.love_names]] as const;
  return groups.map(([key, heading, names]) => !!names?.length && (
    <p key={key} data-adj={key} className={className} style={key === "love" ? { marginTop: 16 } : undefined}>
      <span data-adj={`${key}-heading`} className="block"><Wording k={`${key}-heading`}>{heading}</Wording></span> {names.map((n, i) => <strong key={i}>{n}</strong>)}
    </p>
  ));
}
