// Initial download check (CLAUDE.md section 1 and phase 7): everything loaded before the first
// gameplayStart must stay under 20 MB. Run after a build: `npm run build && npm run size`.
// Initial set = dist/index.html, the files it references (scripts, modulepreloads, stylesheets,
// icon), their static imports, asset URLs they resolve at load (fonts: new URL(.., import.meta.url))
// and url() references in that CSS. Files reached only via
// dynamic import() (lazy chunks) are listed separately and not counted. The CrazyGames SDK
// script is external (served by the platform) and not part of the game's download.
// Exit code 1 when the initial set reaches the limit.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT = 20 * 1024 * 1024;
const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('size: dist/index.html not found, run `npm run build` first');
  process.exit(1);
}

function refsOf(file) {
  const text = readFileSync(join(dist, file), 'utf8');
  const base = posix.dirname(file);
  const out = [];
  const add = (u) => {
    if (/^(?:[a-z]+:|\/\/)/i.test(u)) return; // external (SDK) or data: URL
    out.push(posix.normalize(posix.join(base, u.split(/[?#]/)[0])));
  };
  if (file.endsWith('.html')) {
    for (const m of text.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g)) add(m[1]);
  } else if (file.endsWith('.js')) {
    // Static imports only: `import{a}from"./x.js"`, `import"./x.js"`, `export*from"./x.js"`.
    for (const m of text.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s*(?:[\w$\s{},*]+?\s*from\s*)?["'`](\.[^"'`]+)["'`]/g)) add(m[1]);
    // Asset URLs resolved at module load (fonts): new URL(`file`, import.meta.url).
    for (const m of text.matchAll(/new URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*import\.meta\.url\s*\)/g)) add(m[1]);
  } else if (file.endsWith('.css')) {
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) add(m[1]);
  }
  return out;
}

const initial = new Set();
const queue = ['index.html'];
while (queue.length > 0) {
  const f = queue.shift();
  if (initial.has(f)) continue;
  if (!existsSync(join(dist, f))) {
    console.error(`size: ${f} is referenced but missing from dist`);
    process.exit(1);
  }
  initial.add(f);
  queue.push(...refsOf(f));
}

function walk(dir, acc = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, acc);
    else acc.push(relative(dist, p).split(sep).join('/'));
  }
  return acc;
}
const all = walk(dist).sort();

const kb = (n) => `${(n / 1024).toFixed(1).padStart(9)} kB`;
function row(f) {
  const buf = readFileSync(join(dist, f));
  const gz = /\.(woff2|png|jpg|webp|ktx2|glb|ogg|m4a)$/i.test(f) ? buf.length : gzipSync(buf, { level: 9 }).length;
  return { f, raw: buf.length, gz };
}
function table(title, files) {
  const rows = files.map(row);
  const raw = rows.reduce((a, r) => a + r.raw, 0);
  const gz = rows.reduce((a, r) => a + r.gz, 0);
  console.log(`\n${title}`);
  for (const r of rows) console.log(`  ${r.f.padEnd(52)} ${kb(r.raw)} ${kb(r.gz)} gz`);
  console.log(`  ${'total'.padEnd(52)} ${kb(raw)} ${kb(gz)} gz`);
  return { raw, gz };
}

const init = table('Initial download (before gameplayStart)', all.filter((f) => initial.has(f)));
table('Lazy / not loaded at boot', all.filter((f) => !initial.has(f)));
const pct = ((100 * init.raw) / LIMIT).toFixed(1);
if (init.raw >= LIMIT) {
  console.error(`\nsize: FAIL initial download ${(init.raw / 1048576).toFixed(2)} MB >= 20 MB`);
  process.exit(1);
}
console.log(`\nsize: OK initial download ${(init.raw / 1048576).toFixed(2)} MB uncompressed (${pct}% of 20 MB), ${(init.gz / 1048576).toFixed(2)} MB gzip`);
