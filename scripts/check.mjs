// Hard-rule checker (CLAUDE.md section 1 and 17). Run with `npm run check` (part of `npm run lint`).
// Fails (exit 1) on: real car/sponsor brand names, absolute asset paths, `any` / @ts-ignore,
// Math.random in deterministic code, and absolute paths in dist/index.html.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage']);
// The spec itself lists the banned words; this script must name them too.
const SKIP_FILES = new Set(['CLAUDE.md', join('scripts', 'check.mjs')]);
const TEXT_EXT = /\.(ts|js|mjs|json|html|css|md|txt|svg)$/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const brand = [
  'Martini', 'Marlboro', 'Rothmans', 'Impreza', 'Quattro', 'Stratos', 'WRX', 'Evo', 'Lancia',
  'Peugeot', 'Audi', 'Subaru', 'Mitsubishi', 'Toyota', 'Ford', 'Renault', 'Fiat', 'Ferrari',
  'Porsche', 'Lamborghini', 'BMW', 'Mercedes', 'Opel', 'Citroen', 'Nissan', 'Honda', 'Mazda',
  'Falken', 'Michelin', 'Pirelli', 'Bridgestone', 'Dunlop', 'Goodyear', 'Volkswagen', 'Datsun', 'Skoda', 'Hyundai', 'Lada', 'Vauxhall', 'Hardpack', 'growblocks',
];
const brandRe = new RegExp(`\\b(${brand.join('|')})\\b`, 'i');
const modelNumRe = /(?<![\d.#x])\b(037|205|S1)\b(?![\d.])/;

const problems = [];
const files = walk(root);
for (const abs of files) {
  const rel = relative(root, abs);
  if (SKIP_FILES.has(rel)) continue;
  // File names must be brand-free too.
  if (brandRe.test(rel)) problems.push(`${rel}: brand name in file name`);
  if (!TEXT_EXT.test(rel)) continue;
  if (rel === 'package-lock.json') continue;
  const text = readFileSync(abs, 'utf8');
  const lines = text.split('\n');
  const isSrc = rel.startsWith('src' + sep) || rel.startsWith('tests' + sep);
  const isDeterministic =
    rel.startsWith(join('src', 'stage')) ||
    rel.startsWith(join('src', 'game', 'ai')) ||
    rel === join('src', 'game', 'ghost.ts') ||
    rel === join('src', 'core', 'rng.ts');
  lines.forEach((line, i) => {
    const at = `${rel}:${i + 1}`;
    if (brandRe.test(line)) problems.push(`${at}: banned brand word: ${line.trim()}`);
    // CrazyGames: no text under 11 px
    if (rel.endsWith('.css')) for (const m of line.matchAll(/font-size:\s*([^;}]+)/g)) if (!/^(max\(1[1-9]px|clamp\(1[1-9]|1[1-9](\.\d+)?px|[2-9]\d(\.\d+)?px|\d{3}px|inherit)/.test(m[1].trim())) problems.push(`${at}: text may get smaller than 11 px: ${m[1].trim()}`);
    if (rel.match(/\.(ts|js|html|css)$/) && modelNumRe.test(line))
      problems.push(`${at}: banned model number: ${line.trim()}`);
    if (rel.match(/\.(ts|js|html|css)$/) && /["'(]\/assets\//.test(line))
      problems.push(`${at}: absolute asset path`);
    if (isSrc && /@ts-ignore|@ts-nocheck/.test(line)) problems.push(`${at}: @ts-ignore`);
    if (isSrc && /(:\s*any\b|\bas any\b|<any>)/.test(line)) problems.push(`${at}: any type`);
    if (isDeterministic && !/^\s*(\/\/|\*)/.test(line) && /Math\.random\s*\(/.test(line)) problems.push(`${at}: Math.random in deterministic code`);
  });
}

const distIndex = join(root, 'dist', 'index.html');
if (existsSync(distIndex)) {
  const html = readFileSync(distIndex, 'utf8');
  const abs = html.match(/(src|href)="\/(?!\/)[^"]*"/g);
  if (abs) problems.push(`dist/index.html: absolute paths: ${abs.join(', ')}`);
}

if (problems.length) {
  console.error(`check: ${problems.length} problem(s)\n` + problems.join('\n'));
  process.exit(1);
}
console.log(`check: OK (${files.length} files scanned)`);
