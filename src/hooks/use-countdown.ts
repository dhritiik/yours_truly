"use client";

import { useEffect, useState } from "react";

/** Time left until `target`, ticking every second. Null when there's no target or it has passed. */
export function useCountdown(target: Date | null) {
  const end = target?.getTime() ?? 0;
  const [left, setLeft] = useState(() => end - Date.now());
  useEffect(() => {
    const tick = () => setLeft(end - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [end]);
  if (left <= 0) return null;
  const s = Math.floor(left / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60 };
}
