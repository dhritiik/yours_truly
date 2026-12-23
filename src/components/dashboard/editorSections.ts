"use client";

import { useSearchParams } from "next/navigation";
import { FileSpreadsheet, Sparkles, Type, Settings2, Calendar, Heart, Image, Music, Play } from "lucide-react";

/** The editor's sections, listed under "My Invitation" in the sidebar: /dashboard?section={id}. */
export const EDITOR_SECTIONS = [
  { id: "import", label: "Fill from form", icon: FileSpreadsheet, adminOnly: true },
  { id: "template", label: "Design Template", icon: Settings2 },
  { id: "opening", label: "Opening Screen", icon: Play },
  { id: "couple", label: "Couple Details", icon: Sparkles },
  { id: "texts", label: "Text & Wording", icon: Type },
  { id: "events", label: "Events", icon: Calendar },
  { id: "story", label: "Our Story", icon: Heart },
  { id: "media", label: "Photos & Video", icon: Image },
  { id: "music", label: "Music", icon: Music },
] as const;

export type EditorSectionId = (typeof EDITOR_SECTIONS)[number]["id"];

export const sectionHref = (id: EditorSectionId) => `/dashboard?section=${id}`;
/** One event on its own, nested under Events in the sidebar. */
export const eventHref = (eventId: string) => `/dashboard?section=events&event=${encodeURIComponent(eventId)}`;

/** Event opened from the sidebar (?event=), or null for the all-events view. Needs a <Suspense> above it. */
export function useEditorEvent(): string | null {
  return useSearchParams()?.get("event") ?? null;
}

/** Active section from the URL; unknown or missing → Couple Details. Needs a <Suspense> above it. */
export function useEditorSection(): EditorSectionId {
  const id = useSearchParams()?.get("section");
  return EDITOR_SECTIONS.find((s) => s.id === id)?.id ?? "couple";
}
