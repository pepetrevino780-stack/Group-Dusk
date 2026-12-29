// Small words cut from flat strokes, for sponsor patches and start numbers on a suit. Capitals and digits that the
// game's own made-up sponsors need. Pure.

type Stroke = readonly [x0: number, y0: number, x1: number, y1: number];
/** Strokes in a box 0..1 wide and 0..1 high. */
const GLYPH: Readonly<Record<string, readonly Stroke[]>> = {
  A: [[0, 0, 0.3, 1], [0.3, 1, 0.7, 1], [0.7, 1, 1, 0], [0.18, 0.34, 0.82, 0.34]],
  B: [[0, 0, 0, 1], [0, 1, 0.8, 1], [0.9, 0.95, 0.9, 0.55], [0, 0.52, 0.85, 0.52], [1, 0.48, 1, 0.05], [0, 0, 0.9, 0]],
  D: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0.7, 1, 1, 0.7], [1, 0.7, 1, 0.3], [1, 0.3, 0.7, 0], [0.7, 0, 0, 0]],
  E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]],
  G: [[1, 1, 0.1, 1], [0, 0.95, 0, 0.05], [0.1, 0, 1, 0], [1, 0, 1, 0.48], [1, 0.48, 0.55, 0.48]],
  I: [[0.5, 0, 0.5, 1]],
  K: [[0, 0, 0, 1], [0.08, 0.45, 0.95, 1], [0.3, 0.6, 1, 0]],
  L: [[0, 1, 0, 0], [0, 0, 1, 0]],
  N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]],
  O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]],
  P: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.48], [1, 0.48, 0, 0.48]],
  R: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5], [0.45, 0.5, 1, 0]],
  S: [[1, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 1, 0.5], [1, 0.5, 1, 0], [1, 0, 0, 0]],
  T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
  U: [[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 1]],
  V: [[0, 1, 0.5, 0], [0.5, 0, 1, 1]],
  0: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]],
  1: [[0.2, 0.8, 0.55, 1], [0.55, 1, 0.55, 0]],
  2: [[0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5], [0, 0.5, 0, 0], [0, 0, 1, 0]],
  3: [[0, 1, 1, 1], [1, 1, 1, 0], [0.2, 0.5, 1, 0.5], [0, 0, 1, 0]],
  4: [[0, 1, 0, 0.45], [0, 0.45, 1, 0.45], [0.8, 1, 0.8, 0]],
  5: [[1, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 1, 0.5], [1, 0.5, 1, 0], [1, 0, 0, 0]],
  6: [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 0, 0.5]],
  7: [[0, 1, 1, 1], [1, 1, 0.4, 0]],
  8: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0], [0, 0.5, 1, 0.5]],
  9: [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 1, 0.5]],
};

export interface Bar4 {
  /** Four corners against the clock, in units of the letter height; the word is centred on 0, 0. */
  p: ReadonlyArray<readonly [number, number]>;
}

/** A word as bars, `h` = 1 high. */
export function wordBars(text: string, bold = 0.2, gap = 0.3): { bars: Bar4[]; width: number } {
  const wide = 0.62;
  const bars: Bar4[] = [];
  let x = 0;
  for (const ch of text) {
    const g = GLYPH[ch];
    if (!g) {
      x += 0.4;
      continue;
    }
    const w = ch === 'I' || ch === '1' ? 0.3 : wide;
    for (const [a, b, c, d] of g) {
      const p0 = [x + a * w, bold / 2 + b * (1 - bold)] as const;
      const p1 = [x + c * w, bold / 2 + d * (1 - bold)] as const;
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      const [ux, uy] = [((p1[0] - p0[0]) / L) * bold * 0.5, ((p1[1] - p0[1]) / L) * bold * 0.5];
      // Ends reach half a stroke further, so corners close
      bars.push({ p: [[p0[0] - ux + uy, p0[1] - uy - ux], [p1[0] + ux + uy, p1[1] + uy - ux], [p1[0] + ux - uy, p1[1] + uy + ux], [p0[0] - ux - uy, p0[1] - uy + ux]] });
    }
    x += w + gap;
  }
  const width = Math.max(0, x - gap);
  return { bars: bars.map((b) => ({ p: b.p.map(([px, py]) => [px - width / 2, py - 0.5] as const) })), width };
}
