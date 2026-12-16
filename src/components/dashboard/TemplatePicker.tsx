"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { WeddingData } from "@/lib/types";
import { withBasePath } from "@/lib/basePath";

const TEMPLATES: {
  id: WeddingData["template_id"];
  name: string;
  description: string;
  accent: string;
  preview: string;
}[] = [
  {
    id: "SaloniJay_v1",
    name: "Saloni & Jay",
    description: "Elegant Indian Wedding — marigolds, rich reds & gold",
    accent: "#c9a96e",
    preview: withBasePath("/hero-background.webp"),
  },
  {
    id: "WeddingElegant_v2",
    name: "Elegant",
    description: "Modern minimalist — clean lines, soft florals",
    accent: "#d4a0a7",
    preview: withBasePath("/hero-wedding2.webp"),
  },
  {
    id: "Anniversary_v3",
    name: "Anniversary",
    description: "Milestone celebrations — deep blues and champagne",
    accent: "#a0b4d4",
    preview: withBasePath("/hero-anni.webp"),
  },
  {
    id: "RoyalInvites_v1",
    name: "Royal Invites",
    description: "Regal courtyard arch — rope-pull reveal & unrolling scrolls",
    accent: "#c79b4a",
    preview: withBasePath("/wedding-new-inv-fr-card-m-v01.webp"),
  },
  {
    id: "LotusLake_v1",
    name: "Lotus Lake",
    description: "Painted palace at dawn — a lotus blooms open, events flower on the water, guests float a lamp",
    accent: "#a32f5d",
    preview: withBasePath("/lotus-lake-hero-m.webp"),
  },
  {
    id: "RoseCourt_v1",
    name: "Rose Court",
    description: "Sage & ivory garden — a flower curtain parts, petals hide the date, events climb a vine",
    accent: "#6f8560",
    preview: withBasePath("/rose-court-hero-m.webp"),
  },
  {
    id: "Zardozi_v1",
    name: "Zardozi",
    description: "Everything embroidered — a gold cord unlaces velvet, events are sewn into hoops, the date is stitched on a calendar, guests send up lanterns at the end",
    accent: "#9e2b3a",
    preview: withBasePath("/zardozi-hero-m.webp"),
  },
  {
    id: "HaveliGate_v1",
    name: "Haveli Gate",
    description: "Painted haveli doors swing open onto a palace at dusk — each event is a window whose shutters open",
    accent: "#1d3a58",
    preview: withBasePath("/haveli-gate-hero-m.webp"),
  },
  {
    id: "MorPankh_v1",
    name: "Mor Pankh",
    description: "Krishna's peacock feather — plumes sweep open on the moonlit Yamuna, events in tail fans, guests play the flute",
    accent: "#0f6f8c",
    preview: withBasePath("/mor-pankh-hero-m.webp"),
  },
  {
    id: "Rajwada_v1",
    name: "Rajwada",
    description: "Walk through palace arches to a pink Rajasthani palace — events are royal banners with pearls and tassels",
    accent: "#b97771",
    preview: withBasePath("/rajwada-hero-m.webp"),
  },
  {
    id: "RoyalBaraat_v1",
    name: "Royal Baraat",
    description: "The couple drive through the palace gate — events are velvet scrolls that unroll as you scroll, with the car driving beside them",
    accent: "#8c1230",
    preview: withBasePath("/royal-baraat-hero-m.webp"),
  },
  {
    id: "Eternity_v1",
    name: "Eternity",
    description: "Modern luxury — linked gold and diamond bands on bordeaux lacquer, hairline numerals, rings guests can turn",
    accent: "#5d0f1e",
    preview: withBasePath("/eternity-hero-m.webp"),
  },
];

interface TemplatePickerProps {
  selected: WeddingData["template_id"];
  onSelect: (id: WeddingData["template_id"]) => void;
}

export default function TemplatePicker({ selected, onSelect }: TemplatePickerProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {TEMPLATES.map((t) => {
        const isActive = selected === t.id;
        return (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => onSelect(t.id)}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
            className="relative group rounded-2xl overflow-hidden border-2 text-left transition-all duration-200"
            style={{
              borderColor: isActive ? t.accent : "#E8E0D8",
              boxShadow: isActive ? `0 0 0 3px ${t.accent}30` : "none",
            }}
          >
            {/* Thumbnail */}
            <div className="aspect-[3/4] relative overflow-hidden">
              <img
                src={t.preview}
                alt={t.name}
                className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              {isActive && (
                <div
                  className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center"
                  style={{ background: t.accent }}
                >
                  <Check className="h-3.5 w-3.5 text-white" />
                </div>
              )}
              <div className="absolute bottom-2 left-2 right-2">
                <p className="font-display text-xs text-white leading-tight drop-shadow">{t.name}</p>
              </div>
            </div>
            {/* Label */}
            <div className="px-2.5 py-2">
              <p className="font-sans text-[10px] text-muted-foreground leading-tight">{t.description}</p>
              {isActive && (
                <p className="font-sans text-[10px] font-bold mt-0.5" style={{ color: t.accent }}>
                  ✓ Selected
                </p>
              )}
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
