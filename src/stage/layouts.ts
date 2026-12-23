// Hand-drawn maps: control points of the centre line, [east, north, height] in metres, starting at
// the origin and heading east. Circuits close on themselves; keep separate stretches 30 m apart.
export type PlanPoint = readonly [number, number, number];

/** Forest circuit: long bottom straight, esses through the timber, tight hairpin home. */
export const SAWMILL: readonly PlanPoint[] = [
  [0, 0, 0], [45, 0, 0], [92, 0, 0], [130, 12, 1], [146, 44, 2], [128, 74, 3], [92, 76, 4], [64, 58, 4], [32, 52, 3], [8, 76, 3],
  [22, 108, 4], [18, 142, 5], [-16, 154, 5], [-46, 134, 4], [-50, 98, 3], [-46, 62, 2], [-72, 38, 1], [-74, 12, 0], [-44, 0, 0],
];

/** Desert circuit: a fast kidney with a jump on the back straight and one big stop. */
export const SCORPION: readonly PlanPoint[] = [
  [0, 0, 0], [60, 0, 0], [120, 4, 0], [168, 26, 1], [186, 72, 3], [160, 112, 4], [112, 118, 4], [60, 112, 4], [8, 108, 4], [-44, 112, 4],
  [-92, 124, 3], [-136, 108, 2], [-142, 68, 1], [-108, 48, 1], [-78, 30, 0], [-46, 4, 0],
];

/** Snow circuit: three hairpins and a chicane packed into a small space. */
export const IGLOO: readonly PlanPoint[] = [
  [0, 0, 0], [40, 0, 0], [84, 0, 0], [116, 14, 1], [118, 44, 1], [88, 56, 2], [44, 52, 2], [14, 66, 2], [16, 94, 3], [48, 104, 3],
  [90, 100, 3], [122, 112, 3], [124, 142, 3], [92, 156, 2], [42, 152, 2], [-6, 156, 2], [-46, 142, 1], [-48, 106, 1], [-34, 74, 1], [-52, 42, 0], [-60, 14, 0], [-34, 0, 0],
];

/** A road that winds up round a mountain, a little over twice, to the summit. */
export function corkscrew(): PlanPoint[] {
  const out: PlanPoint[] = [[0, 0, 0], [45, 0, 0]];
  const cx = 90;
  const cn = 168;
  const turns = 2.35;
  const n = 34;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const a = -Math.PI / 2 + turns * 2 * Math.PI * t;
    // Rocks push the road in and out, so it never is one long left.
    const r = 168 - 124 * t + (k > 1 && k < n - 1 ? 9 * (1 - 0.35 * t) * Math.sin(k * 1.9) : 0);
    out.push([cx + Math.cos(a) * r, cn + Math.sin(a) * r, 74 * t ** 0.92]);
  }
  return out;
}

/** Hairpins up (rise > 0) or down a mountainside, legs of changing length with a kink in each. */
export function switchbacks(legs: readonly number[], rise: number, gap: number): PlanPoint[] {
  const out: PlanPoint[] = [[0, 0, 0], [50, 0, rise * 0.1]];
  let x = 90;
  let n = 0;
  let h = rise * 0.3;
  let dir = 1;
  legs.forEach((len, k) => {
    const mid = x + (dir * len) / 2;
    const end = x + dir * len;
    out.push([x, n, h]);
    out.push([mid, n + (k % 2 === 0 ? 5 : -5), h + rise * 0.42]);
    out.push([end, n, h + rise * 0.84]);
    if (k === legs.length - 1) {
      out.push([end + dir * 45, n + 4, h + rise * 1.1], [end + dir * 95, n + 6, h + rise * 1.2]);
      return;
    }
    out.push([end + dir * gap * 0.46, n + gap * 0.24, h + rise * 0.9], [end + dir * gap * 0.46, n + gap * 0.76, h + rise * 0.96]);
    n += gap;
    h += rise;
    x = end;
    dir = -dir;
  });
  return out;
}
