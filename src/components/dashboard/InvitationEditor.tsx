"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Save, Share2, Globe, Palette, PencilLine, Calendar,
  Music, Image, Plus, Trash2, ChevronDown, ArrowUp, ArrowDown,
  ChevronUp, Sparkles, CheckCircle2, Type, Settings2, ChevronLeft, ChevronRight,
} from "lucide-react";
import { useWedding } from "@/contexts/WeddingContext";
import TemplatePicker from "./TemplatePicker";
import PhonePreview from "./PhonePreview";
import TextColor from "./TextColor";
import NamesFont from "./NamesFont";
import ImageUploader from "./ImageUploader";
import AudioUploader from "./AudioUploader";
import SheetImportPanel from "./SheetImportPanel";
import Link from "next/link";
import { useCustomer } from "@/contexts/CustomerContext";
import { EDITOR_SECTIONS, sectionHref, useEditorSection, useEditorEvent, eventHref, type EditorSectionId } from "./editorSections";
import { InvitationLayout, WeddingData, WeddingEvent, StoryCard, DressCode } from "@/lib/types";
import { eventColors, fieldIds, openingFields, textFields, wordingFields, type Selection } from "@/lib/invitationText";
import { auth } from "@/lib/firebase";
import { refreshInvites } from "@/app/actions";
import { endOfDay } from "@/lib/expiry";

// ---------- Small helpers ----------
function SectionCard({ title, icon: Icon, children, accent = "gold" }: {
  title: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  children: React.ReactNode;
  accent?: "gold" | "rose";
}) {
  const color = accent === "gold" ? "hsl(43,75%,50%)" : "hsl(347,80%,60%)";
  return (
    <div className="rounded-2xl border border-[#E8E0D8] bg-white overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E8E0D8]/60"
        style={{ background: "linear-gradient(to right, #FDFBF7, #fff)" }}>
        <Icon className="h-4 w-4 shrink-0" style={{ color }} />
        <h3 className="font-sans font-semibold text-sm text-[hsl(25,30%,12%)]">{title}</h3>
      </div>
      <div className="p-4 space-y-3">{children}</div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block font-sans text-xs font-semibold mb-1" style={{ color: "hsl(43,75%,40%)" }}>
      {children}
    </label>
  );
}

function TextInput({ value, onChange, placeholder, type = "text", multiline }: {
  value: string; onChange: (v: string) => void; placeholder?: string; type?: string;
  /** Text shown on the invitation: Enter starts a new line there, so the box grows with it. */
  multiline?: boolean;
}) {
  if (multiline) return (
    <textarea
      value={value}
      rows={value.split("\n").length}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="block w-full min-h-10 resize-none rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-3 py-2 font-sans text-sm text-[hsl(25,30%,12%)] outline-none transition-all focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15 placeholder:text-[hsl(25,10%,65%)]"
    />
  );
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full h-10 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-3 font-sans text-sm text-[hsl(25,30%,12%)] outline-none transition-all focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15 placeholder:text-[hsl(25,10%,65%)]"
    />
  );
}

function Toggle({ checked, onChange, label, hint }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#E8E0D8] px-4 py-3 hover:bg-[#FDFBF7] transition-colors">
      <div className="flex-1 mr-3">
        <p className="font-sans text-sm font-medium text-[hsl(25,30%,12%)]">{label}</p>
        {hint && <p className="font-sans text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none"
        style={{ background: checked ? "hsl(43,75%,50%)" : "#E2E8F0" }}
      >
        <span
          className="pointer-events-none block h-5 w-5 rounded-full bg-white shadow-lg ring-0 transition-transform"
          style={{ transform: checked ? "translateX(20px)" : "translateX(0px)" }}
        />
      </button>
    </div>
  );
}


function EventsEditor({ wedding, updateEvent, addEvent, removeEvent, moveEvent, updateEventAmbientEffect, revertEventDescriptionToDefault, replaceWedding, selectedId }: {
  wedding: WeddingData;
  replaceWedding: (wedding: WeddingData) => void;
  /** Show only this event, opened (picked in the sidebar). Unknown/null → the full list. */
  selectedId?: string | null;
  updateEvent: (id: string, field: keyof WeddingEvent, val: WeddingEvent[keyof WeddingEvent]) => void;
  addEvent: () => void;
  removeEvent: (id: string) => void;
  moveEvent: (id: string, direction: "up" | "down") => void;
  updateEventAmbientEffect?: (eventId: string, effect: 'petals' | 'lights' | 'rice_roses' | 'stars' | 'none') => void;
  revertEventDescriptionToDefault?: (eventId: string) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(wedding.events[0]?.event_id ?? null);
  const single = wedding.events.find((e) => e.event_id === selectedId);
  const shown = single ? [single] : wedding.events;
  const openId = single ? single.event_id : expandedId;

  return (
    <div className="space-y-2">
      {shown.map((event) => { const idx = wedding.events.indexOf(event); return (
        <div key={event.event_id} className="rounded-xl border border-[#E8E0D8] overflow-hidden">
          {/* Accordion header */}
          <div
            onClick={() => { if (!single) setExpandedId(expandedId === event.event_id ? null : event.event_id); }}
            className="w-full flex items-center justify-between px-3 py-2.5 bg-[#FDFBF7] hover:bg-[#F5EFE6] transition-colors text-left cursor-pointer"
          >
            <span className="font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">
              Event {idx + 1}: {event.event_name || "Untitled"}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); moveEvent(event.event_id, "up"); }}
                className="p-1 rounded-full hover:bg-black/5 transition-colors text-muted-foreground disabled:opacity-30 disabled:cursor-not-allowed"
                disabled={idx === 0}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); moveEvent(event.event_id, "down"); }}
                className="p-1 rounded-full hover:bg-black/5 transition-colors text-muted-foreground disabled:opacity-30 disabled:cursor-not-allowed"
                disabled={idx === wedding.events.length - 1}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); removeEvent(event.event_id); }}
                className="p-1 ml-1 rounded-full hover:bg-red-50 hover:text-red-600 transition-colors text-muted-foreground"
              >
                <Trash2 className="h-3 w-3" />
              </button>
              {single ? null : expandedId === event.event_id ? (
                <ChevronUp className="h-3.5 w-3.5 text-muted-foreground ml-1" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground ml-1" />
              )}
            </div>
          </div>

          {/* Expanded fields */}
          <AnimatePresence>
            {openId === event.event_id && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="p-3 space-y-2 border-t border-[#E8E0D8]">
                  <div data-field="events.event_group">
                    <Label>Group Title / Main Header (Optional)</Label>
                    <TextInput multiline value={event.event_group || ""} onChange={(v) => updateEvent(event.event_id, "event_group", v)} placeholder="e.g. Sangeet or Wedding Day" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div data-field="events.event_name">
                      <Label>Sub-Event Name</Label>
                      <TextInput multiline value={event.event_name} onChange={(v) => updateEvent(event.event_id, "event_name", v)} placeholder="e.g. Mehndi" />
                    </div>
                    <div data-field="events.time_display">
                      <Label>Time Display</Label>
                      <TextInput multiline value={event.time_display} onChange={(v) => updateEvent(event.event_id, "time_display", v)} placeholder="7:00 PM" />
                    </div>
                  </div>
                  <div data-field="events.date_display">
                    <Label>Date Display</Label>
                    <TextInput multiline value={event.date_display} onChange={(v) => updateEvent(event.event_id, "date_display", v)} placeholder="Sunday, 8th March" />
                  </div>
                  <div data-field="events.location_details">
                    <Label>Venue</Label>
                    <TextInput multiline value={event.location_details} onChange={(v) => updateEvent(event.event_id, "location_details", v)} placeholder="The Grand Palace, Mumbai" />
                  </div>
                  <div data-field="events.image_url">
                    <ImageUploader
                      label="Event Cover Photo"
                      value={event.image_url || ""}
                      onUpload={(url) => updateEvent(event.event_id, "image_url", url)}
                      hint="Shown on the front of the event flip-card. PNG/JPG recommended."
                      previewHeight={120}
                    />
                  </div>
                  <div>
                    <Label>Google Maps URL</Label>
                    <TextInput value={event.maps_url} onChange={(v) => updateEvent(event.event_id, "maps_url", v)} placeholder="https://maps.google.com/..." />
                  </div>
                  <div data-field="events.description">
                    <Label>Description</Label>
                    <div className="flex gap-2 items-start">
                      <textarea
                        value={event.description}
                        onChange={(v) => { updateEvent(event.event_id, "description", v.target.value); }}
                        onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                        className="w-full min-h-[60px] rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] p-2 font-sans text-xs text-[hsl(25,30%,12%)] outline-none transition-all focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15 resize-y"
                        placeholder="Event description..."
                      />
                      {revertEventDescriptionToDefault && (
                        <button
                          type="button"
                          onClick={() => revertEventDescriptionToDefault(event.event_id)}
                          className="mt-1 px-2 py-1 text-[10px] font-sans font-medium text-muted-foreground border border-[#E8E0D8] rounded hover:bg-[#F5EFE6] transition-colors whitespace-nowrap"
                          title="Revert to default description"
                        >
                          Use Default
                        </button>
                      )}
                    </div>
                  </div>
                  <div data-field="events.parking_note">
                    <Label>Parking Note (Optional)</Label>
                    <TextInput multiline value={event.parking_note || ""} onChange={(v) => updateEvent(event.event_id, "parking_note", v)} placeholder="Valet parking at the main gate" />
                  </div>
                  <div className="space-y-2 rounded-xl border border-[#E8E0D8] p-3">
                    <Label>Colours</Label>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      {eventColors(wedding.template_id).map(([key, label]) => (
                        <div key={key} className="font-sans text-xs">
                          {label}
                          {/* A group title is shared by the events under it */}
                          <TextColor name={key} item={key === "event-group" && event.event_group ? wedding.events.filter((e) => e.event_group === event.event_group).map((e) => e.event_id).join(" ") : event.event_id} label={`${label} colour`} wedding={wedding} onChange={replaceWedding} />
                        </div>
                      ))}
                    </div>
                    {wedding.events.length > 1 && (
                      <button type="button" className="font-sans text-xs text-blue-700"
                        onClick={() => {
                          if (window.confirm("Use this event's colours on every event? Colours chosen for the others are replaced."))
                            replaceWedding({ ...wedding, events: wedding.events.map((e) => ({ ...e, colors: { ...event.colors } })) });
                        }}>
                        Use these colours on every event
                      </button>
                    )}
                  </div>
                  <div data-field="events.dress_label">
                    <DressCodeEditor
                      value={event.dress_code}
                      onChange={(dc) => updateEvent(event.event_id, "dress_code", dc)}
                    />
                  </div>
                  <div>
                    <Label>Background Ambient Effect</Label>
                    <select 
                      value={event.ambient_effect || "petals"}
                      onChange={(e) => updateEventAmbientEffect?.(event.event_id, e.target.value as 'petals' | 'lights' | 'rice_roses' | 'stars' | 'none')}
                      className="w-full h-9 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-2 font-sans text-xs outline-none"
                    >
                      <option value="petals">🌼 Falling Marigolds &amp; Petals</option>
                      <option value="lights">💡 Floating Lights (Bhakti)</option>
                      <option value="rice_roses">🌹 Falling Rice &amp; Roses</option>
                      <option value="stars">⭐ Starry Night</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                  <div>
                    <ImageUploader
                      label="✨ Custom Particle Image (Optional)"
                      value={(event as any).particle_image_url || ""}
                      onUpload={(url) => updateEvent(event.event_id, "particle_image_url" as any, url)}
                      hint="Upload a PNG with transparent background (e.g. a flower, diya, rose). This replaces the default falling shapes for this event."
                      previewHeight={90}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ); })}

      {!single && <button
        type="button"
        onClick={addEvent}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-dashed border-[#E8E0D8] text-xs font-sans font-medium text-muted-foreground hover:border-[hsl(43,75%,50%)]/40 hover:text-[hsl(43,75%,50%)] transition-colors"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Event
      </button>}
    </div>
  );
}


// ---------- Dress Code Editor (per event) ----------
const SHADE_PRESETS: { label: string; shades: string[] }[] = [
  { label: "Yellow", shades: ["#FDE68A", "#FACC15", "#F59E0B"] },
  { label: "Pastels", shades: ["#FBCFE8", "#BAE6FD", "#DDD6FE"] },
  { label: "Red & Gold", shades: ["#991B1B", "#DC2626", "#D4A017"] },
  { label: "Green", shades: ["#BBF7D0", "#4ADE80", "#166534"] },
  { label: "Blues", shades: ["#BFDBFE", "#60A5FA", "#1E3A8A"] },
  { label: "Ivory", shades: ["#FFFFFF", "#FAF3E0", "#E8D9BD"] },
];

function DressCodeEditor({ value, onChange }: { value?: DressCode; onChange: (v: DressCode) => void }) {
  const dc: DressCode = value ?? { enabled: false, shades: [] };
  const set = (p: Partial<DressCode>) => onChange({ ...dc, ...p });
  return (
    <div className="rounded-xl border border-[#E8E0D8] p-3 space-y-2 bg-[#FDFBF7]">
      <Toggle
        checked={!!dc.enabled}
        onChange={(v) => set({
          enabled: v,
          ...(v && dc.shades.length === 0 ? { shades: SHADE_PRESETS[0].shades, label: dc.label || "Dresscode" } : {}),
        })}
        label="Dress Code"
        hint="Shows a dress-code block with colour shades on this event's card."
      />
      {dc.enabled && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Heading</Label><TextInput multiline value={dc.label || ""} onChange={(v) => set({ label: v })} placeholder="Dresscode" /></div>
            <div><Label>Theme</Label><TextInput multiline value={dc.theme || ""} onChange={(v) => set({ theme: v })} placeholder="Shades of Yellow" /></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([["title_size", "Heading size"], ["text_size", "Text size"], ["swatch_size", "Circle size"]] as const).map(([k, l]) => (
              <div key={k}>
                <Label>{l} ({dc[k] ?? 100}%)</Label>
                <input type="range" min={50} max={150} step={5} value={dc[k] ?? 100}
                  onChange={(e) => set({ [k]: Number(e.target.value) })} className="w-full accent-[hsl(43,75%,50%)]" />
              </div>
            ))}
          </div>
          <Toggle checked={dc.show_shades !== false} onChange={(v) => set({ show_shades: v })}
            label="Show colour circles" hint="Turn off to hide the shade circles on the card." />
          {dc.show_shades !== false && <div>
            <Label>Colour Shades</Label>
            <div className="flex flex-wrap gap-2 mb-2">
              {SHADE_PRESETS.map((p) => (
                <button key={p.label} type="button" onClick={() => set({ shades: p.shades })}
                  className="flex items-center gap-1 px-2 py-1 rounded-full border border-[#E8E0D8] bg-white text-[10px] font-sans hover:bg-[#F5EFE6]">
                  {p.shades.map((c) => <span key={c} className="h-3 w-3 rounded-full border border-black/10" style={{ background: c }} />)}
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {dc.shades.map((c, i) => (
                <div key={i} className="flex items-center gap-1 rounded-lg border border-[#E8E0D8] bg-white pl-1 pr-1.5 py-1">
                  <input type="color" value={c} onChange={(e) => set({ shades: dc.shades.map((x, j) => (j === i ? e.target.value : x)) })}
                    className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0" aria-label={`Shade ${i + 1}`} />
                  <span className="font-sans text-[10px] uppercase text-muted-foreground">{c}</span>
                  <button type="button" onClick={() => set({ shades: dc.shades.filter((_, j) => j !== i) })}
                    className="text-muted-foreground hover:text-red-500" aria-label="Remove shade"><Trash2 className="h-3 w-3" /></button>
                </div>
              ))}
              {dc.shades.length < 6 && (
                <button type="button" onClick={() => set({ shades: [...dc.shades, "#D4A017"] })}
                  className="h-9 px-2 rounded-lg border border-dashed border-[hsl(43,75%,50%)] text-[hsl(43,75%,40%)] text-xs font-sans flex items-center gap-1">
                  <Plus className="h-3 w-3" /> Shade
                </button>
              )}
            </div>
          </div>}
          <div>
            <Label>Note for guests</Label>
            <textarea
              value={dc.note || ""} rows={2}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="e.g. Suit for men · Lehenga or saree for women"
              className="w-full rounded-lg border border-[#E8E0D8] bg-white px-3 py-2 font-sans text-xs outline-none focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15"
            />
          </div>
          <ImageUploader
            label="Illustration (optional)"
            value={dc.image_url || ""}
            onUpload={(url) => set({ image_url: url })}
            hint="Your dressed-up couple/figure image (transparent PNG works best). Shown beside the dress-code text."
            previewHeight={110}
          />
        </>
      )}
    </div>
  );
}

// ---------- Typography Editor ----------

const FONTS = [
  { label: "Imperial Script", value: "font-imperial" },
  { label: "Pinyon Script", value: "font-elegant" },
  { label: "Cinzel", value: "font-display" },
  { label: "Cormorant Garamond", value: "font-body" },
  { label: "Playfair Display", value: "font-playfair" },
  { label: "Italianno", value: "font-italianno" },
  { label: "Montserrat", value: "font-sans" },
];

const COLORS = [
  // Brand Palette
  { label: "Gold", value: "text-gold" },
  { label: "Sage Green", value: "text-sage-dark" },
  { label: "Warm Black", value: "text-black" },
  { label: "Rose", value: "text-rose" },
  { label: "Cream", value: "text-cream-light" },
  { label: "White", value: "text-white" },
  // Standard Palette
  { label: "Slate Gray", value: "text-slate-800" },
  { label: "Dark Red", value: "text-red-800" },
  { label: "Navy Blue", value: "text-blue-900" },
  { label: "Forest Green", value: "text-green-800" },
  { label: "Deep Purple", value: "text-purple-900" },
];

const SIZES = [
  { label: "Small", value: "text-sm" },
  { label: "Standard", value: "text-base" },
  { label: "Large", value: "text-lg" },
  { label: "XL", value: "text-xl" },
  { label: "2XL", value: "text-2xl" },
  { label: "3XL", value: "text-3xl" },
  { label: "4XL", value: "text-4xl" },
  { label: "5XL", value: "text-5xl" },
];

function TextThemeEditor({ title, field, selected, data, onChange, onRevert }: { title: string; field: string; selected: boolean; data?: { text: string; fontFamily: string; fontSize: string; color: string; isItalic: boolean; isCustomized?: boolean; }; onChange: (updates: any) => void; onRevert?: () => void; }) {
  const defaultData = { text: "", fontFamily: "font-body", fontSize: "text-base", color: "text-black", isItalic: false };
  const val = data || defaultData;
  const [opened, setExpanded] = useState(false);
  const expanded = opened || selected;

  return (
    <div data-field={field} className="rounded-xl border border-[#E8E0D8] overflow-hidden">
      <div onClick={() => setExpanded(!expanded)} className="w-full flex items-center justify-between px-3 py-2.5 bg-[#FDFBF7] hover:bg-[#F5EFE6] transition-colors cursor-pointer">
        <span className="font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">{title}</span>
        <div className="flex items-center gap-2">
          {onRevert && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRevert(); }}
              className="px-2 py-1 text-[10px] font-sans font-medium text-muted-foreground border border-[#E8E0D8] rounded hover:bg-[#F5EFE6] transition-colors"
              title="Reset to default"
            >
              Reset
            </button>
          )}
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
        </div>
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="p-3 space-y-3 border-t border-[#E8E0D8]">
              <div>
                <Label>Text Content</Label>
                <textarea
                  value={val.text}
                  onChange={(e) => onChange({ text: e.target.value })}
                  onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                  className="w-full min-h-[80px] rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] p-3 font-sans text-sm text-[hsl(25,30%,12%)] outline-none transition-all focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15 resize-y"
                  placeholder="Type your message here..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Font Family</Label>
                  <select value={val.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value })} className="w-full h-9 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-2 font-sans text-xs outline-none">
                    {FONTS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Font Size</Label>
                  <select value={val.fontSize} onChange={(e) => onChange({ fontSize: e.target.value })} className="w-full h-9 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-2 font-sans text-xs outline-none">
                    {SIZES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <Label>Color</Label>
                  <select value={val.color} onChange={(e) => onChange({ color: e.target.value })} className="w-full h-9 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-2 font-sans text-xs outline-none">
                    {COLORS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-2 pt-4">
                  <input type="checkbox" id={`italic-${title}`} checked={val.isItalic} onChange={(e) => onChange({ isItalic: e.target.checked })} className="w-4 h-4 rounded border-[#E8E0D8] text-[hsl(43,75%,50%)] focus:ring-[hsl(43,75%,50%)]" />
                  <label htmlFor={`italic-${title}`} className="text-xs font-sans font-medium text-[hsl(25,30%,12%)]">Italic</label>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------- Main Editor ----------
// No props required — auth is guaranteed by DashboardLayout, and wedding data
// comes from the shared WeddingContext (single Firestore read for all dashboard pages).
/** Back / Next between editor sections, in sidebar order. */
function SectionNav({ current }: { current: EditorSectionId }) {
  const { isAdmin } = useCustomer();
  const list = EDITOR_SECTIONS.filter((s) => isAdmin || !("adminOnly" in s));
  const i = list.findIndex((s) => s.id === current);
  const prev = list[i - 1], next = list[i + 1];
  const cls = "flex items-center gap-1 px-3 h-8 rounded-full border border-[#E8E0D8] font-sans text-xs text-[hsl(25,30%,20%)] hover:bg-[#F5EFE6]";
  return (
    <div className="flex justify-between pt-2">
      {prev ? <Link href={sectionHref(prev.id)} className={cls}><ChevronLeft className="h-3.5 w-3.5" />{prev.label}</Link> : <span />}
      {next && <Link href={sectionHref(next.id)} className={cls}>{next.label}<ChevronRight className="h-3.5 w-3.5" /></Link>}
    </div>
  );
}

export default function InvitationEditor() {
  const router = useRouter();
  const {
    wedding, loading, saving,
    updateCouple, updateTemplate, updateField,
    addEvent, updateEvent, removeEvent,
    updateThemeText, moveEvent,
    publishInvitation,
    updateEventAmbientEffect,
    revertThemeTextToDefaults,
    revertEventDescriptionToDefault,
    replaceWedding,
  } = useWedding();

  const updateLayout = useCallback((layout: InvitationLayout) => updateField("layout", layout), [updateField]);
  const section = useEditorSection();
  const eventId = useEditorEvent();
  // Picked in the preview: its section opens here, with its fields outlined and in view.
  const [selection, setSelection] = useState<Selection | null>(null);
  const handleSelect = useCallback((sel: Selection | null) => {
    setSelection(sel);
    const target = sel && fieldIds(sel.key)[0]?.split(".")[0];
    if (!target) return;
    const firstEvent = sel.item?.split(" ")[0];
    const href = target === "events" && firstEvent ? eventHref(firstEvent) : sectionHref(target as EditorSectionId);
    if (!href.endsWith(window.location.search)) router.replace(href, { scroll: false });
  }, [router]);
  const picked = selection ? fieldIds(selection.key).map((id) =>
    `${id.startsWith("story.") && id !== "story.heading" && selection.item ? `[data-item=${JSON.stringify(selection.item)}] ` : ""}[data-field="${id}"]`).join() : "";
  useEffect(() => {
    if (!picked) return;
    // Once the section has switched and its panel has finished opening.
    const timer = setTimeout(() => document.querySelector(picked)?.scrollIntoView({ block: "center", behavior: "smooth" }), 350);
    return () => clearTimeout(timer);
  }, [selection, picked]);
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const handlePublish = async () => {
    setPublishing(true);
    setPublishMsg(null);
    const result = await publishInvitation();
    // Also when nothing changed: an earlier refresh may have failed. The publish itself is done either way.
    const refreshed = result.success && await auth.currentUser!.getIdToken().then(refreshInvites).then(() => true, (e) => {
      console.error("Live page not refreshed", e);
      return false;
    });
    setPublishing(false);
    if (result.success) {
      const text = result.changed ? `Live at /${result.slug || wedding?.slug} ✓` : "Already up to date ✓";
      setPublishMsg({ text: refreshed ? text : `${text} Guests may see the old version for a few minutes.`, ok: true });
    } else {
      setPublishMsg({ text: result.error ?? "Publish failed", ok: false });
    }
    setTimeout(() => setPublishMsg(null), 5000);
  };

  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const endDate = endOfDay(wedding?.end_date);

  if (loading || !wedding) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 animate-spin"
            style={{ borderColor: "hsl(43,75%,50%)", borderTopColor: "transparent" }} />
          <p className="font-sans text-sm text-muted-foreground">Loading your invitation…</p>
        </div>
      </div>
    );
  }

  const families = textFields(wedding, { key: "families", text: "" });
  const [loveHeading] = textFields(wedding, { key: "love-heading", text: "With love" });

  return (
    <div className="h-[calc(100vh-0px)] lg:h-screen flex flex-col lg:flex-row overflow-hidden">
      {/* ── Left panel: Editor form ── */}
      <div className="flex flex-col w-full lg:w-[45%] lg:max-w-[560px] bg-white border-r border-[#E8E0D8] overflow-hidden">
        {/* Sticky header */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#E8E0D8] bg-white/95 backdrop-blur-sm px-4 py-3">
          <div className="flex items-center gap-2">
            <PencilLine className="h-4 w-4 text-[hsl(43,75%,50%)]" />
            <h1 className="font-sans font-semibold text-sm text-[hsl(25,30%,12%)]">
              My Invitation
              <span className="font-normal text-muted-foreground"> · {EDITOR_SECTIONS.find((s) => s.id === section)?.label}</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {saving && (
              <span className="font-sans text-[10px] text-muted-foreground flex items-center gap-1">
                <Save className="h-3 w-3 animate-pulse" /> Saving…
              </span>
            )}
            {!saving && (
              <span className="font-sans text-[10px] text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Saved
              </span>
            )}
              {publishMsg && (
                <span className={`font-sans text-[10px] px-2 py-1 rounded-full ${publishMsg.ok ? 'text-emerald-700 bg-emerald-50' : 'text-red-600 bg-red-50'}`}>
                  {publishMsg.text}
                </span>
              )}
              <button
                onClick={() => router.push("/dashboard/share")}
                className="flex items-center gap-1.5 px-3 h-8 rounded-full border border-[#E8E0D8] text-xs font-sans font-medium text-muted-foreground hover:bg-[#F5EFE6] transition-colors"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share Draft
              </button>
              <button
                onClick={handlePublish}
                disabled={publishing}
                className="flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-sans font-semibold text-white transition-all hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}
              >
                {publishing ? (
                  <><div className="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin" /> Publishing…</>
                ) : (
                  <><Globe className="h-3.5 w-3.5" /> Publish</>
                )}
              </button>
          </div>
        </div>

        {/* Scrollable form */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {picked && <style>{`${picked}{outline:2px solid #2563eb;outline-offset:5px;border-radius:8px}`}</style>}

          {/* ── Fill from the customer's details form (admin only) ── */}
          {section === "import" && <>
          <SheetImportPanel />

          </>}
          {/* ── Couple Details ── */}
          {section === "couple" && <>
          <SectionCard title="Couple Details" icon={Sparkles}>
            <div className="grid grid-cols-2 gap-3">
              <div data-field="couple.bride">
                <Label>Partner 1 (Bride)</Label>
                <TextInput multiline value={wedding.couple.bride} onChange={(v) => updateCouple("bride", v)} placeholder="First name" />
              </div>
              <div data-field="couple.groom">
                <Label>Partner 2 (Groom)</Label>
                <TextInput multiline value={wedding.couple.groom} onChange={(v) => updateCouple("groom", v)} placeholder="First name" />
              </div>
            </div>
            <div>
              <Label>Who Comes First</Label>
              <div role="group" aria-label="Who comes first" className="grid grid-cols-2 gap-1 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] p-1">
                {(["bride", "groom"] as const).map((side) => {
                  // Royal Invites mixes both orders until one is chosen, so neither is marked there.
                  const on = (wedding.couple.first ?? (wedding.template_id === "Noor_v1" ? undefined : "bride")) === side;
                  return (
                    <button key={side} type="button" aria-pressed={on} onClick={() => updateCouple("first", side)}
                      className={`h-9 rounded-md font-sans text-sm transition-colors ${on ? "bg-white font-semibold text-[hsl(25,30%,12%)] shadow-sm" : "text-muted-foreground hover:text-[hsl(25,30%,12%)]"}`}>
                      {side === "bride" ? "Bride\u2019s side" : "Groom\u2019s side"}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 font-sans text-xs text-muted-foreground">Sets the order of the names, parents and families everywhere on the invitation.</p>
            </div>
            <div>
              <Label>Font of the Names</Label>
              <NamesFont wedding={wedding} onChange={replaceWedding} />
            </div>
            <div>
              <Label>Font of the Guest Name</Label>
              <NamesFont field="guest_font" wedding={wedding} onChange={replaceWedding} />
            </div>

            <Toggle
              checked={!!(wedding.couple.bride_parents || wedding.couple.groom_parents)}
              onChange={() => {}}
              label="Show Parents' Names"
              hint="Displayed beneath the couple's names"
            />

            <div className="grid grid-cols-2 gap-3">
              <div data-field="couple.bride_parents">
                <Label>Bride's Parents</Label>
                <TextInput multiline value={wedding.couple.bride_parents || ""} onChange={(v) => updateCouple("bride_parents", v)} placeholder="Mr. & Mrs. Sharma" />
                <div className="mt-1.5"><TextColor name="bride-parents" wedding={wedding} onChange={replaceWedding} /></div>
              </div>
              <div data-field="couple.groom_parents">
                <Label>Groom's Parents</Label>
                <TextInput multiline value={wedding.couple.groom_parents || ""} onChange={(v) => updateCouple("groom_parents", v)} placeholder="Mr. & Mrs. Patel" />
                <div className="mt-1.5"><TextColor name="groom-parents" wedding={wedding} onChange={replaceWedding} /></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {families.map((f, i) => (
                <div key={f.id} data-field={f.id}>
                  <Label>{i ? "Groom" : "Bride"}&apos;s Blessing Family Name</Label>
                  <TextInput multiline value={f.value} onChange={(v) => replaceWedding(f.set(v))} placeholder={i ? "The Groom's Family" : "The Bride's Family"} />
                  <div className="mt-1.5"><TextColor name={f.color!} wedding={wedding} onChange={replaceWedding} /></div>
                </div>
              ))}
            </div>

            <div data-field="couple.signoff_names">
              <Label>With Best Compliments (one name per line)</Label>
              <textarea
                value={(wedding.couple.signoff_names ?? []).join("\n")} rows={2}
                onChange={(e) => updateCouple("signoff_names", e.target.value ? e.target.value.split("\n") : [])}
                placeholder="Priya & Amit Shah"
                className="w-full rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-3 py-2 font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15"
              />
            </div>

            <div data-field="couple.love_names" className="space-y-2">
              <Label>With Love (optional)</Label>
              <TextInput multiline value={loveHeading.value} onChange={(v) => replaceWedding(loveHeading.set(v))} placeholder="Heading, e.g. With love" />
              <TextInput multiline value={(wedding.couple.love_names ?? []).join("\n")} onChange={(v) => updateCouple("love_names", v ? v.split("\n") : [])} placeholder="Names, one per line: Bhavya, Param, Tanay" />
              <p className="font-sans text-xs text-muted-foreground">Shown under the compliments. Leave the names empty to leave it out.</p>
            </div>

            <div data-field="couple.religious_header">
              <Label>Religious / Blessing Header</Label>
              <TextInput multiline value={wedding.religious_header || ""} onChange={(v) => updateField("religious_header", v)} placeholder="॥ श्री गणेशाय नमः ॥" />
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <Label>Font Size</Label>
                  <select 
                    value={wedding.religious_header_style?.fontSize || "text-2xl"} 
                    onChange={(e) => {
                      const base = { fontSize: "text-2xl", color: "text-gold", ...wedding.religious_header_style };
                      updateField("religious_header_style", { ...base, fontSize: e.target.value });
                    }} 
                    className="w-full h-9 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-2 font-sans text-xs outline-none"
                  >
                    {SIZES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Color</Label>
                  <select 
                    value={wedding.religious_header_style?.color || "text-gold"} 
                    onChange={(e) => {
                      const base = { fontSize: "text-2xl", color: "text-gold", ...wedding.religious_header_style };
                      updateField("religious_header_style", { ...base, color: e.target.value });
                    }} 
                    className="w-full h-9 rounded-lg border border-[#E8E0D8] bg-[#FDFBF7] px-2 font-sans text-xs outline-none"
                  >
                    {COLORS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div data-field="couple.rsvp_enabled">
              <Toggle
                checked={!!wedding.rsvp_enabled}
                onChange={(v) => updateField("rsvp_enabled", v)}
                label="Enable RSVP"
                hint="Adds an RSVP section to the invite. Responses appear in the Guest List."
              />
            </div>

            <div data-field="couple.show_seat_counts">
              <Toggle
                checked={wedding.show_seat_counts !== false}
                onChange={(v) => updateField("show_seat_counts", v)}
                label="Show seats per event"
                hint="Shows each guest how many seats are reserved for them at every event."
              />
            </div>

            <div>
              <Label>Occasion Label</Label>
              <TextInput value={wedding.occasion_label || ""} onChange={(v) => updateField("occasion_label", v)} placeholder="wedding ceremony" />
            </div>

            <div>
              <Label>Invitation URL Slug (Public Link)</Label>
              <div className="flex items-center gap-1.5">
                <span className="font-sans text-xs text-muted-foreground whitespace-nowrap">yourstruly.co/</span>
                <TextInput
                  value={wedding.slug || ""}
                  onChange={(v) => updateField("slug", v)}
                  placeholder="mahee-neel-2025"
                />
              </div>
              {wedding.published_at && (
                <p className="font-sans text-[10px] text-emerald-600 mt-1">✓ Published · Last live: {new Date(wedding.published_at).toLocaleString()}</p>
              )}
            </div>

            <div>
              <Label>Wedding End Date (DD/MM/YYYY)</Label>
              <TextInput value={wedding.end_date || ""} onChange={(v) => updateField("end_date", v)} placeholder="14/11/2026" />
              <p className={`font-sans text-[10px] mt-1 ${wedding.end_date?.trim() && !endDate ? "text-red-500" : "text-muted-foreground"}`}>
                {endDate
                  ? `Guest links expire ${endDate.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })} (your local time), then open a keepsake invite that asks for a name. Publish to apply.`
                  : wedding.end_date?.trim()
                    ? "Enter a real date as DD/MM/YYYY, e.g. 14/11/2026."
                    : "Optional. Leave empty and guest links never expire."}
              </p>
            </div>
          </SectionCard>

          </>}
          {/* ── Typography & Story ── */}
          {section === "texts" && <>
          <SectionCard title="Typography & Storyline" icon={Type}>
             <div className="space-y-2">
                <TextThemeEditor 
                  title="Grace & Blessings Intro"
                  field="texts.blessing_intro" selected={selection?.key === "blessing-intro"}
                  data={wedding.theme_texts?.blessing_intro} 
                  onChange={(d) => updateThemeText("blessing_intro", d)}
                  onRevert={() => revertThemeTextToDefaults("blessing_intro")}
                />
                <TextThemeEditor 
                  title="Main Invitation Paragraph"
                  field="texts.main_invite" selected={selection?.key === "main-invite"}
                  data={wedding.theme_texts?.main_invite} 
                  onChange={(d) => updateThemeText("main_invite", d)}
                  onRevert={() => revertThemeTextToDefaults("main_invite")}
                />
                <TextThemeEditor 
                  title="Closing Message"
                  field="texts.closing_message" selected={selection?.key === "closing-message"}
                  data={wedding.theme_texts?.closing_message} 
                  onChange={(d) => updateThemeText("closing_message", d)}
                  onRevert={() => revertThemeTextToDefaults("closing_message")}
                />
             </div>
          </SectionCard>

          <SectionCard title="Other Lines" icon={Type}>
            <p className="font-sans text-xs text-muted-foreground">
              Lines that come with the design, such as &quot;We cordially invite&quot;. Turn on <strong>Adjust &amp; edit text</strong> above
              the preview and click one to change it. Lines you changed stay listed here. Leave one empty to remove it from the invitation.
            </p>
            {wordingFields(wedding, selection).map((f) => (
              <div key={f.id} data-field={f.id}>
                <div className="flex items-baseline justify-between">
                  <Label>{f.label}</Label>
                  {f.reset && <button type="button" onClick={() => replaceWedding(f.reset!())} className="font-sans text-xs text-muted-foreground underline hover:text-[hsl(25,30%,12%)]">Use the design&apos;s text</button>}
                </div>
                <TextInput multiline value={f.value} onChange={(v) => replaceWedding(f.set(v))} placeholder={f.placeholder} />
              </div>
            ))}
          </SectionCard>

          </>}
          {/* ── Design Template (Advanced) ── */}
          {section === "template" && <>
          <div className="rounded-2xl border border-[#E8E0D8] bg-white overflow-hidden">
            <details open>
              <summary className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E8E0D8]/60 cursor-pointer select-none"
                style={{ background: "linear-gradient(to right, #FDFBF7, #fff)" }}>
                <Settings2 className="h-4 w-4 shrink-0" style={{ color: "hsl(43,75%,50%)" }} />
                <h3 className="font-sans font-semibold text-sm text-[hsl(25,30%,12%)]">Advanced — Design Template</h3>
              </summary>
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-sans text-xs text-muted-foreground">
                    Current: <strong className="text-[hsl(25,30%,12%)]">{wedding.template_id.replace(/_v\d+/, "")}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowTemplatePicker(!showTemplatePicker)}
                    className="text-xs font-sans font-medium px-3 h-7 rounded-full border border-[#E8E0D8] hover:bg-[#F5EFE6] transition-colors"
                    style={{ color: "hsl(43,75%,40%)" }}
                  >
                    {showTemplatePicker ? "Collapse" : "Change Template"}
                  </button>
                </div>
                <AnimatePresence>
                  {showTemplatePicker && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <TemplatePicker
                        selected={wedding.template_id}
                        onSelect={(id) => { updateTemplate(id); setShowTemplatePicker(false); }}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </details>
          </div>

          </>}
          {/* ── Opening Screen: the preview shows it while this section is open ── */}
          {section === "opening" && <>
          <SectionCard title="Opening Screen" icon={Type}>
            <p className="font-sans text-xs text-muted-foreground">
              What guests see first, before the invitation opens. Turn on <strong>Adjust &amp; edit text</strong> above the preview to
              move, resize or recolour these lines. Leave one empty to remove it.
            </p>
            {openingFields(wedding).map((f) => (
              <div key={f.id} data-field={f.id}>
                <div className="flex items-baseline justify-between">
                  <Label>{f.label.replace(" (opening screen)", "")}</Label>
                  {f.reset && <button type="button" onClick={() => replaceWedding(f.reset!())} className="font-sans text-xs text-muted-foreground underline hover:text-[hsl(25,30%,12%)]">Use the design&apos;s text</button>}
                </div>
                <TextInput multiline value={f.value} onChange={(v) => replaceWedding(f.set(v))} placeholder={f.placeholder} />
              </div>
            ))}
            {wedding.template_id !== "Noor_v1" && !["Epistle_v1", "WeddingElegant_v2", "Anniversary_v3"].includes(wedding.template_id) && <>
              <Label>Font of the Names</Label>
              <NamesFont wedding={wedding} onChange={replaceWedding} />
            </>}
          </SectionCard>
          </>}
          {/* ── Events ── */}
          {section === "events" && <>
          <SectionCard title="Celebration Events" icon={Calendar}>
             <EventsEditor 
                wedding={wedding} 
                replaceWedding={replaceWedding}
                updateEvent={updateEvent} 
                addEvent={addEvent} 
                removeEvent={removeEvent} 
                moveEvent={moveEvent}
                updateEventAmbientEffect={updateEventAmbientEffect}
                revertEventDescriptionToDefault={revertEventDescriptionToDefault}
                selectedId={eventId}
             />
          </SectionCard>

          </>}
          {/* ── Our Story (swipeable cards) ── */}
          {section === "story" && <>
          <SectionCard title="Our Story" icon={Sparkles}>
            <Toggle
              checked={!!wedding.story_enabled}
              onChange={(v) => {
                updateField("story_enabled", v);
                if (v && !(wedding.story_cards?.length)) {
                  updateField("story_cards", [
                    { id: crypto.randomUUID(), date: "2019", title: "How We Met", image_url: "", description: "Tell guests how your story began." },
                    { id: crypto.randomUUID(), date: "2023", title: "The Proposal", image_url: "", description: "The moment everything changed." },
                    { id: crypto.randomUUID(), date: "2026", title: "Forever Begins", image_url: "", description: "And now, we celebrate with you." },
                  ] as StoryCard[]);
                }
              }}
              label="Enable Our Story"
              hint="Adds a swipeable photo-card story section to the invite."
            />
            {wedding.story_enabled && (
              <>
                <div data-field="story.heading">
                  <Label>Section Heading</Label>
                  <TextInput multiline value={wedding.story_heading || ""} onChange={(v) => updateField("story_heading", v)} placeholder="Our Story" />
                </div>
                {(wedding.story_cards ?? []).map((card, i, arr) => {
                  const setCards = (next: StoryCard[]) => updateField("story_cards", next);
                  const patch = (p: Partial<StoryCard>) => setCards(arr.map((c) => (c.id === card.id ? { ...c, ...p } : c)));
                  const move = (d: number) => {
                    const j = i + d; if (j < 0 || j >= arr.length) return;
                    const n = [...arr]; [n[i], n[j]] = [n[j], n[i]]; setCards(n);
                  };
                  return (
                    <div key={card.id} data-item={card.id} className="rounded-xl border border-[#E8E0D8] p-3 space-y-2 bg-[#FDFBF7]">
                      <div className="flex items-center justify-between">
                        <p className="font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">Card {i + 1}</p>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => move(-1)} disabled={i === 0} className="p-1.5 rounded-lg hover:bg-[#F5EFE6] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => move(1)} disabled={i === arr.length - 1} className="p-1.5 rounded-lg hover:bg-[#F5EFE6] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => setCards(arr.filter((c) => c.id !== card.id))} className="p-1.5 rounded-lg hover:bg-red-50 text-muted-foreground hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div data-field="story.date"><Label>Date</Label><TextInput multiline value={card.date} onChange={(v) => patch({ date: v })} placeholder="June 2019" /></div>
                        <div data-field="story.title"><Label>Title (optional)</Label><TextInput multiline value={card.title || ""} onChange={(v) => patch({ title: v })} placeholder="How We Met" /></div>
                      </div>
                      <ImageUploader
                        label="Photo"
                        value={card.image_url}
                        onUpload={(url) => patch({ image_url: url })}
                        hint="Portrait photo works best (4:5)."
                        previewHeight={120}
                      />
                      <div data-field="story.description">
                        <Label>Description</Label>
                        <textarea
                          value={card.description}
                          onChange={(e) => patch({ description: e.target.value })}
                          rows={3}
                          placeholder="A few lines about this moment…"
                          className="w-full rounded-lg border border-[#E8E0D8] bg-white px-3 py-2 font-sans text-sm outline-none transition-all focus:border-[hsl(43,75%,50%)] focus:ring-2 focus:ring-[hsl(43,75%,50%)]/15"
                        />
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => updateField("story_cards", [...(wedding.story_cards ?? []), { id: crypto.randomUUID(), date: "", title: "", image_url: "", description: "" }])}
                  className="w-full h-10 rounded-lg border border-dashed border-[hsl(43,75%,50%)] text-[hsl(43,75%,40%)] font-sans text-sm font-medium hover:bg-[hsl(43,75%,50%)]/5 flex items-center justify-center gap-1.5"
                >
                  <Plus className="h-4 w-4" /> Add story card
                </button>
              </>
            )}
          </SectionCard>

          </>}
          {/* ── Media Assets ── */}
          {section === "media" && <>
          <SectionCard title="Photos, Logo &amp; Video" icon={Image}>
            <ImageUploader
              label="Hero Background Photo"
              value={wedding.assets.hero_image}
              onUpload={(url) => updateField("assets", { ...wedding.assets, hero_image: url })}
              hint="Full-screen background on the hero section. Recommended: 1200×800px JPG/PNG."
              previewHeight={160}
            />
            <div data-field="media.logo_image">
              <ImageUploader
                label="Custom Logo / Monogram"
                value={wedding.assets.logo_image}
                onUpload={(url) => updateField("assets", { ...wedding.assets, logo_image: url })}
                hint="Shown above the couple's names. PNG with transparent background, ~400×400px."
                previewHeight={120}
              />
            </div>
            <ImageUploader
              label="🌸 Global Particle Image (Optional)"
              value={wedding.assets.ambient_particle_url || ""}
              onUpload={(url) => updateField("assets", { ...wedding.assets, ambient_particle_url: url || undefined })}
              hint="A custom image that falls as particles across all events (unless overridden per-event). Upload a PNG with transparent background — e.g. a flower or leaf."
              previewHeight={90}
            />
            <div>
              <Label>Tap Intro Video URL</Label>
              <TextInput
                value={wedding.assets.intro_video || ""}
                onChange={(v) => updateField("assets", { ...wedding.assets, intro_video: v || undefined })}
                placeholder="https://.../intro.mp4"
              />
              <p className="font-sans text-[10px] text-muted-foreground mt-1.5">
                Used in the Tap-to-Open envelope screen. Leave blank to skip.
              </p>
            </div>
            <div>
              <Label>Intro Fallback Background URL</Label>
              <TextInput
                value={wedding.assets.intro_bg || ""}
                onChange={(v) => updateField("assets", { ...wedding.assets, intro_bg: v || undefined })}
                placeholder="https://.../intro-fallback.jpg"
              />
              <p className="font-sans text-[10px] text-muted-foreground mt-1.5">
                Shown before video starts or if autoplay is blocked.
              </p>
            </div>
          </SectionCard>

          </>}
          {/* ── Background Music ── */}
          {section === "music" && <>
          <SectionCard title="Background Music" icon={Music}>
            <Toggle
              checked={!!wedding.assets.audio_url}
              onChange={() => {}}
              label="Music on open"
              hint="Auto-plays when guests open the invite"
            />
            <div>
              <Label>Your song</Label>
              <AudioUploader onUpload={(url) => updateField("assets", { ...wedding.assets, audio_url: url })} />
              <p className="mb-1 mt-2 font-sans text-[10px] text-muted-foreground">Or paste a direct link to an MP3 file. YouTube and Spotify links will not play.</p>
              <TextInput
                value={wedding.assets.audio_url || ""}
                onChange={(v) => updateField("assets", { ...wedding.assets, audio_url: v })}
                placeholder="https://…/song.mp3"
              />
            </div>
          </SectionCard>
          </>}

          <SectionNav current={section} />
        </div>
      </div>

      {/* ── Right panel: Phone preview ── */}
      <div className="hidden lg:flex flex-1 bg-[#F5EFE6] min-w-0 items-center justify-center p-6">
        <PhonePreview wedding={wedding} onLayoutChange={updateLayout} onChange={replaceWedding} selection={selection} onSelect={handleSelect} intro={section === "opening"} />
      </div>
    </div>
  );
}
