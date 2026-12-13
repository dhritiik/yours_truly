"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Monitor, Move, RotateCcw, Smartphone, Tablet } from "lucide-react";
import { InvitationLayout, LayoutAdjustment, LayoutDevice, WeddingData } from "@/lib/types";
import { DEVICES, MAX_MOVE, MAX_SIZE, MIN_SIZE, getAdjustment, setAdjustment } from "@/lib/layoutAdjust";
import { withBasePath } from "@/lib/basePath";
import type { PreviewMessage, PreviewReply } from "@/app/preview-frame/page";

interface PhonePreviewProps {
  wedding: WeddingData;
  onLayoutChange: (layout: InvitationLayout) => void;
}

const DEVICE_ICONS = { phone: Smartphone, tablet: Tablet, desktop: Monitor };

// Map template to a representative background colour for the frame chrome
const FRAME_BG: Record<WeddingData["template_id"], string> = {
  SaloniJay_v1: "#2a1a0a",
  WeddingElegant_v2: "#3a2a2a",
  Anniversary_v3: "#1a1f3a",
  RoyalInvites_v1: "#2c1a0e",
  LotusLake_v1: "#174a4a",
  RoseCourt_v1: "#4e5d43",
  Zardozi_v1: "#54182b",
  HaveliGate_v1: "#1d3a58",
  MorPankh_v1: "#0c3548",
  Rajwada_v1: "#8d4a45",
  RoyalBaraat_v1: "#0f5f66",
  Eternity_v1: "#2b060d",
};

const BUTTON = "flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#E8E0D8] font-sans text-xs font-medium transition-colors";
const RESET = "flex shrink-0 items-center gap-1 text-blue-700 disabled:opacity-40";

export default function PhonePreview({ wedding, onLayoutChange }: PhonePreviewProps) {
  const [device, setDevice] = useState<LayoutDevice>("phone");
  const [adjust, setAdjust] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const frameRef = useRef<HTMLIFrameElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);

  const template = wedding.template_id;
  const screen = DEVICES.find((d) => d.id === device)!;
  const scale = Math.min(1, room.width / screen.width, room.height / screen.height);
  const own = wedding.layout?.[template]?.[device] ?? {};
  const value = selected ? getAdjustment(wedding.layout, template, device, selected) : null;

  const change = (key: string, next: LayoutAdjustment | null) =>
    onLayoutChange(setAdjustment(wedding.layout, template, device, key, next));

  const post = useCallback(() => {
    const message: PreviewMessage = { type: "yt-preview", wedding, device, adjust, selected };
    frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [wedding, device, adjust, selected]);

  useEffect(post, [post]);

  useEffect(() => {
    const onMessage = (e: MessageEvent<PreviewReply>) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      if (e.data?.type === "yt-ready") post();
      if (e.data?.type === "yt-select") setSelected(e.data.key);
      if (e.data?.type === "yt-adjust") onLayoutChange(setAdjustment(wedding.layout, template, device, e.data.key, e.data.value));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post, wedding.layout, template, device, onLayoutChange]);

  // Fit the screen into the space the panel has.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect));
    observer.observe(roomRef.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="flex h-full w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {DEVICES.map(({ id, label }) => {
          const Icon = DEVICE_ICONS[id];
          return (
            <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)}
              className={`${BUTTON} ${device === id ? "bg-[hsl(25,30%,20%)] text-white" : "bg-white text-[hsl(25,30%,20%)] hover:bg-[#FDFBF7]"}`}>
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          );
        })}
        <button type="button" aria-pressed={adjust} onClick={() => { setAdjust(!adjust); setSelected(null); }}
          className={`${BUTTON} ${adjust ? "bg-blue-600 text-white" : "bg-white text-[hsl(25,30%,20%)] hover:bg-[#FDFBF7]"}`}>
          <Move className="h-3.5 w-3.5" /> {adjust ? "Done adjusting" : "Move & resize"}
        </button>
      </div>

      {adjust && (
        // Fixed height: if it grew on selecting, the preview would shift under the pointer mid-drag.
        <div className="h-28 w-full max-w-xl shrink-0 space-y-2 overflow-y-auto rounded-xl border border-[#E8E0D8] bg-white px-4 py-2.5 font-sans text-xs text-[hsl(25,30%,20%)]">
          {selected && value ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <strong className="capitalize">{selected.replaceAll("-", " ")}</strong>
                <button type="button" disabled={!own[selected]} onClick={() => change(selected, null)} className={RESET}>
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex flex-1 items-center gap-2 whitespace-nowrap tabular-nums">
                  Size {Math.round(value.s * 100)}%
                  <input type="range" min={MIN_SIZE} max={MAX_SIZE} step={0.05} value={value.s} className="min-w-20 flex-1 accent-blue-600"
                    onChange={(e) => change(selected, { ...value, s: Number(e.target.value) })} />
                </label>
                {([["x", "Right"], ["y", "Down"]] as const).map(([axis, label]) => (
                  <label key={axis} className="flex items-center gap-1.5">
                    {label}
                    <input type="number" step={1} min={-MAX_MOVE} max={MAX_MOVE} value={value[axis]} className="h-7 w-16 rounded border border-[#E8E0D8] px-1.5"
                      onChange={(e) => change(selected, { ...value, [axis]: Number(e.target.value) })} />
                  </label>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p>Drag anything to move it. Drag its corner, or pinch, to resize.</p>
              <button type="button" disabled={!Object.keys(own).length} className={RESET}
                onClick={() => {
                  if (window.confirm(`Reset every move and resize made for ${screen.label.toLowerCase()} on this design?`))
                    onLayoutChange({ ...wedding.layout, [template]: { ...wedding.layout?.[template], [device]: {} } });
                }}>
                <RotateCcw className="h-3 w-3" /> Reset all
              </button>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">
            {device === "phone"
              ? "Phone changes also apply to tablet and desktop, until you adjust those separately."
              : `These changes apply to ${device === "tablet" ? "tablet and desktop" : "desktop only"}. Phones keep their own layout.`}
            {" "}Event and story changes apply to every card.
          </p>
        </div>
      )}

      {/* The device: a real screen of its own size, scaled down to fit */}
      <div ref={roomRef} className="flex min-h-0 w-full flex-1 items-center justify-center p-2">
        <div
          className="relative shrink-0 overflow-hidden rounded-[1.75rem]"
          style={{
            width: screen.width * scale,
            height: screen.height * scale,
            background: "#FDFBF7",
            boxShadow: `0 0 0 6px ${FRAME_BG[template] ?? "#2a1a0a"}, 0 32px 80px -16px rgba(0,0,0,0.35)`,
          }}
        >
          <iframe
            ref={frameRef}
            src={withBasePath("/preview-frame")}
            title={`Invitation preview, ${screen.label.toLowerCase()}`}
            className="absolute left-0 top-0 border-0"
            style={{ width: screen.width, height: screen.height, transform: `scale(${scale})`, transformOrigin: "top left" }}
          />
        </div>
      </div>

      {/* Labels below phone */}
      <div className="flex items-center gap-3 text-xs font-sans">
        <span className="flex items-center gap-1 text-amber-600 font-medium">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          Draft Preview
        </span>
        <span className="text-muted-foreground">·</span>
        <a
          href={`/${wedding.slug || "saloni-jay-demo"}?preview=true`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-muted-foreground hover:text-[hsl(43,75%,50%)] transition-colors"
        >
          Open in new tab <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
