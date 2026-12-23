"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { BringToFront, Crop, ExternalLink, Monitor, Move, Play, RotateCcw, Smartphone, Tablet } from "lucide-react";
import { InvitationLayout, LayoutAdjustment, LayoutDevice, WeddingData } from "@/lib/types";
import { DEVICES, MAX_MOVE, MAX_SIZE, MIN_SIZE, getAdjustment, setAdjustment, topLayer } from "@/lib/layoutAdjust";
import { withBasePath } from "@/lib/basePath";
import { photoField, textFields, type Selection } from "@/lib/invitationText";
import { isCloudinaryUpload, setCrop } from "@/lib/cloudinary";
import { getColor, GUEST_KEYS, hasColor, isPerEvent, NAME_KEYS, setColor } from "@/lib/textStyle";
import NamesFont from "./NamesFont";
import CropDialog from "./CropDialog";
import TextColor from "./TextColor";
import type { PreviewMessage, PreviewReply } from "@/app/preview-frame/page";

interface PhonePreviewProps {
  wedding: WeddingData;
  onLayoutChange: (layout: InvitationLayout) => void;
  /** Text and colour edits: the whole draft with the edit in it. */
  onChange: (wedding: WeddingData) => void;
  /** What is selected in the preview; the editor opens its fields on the left. */
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  /** Show the opening screen (envelope or film) instead of the invitation. */
  intro?: boolean;
}

const DEVICE_ICONS = { phone: Smartphone, tablet: Tablet, desktop: Monitor };

// Map template to a representative background colour for the frame chrome
const FRAME_BG: Record<WeddingData["template_id"], string> = {
  Epistle_v1: "#2a1a0a",
  WeddingElegant_v2: "#3a2a2a",
  Anniversary_v3: "#1a1f3a",
  Noor_v1: "#2c1a0e",
  Pushkar_v1: "#174a4a",
  Dilruba_v1: "#4e5d43",
  Zardozi_v1: "#54182b",
  Attalika_v1: "#1d3a58",
  Mor_v1: "#0c3548",
  Rajwada_v1: "#8d4a45",
  Rajbari_v1: "#0f5f66",
  Eternity_v1: "#2b060d",
};

const BUTTON = "flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#E8E0D8] font-sans text-xs font-medium transition-colors";
const RESET = "flex shrink-0 items-center gap-1 text-blue-700 disabled:opacity-40";

export default function PhonePreview({ wedding, onLayoutChange, onChange, selection, onSelect, intro = false }: PhonePreviewProps) {
  const [device, setDevice] = useState<LayoutDevice>("phone");
  const [adjust, setAdjust] = useState(false);
  // Counts each showing, so "Show it again" brings back an opening screen already tapped away.
  const [showing, setShowing] = useState(1);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const frameRef = useRef<HTMLIFrameElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const [cropping, setCropping] = useState(false);

  const template = wedding.template_id;
  const selected = selection?.key ?? null;
  const fields = selection ? textFields(wedding, selection) : [];
  // "-bg" = what is behind the text
  const colors = selected && hasColor(selected) && !fields.some((f) => f.color) ? [selected, ...(selection?.filled ? [`${selected}-bg`] : [])] : [];
  // With nothing selected, the cover photo: it is a background, so it cannot be clicked. Royal Invites has none.
  const photo = selection ? photoField(wedding, selection) : template === "Noor_v1" ? null : photoField(wedding, { key: "hero-photo" });
  const croppable = !!photo && isCloudinaryUpload(photo.url);
  const shown = croppable ? selection?.photos?.find((p) => setCrop(p.src, null) === setCrop(photo.url, null)) : undefined;
  const cropButton = photo?.url && (shown || !selection || !croppable) && (
    <button type="button" disabled={!croppable} className={RESET} onClick={() => setCropping(true)}
      title={croppable ? "Choose which part of the photo shows" : "Upload your own photo to crop it"}>
      <Crop className="h-3 w-3" /> {selection ? "Crop photo" : "Crop cover photo"}
    </button>
  );
  const screen = DEVICES.find((d) => d.id === device)!;
  const scale = Math.min(1, room.width / screen.width, room.height / screen.height);
  const own = wedding.layout?.[template]?.[device] ?? {};
  const value = selected ? getAdjustment(wedding.layout, template, device, selected) : null;

  const change = (key: string, next: LayoutAdjustment | null) =>
    onLayoutChange(setAdjustment(wedding.layout, template, device, key, next));

  const post = useCallback(() => {
    const message: PreviewMessage = { type: "yt-preview", wedding, device, adjust, selected, intro: intro ? showing : 0 };
    frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [wedding, device, adjust, selected, intro, showing]);

  useEffect(post, [post]);

  useEffect(() => {
    const onMessage = (e: MessageEvent<PreviewReply>) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      if (e.data?.type === "yt-ready") post();
      if (e.data?.type === "yt-select") onSelect(e.data.selection);
      if (e.data?.type === "yt-adjust") onLayoutChange(setAdjustment(wedding.layout, template, device, e.data.key, e.data.value));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post, wedding.layout, template, device, onLayoutChange, onSelect]);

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
        <button type="button" aria-pressed={adjust} onClick={() => { setAdjust(!adjust); onSelect(null); }}
          className={`${BUTTON} ${adjust ? "bg-blue-600 text-white" : "bg-white text-[hsl(25,30%,20%)] hover:bg-[#FDFBF7]"}`}>
          <Move className="h-3.5 w-3.5" /> {adjust ? "Done adjusting" : "Adjust & edit text"}
        </button>
        {intro && (
          <button type="button" onClick={() => setShowing(showing + 1)} className={`${BUTTON} bg-white text-[hsl(25,30%,20%)] hover:bg-[#FDFBF7]`}>
            <Play className="h-3.5 w-3.5" /> Show it again
          </button>
        )}
      </div>

      {adjust && (
        // Fixed height: if it grew on selecting, the preview would shift under the pointer mid-drag.
        <div className="h-52 w-full max-w-xl shrink-0 space-y-2 overflow-y-auto rounded-xl border border-[#E8E0D8] bg-white px-4 py-2.5 font-sans text-xs text-[hsl(25,30%,20%)]">
          {selected && value ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <strong className="capitalize">{selected.replaceAll("-", " ")}</strong>
                <span className="ml-auto" />
                {cropButton}
                <button type="button" className={RESET} title="Show it above anything it overlaps"
                  onClick={() => change(selected, { ...value, z: topLayer(wedding.layout, template) })}>
                  <BringToFront className="h-3 w-3" /> Bring to front
                </button>
                <button type="button" disabled={!own[selected]} onClick={() => change(selected, null)} className={RESET}>
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              {fields.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {fields.map((f) => {
                    const props = {
                      value: f.value, placeholder: f.placeholder, "aria-label": f.label, title: f.label,
                      className: "min-w-40 flex-1 resize-none rounded border border-[#E8E0D8] px-2 py-1.5 text-[13px]",
                      onChange: (e: ChangeEvent<HTMLTextAreaElement>) => onChange(f.set(e.target.value)),
                    };
                    return (
                      <div key={f.id} className="flex flex-1 items-center gap-2">
                        <textarea rows={2} {...props} />
                        {f.color && <TextColor name={f.color} wedding={wedding} onChange={onChange} />}
                      </div>
                    );
                  })}
                </div>
              ) : selected === "event-card" ? (
                <p className="text-muted-foreground">The whole card. Drag its bottom edge to make it longer. Click a line on it to edit that line. If the card flips, click it again to turn it over.</p>
              ) : !selected.endsWith("-art") && !selected.endsWith("-logo") && (
                <p className="text-muted-foreground">No text to edit: this part is filled in automatically.</p>
              )}
              {colors.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {colors.map((name) => (
                    <div key={name} className="flex items-center gap-1.5">
                      {name === selected ? "Text" : "Background"}
                      <TextColor name={name} item={selection?.item} label={name === selected ? "Text colour" : "Background colour"} wedding={wedding} onChange={onChange} />
                    </div>
                  ))}
                  {isPerEvent(selected) && wedding.events.length > 1 && (
                    <button type="button" className="text-blue-700"
                      onClick={() => onChange(colors.reduce((w, name) =>
                        setColor(w, name, wedding.events.map((e) => e.event_id).join(" "), getColor(wedding, name, selection?.item) ?? null), wedding))}>
                      Use on every event
                    </button>
                  )}
                  {NAME_KEYS.includes(selected) && <label className="flex items-center gap-1.5">Font <NamesFont wedding={wedding} onChange={onChange} /></label>}
                  {GUEST_KEYS.includes(selected) && <label className="flex items-center gap-1.5">Font <NamesFont field="guest_font" wedding={wedding} onChange={onChange} /></label>}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex flex-1 items-center gap-2 whitespace-nowrap tabular-nums">
                  Size {Math.round(value.s * 100)}%
                  <input type="range" min={MIN_SIZE} max={MAX_SIZE} step={0.05} value={value.s} className="min-w-20 flex-1 accent-blue-600"
                    onChange={(e) => change(selected, { ...value, s: Number(e.target.value) })} />
                </label>
                {selected === "event-card" && (
                  <label className="flex flex-1 items-center gap-2 whitespace-nowrap tabular-nums">
                    Length +{Math.round(value.h ?? 0)}
                    <input type="range" min={0} max={MAX_MOVE} step={1} value={value.h ?? 0} className="min-w-20 flex-1 accent-blue-600"
                      onChange={(e) => change(selected, { ...value, h: Number(e.target.value) })} />
                  </label>
                )}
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
              <p>Click any line to edit its text; Enter starts a new line. Drag it to move it. Drag its corner, or pinch, to resize.</p>
              {cropButton}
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
              ? "Phone changes also apply to tablet and desktop, until you adjust those separately. The cover is separate on each."
              : `These changes apply to ${device === "tablet" ? "tablet and desktop" : "desktop only"}. Phones keep their own layout.`}
            {" "}Moving, sizing and length apply to every event or story card.
          </p>
        </div>
      )}

      {cropping && photo && (
        <CropDialog
          url={photo.url} ratio={shown?.ratio ?? null}
          note={shown?.ratio ? "The shape matches its place in the design." : selection ? "" : "It fills the cover on every screen, so the edges can still be cut a little: keep faces near the middle."}
          onSave={(url) => { onChange(photo.set(url)); setCropping(false); }}
          onClose={() => setCropping(false)}
        />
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
