"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WeddingData, WordingKey } from "@/lib/types";

const WordingContext = createContext<WeddingData["wording"]>(undefined);
export const WordingProvider = WordingContext.Provider;

/** Guests cannot answer without these, so they never go blank. */
const ALWAYS: WordingKey[] = ["rsvp-accept", "rsvp-decline"];

/** A line the template writes itself: shows the host's own wording when there is one, else `children`. Emptied = InvitationStyle hides the line, or the button, it stands in. */
export function Wording({ k, children }: { k: WordingKey; children: ReactNode }) {
  const own = useContext(WordingContext)?.[k];
  if (own === undefined) return children;
  if (own.trim()) return own; // untrimmed: blank lines at the end are spacing
  return ALWAYS.includes(k) ? children : <span data-blank />;
}
