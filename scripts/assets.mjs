// Asset pipeline (CLAUDE.md section 12): gltf-transform optimize with meshopt + KTX2.
// Usage: npm run assets  — converts assets-src/**/*.glb -> public/assets/**/*.glb
import { readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, 'assets-src');
const out = join(root, 'public', 'assets');

function walk(dir, acc = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (n.toLowerCase().endsWith('.glb')) acc.push(p);
  }
  return acc;
}

const files = walk(src);
if (files.length === 0) {
  console.log('assets: no .glb files in assets-src/ (cars and trees are currently procedural).');
  process.exit(0);
}
let failed = 0;
for (const f of files) {
  const dest = join(out, relative(src, f));
  mkdirSync(dirname(dest), { recursive: true });
  const args = ['gltf-transform', 'optimize', f, dest, '--compress', 'meshopt', '--texture-compress', 'ktx2', '--texture-size', '1024'];
  console.log('assets:', relative(root, f), '->', relative(root, dest));
  const r = spawnSync('npx', args, { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
process.exit(failed ? 1 : 0);
