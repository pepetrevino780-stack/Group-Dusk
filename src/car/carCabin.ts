// Greenhouse: windscreen, side windows between real pillars, rear window and roof, as one surface.
import type { CarId } from '../types';
import { deckY, Soup, type P3 } from './bodyShape';
import { BODY, lookup, smoothAt, type Pt } from './bodySpec';
import { SIL } from './layout';
import type { Parts } from './parts';

const rev = (p: readonly Pt[]): Pt[] => [...p].reverse();

export interface CabinInfo {
  /** Roof edge x at the front and rear, and height. */
  rf: number;
  rr: number;
  roof: number;
  zRoof: number;
  roofY: (x: number) => number;
  /** Windscreen point: f across (-1..1), t up. */
  screen: (f: number, t: number) => P3;
  roofAt: (x: number, f: number) => P3;
  /** Rear window point. */
  back: (f: number, t: number) => P3;
}

export function cabinShape(carId: CarId): CabinInfo & { side: (x: number, t: number) => P3; xA: (t: number) => number; xC: (t: number) => number; baseY: (x: number) => number } {
  const b = BODY[carId];
  const front = SIL[carId].cabinFront;
  const roofPts = rev(b.roof);
  const rf = b.roof[0]?.[0] ?? 0;
  const rr = b.roof[b.roof.length - 1]?.[0] ?? -1;
  const xA = (t: number): number => front + (rf - front) * t + 0.03 * Math.sin(t * Math.PI);
  const xC = (t: number): number => lookup(b.back, t);
  const roofY = (x: number): number => smoothAt(roofPts, x, 0.18);
  const baseY = (x: number): number => Math.min(b.belt, deckY(carId, x)) - 0.03;
  const span = Math.max(0.3, front - xC(0));
  const side = (x: number, t: number): P3 => {
    const u = Math.max(0, Math.min(1, (front - x) / span));
    const ease = t * 0.86 + t * t * 0.14;
    const z = b.zBelt + (b.zRoof - b.zBelt) * ease + Math.sin(t * Math.PI) * 0.018 - b.tuck * u * u - 0.045 * Math.max(0, 1 - u / 0.3) ** 2;
    const y0 = baseY(x);
    return [x, y0 + (roofY(x) - y0) * t, z];
  };
  const bowed = (x: number, t: number, f: number, bow: number): P3 => {
    const p = side(x, t);
    return [x + bow * (1 - f * f), p[1] + 0.02 * t * (1 - f * f), p[2] * f];
  };
  const screen = (f: number, t: number): P3 => bowed(xA(t), t, f, 0.075);
  const back = (f: number, t: number): P3 => bowed(xC(t), t, f, -0.055);
  const roofAt = (x: number, f: number): P3 => {
    const e = side(x, 1);
    const k = Math.max(0, Math.min(1, (x - rr) / Math.max(0.1, rf - rr)));
    const mid = Math.sin(Math.PI * k) ** 0.5;
    return [x + (1 - f * f) * (k * 0.075 - (1 - k) * 0.055), e[1] + (1 - f * f) * (0.02 + 0.018 * mid), e[2] * f];
  };
  return { rf, rr, roof: roofY((rf + rr) / 2), zRoof: b.zRoof, roofY, screen, roofAt, side, xA, xC, back, baseY };
}

export function buildCabin(carId: CarId, P: Parts, glass: Soup): CabinInfo {
  const b = BODY[carId];
  const C = cabinShape(carId);
  const { side, xA, xC, screen, back, roofAt } = C;
  const paint = P.in('body');
  const trim = P.in('trim');
  const T = [0, 0.09, 0.3, 0.52, 0.72, 0.89, 0.96, 1];
  const isWin = (t0: number, t1: number): boolean => t0 >= 0.089 && t1 <= 0.891;
  const seal = 0.014; // rubber strip round every window
  const inset = 0.012;

  // Sides: columns run between the windscreen edge, the posts and the rear edge.
  type Col = { x: (t: number) => number };
  const cols: Array<Col & { win: boolean }> = [{ x: xA, win: false }, { x: (t) => xA(t) - b.pillarA, win: true }];
  for (const [xb, xt, w] of b.posts) {
    const at = (t: number): number => xb + (xt - xb) * t;
    cols.push({ x: (t) => at(t) + w / 2, win: false }, { x: (t) => at(t) - w / 2, win: true });
  }
  const endC = (t: number): number => xC(t) + b.pillarC;
  cols.push({ x: endC, win: false }, { x: xC, win: false });
  for (const s of [-1, 1]) {
    const pt = (x: number, t: number, off = 0): P3 => {
      const p = side(x, t);
      return [p[0], p[1], s * (p[2] + off)];
    };
    for (let c = 0; c + 1 < cols.length; c++) {
      const L = cols[c];
      const R = cols[c + 1];
      if (!L || !R) continue;
      const n = 4;
      const xs = (t: number, k: number): number => L.x(t) + (R.x(t) - L.x(t)) * (k / n);
      const open = L.win && L.x(0.5) - R.x(0.5) > 0.12;
      for (let j = 0; j + 1 < T.length; j++) {
        const t0 = T[j] ?? 0;
        const t1 = T[j + 1] ?? 1;
        const win = open && isWin(t0, t1);
        const rows = [t0, t1].map((t) => Array.from({ length: n + 1 }, (_, k) => pt(xs(t, k), t, win ? -inset : 0)));
        (win ? glass : paint).loft(rows, () => [0, 0.1, s]);
      }
      if (!open) continue;
      // Rubber: a frame just proud of the paint, plus the reveal down to the glass.
      const m = 10;
      const loop: Array<readonly [number, number]> = [];
      const near = (t: number, k: number): number => L.x(t) + (R.x(t) - L.x(t)) * k;
      for (let k = 0; k <= m; k++) loop.push([near(0.09, k / m), 0.09]);
      for (let k = 1; k <= m; k++) loop.push([R.x(0.09 + (0.8 * k) / m), 0.09 + (0.8 * k) / m]);
      for (let k = 1; k <= m; k++) loop.push([near(0.89, 1 - k / m), 0.89]);
      for (let k = 1; k <= m; k++) loop.push([L.x(0.89 - (0.8 * k) / m), 0.89 - (0.8 * k) / m]);
      const cx = (L.x(0.5) + R.x(0.5)) / 2;
      const grow = (q: readonly [number, number], d: number): readonly [number, number] => [q[0] + Math.sign(q[0] - cx) * d * (q[1] > 0.1 && q[1] < 0.88 ? 1 : 0.6), q[1] + (q[1] < 0.1 ? -d * 2.2 : q[1] > 0.88 ? d * 2.2 : 0)];
      const outer = loop.map((q) => { const g = grow(q, seal); return pt(g[0], g[1], 0.003); });
      const inner = loop.map((q) => { const g = grow(q, -seal * 0.5); return pt(g[0], g[1], 0.003); });
      const deep = loop.map((q) => { const g = grow(q, -seal * 0.5); return pt(g[0], g[1], -inset); });
      trim.loft([outer, inner], () => [0, 0, s]).loft([inner, deep], (p) => [cx - p[0], 0.3 - (p[1] - b.belt), 0]);
    }
  }

  // Windscreen and rear window: painted edge, black band, glass.
  const F = [-1, -0.95, -0.91, -0.5, 0, 0.5, 0.91, 0.95, 1];
  const face = (at: (f: number, t: number) => P3, lo: number, hi: number, dir: number): void => {
    const band = 0.035;
    const H = [0, lo, lo + band, lo + (hi - lo) * 0.35, lo + (hi - lo) * 0.65, hi - band, hi, 1].filter((v, i, a) => i === 0 || v > (a[i - 1] ?? 0) + 1e-4);
    for (let j = 0; j + 1 < H.length; j++) for (let k = 0; k + 1 < F.length; k++) {
      const t0 = H[j] ?? 0;
      const t1 = H[j + 1] ?? 1;
      const f0 = F[k] ?? 0;
      const f1 = F[k + 1] ?? 0;
      const fm = Math.abs((f0 + f1) / 2);
      const tm = (t0 + t1) / 2;
      const inside = fm < 0.95 && tm > lo && tm < hi;
      const win = inside && fm < 0.91 && tm > lo + band && tm < hi - band;
      (win ? glass : inside ? trim : paint).quad(at(f0, t0), at(f1, t0), at(f1, t1), at(f0, t1), [dir, 0.4, 0]);
    }
  };
  face(screen, 0.05, 0.96, 1);
  face(back, b.rearGlass[0], b.rearGlass[1], -1);

  // Roof
  const xs: number[] = [];
  for (let k = 0; k <= 10; k++) xs.push(C.rr + ((C.rf - C.rr) * k) / 10);
  const zs = [-1, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1];
  paint.loft(xs.map((x) => zs.map((f) => roofAt(x, f))), () => [0, 1, 0]);
  // Gutters
  for (const s of [-1, 1]) for (let k = 0; k < 10; k++) {
    const p = roofAt(xs[k] ?? 0, s * 0.985);
    const q = roofAt(xs[k + 1] ?? 0, s * 0.985);
    trim.bar([p[0], p[1] + 0.004, p[2]], [q[0], q[1] + 0.004, q[2]], 0.01, 0.014);
  }
  return C;
}
