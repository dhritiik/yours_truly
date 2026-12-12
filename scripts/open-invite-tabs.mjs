// Load test: opens every invite link from an "Export links" .xlsx in real Chrome
// tabs, one incognito window at a time (Mac).
//
// Usage:
//   node scripts/open-invite-tabs.mjs <invite-links.xlsx> [options]
//     --batch 35                     tabs per window
//     --limit 0                      only the first N links (0 = all)
//     --base http://localhost:3000   open links on another host (dev has no /i prefix)
// Each window is its own Chrome with an empty profile, so no guest is already saved
// (the invite page skips Firestore for a saved guest).
// Windows are never closed by this script, also not by Ctrl+C. When the Mac runs low
// on memory it waits until you close some. Close them all: pkill -f yt-tabs-
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { inflateRawSync } from "node:zlib";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const WINDOW_MAX_SEC = 120; // a stuck tab never blocks the next window
const SETTLE_SEC = 10;      // after the guest reads: time for designs and images to load
const MIN_FREE_PCT = 25;    // less free memory than this and a new window makes tabs crash

const [file, ...rest] = process.argv.slice(2);
if (!file || !/\.xlsx$/i.test(file)) {
  console.error("Usage: node scripts/open-invite-tabs.mjs <invite-links.xlsx> [--batch N] [--limit N] [--base URL]");
  process.exit(1);
}
const opt = { base: "", batch: 35, limit: 0 };
for (let i = 0; i < rest.length; i += 2) {
  const key = rest[i].replace(/^--/, "");
  assert.ok(key in opt && rest[i + 1], `Unknown option or missing value: ${rest[i]}`);
  opt[key] = key === "base" ? rest[i + 1].replace(/\/$/, "") : Number(rest[i + 1]);
  assert.ok(key === "base" || (Number.isInteger(opt[key]) && opt[key] >= 0), `${rest[i]} needs a whole number`);
}
assert.ok(opt.batch >= 1, "--batch must be at least 1");

// ── Read every cell's text from the .xlsx (stored or deflated, as Excel saves it) ──
const buf = readFileSync(file);
let eocd = -1;
for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
assert.ok(eocd >= 0, "Not a valid .xlsx file");

const texts = [];
let p = buf.readUInt32LE(eocd + 16);
for (let n = 0; n < buf.readUInt16LE(eocd + 10); n++) {
  const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
  const nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32);
  const local = buf.readUInt32LE(p + 42);
  const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
  p += 46 + nameLen + extra + comment;
  if (!/^xl\/(worksheets\/[^/]+|sharedStrings)\.xml$/.test(name)) continue;
  const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const raw = buf.subarray(start, start + size);
  const xml = (method === 8 ? inflateRawSync(raw) : raw).toString("utf8");
  // Cell text only (<t>), never the XML namespace URLs.
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)) texts.push(m[1]);
}

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const links = [...new Set(texts.map((t) => unescape(t).trim()).filter((t) => /^https?:\/\/\S+$/.test(t) && !t.includes("/report/")))]
  .map((u) => (opt.base ? u.replace(/^https?:\/\/[^/]+\/i(?=\/)/, opt.base) : u));
assert.ok(links.length > 0, "No invite links found in that file. Use the file from Guest List → Export links.");

if (opt.limit) links.length = Math.min(links.length, opt.limit);

// ── One window per batch ──
/** Guest slugs the invite page has saved in this window, i.e. guests it read from Firestore. */
async function readGuests(profile) {
  const [port] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n");
  const tabs = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
    .filter((t) => t.type === "page" && /^https?:/.test(t.url));
  // Any tab can answer (they share localStorage); a random one, as a tab may have crashed.
  const ws = new WebSocket(tabs[Math.floor(Math.random() * tabs.length)].webSocketDebuggerUrl);
  try {
    return await new Promise((ok, fail) => {
      setTimeout(fail, 3000, new Error("tab did not answer"));
      ws.onerror = fail;
      ws.onmessage = (e) => {
        const value = JSON.parse(e.data).result?.result?.value; // none while the tab is still blank
        if (value) ok(JSON.parse(value)); else fail(new Error("tab not ready"));
      };
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: {
        expression: `JSON.stringify(Object.keys(localStorage).filter((k) => k.startsWith("yt-guest:")).map((k) => k.split(":").pop()))`,
      } }));
    });
  } finally {
    ws.close();
  }
}

const freePct = () => Number(execFileSync("/usr/sbin/sysctl", ["-n", "kern.memorystatus_level"], { encoding: "utf8" }));

const slugOf = (link) => decodeURIComponent(link.split("/").pop());
const t0 = performance.now();
const windows = Math.ceil(links.length / opt.batch);
const missed = [];
for (let w = 0; w < windows; w++) {
  const batch = links.slice(w * opt.batch, (w + 1) * opt.batch);
  if (freePct() < MIN_FREE_PCT) {
    console.log(`Paused: only ${freePct()}% memory free. Close some finished invite windows and it continues by itself.`);
    while (freePct() < MIN_FREE_PCT) await sleep(2000);
  }
  // shortcut: profiles stay in the temp folder (Chrome is still using them), macOS clears it
  const profile = mkdtempSync(join(tmpdir(), "yt-tabs-"));
  const chrome = spawn(CHROME, ["--incognito", "--no-first-run", "--no-default-browser-check",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--mute-audio",
    "--remote-debugging-port=0", `--user-data-dir=${profile}`, ...batch], { stdio: "ignore", detached: true });
  chrome.unref();
  const exited = new Promise((ok, fail) => { chrome.once("exit", ok); chrome.once("error", fail); });
  exited.catch(() => {}); // reported by the race below

  let read = new Set();
  const until = Date.now() + WINDOW_MAX_SEC * 1000;
  let open = true;
  while (open && read.size < batch.length && Date.now() < until) {
    open = await Promise.race([sleep(1000, true), exited.then(() => false)]);
    // Chrome still starting, or that tab is busy: ask again next second.
    read = new Set([...read, ...(await readGuests(profile).catch(() => []))]);
  }
  const left = batch.filter((l) => !read.has(slugOf(l)));
  missed.push(...left);
  console.log(`Window ${w + 1}/${windows}: ${batch.length} tabs, ${batch.length - left.length} guests read from Firestore · ${Math.round((performance.now() - t0) / 1000)}s`);

  if (open && w + 1 < windows) await sleep(SETTLE_SEC * 1000);
}
console.log(`Done: ${links.length - missed.length}/${links.length} guests read. Windows stay open. Close them all: pkill -f yt-tabs-`);
if (missed.length) console.log(`Not read:\n${missed.join("\n")}`);
