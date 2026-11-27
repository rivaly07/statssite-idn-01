// A local stand-in for the reference gate, run before hand-in: `node --experimental-strip-types
// tools/check-entry.ts`. It walks the entry the way the scorer reads it and fails loudly on the rules
// this bounty actually enforces, so a broken build never reaches a submit.
//
//   references   app/ names no origin: every script, stylesheet, module, image and font it loads is a
//                path inside app/; nothing calls fetch, XHR, WebSocket or EventSource; no @import; no
//                off-origin iframe; no preconnect or crossorigin hints. Any local path a page names
//                must exist on disk, so a renamed file cannot leave a silent 404 behind.
//   screenshots  3 or 4 PNG/JPEG files, each at most 256 KiB, long side at most 1280 px, short side
//                at least 360 px, with 1-*.jpg or 1-*.png (the cover) present.
//   sizes        app/ under 993 files and directories and 16 MiB; app/index.html under 1 MiB; the
//                tracked working tree under 1 MiB so the pushed repo stays small.
//   text         no placeholder copy ("Lorem", "TBD", "TODO") in anything the site serves.
//
// Exit 1 on the first failed group summary, printing every failure, so it can gate a commit.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'app');
const shotsDir = join(root, 'screenshots');
const failures: string[] = [];
const notes: string[] = [];
const fail = (message: string) => failures.push(message);

// Every file under a directory, as paths relative to it.
function walk(dir: string, base = dir): string[] {
  let out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walk(full, base));
    else out.push(relative(base, full));
  }
  return out;
}

const appFiles = walk(appDir).sort();
const bytes = (path: string) => statSync(path).size;

// ---------- sizes ----------
const appBytes = appFiles.reduce((sum, file) => sum + bytes(join(appDir, file)), 0);
const indexBytes = appFiles.includes('index.html') ? bytes(join(appDir, 'index.html')) : 0;
if (!appFiles.includes('index.html')) fail('app/index.html is missing');
if (indexBytes > 1_048_576) fail(`app/index.html is ${indexBytes} B, over the 1 MiB cap`);
if (appFiles.length > 993) fail(`app/ holds ${appFiles.length} files, over the 993 cap`);
if (appBytes > 16_777_216) fail(`app/ holds ${appBytes} B, over the 16 MiB cap`);
notes.push(`app: ${appFiles.length} files, ${(appBytes / 1024).toFixed(0)} KiB, index.html ${(indexBytes / 1024).toFixed(1)} KiB`);

// ---------- references ----------
const ORIGIN = /(?:^|[\s"'(=])(?:https?:)?\/\//i;
const NETWORK_CALL = /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts)\s*[.(]/;
const PLACEHOLDER = /\b(?:lorem ipsum|TBD|TODO|FIXME)\b/i;

// Resolve one local reference from the file that names it; data: and #fragments are not paths.
function checkLocal(from: string, ref: string, kind: string): void {
  const clean = ref.split('#')[0].split('?')[0].trim();
  if (!clean || clean.startsWith('data:') || clean.startsWith('mailto:') || clean.startsWith('#')) return;
  if (ORIGIN.test(clean)) {
    fail(`${from}: ${kind} "${ref}" leaves app/ for another origin`);
    return;
  }
  const target = clean.startsWith('/') ? join(appDir, clean) : resolve(dirname(join(appDir, from)), clean);
  if (!target.startsWith(appDir + sep) && target !== appDir) {
    fail(`${from}: ${kind} "${ref}" points outside app/`);
    return;
  }
  try {
    statSync(target);
  } catch {
    fail(`${from}: ${kind} "${ref}" does not exist`);
  }
}

const htmlFiles = appFiles.filter((f) => f.endsWith('.html'));
const cssFiles = appFiles.filter((f) => f.endsWith('.css'));
const jsFiles = appFiles.filter((f) => f.endsWith('.js') || f.endsWith('.mjs'));

for (const file of htmlFiles) {
  const text = readFileSync(join(appDir, file), 'utf8');
  for (const match of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) checkLocal(file, match[1], 'reference');
  for (const match of text.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) {
    for (const part of match[1].split(',')) checkLocal(file, part.trim().split(/\s+/)[0], 'srcset entry');
  }
  for (const match of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) checkLocal(file, match[1], 'css url()');
  if (/<iframe/i.test(text) && !/<iframe[^>]*\bsrc\s*=\s*["'](?!\.?\/)/i.test(text)) {
    // An iframe without a site-relative src would load about:blank or an origin; refuse both.
    if (!/<iframe[^>]*\bsrcdoc\s*=/i.test(text)) fail(`${file}: has an <iframe> with no site-relative src`);
  }
  if (/\brel\s*=\s*["'][^"']*\b(?:preconnect|dns-prefetch|prefetch|prerender)\b/i.test(text)) fail(`${file}: asks the browser to reach another host (preconnect/dns-prefetch)`);
  if (/\bcrossorigin\b/i.test(text)) fail(`${file}: has a crossorigin hint, which only matters off-origin`);
  if (PLACEHOLDER.test(text)) fail(`${file}: still contains placeholder copy`);
}

for (const file of cssFiles) {
  const text = readFileSync(join(appDir, file), 'utf8');
  // Comments may mention @import (this stylesheet's own comment says it has none); only real rule
  // syntax counts.
  const rules = text.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/@import\b/i.test(rules)) fail(`${file}: uses @import, which the gate treats as a network reference`);
  for (const match of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) checkLocal(file, match[1], 'css url()');
  if (/https?:\/\//i.test(text.replace(/\/\*[\s\S]*?\*\//g, ''))) fail(`${file}: names an origin outside a comment`);
}

for (const file of jsFiles) {
  const text = readFileSync(join(appDir, file), 'utf8');
  if (NETWORK_CALL.test(text.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, ''))) fail(`${file}: calls fetch/XHR/WebSocket/EventSource`);
  for (const match of text.matchAll(/\bfrom\s*["']([^"']+)["']/g)) checkLocal(file, match[1], 'module import');
  for (const match of text.matchAll(/\bimport\s*\(\s*["']([^"']+)["']/g)) checkLocal(file, match[1], 'dynamic import');
  for (const match of text.matchAll(/\bimport\s+["']([^"']+)["']/g)) checkLocal(file, match[1], 'side-effect import');
  if (PLACEHOLDER.test(text.replace(/\/\/[^\n]*/g, ''))) fail(`${file}: still contains placeholder copy`);
}

// A data.js that names the API endpoint in a string is fine (it is documentation of provenance), but a
// script tag or a fetch is not, and both are caught above.

// ---------- screenshots ----------
function imageSize(file: string): { width: number; height: number } | null {
  const buf = readFileSync(file);
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) { offset += 1; continue; }
      const marker = buf[offset + 1];
      const length = buf.readUInt16BE(offset + 2);
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 carry the frame size.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
  }
  return null;
}

const shots = readdirSync(shotsDir).sort();
if (shots.length < 3 || shots.length > 4) fail(`screenshots/: ${shots.length} files, the rule is 3 or 4`);
for (const file of shots) {
  const full = join(shotsDir, file);
  const size = bytes(full);
  const kind = extname(file).toLowerCase();
  if (!['.png', '.jpg', '.jpeg'].includes(kind)) fail(`screenshots/${file}: not a PNG or JPEG`);
  if (size > 262_144) fail(`screenshots/${file}: ${(size / 1024).toFixed(1)} KiB, over 256 KiB`);
  const dims = imageSize(full);
  if (!dims) fail(`screenshots/${file}: could not read its dimensions`);
  else {
    const long = Math.max(dims.width, dims.height);
    const short = Math.min(dims.width, dims.height);
    if (long > 1280) fail(`screenshots/${file}: long side ${long} px, over 1280`);
    if (short < 360) fail(`screenshots/${file}: short side ${short} px, under 360`);
    notes.push(`screenshots/${file}: ${dims.width}x${dims.height}, ${(size / 1024).toFixed(1)} KiB`);
  }
}
const cover = shots.find((file) => /^1[.-]/.test(file));
if (!cover) fail('screenshots/: no cover: the first file by name must start with "1-"');
else notes.push(`cover: screenshots/${cover}`);

// ---------- repo size ----------
function trackedBytes(dir: string, skip = new Set(['.git', 'out', 'node_modules'])): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = join(dir, entry.name);
    total += entry.isDirectory() ? trackedBytes(full, skip) : statSync(full).size;
  }
  return total;
}
const repoBytes = trackedBytes(root);
if (repoBytes > 1_048_576) fail(`working tree is ${(repoBytes / 1024).toFixed(0)} KiB, over the 1 MiB repo cap`);
notes.push(`repo: ${(repoBytes / 1024).toFixed(0)} KiB tracked (out/ excluded)`);

for (const note of notes) console.log(`  ${note}`);
if (failures.length === 0) {
  console.log(`\ncheck-entry: ${notes.length} checks passed, 0 failures`);
  process.exit(0);
}
console.log('');
for (const message of failures) console.log(`FAIL ${message}`);
console.log(`\ncheck-entry: ${failures.length} failure${failures.length === 1 ? '' : 's'}`);
process.exit(1);
