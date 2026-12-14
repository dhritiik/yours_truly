"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WeddingData, WordingKey } from "@/lib/types";

const WordingContext = createContext<WeddingData["wording"]>(undefined);
export const WordingProvider = WordingContext.Provider;

/** A line the template writes itself: shows the host's own wording when there is one, else `children`. */
export function Wording({ k, children }: { k: WordingKey; children: ReactNode }) {
  const own = useContext(WordingContext)?.[k];
  return own?.trim() ? own : children; // untrimmed: blank lines at the end are spacing
}
