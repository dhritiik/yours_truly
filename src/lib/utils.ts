import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A name typed over several lines for the invitation, on one line for titles and lists. */
export const oneLine = (text = "") => text.replace(/\s+/g, " ").trim();
