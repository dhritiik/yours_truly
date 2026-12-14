"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users, Upload, Plus, Trash2, Copy, Check, MessageCircle,
  ChevronDown, ChevronUp, Search, X, AlertTriangle, FileText,
  CheckCircle2, Clock, XCircle, Download, CalendarDays, RefreshCw,
} from "lucide-react";
import { useCustomer } from "@/contexts/CustomerContext";
import { useWedding } from "@/contexts/WeddingContext";
import { Guest, WeddingData, WeddingEvent, WeddingReport } from "@/lib/types";
import { bumpReport, saveReport, countGuests, subscribeToReport, reportMatches } from "@/lib/reportService";
import {
  parseGuestCsv,
  parseSeatCell,
  buildGuestsFromCsv,
  suggestMapping,
  getNameHeader,
  getEventHeaders,
  getDuplicateEventIds,
  countNamedRows,
  NAME_COLUMN,
  SKIP_COLUMN,
  DEFAULT_FAMILY_SEAT_COUNT,
  type CsvImportResult,
  type ColumnMapping,
} from "@/lib/csvImporter";
import { xlsxToCsv } from "@/lib/xlsxToCsv";
import { downloadXlsx } from "@/lib/xlsxWriter";
import { buildLinksSheet } from "@/lib/guestExport";
import { withBasePath } from "@/lib/basePath";
import {
  subscribeToGuests,
  subscribeToPublicRsvps,
  importGuests,
  saveGuest,
  deleteGuest,
  clearGuests,
  publishGuestList,
  addGuestsToPublic,
  guestsSyncMark,
  buildMagicLink,
  newLinkKey,
  buildWhatsAppUrl,
  generateGuestSlug,
  type GuestLiveTarget,
  type RsvpState,
} from "@/lib/guestService";
import { updateCustomer } from "@/lib/customerService";

/** Import choice when the list already has guests. */
type ImportMode = "append" | "replace";

/** Name as compared for "already on the list": case/space-insensitive. */
const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

// ── Small UI helpers ──────────────────────────────────────────────────────────

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border border-[#E8E0D8] bg-white px-4 py-3 flex flex-col gap-1">
      <span className="font-sans text-2xl font-bold" style={{ color }}>{value}</span>
      <span className="font-sans text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function RsvpPill({ status }: { status: Guest["rsvp_status"] }) {
  const cfg = {
    Pending: { bg: "bg-amber-50", text: "text-amber-700", icon: Clock },
    Accepted: { bg: "bg-emerald-50", text: "text-emerald-700", icon: CheckCircle2 },
    Declined: { bg: "bg-red-50", text: "text-red-600", icon: XCircle },
  }[status];
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-sans font-medium ${cfg.bg} ${cfg.text}`}>
      <Icon className="h-3 w-3" /> {status}
    </span>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} title="Copy link" className="p-1.5 rounded-lg hover:bg-[#F5EFE6] transition-colors text-muted-foreground">
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

// ── Step 1: Event setup ───────────────────────────────────────────────────────

/**
 * Events are the backbone of the whole guest list — seats, invites and the
 * CSV mapping are all keyed by event_id. So before any CSV is touched, the
 * user confirms exactly which events this wedding has. Edits here write
 * straight through to the invitation (same store the invitation editor uses),
 * so there is only ever one event list.
 */
function EventSetupStep({
  events,
  addEvent,
  updateEvent,
  removeEvent,
  onContinue,
}: {
  events: WeddingEvent[];
  addEvent: () => void;
  updateEvent: (eventId: string, field: keyof WeddingEvent, value: string) => void;
  removeEvent: (eventId: string) => void;
  onContinue: () => void;
}) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const trimmedNames = events.map((e) => e.event_name.trim());
  const blankCount = trimmedNames.filter((n) => n === "").length;
  const duplicateNames = [
    ...new Set(
      trimmedNames.filter(
        (n, i) => n !== "" && trimmedNames.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i
      )
    ),
  ];

  const canContinue = events.length > 0 && blankCount === 0 && duplicateNames.length === 0;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[#E8E0D8] overflow-hidden">
        <div className="bg-[#FDFBF7] border-b border-[#E8E0D8] px-3 py-2">
          <span className="font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">
            Step 1 · Your events
          </span>
          <p className="font-sans text-[11px] text-muted-foreground mt-0.5">
            Every wedding is different. Set up the events here first — your CSV columns
            get mapped onto them in the next step.
          </p>
        </div>

        {events.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <CalendarDays className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
            <p className="font-sans text-sm text-[hsl(25,30%,20%)] font-medium">No events yet</p>
            <p className="font-sans text-xs text-muted-foreground mt-1">
              Add your first event to start building the guest list.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E8E0D8]">
            {events.map((event, idx) => {
              const name = event.event_name.trim();
              const isBlank = name === "";
              const isDuplicate = duplicateNames.some((d) => d.toLowerCase() === name.toLowerCase());

              return (
                <div key={event.event_id} className="flex items-center gap-2 px-3 py-2">
                  <span className="font-sans text-[11px] text-muted-foreground w-4 shrink-0">{idx + 1}</span>

                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <input
                      value={event.event_group ?? ""}
                      onChange={(e) => updateEvent(event.event_id, "event_group", e.target.value)}
                      placeholder="Group (optional)"
                      className="w-32 h-8 rounded-lg border border-[#E8E0D8] bg-white px-2 font-sans text-xs outline-none focus:border-[hsl(43,75%,50%)]"
                    />
                    <input
                      value={event.event_name}
                      onChange={(e) => updateEvent(event.event_id, "event_name", e.target.value)}
                      placeholder="Event name"
                      className={`flex-1 min-w-0 h-8 rounded-lg border bg-white px-2 font-sans text-xs outline-none ${
                        isBlank || isDuplicate
                          ? "border-red-300 focus:border-red-400"
                          : "border-[#E8E0D8] focus:border-[hsl(43,75%,50%)]"
                      }`}
                    />
                  </div>

                  {confirmingId === event.event_id ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => { removeEvent(event.event_id); setConfirmingId(null); }}
                        className="font-sans text-[11px] font-semibold px-2 py-1 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors"
                      >
                        Remove
                      </button>
                      <button
                        onClick={() => setConfirmingId(null)}
                        className="font-sans text-[11px] px-2 py-1 rounded-lg border border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6] transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmingId(event.event_id)}
                      title="Remove event"
                      className="p-1.5 rounded-lg hover:bg-red-50 transition-colors text-muted-foreground hover:text-red-500 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="border-t border-[#E8E0D8] px-3 py-2">
          <button
            onClick={addEvent}
            className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[hsl(43,75%,40%)] hover:text-[hsl(43,75%,30%)] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" /> Add event
          </button>
        </div>
      </div>

      {/* Validation */}
      {blankCount > 0 && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2">
          <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
          <p className="font-sans text-xs text-red-600">
            {blankCount} event{blankCount !== 1 ? "s need" : " needs"} a name.
          </p>
        </div>
      )}
      {duplicateNames.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2">
          <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
          <p className="font-sans text-xs text-red-600">
            Duplicate event name{duplicateNames.length !== 1 ? "s" : ""}: <b>{duplicateNames.join(", ")}</b>.
            Give each event a distinct name so columns can be told apart.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="font-sans text-[11px] text-muted-foreground">
          Changes save to your invitation automatically.
        </p>
        <button
          onClick={onContinue}
          disabled={!canContinue}
          className="font-sans text-xs font-semibold px-4 py-1.5 rounded-full text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}
        >
          Continue to CSV →
        </button>
      </div>
    </div>
  );
}

// ── Step 2: CSV Import Panel ──────────────────────────────────────────────────

function CsvImportPanel({
  events,
  existingCount,
  existingNames,
  importing,
  onImport,
  addEvent,
  updateEvent,
  removeEvent,
}: {
  events: WeddingEvent[];
  /** How many guests are already on the list. */
  existingCount: number;
  /** nameKey() of every guest already on the list. */
  existingNames: Set<string>;
  importing: boolean;
  onImport: (result: CsvImportResult, mode: ImportMode, skipExisting: boolean) => void;
  addEvent: () => void;
  updateEvent: (eventId: string, field: keyof WeddingEvent, value: string) => void;
  removeEvent: (eventId: string) => void;
}) {
  const [step, setStep] = useState<"events" | "csv">("events");
  const [dragging, setDragging] = useState(false);
  const [parsed, setParsed] = useState<CsvImportResult | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [fileName, setFileName] = useState("");
  // Adding is the safe default: replacing kills every link already sent.
  const [mode, setMode] = useState<ImportMode>("append");
  const [skipExisting, setSkipExisting] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  // Events are the mapping targets. If the user goes back and renames, adds or
  // removes an event, any stale event_id in the mapping would silently import
  // seats against an event that no longer exists — so re-suggest from scratch.
  const eventSignature = events.map((e) => `${e.event_id}:${e.event_name}`).join("|");
  useEffect(() => {
    setParsed((current) => {
      if (current) setMapping(suggestMapping(current.headers, events));
      return current;
    });
    // `events` is intentionally read fresh; eventSignature is the change trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventSignature]);

  const processFile = async (file: File) => {
    try {
      const text = /\.xlsx$/i.test(file.name) ? await xlsxToCsv(file) : await file.text();
      const result = parseGuestCsv(text, events);
      setFileName(file.name);
      setParsed(result);
      setMapping(result.mapping);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't read that file");
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  const reset = () => {
    setParsed(null);
    setMapping({});
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
  };

  /** Assigning an event already used elsewhere releases the other column. */
  const setColumn = (header: string, value: string) => {
    setMapping((prev) => {
      const next = { ...prev, [header]: value };
      if (value !== SKIP_COLUMN) {
        for (const h of Object.keys(next)) {
          if (h !== header && next[h] === value) next[h] = SKIP_COLUMN;
        }
      }
      return next;
    });
  };

  // ── Derived validation state ──────────────────────────────────────────────
  const nameHeader = getNameHeader(mapping);
  const eventHeaders = parsed ? getEventHeaders(parsed.headers, mapping) : [];
  const duplicateEventIds = getDuplicateEventIds(mapping);
  const namedRowCount = parsed ? countNamedRows(parsed.rows, nameHeader) : 0;
  const skippedRowCount = (parsed?.rows.length ?? 0) - namedRowCount;
  const unmappedEvents = events.filter(
    (e) => !Object.values(mapping).includes(e.event_id)
  );

  const errors: string[] = [];
  if (parsed) {
    if (!nameHeader) errors.push("Pick which column holds the guest's name.");
    if (eventHeaders.length === 0) errors.push("Map at least one column to an event.");
    if (duplicateEventIds.length > 0) errors.push("Two columns point at the same event.");
    if (namedRowCount === 0 && nameHeader) errors.push("No rows have a name in that column.");
  }
  // Existing list → the user chooses add vs replace; empty list → plain import.
  const hasGuests = existingCount > 0;
  const append = hasGuests && mode === "append";
  const alreadyListed = parsed && nameHeader && append
    ? parsed.rows.filter((r) => {
        const n = (r.cells[nameHeader] ?? "").trim();
        return n !== "" && existingNames.has(nameKey(n));
      }).length
    : 0;
  const importCount = namedRowCount - (skipExisting ? alreadyListed : 0);
  const canImport = parsed !== null && errors.length === 0 && importCount > 0 && !importing;

  const eventLabel = (e: WeddingEvent) =>
    e.event_group && e.event_group !== e.event_name
      ? `${e.event_group} — ${e.event_name}`
      : e.event_name;

  if (step === "events") {
    return (
      <EventSetupStep
        events={events}
        addEvent={addEvent}
        updateEvent={updateEvent}
        removeEvent={removeEvent}
        onContinue={() => setStep("csv")}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Events recap — the mapping targets, one click from being edited */}
      <div className="flex items-center gap-2 rounded-lg bg-[#FDFBF7] border border-[#E8E0D8] px-3 py-2">
        <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
          {events.map((e) => (
            <span key={e.event_id} className="inline-block px-1.5 py-0.5 rounded-full bg-[hsl(43,75%,50%)]/10 text-[hsl(43,75%,40%)] text-[10px] font-medium">
              {e.event_name}
            </span>
          ))}
        </div>
        <button
          onClick={() => setStep("events")}
          className="font-sans text-xs text-muted-foreground hover:text-[hsl(43,75%,40%)] shrink-0"
        >
          Edit events
        </button>
      </div>

      {/* Drop zone */}
      {!parsed && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
            dragging ? "border-[hsl(43,75%,50%)] bg-[hsl(43,75%,50%)]/5" : "border-[#E8E0D8] hover:border-[hsl(43,75%,50%)]/40"
          }`}
        >
          <Upload className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
          <p className="font-sans text-sm text-[hsl(25,30%,20%)] font-medium">Drop your Excel (.xlsx) or CSV here</p>
          <p className="font-sans text-xs text-muted-foreground mt-1">
            or click to browse · any column layout works — you&apos;ll map them next
          </p>
          <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) processFile(f); }} />
        </div>
      )}

      {!parsed && (
        <a
          href={withBasePath("/Invite-Format.xlsx")}
          download
          className="inline-flex items-center gap-1.5 font-sans text-xs text-[hsl(43,75%,40%)] hover:underline"
        >
          <Download className="h-3.5 w-3.5" /> Download sample sheet (Invite-Format.xlsx)
        </a>
      )}

      {/* Format hint */}
      {!parsed && (
        <div className="rounded-lg bg-[#FDFBF7] border border-[#E8E0D8] p-3">
          <p className="font-sans text-[11px] text-muted-foreground font-semibold mb-1 uppercase tracking-wide">What the cells can say</p>
          <p className="font-sans text-[11px] text-muted-foreground">
            <b>Family</b> = {DEFAULT_FAMILY_SEAT_COUNT} seats · <b>a number</b> = exact seats ·
            {" "}<b>Y</b> = 1 seat · <b>-</b>, <b>N</b> or blank = not invited
          </p>
          <p className="font-sans text-[11px] text-muted-foreground mt-1">
            Column names don&apos;t have to match your events — extra columns like serial
            numbers or phone can simply be skipped.
          </p>
        </div>
      )}

      <AnimatePresence>
        {parsed && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
            {/* File bar */}
            <div className="flex items-center gap-2 rounded-lg bg-[#FDFBF7] border border-[#E8E0D8] px-3 py-2">
              <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="font-sans text-xs text-[hsl(25,30%,12%)] font-medium truncate flex-1">{fileName}</span>
              <span className="font-sans text-xs text-muted-foreground">
                {parsed.rows.length} row{parsed.rows.length !== 1 ? "s" : ""} · {parsed.headers.length} columns
              </span>
              <button onClick={reset} className="font-sans text-xs text-muted-foreground hover:text-red-500">Change file</button>
            </div>

            {/* ── Column mapping ──────────────────────────────────────────── */}
            <div className="rounded-xl border border-[#E8E0D8] overflow-hidden">
              <div className="bg-[#FDFBF7] border-b border-[#E8E0D8] px-3 py-2">
                <span className="font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">Map your columns</span>
                <p className="font-sans text-[11px] text-muted-foreground mt-0.5">
                  We guessed from the headers — change anything that&apos;s wrong.
                </p>
              </div>

              <div className="divide-y divide-[#E8E0D8]">
                {parsed.headers.map((header) => {
                  const value = mapping[header] ?? SKIP_COLUMN;
                  const isDuplicate = duplicateEventIds.includes(value);
                  const sample = parsed.rows
                    .map((r) => r.cells[header]?.trim())
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(" · ");

                  return (
                    <div key={header} className="flex items-center gap-3 px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <p className={`font-sans text-xs font-medium truncate ${value === SKIP_COLUMN ? "text-muted-foreground" : "text-[hsl(25,30%,12%)]"}`}>
                          {header}
                        </p>
                        <p className="font-mono text-[10px] text-muted-foreground truncate">
                          {sample || "— empty —"}
                        </p>
                      </div>

                      <select
                        value={value}
                        onChange={(e) => setColumn(header, e.target.value)}
                        className={`h-8 rounded-lg border bg-white px-2 font-sans text-xs outline-none max-w-[190px] ${
                          isDuplicate ? "border-red-300 text-red-600" :
                          value === SKIP_COLUMN ? "border-[#E8E0D8] text-muted-foreground" :
                          "border-[hsl(43,75%,50%)]/50 text-[hsl(25,30%,12%)]"
                        }`}
                      >
                        <option value={SKIP_COLUMN}>Skip this column</option>
                        <option value={NAME_COLUMN}>Guest name</option>
                        {events.length > 0 && (
                          <optgroup label="Events">
                            {events.map((e) => (
                              <option key={e.event_id} value={e.event_id}>{eventLabel(e)}</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Warnings */}
            {unmappedEvents.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="font-sans text-xs text-amber-700">
                  No column mapped to: <b>{unmappedEvents.map(eventLabel).join(", ")}</b>.
                  Guests will be imported with 0 seats for {unmappedEvents.length === 1 ? "it" : "those"}.
                </p>
              </div>
            )}
            {skippedRowCount > 0 && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="font-sans text-xs text-amber-700">
                  <b>{skippedRowCount}</b> row{skippedRowCount !== 1 ? "s have" : " has"} no name and will be skipped.
                </p>
              </div>
            )}
            {errors.map((err) => (
              <div key={err} className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2">
                <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                <p className="font-sans text-xs text-red-600">{err}</p>
              </div>
            ))}

            {/* ── Add to the list, or replace it ─────────────────────────── */}
            {hasGuests && (
              <fieldset className="rounded-xl border border-[#E8E0D8] p-3 space-y-2">
                <legend className="px-1 font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">
                  You already have {existingCount} guest{existingCount !== 1 ? "s" : ""}
                </legend>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="radio" name="import-mode" checked={mode === "append"} onChange={() => setMode("append")} className="mt-0.5" />
                  <span className="font-sans text-xs">
                    <b>Add to my list</b>
                    <span className="block text-muted-foreground">Existing guests, their links and RSVPs stay as they are.</span>
                  </span>
                </label>
                {mode === "append" && alreadyListed > 0 && (
                  <label className="ml-6 flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} className="mt-0.5" />
                    <span className="font-sans text-xs">
                      Skip {alreadyListed} name{alreadyListed !== 1 ? "s" : ""} already on the list
                      <span className="block text-muted-foreground">
                        {skipExisting ? "Only new names are added." : "They'll be added again as separate guests with their own links."}
                      </span>
                    </span>
                  </label>
                )}
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} className="mt-0.5" />
                  <span className="font-sans text-xs">
                    <b>Replace the whole list</b>
                    <span className="block text-red-600">Every link already sent stops working and all RSVPs so far are lost.</span>
                  </span>
                </label>
              </fieldset>
            )}

            {/* ── Preview ─────────────────────────────────────────────────── */}
            <div className="rounded-xl border border-[#E8E0D8] overflow-hidden">
              <div className="bg-[#FDFBF7] border-b border-[#E8E0D8] px-3 py-2 flex items-center justify-between">
                <span className="font-sans text-xs font-semibold text-[hsl(25,30%,12%)]">
                  Preview — {importCount} guest{importCount !== 1 ? "s" : ""} will be {append ? "added" : "imported"}
                </span>
                <div className="flex items-center gap-2">
                  <button onClick={reset} className="font-sans text-xs text-muted-foreground hover:text-red-500">Clear</button>
                  <button
                    onClick={() => onImport({ ...parsed, mapping }, append ? "append" : "replace", append && skipExisting)}
                    disabled={!canImport}
                    className="font-sans text-xs font-semibold px-3 py-1 rounded-full text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}
                  >
                    {append ? `Add ${importCount} guests →` : hasGuests ? `Replace with ${importCount} guests →` : `Import ${importCount} guests →`}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-sans">
                  <thead>
                    <tr className="border-b border-[#E8E0D8]">
                      <th className="text-left px-3 py-2 text-muted-foreground font-medium">
                        {nameHeader ?? <span className="text-red-500">No name column</span>}
                      </th>
                      {eventHeaders.map((h) => (
                        <th key={h} className="text-center px-2 py-2 font-medium text-muted-foreground">
                          {events.find((e) => e.event_id === mapping[h])?.event_name ?? h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.slice(0, 8).map((row, i) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-[#FDFBF7]"}>
                        <td className="px-3 py-1.5 font-medium text-[hsl(25,30%,12%)]">
                          {nameHeader
                            ? row.cells[nameHeader] || <span className="text-red-400 italic">(skipped)</span>
                            : <span className="text-muted-foreground/40">—</span>}
                        </td>
                        {eventHeaders.map((h) => {
                          const seats = parseSeatCell(row.cells[h] ?? "");
                          return (
                            <td key={h} className="text-center px-2 py-1.5">
                              {seats > 0 ? (
                                <span className="inline-block px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                                  {seats}
                                </span>
                              ) : <span className="text-muted-foreground/40">—</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {parsed.rows.length > 8 && (
                      <tr><td colSpan={eventHeaders.length + 1} className="px-3 py-1.5 text-muted-foreground text-center italic">
                        +{parsed.rows.length - 8} more…
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Guest Row / Edit Panel ────────────────────────────────────────────────────

function GuestRow({
  guest,
  events,
  wedding,
  uid,
  live,
  onDelete,
}: {
  guest: Guest;
  events: WeddingEvent[];
  wedding: WeddingData;
  uid: string;
  live: GuestLiveTarget;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState({ ...guest });
  const [saving, setSaving] = useState(false);

  const magicLink = buildMagicLink(wedding.slug || "demo", guest);

  const handleSave = async () => {
    setSaving(true);
    // invited_events is deprecated — it's always derivable from event_seats.
    // We no longer compute and store it to eliminate the redundant field.
    // New link_key = new link: the old one stops working and cached copies are dropped.
    const updated: Guest = { ...editing, link_key: newLinkKey() };

    try {
      // Private + public copy of only THIS guest, in one batch.
      // Passing the old guest removes its public doc if the id changed.
      await saveGuest(uid, updated, live, guest);
      await bumpReport(live.slug, guest, updated);
      setExpanded(false);
    } catch (e) {
      console.error("Guest save failed", e);
      alert("Couldn't save this guest. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const totalSeats = Object.values(guest.event_seats).reduce((a, b) => a + b, 0);

  return (
    <div className="rounded-xl border border-[#E8E0D8] overflow-hidden bg-white">
      {/* Summary row */}
      <div className="px-3 py-2.5 flex items-center gap-3">
        <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
          style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}>
          {guest.name.charAt(0).toUpperCase()}
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-sans text-sm font-semibold text-[hsl(25,30%,12%)] truncate">{guest.name}</p>
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            {events.filter(e => (guest.event_seats[e.event_id] ?? 0) > 0).map(e => (
              <span key={e.event_id} className="inline-block px-1.5 py-0.5 rounded-full bg-[hsl(43,75%,50%)]/10 text-[hsl(43,75%,40%)] text-[10px] font-medium">
                {e.event_group || e.event_name} ×{guest.event_seats[e.event_id]}
              </span>
            ))}
            {totalSeats === 0 && <span className="text-[10px] text-muted-foreground italic">No events assigned</span>}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <RsvpPill status={guest.rsvp_status} />
          <CopyBtn text={magicLink} />
          {guest.phone_number && (
            <a
              href={buildWhatsAppUrl(guest.phone_number, `Hi ${guest.name}! You're invited 🎊 Open your personalised invitation: ${magicLink}`)}
              target="_blank" rel="noopener noreferrer"
              className="p-1.5 rounded-lg hover:bg-green-50 transition-colors text-muted-foreground hover:text-green-600"
              title="Send via WhatsApp"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </a>
          )}
          <button onClick={onDelete} className="p-1.5 rounded-lg hover:bg-red-50 transition-colors text-muted-foreground hover:text-red-500">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          {/* Re-copy the guest on open: the form was frozen at first render, before
              live RSVPs arrived, so saving it overwrote the guest's real answer. */}
          <button onClick={() => { if (!expanded) setEditing({ ...guest }); setExpanded(!expanded); }} className="p-1.5 rounded-lg hover:bg-[#F5EFE6] transition-colors text-muted-foreground">
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Edit panel */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-[#E8E0D8] p-3 space-y-3 bg-[#FDFBF7]">
              {/* Name & Phone */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1 block">Name</label>
                  <input
                    value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full h-8 rounded-lg border border-[#E8E0D8] bg-white px-2 font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)]"
                  />
                </div>
                <div>
                  <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1 block">Phone (for WhatsApp)</label>
                  <input
                    value={editing.phone_number ?? ""} onChange={(e) => setEditing({ ...editing, phone_number: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full h-8 rounded-lg border border-[#E8E0D8] bg-white px-2 font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)]"
                  />
                </div>
              </div>

              {/* Per-event seat counts */}
              <div>
                <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2 block">Event Invitations (seats)</label>
                <div className="grid grid-cols-2 gap-2">
                  {events.map((event) => (
                    <div key={event.event_id} className="flex items-center gap-2 rounded-lg border border-[#E8E0D8] bg-white px-2 py-1.5">
                      <div className="flex-1 min-w-0">
                        <p className="font-sans text-xs font-medium text-[hsl(25,30%,12%)] truncate">{event.event_group || event.event_name}</p>
                        <p className="font-sans text-[10px] text-muted-foreground truncate">{event.event_name}</p>
                      </div>
                      <input
                        type="number" min={0} max={20}
                        value={editing.event_seats[event.event_id] ?? 0}
                        onChange={(e) => setEditing(prev => ({
                          ...prev,
                          event_seats: { ...prev.event_seats, [event.event_id]: parseInt(e.target.value) || 0 }
                        }))}
                        className="w-12 h-7 rounded border border-[#E8E0D8] text-center font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Custom note */}
              <div>
                <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1 block">Personal Note (optional)</label>
                <textarea
                  value={editing.custom_note ?? ""}
                  onChange={(e) => setEditing({ ...editing, custom_note: e.target.value })}
                  placeholder="A personal message to this guest..."
                  rows={2}
                  className="w-full rounded-lg border border-[#E8E0D8] bg-white px-2 py-1.5 font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)] resize-none"
                />
              </div>

              {/* RSVP override */}
              <div>
                <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1 block">RSVP Status</label>
                <select
                  value={editing.rsvp_status}
                  onChange={(e) => setEditing({ ...editing, rsvp_status: e.target.value as Guest["rsvp_status"] })}
                  className="w-full h-8 rounded-lg border border-[#E8E0D8] bg-white px-2 font-sans text-sm outline-none"
                >
                  <option value="Pending">Pending</option>
                  <option value="Accepted">Accepted</option>
                  <option value="Declined">Declined</option>
                </select>
              </div>

              {/* Magic link display */}
              <div className="rounded-lg bg-white border border-[#E8E0D8] p-2 flex items-center gap-2">
                <span className="font-mono text-[10px] text-muted-foreground truncate flex-1">{magicLink}</span>
                <CopyBtn text={magicLink} />
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2">
                <button onClick={() => setExpanded(false)} className="font-sans text-xs px-3 py-1.5 rounded-lg border border-[#E8E0D8] text-muted-foreground hover:bg-white transition-colors">
                  Cancel
                </button>
                <button
                  onClick={handleSave} disabled={saving}
                  className="font-sans text-xs font-semibold px-4 py-1.5 rounded-lg text-white disabled:opacity-60 transition-all"
                  style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}
                >
                  {saving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Add Guest Modal ───────────────────────────────────────────────────────────

function AddGuestModal({
  events,
  wedding,
  uid,
  live,
  onClose,
  existingGuestSlugs,
}: {
  events: WeddingEvent[];
  wedding: WeddingData;
  uid: string;
  live: GuestLiveTarget;
  onClose: () => void;
  existingGuestSlugs: Set<string>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [seats, setSeats] = useState<Record<string, number>>(
    Object.fromEntries(events.map((e) => [e.event_id, 0]))
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);

    const guest: Guest = {
      guest_id: crypto.randomUUID(),
      wedding_id: wedding.wedding_id,
      name: name.trim(),
      // No undefined values: Firestore rejects them.
      ...(phone.trim() && { phone_number: phone.trim() }),
      guest_token: crypto.randomUUID(),
      guest_slug: generateGuestSlug(name.trim(), existingGuestSlugs),
      link_key: newLinkKey(),
      event_seats: seats,
      // invited_events omitted — deprecated field, always derivable from event_seats
      rsvp_status: "Pending",
      created_at: new Date().toISOString(),
      imported_via: "manual",
    };

    // Private + public copy of only this guest, in one batch — not a full publishGuestList
    await saveGuest(uid, guest, live);
    await bumpReport(live.slug, undefined, guest);

    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-2xl border border-[#E8E0D8] shadow-2xl w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg text-[hsl(25,30%,12%)]">Add Guest</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-[#F5EFE6] transition-colors"><X className="h-4 w-4 text-muted-foreground" /></button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1 block">Full Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Guest name" className="w-full h-9 rounded-lg border border-[#E8E0D8] px-3 font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)]" />
          </div>
          <div className="col-span-2">
            <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1 block">Phone (WhatsApp)</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full h-9 rounded-lg border border-[#E8E0D8] px-3 font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)]" />
          </div>
        </div>

        <div>
          <label className="font-sans text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2 block">Events (seats per event)</label>
          <div className="space-y-1.5">
            {events.map((event) => (
              <div key={event.event_id} className="flex items-center gap-3 rounded-lg border border-[#E8E0D8] px-3 py-2">
                <span className="font-sans text-sm flex-1">{event.event_group || event.event_name}</span>
                <input
                  type="number" min={0} max={20}
                  value={seats[event.event_id] ?? 0}
                  onChange={(e) => setSeats(prev => ({ ...prev, [event.event_id]: parseInt(e.target.value) || 0 }))}
                  className="w-16 h-7 rounded border border-[#E8E0D8] text-center font-sans text-sm outline-none focus:border-[hsl(43,75%,50%)]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="font-sans text-sm px-4 py-2 rounded-xl border border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6] transition-colors">Cancel</button>
          <button
            onClick={handleSave} disabled={saving || !name.trim()}
            className="font-sans text-sm font-semibold px-5 py-2 rounded-xl text-white disabled:opacity-50 transition-all"
            style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}
          >
            {saving ? "Saving…" : "Add Guest"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function GuestsPage() {
  // Customer selection and wedding data come from shared contexts — no redundant Firestore reads
  const { selectedCustomerId, selectedCustomer } = useCustomer();
  const { wedding, addEvent, updateEvent, removeEvent } = useWedding();

  const [rawGuests, setGuests] = useState<Guest[]>([]);
  const [publicRsvps, setPublicRsvps] = useState<Map<string, RsvpState>>(new Map());
  // Overlay live RSVP responses (written to the public doc) onto the private list
  const guests = useMemo(
    () => rawGuests.map((g) => {
      const r = publicRsvps.get(g.guest_id);
      return r && r.rsvp_status !== "Pending" ? { ...g, ...r } : g;
    }),
    [rawGuests, publicRsvps]
  );
  const [guestsLoading, setGuestsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"All" | Guest["rsvp_status"]>("All");
  const [showImport, setShowImport] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [resyncing, setResyncing] = useState(false);

  // Realtime guest listener (private collection — source of truth)
  // Which customer / slug the loaded data belongs to, so the report repair
  // below never mixes one customer's guests into another's report mid-switch.
  const [guestsOwner, setGuestsOwner] = useState<string | null>(null);
  const [rsvpsSlug, setRsvpsSlug] = useState<string | null>(null);
  const [report, setReport] = useState<WeddingReport | null>(null);

  useEffect(() => {
    if (!selectedCustomerId) return;
    const unsub = subscribeToGuests(selectedCustomerId, (g) => {
      setGuests(g);
      setGuestsOwner(selectedCustomerId);
      setGuestsLoading(false);
    });
    return unsub;
  }, [selectedCustomerId]);

  useEffect(() => {
    const slug = wedding?.slug?.trim();
    if (!slug) return;
    const unsubRsvps = subscribeToPublicRsvps(slug, (m) => {
      setPublicRsvps(m);
      setRsvpsSlug(slug);
    });
    const unsubReport = subscribeToReport(slug, setReport);
    return () => { unsubRsvps(); unsubReport(); };
  }, [wedding?.slug]);

  // Self-heal the stored report: this page already holds the true list (private
  // guests + live RSVPs), so if the report's counters drifted (a +1/-1 write
  // that failed or raced), overwrite them. No extra reads; writes only on a mismatch.
  useEffect(() => {
    const slug = wedding?.slug?.trim();
    if (!slug || !report || report.final || report.slug !== slug) return;
    if (report.customer_id !== selectedCustomerId || guestsOwner !== selectedCustomerId || rsvpsSlug !== slug) return;
    const counts = countGuests(guests);
    if (reportMatches(report, counts)) return;
    // Wait out multi-step saves (private write → public write → increment).
    const t = setTimeout(() => saveReport(slug, counts).catch(console.warn), 1500);
    return () => clearTimeout(t);
  }, [report, guests, guestsOwner, rsvpsSlug, selectedCustomerId, wedding?.slug]);

  // ── Handlers ─────────────────────────────────────────────────────────────────

  const live: GuestLiveTarget = { slug: wedding?.slug, endDate: wedding?.end_date, syncMark: selectedCustomer?.guests_synced };

  /**
   * Run a change that touches many guests. Publish skips the guest sync while
   * guests_synced is set, so unset it meanwhile: if the change stops halfway,
   * the next Publish repairs the live list. Pass `fullSync` when `work` checks
   * every live guest doc, so the list counts as synced even if it didn't before.
   */
  const bulkGuestChange = async (work: () => Promise<void>, fullSync = false) => {
    if (!selectedCustomerId) return;
    const mark = guestsSyncMark(live.slug, live.endDate);
    if (live.syncMark) await updateCustomer(selectedCustomerId, { guests_synced: "" });
    await work();
    if (fullSync || live.syncMark === mark) await updateCustomer(selectedCustomerId, { guests_synced: mark });
  };

  /** Repair every live guest doc that differs from the private list (RSVPs are kept). */
  const handleResync = async () => {
    const slug = wedding?.slug?.trim();
    if (!selectedCustomerId || !slug) return;
    setResyncing(true);
    try {
      await bulkGuestChange(async () => {
        const synced = await publishGuestList(selectedCustomerId, slug, wedding?.end_date);
        await saveReport(slug, countGuests(synced));
      }, true);
      alert("All guest links are up to date.");
    } catch (e) {
      console.error("Re-sync failed", e);
      alert("The re-sync didn't finish. Please try again.");
    } finally {
      setResyncing(false);
    }
  };

  /**
   * CSV import.
   * - "append" (only offered when the list has guests): add the file's guests
   *   to the list. Existing guests, their links and RSVPs are untouched;
   *   optionally skip names already on the list.
   * - "replace" / empty list: clear both private + public, batch-write to
   *   private, then add them all to public.
   */
  const handleCsvImport = async (result: CsvImportResult, mode: ImportMode, skipExisting: boolean) => {
    if (!selectedCustomerId || !wedding) return;
    const append = mode === "append" && guests.length > 0;
    if (!append && guests.length > 0 && !confirm(
      `Replace all ${guests.length} guests with this file?\n\n` +
      "Every invite link you've already sent will stop working, and every RSVP received so far will be lost. " +
      "This cannot be undone.\n\nTo keep them, choose \"Add to my list\" instead."
    )) return;

    setImporting(true);
    try {
      let toImport = buildGuestsFromCsv(result.rows, result.mapping, wedding.wedding_id, result.headers);
      if (append && skipExisting) {
        const existing = new Set(guests.map((g) => nameKey(g.name)));
        toImport = toImport.filter((g) => !existing.has(nameKey(g.name)));
      }
      const slug = wedding.slug?.trim();

      if (append && toImport.length === 0) {
        alert("Everyone in this file is already on your list — nothing to add.");
        return;
      }
      await bulkGuestChange(async () => {
        // clearGuests also clears the public collection when slug is provided
        if (!append) await clearGuests(selectedCustomerId, slug || undefined);
        const kept = append ? guests : [];
        const taken = kept.map((g) => g.guest_slug).filter((s): s is string => !!s);
        const imported = await importGuests(selectedCustomerId, wedding.wedding_id, toImport, taken);
        if (slug) {
          // Only the new guests go public — nobody else's doc is read or rewritten.
          await addGuestsToPublic(slug, imported, wedding.end_date);
          await saveReport(slug, countGuests([...kept, ...imported])).catch(console.warn);
        }
      });
      setShowImport(false);
    } catch (e) {
      console.error("Import failed", e);
      alert("The import didn't finish. Check the guest list before importing again.");
    } finally {
      setImporting(false);
    }
  };

  /**
   * Delete a guest from BOTH collections atomically.
   * Previously only deleted from private — left orphans in the public collection.
   */
  const handleDelete = async (guest: Guest) => {
    if (!selectedCustomerId) return;
    await deleteGuest(selectedCustomerId, guest, live);
    await bumpReport(wedding?.slug, guest, undefined);
  };

  const handleClearAll = async () => {
    if (!selectedCustomerId || guests.length === 0) return;
    if (!confirm(`Delete all ${guests.length} guests? This cannot be undone.`)) return;
    await bulkGuestChange(async () => {
      await clearGuests(selectedCustomerId, wedding?.slug?.trim() ? wedding.slug : undefined);
      if (wedding?.slug?.trim()) await saveReport(wedding.slug, countGuests([])).catch(console.warn);
    });
  };

  const events = wedding?.events ?? [];
  const existingNames = useMemo(() => new Set(guests.map((g) => nameKey(g.name))), [guests]);

  // Links open only once the invite is published (the public guest docs exist).
  const linksLive = !!wedding?.published_at && !!wedding.slug?.trim();
  // Re-sync would push an unpublished link name or end date to every guest; Publish does that itself.
  const canResync = linksLive && selectedCustomer?.invitation_slug === wedding.slug.trim()
    && (selectedCustomer.end_date ?? "") === (wedding.end_date?.trim() ?? "");

  /** The imported sheet's own columns + every guest's personal link, as .xlsx. */
  const handleExport = () => {
    if (!wedding || !linksLive) return;
    const rows = buildLinksSheet(guests, events, (g) => buildMagicLink(wedding.slug, g));
    downloadXlsx(`${wedding.slug}-invite-links.xlsx`, "Guest List", rows);
  };

  // Filter & search (client-side — no extra Firestore reads)
  const filtered = guests.filter((g) => {
    const matchSearch = g.name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === "All" || g.rsvp_status === filterStatus;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: guests.length,
    pending: guests.filter((g) => g.rsvp_status === "Pending").length,
    accepted: guests.filter((g) => g.rsvp_status === "Accepted").length,
    declined: guests.filter((g) => g.rsvp_status === "Declined").length,
    totalSeats: guests.reduce(
      (sum, g) => sum + Math.max(...Object.values(g.event_seats ?? {}), 0),
      0
    ),
  };

  if (guestsLoading || !selectedCustomerId || !wedding) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 rounded-full border-4 animate-spin" style={{ borderColor: "hsl(43,75%,50%)", borderTopColor: "transparent" }} />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl text-[hsl(25,30%,12%)]">Guest List</h1>
          <p className="font-sans text-sm text-muted-foreground mt-0.5">
            {guests.length} guests · {stats.totalSeats} total seats across all events
          </p>
          {guests.length > 0 && !linksLive && (
            <p className="font-sans text-xs text-amber-700 mt-1">
              Not published yet: guest links won&apos;t open. Publish from My Invitation to send or export them.
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {guests.length > 0 && (
            <button onClick={handleClearAll} className="font-sans text-xs px-3 py-2 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 transition-colors flex items-center gap-1.5">
              <Trash2 className="h-3.5 w-3.5" /> Clear All
            </button>
          )}
          <button
            onClick={() => setShowImport(!showImport)}
            className={`font-sans text-xs px-3 py-2 rounded-xl border flex items-center gap-1.5 transition-colors ${showImport ? "border-[hsl(43,75%,50%)] bg-[hsl(43,75%,50%)]/5 text-[hsl(43,75%,40%)]" : "border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6]"}`}
          >
            <Upload className="h-3.5 w-3.5" /> Import Excel / CSV
          </button>
          {guests.length > 0 && (
            <button
              onClick={handleExport}
              disabled={!linksLive}
              title={linksLive ? "Download every guest's personal link as Excel" : "Publish the invitation first. Links don't open until then."}
              className="font-sans text-xs px-3 py-2 rounded-xl border border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6] transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-3.5 w-3.5" /> Export links
            </button>
          )}
          {guests.length > 0 && linksLive && (
            <button
              onClick={handleResync}
              disabled={!canResync || resyncing}
              title={canResync ? "Use this if a guest's link shows old details. Rewrites every live guest link; RSVPs are kept." : "The link name or end date changed. Press Publish instead: it updates every guest."}
              className="font-sans text-xs px-3 py-2 rounded-xl border border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6] transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resyncing ? "animate-spin" : ""}`} /> {resyncing ? "Re-syncing…" : "Re-sync guests"}
            </button>
          )}
          <button
            onClick={() => setShowAddModal(true)}
            className="font-sans text-xs font-semibold px-3 py-2 rounded-xl text-white flex items-center gap-1.5 transition-all hover:opacity-90"
            style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}
          >
            <Plus className="h-3.5 w-3.5" /> Add Guest
          </button>
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Total Guests" value={stats.total} color="hsl(43,75%,40%)" />
        <StatCard label="Pending" value={stats.pending} color="hsl(43,80%,45%)" />
        <StatCard label="Accepted" value={stats.accepted} color="hsl(145,50%,40%)" />
        <StatCard label="Declined" value={stats.declined} color="hsl(0,65%,50%)" />
      </div>

      {/* CSV Import */}
      <AnimatePresence>
        {showImport && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-[#E8E0D8] bg-white p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-sans text-sm font-semibold text-[hsl(25,30%,12%)]">Import from Excel or CSV</h3>
                {importing && <span className="font-sans text-xs text-muted-foreground animate-pulse">Importing…</span>}
              </div>
              {wedding ? (
                <CsvImportPanel
                  events={events}
                  existingCount={guests.length}
                  existingNames={existingNames}
                  importing={importing}
                  onImport={handleCsvImport}
                  addEvent={addEvent}
                  updateEvent={updateEvent}
                  removeEvent={removeEvent}
                />
              ) : (
                <p className="font-sans text-sm text-muted-foreground">Load your invitation first to match event columns.</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* No events warning */}
      {wedding && events.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          <p className="font-sans text-sm text-amber-700">Add events to your invitation first so you can assign guests to them.</p>
        </div>
      )}

      {/* Search & Filter */}
      {guests.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-1 min-w-[200px] rounded-xl border border-[#E8E0D8] bg-white px-3 h-9">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guests…"
              className="flex-1 font-sans text-sm outline-none bg-transparent"
            />
            {search && <button onClick={() => setSearch("")}><X className="h-3 w-3 text-muted-foreground hover:text-red-400" /></button>}
          </div>
          {(["All", "Pending", "Accepted", "Declined"] as const).map((s) => (
            <button
              key={s} onClick={() => setFilterStatus(s)}
              className={`font-sans text-xs px-3 py-1.5 rounded-full border transition-colors ${filterStatus === s ? "border-[hsl(43,75%,50%)] bg-[hsl(43,75%,50%)]/10 text-[hsl(43,75%,40%)] font-medium" : "border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6]"}`}
            >
              {s} {s !== "All" ? `(${stats[s.toLowerCase() as keyof typeof stats]})` : ""}
            </button>
          ))}
        </div>
      )}

      {/* Guest list */}
      {guests.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
            style={{ background: "hsl(43,75%,50%,0.08)", border: "1px solid hsl(43,75%,50%,0.2)" }}>
            <Users className="h-8 w-8" style={{ color: "hsl(43,75%,50%)" }} />
          </div>
          <h3 className="font-display text-xl text-[hsl(25,30%,12%)] mb-1">No guests yet</h3>
          <p className="font-sans text-sm text-muted-foreground max-w-xs">Import your Excel/CSV or add guests manually to get started.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 font-sans text-sm text-muted-foreground">No guests match your filter.</div>
      ) : (
        <div className="space-y-2">
          {filtered.map((guest) => (
            <GuestRow
              key={guest.guest_id}
              guest={guest}
              events={events}
              wedding={wedding!}
              uid={selectedCustomerId}
              live={live}
              onDelete={() => handleDelete(guest)}
            />
          ))}
        </div>
      )}

      {/* Add guest modal */}
      <AnimatePresence>
        {showAddModal && wedding && (
          <AddGuestModal
            events={events}
            wedding={wedding}
            uid={selectedCustomerId}
            live={live}
            onClose={() => setShowAddModal(false)}
            existingGuestSlugs={new Set(guests.map((g) => g.guest_slug).filter((s): s is string => !!s))}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
