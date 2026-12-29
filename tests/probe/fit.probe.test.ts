// Drafts of roads -> roads that keep clear of themselves (and laps that close), written as code.
// DRAFT=/abs/file.ts OUT=/abs/file.ts [ONLY=a,b] npm run probe -- fit
// Changes a draft as little as it can: bends a few degrees, straights a little longer, and where that is not
// enough the rest of the road mirrored from some straight on.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { Rng, hashString } from '../../src/core/rng';
import { compileCourse, type Leg } from '../../src/stage/course';

const WANT = Number(process.env['GAP'] ?? 46);

function gapOf(legs: readonly Leg[], loop: boolean): number {
  const c = compileCourse(legs, loop, { widthM: 15, ground: 'gravel' });
  const p = c.pts;
  const n = p.length;
  let best = Infinity;
  for (let i = 0; i < n; i += 3) for (let j = i + 27; j < n - (loop ? Math.max(0, 27 - i) : 0); j += 3) {
    const [a, b] = [p[i], p[j]];
    if (!a || !b) continue;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    // Along one bend two points are close without being two roads
    const along = Math.min(j - i, loop ? n - (j - i) : Infinity) * 3;
    if (d < best && along > d * 2.2) best = d;
  }
  return best;
}

const flipSide = (s: string | undefined): string | undefined => (s === 'L' ? 'R' : s === 'R' ? 'L' : s);
function mirror(l: Leg): Leg {
  const o: Leg = { ...l };
  if (o.deg) o.deg = -o.deg;
  if (o.bales) o.bales = flipSide(o.bales) as NonNullable<Leg['bales']>;
  if (o.rocks) o.rocks = flipSide(o.rocks) as NonNullable<Leg['rocks']>;
  return o;
}

function vary(legs: readonly Leg[], loop: boolean, rng: Rng, k: number, flips: number): { legs: Leg[]; cost: number } {
  let cost = 0;
  const straights = legs.map((l, i) => (!l.deg && i > 1 && i < legs.length - 2 ? i : -1)).filter((i) => i >= 0);
  const at = new Set<number>();
  if (!loop) for (let q = 0; q < flips; q++) at.add(rng.pick(straights));
  cost += at.size * 2.5;
  let m = false;
  const out = legs.map((l, i) => {
    if (at.has(i)) m = !m;
    const o = m ? mirror(l) : { ...l };
    if (o.deg && o.r) {
      const j = rng.signed() * k * Math.min(22, Math.abs(o.deg) * 0.3);
      if (Math.abs(o.deg) !== 90 || k > 0.7) {
        o.deg = Math.round(o.deg + Math.sign(o.deg) * j);
        cost += Math.abs(j) * 0.05;
      }
    } else if (!l.zone && !l.jump) {
      const f = 1 + rng.float() * k * 0.8 - 0.12 * k;
      o.len = Math.round(l.len * f);
      cost += Math.abs(f - 1) * 1.2;
    }
    return o;
  });
  if (loop) {
    // The turning must stay 360: the difference goes into the widest bends
    let left = 360 * Math.sign(out.reduce((s, l) => s + (l.deg ?? 0), 0)) - out.reduce((s, l) => s + (l.deg ?? 0), 0);
    const wide = out.map((l, i) => [l.deg ? (l.r ?? 0) : 0, i] as const).filter((q) => q[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 4);
    for (const [q, w] of wide.entries()) {
      const l = out[w[1]] as Leg;
      const add = q === wide.length - 1 ? left : Math.round(left / (wide.length - q));
      l.deg = (l.deg ?? 0) + add;
      left -= add;
    }
  }
  // Bends know their length by their angle
  for (const l of out) if (l.deg && l.r) l.len = Math.abs((l.deg * Math.PI) / 180) * (2 / (1 / l.r + 1 / (l.r2 ?? l.r)));
  return { legs: out, cost };
}

const num = (v: number): string => String(Math.round(v * 100) / 100);
function code(l: Leg): string {
  const { len, deg, r, ...rest } = l;
  const o = Object.entries(rest).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : typeof v === 'number' ? num(v) : String(v)}`).join(', ');
  const tail = o ? `, { ${o} }` : '';
  return deg && r ? `${deg > 0 ? 'L' : 'R'}(${num(Math.abs(deg))}, ${num(r)}${tail})` : `S(${num(len)}${tail})`;
}

it('fit', async () => {
  const m = (await import(/* @vite-ignore */ process.env['DRAFT'] ?? '')) as { ROADS: Record<string, Leg[]>; LOOPS?: string[]; NOTES?: Record<string, string> };
  const only = process.env['ONLY']?.split(',');
  let text = '';
  for (const [name, draft] of Object.entries(m.ROADS)) {
    if (only && !only.includes(name)) continue;
    const loop = m.LOOPS?.includes(name) ?? false;
    const rng = new Rng(hashString(name));
    let best: { legs: Leg[]; cost: number; gap: number } | null = null;
    let err = '';
    const t0 = Date.now();
    for (let n = 0; n < 6000 && Date.now() - t0 < Number(process.env['MS'] ?? 25000); n++) {
      const v = n === 0 ? { legs: [...draft], cost: 0 } : vary(draft, loop, rng, n < 60 ? 0.35 : n < 400 ? 0.7 : 1, n < 60 ? 0 : n < 200 ? 1 : rng.int(0, 3));
      let gap = 0;
      try {
        gap = gapOf(v.legs, loop);
      } catch (e) {
        err = (e as Error).message;
        continue;
      }
      const cost = v.cost + Math.max(0, WANT - gap) * 6;
      if (!best || cost < best.cost) best = { legs: v.legs, cost, gap };
      if (best.gap >= WANT && (n > 400 || best.cost < 1)) break;
    }
    if (!best) {
      console.log('FIT', name, 'FAILED', err);
      continue;
    }
    const c = compileCourse(best.legs, loop, { widthM: 15, ground: 'gravel' });
    const xs = c.pts.map((p) => p.x);
    const zs = c.pts.map((p) => p.z);
    console.log(`FIT ${name.padEnd(20)} gap ${best.gap.toFixed(0)} cost ${best.cost.toFixed(1)} length ${c.marks.lengthM.toFixed(0)} box ${(Math.max(...xs) - Math.min(...xs)).toFixed(0)}x${(Math.max(...zs) - Math.min(...zs)).toFixed(0)}${best.gap < WANT ? '  <<<' : ''}`);
    const lines: string[] = [];
    for (const l of best.legs) {
      const s = code(l);
      const last = lines[lines.length - 1];
      if (last && last.length + s.length < 190) lines[lines.length - 1] = `${last} ${s},`;
      else lines.push(`${s},`);
    }
    text += `\n/** ${m.NOTES?.[name] ?? ''} */\nexport const ${name}: readonly Leg[] = [\n${lines.map((s) => `  ${s}`).join('\n')}\n];\n`;
  }
  if (process.env['OUT']) writeFileSync(process.env['OUT'], text);
}, 3_600_000);
