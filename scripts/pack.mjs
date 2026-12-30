// The package to upload to CrazyGames. npm run pack            the trial launch ("Basic Launch"): no ads, no ad buttons
//                                      npm run pack -- --full   the full launch: with ads
// Builds, checks the platform's limits (docs: requirements/technical, checked 2026-12-29) and zips dist/ with index.html
// at the root into release/.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const full = process.argv.includes('--full');
const kind = full ? 'full' : 'basic';
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }).toString();

run('npx', ['vite', 'build', ...(full ? [] : ['--mode', 'basic'])]);
console.log(run('node', ['scripts/size.mjs']).trim().split('\n').at(-1));

const dist = join(root, 'dist');
const files = [];
const walk = (d) => readdirSync(d).forEach((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : files.push(join(d, n))));
walk(dist);
const total = files.reduce((a, f) => a + statSync(f).size, 0);
const problems = [];
if (files.length > 1500) problems.push(`${files.length} files (1500 allowed)`);
if (total > 50 * 1024 * 1024) problems.push(`${(total / 1048576).toFixed(1)} MB in all (50 MB without counting on the SDK)`);
if (!existsSync(join(dist, 'index.html'))) problems.push('no index.html');
for (const f of files) {
  if (!/\.(html|css|js)$/.test(f)) continue;
  const text = readFileSync(f, 'utf8');
  if (/(?:src|href)="\/(?!\/)|url\(\/(?!\/)/.test(text)) problems.push(`${relative(dist, f)}: absolute path`);
}
if (files.some((f) => f.endsWith('.map'))) problems.push('source maps');
if (problems.length > 0) {
  console.error(`pack: ${problems.join('; ')}`);
  process.exit(1);
}
const out = join(root, 'release', `group-dusk-${version}-${kind}.zip`);
mkdirSync(join(root, 'release'), { recursive: true });
rmSync(out, { force: true });
execFileSync('zip', ['-q', '-r', '-9', out, '.'], { cwd: dist });
console.log(`pack: OK ${relative(root, out)}  ${files.length} files, ${(total / 1048576).toFixed(1)} MB, zip ${(statSync(out).size / 1048576).toFixed(1)} MB (${full ? 'with ads' : 'no ads'})`);
