// Self-check for src/lib/xlsxWriter.ts. Run: node scripts/check-xlsx-writer.mjs
// Walks the zip the same way readXlsxSheets (src/lib/xlsxToCsv.ts) does.
import assert from "node:assert/strict";

const { buildXlsx, crc32 } = await import(new URL("../src/lib/xlsxWriter.ts", import.meta.url).href);

assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926, "CRC-32 check value");

const bytes = buildXlsx("Guest Links: a/b", [
  ["Guest Name", "Seats", "Link"],
  ["Zoë & <Ravi> \"R\"", 3, "https://x.test/a?b=1&c=2"],
  ["राहुल", 0, ""],
]);
const view = new DataView(bytes.buffer);
const dec = new TextDecoder();

let eocd = -1;
for (let i = bytes.length - 22; i >= 0; i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
assert.ok(eocd > 0, "end-of-central-directory record");

const files = new Map();
let p = view.getUint32(eocd + 16, true);
for (let n = 0; n < view.getUint16(eocd + 10, true); n++) {
  assert.equal(view.getUint32(p, true), 0x02014b50, "central header");
  assert.equal(view.getUint16(p + 10, true), 0, "stored");
  const size = view.getUint32(p + 20, true);
  const nameLen = view.getUint16(p + 28, true);
  const local = view.getUint32(p + 42, true);
  const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
  assert.equal(view.getUint32(local, true), 0x04034b50, `local header of ${name}`);
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  const data = bytes.subarray(start, start + size);
  assert.equal(crc32(data), view.getUint32(p + 16, true), `crc of ${name}`);
  files.set(name, dec.decode(data));
  p += 46 + nameLen;
}

assert.deepEqual([...files.keys()].sort(), [
  "[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels",
  "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml",
]);
assert.match(files.get("xl/workbook.xml"), /<sheet name="Guest Links  a b"/, "sheet name sanitised");
const sheet = files.get("xl/worksheets/sheet1.xml");
assert.match(sheet, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">Zoë &amp; &lt;Ravi&gt; &quot;R&quot;<\/t>/);
assert.match(sheet, /<c r="B2"><v>3<\/v><\/c>/, "numbers stay numbers");
assert.match(sheet, /<c r="A1" s="1" t="inlineStr">/, "header is bold");
assert.match(sheet, /<c r="A3" t="inlineStr"><is><t xml:space="preserve">राहुल<\/t>/, "unicode kept");
assert.doesNotMatch(sheet, /r="C3"/, "empty cells skipped");

console.log("xlsxWriter OK");
