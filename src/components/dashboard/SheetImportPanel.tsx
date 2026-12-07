"use client";

/**
 * "Fill from form" (admin only) — upload the couple's filled-in
 * Customer-Details-Form.xlsx and the invitation draft is filled from its
 * "Invite Details" tab (see src/lib/invitationSheet.ts).
 *
 * Flow: pick file → preview (changes / check these / must fix) → Apply.
 * Apply re-reads the form against the latest draft, saves the draft (same
 * debounced save as manual edits) and the customer's contact details.
 * Nothing is published; photos are uploaded in the editor as before.
 */

import { useRef, useState } from "react";
import { FileSpreadsheet, Download, Upload, AlertCircle, AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useWedding } from "@/contexts/WeddingContext";
import { useCustomer } from "@/contexts/CustomerContext";
import { updateCustomer } from "@/lib/customerService";
import { readXlsxSheets } from "@/lib/xlsxToCsv";
import { applyInvitationSheet, type SheetData, type SheetImportResult } from "@/lib/invitationSheet";
import { withBasePath } from "@/lib/basePath";

const TONES = {
  error: { box: "bg-red-50 border-red-200 text-red-700", Icon: AlertCircle, title: "Fix these in the form and upload again" },
  warn: { box: "bg-amber-50 border-amber-200 text-amber-800", Icon: AlertTriangle, title: "Check these" },
  ok: { box: "bg-[#FDFBF7] border-[#E8E0D8] text-[hsl(25,30%,20%)]", Icon: CheckCircle2, title: "Will be filled in" },
};

function MessageList({ items, tone }: { items: string[]; tone: keyof typeof TONES }) {
  const { box, Icon, title } = TONES[tone];
  return (
    <div className={`rounded-lg border p-3 ${box}`}>
      <p className="font-sans text-xs font-semibold flex items-center gap-1.5 mb-1.5">
        <Icon className="h-3.5 w-3.5" /> {title} ({items.length})
      </p>
      <ul className="font-sans text-[11px] leading-relaxed space-y-0.5 max-h-56 overflow-y-auto list-disc pl-4">
        {items.map((t, i) => <li key={i}>{t}</li>)}
      </ul>
    </div>
  );
}

export default function SheetImportPanel() {
  const { wedding, replaceWedding } = useWedding();
  const { isAdmin, selectedCustomerId } = useCustomer();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<SheetData[] | null>(null);
  const [preview, setPreview] = useState<SheetImportResult | null>(null);
  const [readError, setReadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string[] | null>(null); // warnings left after applying

  if (!isAdmin || !wedding) return null;

  const reset = () => {
    setFileName(""); setSheets(null); setPreview(null); setReadError(""); setDone(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const pickFile = async (file: File) => {
    reset();
    setFileName(file.name);
    if (!/\.xlsx$/i.test(file.name)) {
      setReadError("Please upload the .xlsx form. If it's in Google Sheets, use File → Download → Microsoft Excel (.xlsx).");
      return;
    }
    try {
      const read = await readXlsxSheets(file);
      setSheets(read);
      setPreview(applyInvitationSheet(read, wedding));
    } catch (e) {
      setReadError(e instanceof Error ? e.message : "Couldn't read that file.");
    }
  };

  const apply = async () => {
    if (!sheets) return;
    // Re-run against the latest draft so edits made since the preview aren't lost.
    const result = applyInvitationSheet(sheets, wedding);
    if (result.errors.length) { setPreview(result); return; }
    setSaving(true);
    replaceWedding(result.wedding);
    const warnings = [...result.warnings];
    try {
      if (selectedCustomerId && Object.keys(result.customer).length) {
        await updateCustomer(selectedCustomerId, result.customer);
      }
    } catch (e) {
      warnings.unshift(`Invitation filled in, but the customer's contact details couldn't be saved: ${e instanceof Error ? e.message : "error"}`);
    }
    setSaving(false);
    setSheets(null); setPreview(null);
    setDone(warnings);
  };

  return (
    <div className="rounded-2xl border border-[#E8E0D8] bg-white overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E8E0D8]/60"
        style={{ background: "linear-gradient(to right, #FDFBF7, #fff)" }}>
        <FileSpreadsheet className="h-4 w-4 shrink-0" style={{ color: "hsl(43,75%,50%)" }} />
        <h3 className="font-sans font-semibold text-sm text-[hsl(25,30%,12%)]">Fill from customer form</h3>
        <a href={withBasePath("/Customer-Details-Form.xlsx")} download
          className="ml-auto inline-flex items-center gap-1 font-sans text-[11px] text-[hsl(43,75%,40%)] hover:underline">
          <Download className="h-3.5 w-3.5" /> Blank form
        </a>
      </div>

      <div className="p-4 space-y-3">
        <p className="font-sans text-xs text-muted-foreground">
          Upload the couple&apos;s filled-in details form. You&apos;ll see every change before anything is saved; blank answers
          keep what&apos;s already here. Photos aren&apos;t imported — upload those below. The form&apos;s Guest List tab goes in
          through Guests → Import.
        </p>

        {!preview && !saving && (
          <button type="button" onClick={() => fileRef.current?.click()}
            className="w-full rounded-xl border-2 border-dashed border-[#E8E0D8] hover:border-[hsl(43,75%,50%)] py-4 font-sans text-xs text-[hsl(25,30%,20%)] flex items-center justify-center gap-2 transition-colors">
            <Upload className="h-4 w-4" /> {done ? "Upload another form" : "Upload filled-in form (.xlsx)"}
          </button>
        )}
        <input ref={fileRef} type="file" accept=".xlsx" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); }} />

        {readError && <MessageList items={[readError]} tone="error" />}

        {preview && (
          <>
            <div className="flex items-center justify-between gap-2 font-sans text-xs">
              <span className="font-medium text-[hsl(25,30%,20%)] truncate">{fileName}</span>
              <button type="button" onClick={reset} disabled={saving} className="text-muted-foreground hover:text-red-500" aria-label="Cancel import">
                <X className="h-4 w-4" />
              </button>
            </div>
            {preview.errors.length > 0 && <MessageList items={preview.errors} tone="error" />}
            {preview.warnings.length > 0 && <MessageList items={preview.warnings} tone="warn" />}
            {preview.changes.length > 0 && <MessageList items={preview.changes} tone="ok" />}
            <div className="flex gap-2">
              <button type="button" onClick={reset} disabled={saving}
                className="flex-1 h-9 rounded-xl border border-[#E8E0D8] font-sans text-xs text-muted-foreground hover:bg-[#F5EFE6]">
                Cancel
              </button>
              <button type="button" onClick={apply} disabled={saving || preview.errors.length > 0 || preview.changes.length === 0}
                className="flex-1 h-9 rounded-xl font-sans text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: "linear-gradient(135deg, hsl(43,75%,50%), hsl(0,85%,50%))" }}>
                {saving ? "Saving…" : "Apply to invitation"}
              </button>
            </div>
          </>
        )}

        {done && (
          <>
            <p className="font-sans text-xs text-emerald-700 flex items-center gap-1.5" role="status">
              <CheckCircle2 className="h-3.5 w-3.5" /> Filled in from {fileName}. Review the sections below, add photos, then Publish.
            </p>
            {done.length > 0 && <MessageList items={done} tone="warn" />}
          </>
        )}
      </div>
    </div>
  );
}
