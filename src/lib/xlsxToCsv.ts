/**
 * Reads .xlsx files in the browser with no dependency: an .xlsx is a zip of
 * XML, unzipped with DecompressionStream and read with DOMParser.
 *   readXlsxSheets — every sheet as rows of cell text (invitation sheet import)
 *   xlsxToCsv      — the "Guest List" tab (else the first sheet) as CSV for parseGuestCsv
 * shortcut: values only (no formulas evaluated, dates come out as Excel serials) —
 * callers that need dates convert serials themselves (see invitationSheet.ts).
 */

type ZipEntries = Map<string, Uint8Array>;

async function unzip(buf: ArrayBuffer): Promise<ZipEntries> {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  // End-of-central-directory record sits in the last 22–65557 bytes.
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Not a valid .xlsx file");

  const entries: ZipEntries = new Map();
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder();

  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error("Corrupt .xlsx file");
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;

    const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(dataStart, dataStart + compSize);
    if (method === 0) entries.set(name, raw);
    else if (method === 8) {
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      entries.set(name, new Uint8Array(await new Response(stream).arrayBuffer()));
    }
  }
  return entries;
}

const colIndex = (ref: string) =>
  [...ref.replace(/\d+$/, "")].reduce((acc, ch) => acc * 26 + ch.charCodeAt(0) - 64, 0) - 1;

const csvCell = (v: string) => {
  const s = v.replace(/\r?\n/g, " "); // parseGuestCsv splits on newlines first
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export interface XlsxSheet {
  name: string;
  rows: string[][];
}

export async function readXlsxSheets(file: File): Promise<XlsxSheet[]> {
  const zip = await unzip(await file.arrayBuffer());
  const dec = new TextDecoder();
  const xml = (path: string) => {
    const data = zip.get(path);
    return data ? new DOMParser().parseFromString(dec.decode(data), "application/xml") : null;
  };

  const workbook = xml("xl/workbook.xml");
  if (!workbook) throw new Error("Not a valid .xlsx file");
  const rels = [...(xml("xl/_rels/workbook.xml.rels")?.getElementsByTagName("Relationship") ?? [])];
  const shared = [...(xml("xl/sharedStrings.xml")?.getElementsByTagName("si") ?? [])].map((si) =>
    [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join("")
  );

  const sheets: XlsxSheet[] = [];
  for (const [i, sheetEl] of [...workbook.getElementsByTagName("sheet")].entries()) {
    const relId =
      sheetEl.getAttribute("r:id") ??
      sheetEl.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = rels.find((r) => r.getAttribute("Id") === relId)?.getAttribute("Target")
      ?.replace(/^\/?(xl\/)?/, "") ?? `worksheets/sheet${i + 1}.xml`;
    const sheet = xml(`xl/${target}`);
    if (!sheet) continue;

    const rows: string[][] = [];
    for (const row of sheet.getElementsByTagName("row")) {
      const cells: string[] = [];
      for (const c of row.getElementsByTagName("c")) {
        const type = c.getAttribute("t");
        const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
        cells[colIndex(c.getAttribute("r") ?? "A1")] =
          type === "s" ? shared[Number(v)] ?? "" :
          type === "inlineStr" ? [...c.getElementsByTagName("t")].map((t) => t.textContent ?? "").join("") :
          v;
      }
      // Formatted-but-empty cells would otherwise become blank trailing columns.
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      // Row numbers can skip (empty rows aren't stored); keep positions honest.
      const r = Number(row.getAttribute("r")) - 1;
      rows[Number.isFinite(r) && r >= 0 ? r : rows.length] = Array.from(cells, (v) => v ?? "");
    }
    sheets.push({ name: sheetEl.getAttribute("name") ?? `Sheet${i + 1}`, rows: Array.from(rows, (r) => r ?? []) });
  }
  if (!sheets.length) throw new Error("Couldn't find a sheet in this file");
  return sheets;
}

export async function xlsxToCsv(file: File): Promise<string> {
  const sheets = await readXlsxSheets(file);
  // Customer-Details-Form.xlsx keeps the guest list on its second tab.
  const first = sheets.find((s) => /^guest\s*list$|^guests$/i.test(s.name.trim())) ?? sheets[0];
  return first.rows.map((cells) => cells.map(csvCell).join(",")).join("\n");
}
