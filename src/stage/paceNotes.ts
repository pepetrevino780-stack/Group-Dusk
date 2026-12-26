// Curvature -> pace notes (CLAUDE.md section 10). Pure: no Three.js / DOM imports.
// Curvature sign: + = left turn (heading rotates about +Y; z negative = left), see stageGen.ts.
import { CONFIG } from '../config';
import type { PaceExtra, PaceNote } from '../types';
import type { Zone } from './course';

const P = CONFIG.pace;

/** Per-sample arrays along the centerline (equal spacing not required). */
export interface PaceInput {
  count: number;
  dist: ArrayLike<number>; // m along centerline
  curvature: ArrayLike<number>; // 1/m, signed (+ = left)
  vcurv: ArrayLike<number>; // vertical curvature d(grade)/ds, 1/m (- = crest)
  width: ArrayLike<number>; // road width, m
}

/** Severity from corner radius: <15 m -> 1 (hairpin) ... >= 130 m -> 6 (flat out). */
export function severityForRadius(r: number): PaceNote['severity'] {
  const t = P.severityRadii; // [15, 30, 50, 80, 130]
  if (r < (t[0] ?? 15)) return 1;
  if (r < (t[1] ?? 30)) return 2;
  if (r < (t[2] ?? 50)) return 3;
  if (r < (t[3] ?? 80)) return 4;
  if (r < (t[4] ?? 130)) return 5;
  return 6;
}

function at(a: ArrayLike<number>, i: number): number {
  return a[i] ?? 0;
}

/** Vertical feature in [s0, s1]: 'jump' if a sharp crest, 'crest' if a soft one, else null. */
function verticalFeature(inp: PaceInput, i0: number, i1: number): 'jump' | 'crest' | null {
  let min = 0;
  for (let i = Math.max(0, i0); i <= Math.min(inp.count - 1, i1); i++) min = Math.min(min, at(inp.vcurv, i));
  if (min < -P.jumpVcurv) return 'jump';
  if (min < -P.crestVcurv) return 'crest';
  return null;
}

function indexAtDist(inp: PaceInput, s: number, from: number, dir: 1 | -1): number {
  let i = from;
  while (i + dir >= 0 && i + dir < inp.count && (dir > 0 ? at(inp.dist, i) < s : at(inp.dist, i) > s)) i += dir;
  return i;
}

export function buildPaceNotes(inp: PaceInput, zones: readonly Zone[] = [], boulders: ReadonlyArray<{ s: number; side: 'L' | 'R' }> = []): PaceNote[] {
  const notes: PaceNote[] = [];
  const n = inp.count;
  const used = new Uint8Array(n); // samples covered by a corner note (for straight notes)
  let i = 0;
  while (i < n) {
    const k = at(inp.curvature, i);
    if (Math.abs(k) <= P.cornerCurv) {
      i++;
      continue;
    }
    // A corner: consecutive samples above the threshold with the same sign.
    const sign = Math.sign(k);
    const start = i;
    let maxK = 0;
    while (i < n && Math.abs(at(inp.curvature, i)) > P.cornerCurv && Math.sign(at(inp.curvature, i)) === sign) {
      maxK = Math.max(maxK, Math.abs(at(inp.curvature, i)));
      i++;
    }
    const end = i - 1;
    const s0 = at(inp.dist, start);
    const s1 = at(inp.dist, end);
    if (s1 - s0 < P.minCornerM) continue; // noise, not a corner
    const extras: PaceExtra[] = [];
    // How far it turns, and whether it closes up or opens on the way
    let turned = 0;
    let half1 = 0;
    let half2 = 0;
    for (let j = start; j <= end; j++) {
      const q = Math.abs(at(inp.curvature, j));
      const ds = at(inp.dist, Math.min(end, j + 1)) - at(inp.dist, j);
      turned += q * ds;
      if (at(inp.dist, j) < s0 + (s1 - s0) * 0.5) half1 = Math.max(half1, q);
      else half2 = Math.max(half2, q);
    }
    if (half2 > half1 * P.tightenBy) extras.push('tightens');
    else if (half1 > half2 * P.tightenBy && turned > 1) extras.push('opens');
    if (s1 - s0 > P.longM || (turned * 180) / Math.PI > P.longDeg) extras.push('long');
    if (boulders.some((b) => b.s > s0 - 5 && b.s < s1 + 5 && b.side === (sign > 0 ? 'L' : 'R'))) extras.push('dontCut');
    // narrows: width inside the corner (or just before it) drops below the width on approach
    const iBefore = indexAtDist(inp, s0 - P.narrowLookM, start, -1);
    let minW = Infinity;
    for (let j = iBefore; j <= end; j++) minW = Math.min(minW, at(inp.width, j));
    if (at(inp.width, iBefore) - minW > P.narrowDropM) extras.push('narrows');
    const v = verticalFeature(inp, indexAtDist(inp, s0 - P.vertLookM, start, -1), end);
    if (v) extras.push(v);
    for (let j = start; j <= end; j++) used[j] = 1;
    notes.push({ distanceM: s0, dir: sign > 0 ? 'L' : 'R', severity: severityForRadius(1 / maxK), extras });
  }
  // Crests / jumps on straights get an 'S' note.
  i = 0;
  while (i < n) {
    const vc = at(inp.vcurv, i);
    if (vc >= -P.crestVcurv || used[i]) {
      i++;
      continue;
    }
    const start = i;
    let min = vc;
    while (i < n && at(inp.vcurv, i) < -P.crestVcurv) {
      min = Math.min(min, at(inp.vcurv, i));
      i++;
    }
    let inCorner = false;
    for (let j = start; j < i; j++) if (used[j]) inCorner = true;
    if (inCorner) continue;
    notes.push({ distanceM: at(inp.dist, start), dir: 'S', severity: 6, extras: [min < -P.jumpVcurv ? 'jump' : 'crest'] });
  }
  // Bridges, tunnels and water get a call of their own, or go with the bend they are in.
  for (const z of zones) {
    const word = z.kind === 'bridge' ? 'bridge' : z.kind === 'tunnel' ? 'tunnel' : z.kind === 'wade' ? 'water' : null;
    if (!word) continue;
    const near = notes.find((q) => q.dir !== 'S' && q.distanceM > z.from - 25 && q.distanceM < z.to);
    if (near) near.extras.unshift(word);
    else notes.push({ distanceM: z.from, dir: 'S', severity: 6, extras: [word] });
  }
  notes.sort((a, b) => a.distanceM - b.distanceM);
  return notes;
}

/**
 * Notes to show now: those starting within `leadS` seconds at the current speed (and not yet
 * passed), at most `max`. Writes into `out` (reused array) and returns how many.
 */
export function visibleNotes(notes: readonly PaceNote[], distM: number, speed: number, out: PaceNote[], max: number = P.maxVisible): number {
  const v = Math.abs(speed);
  const ahead = Math.max(P.minLeadM, v * P.leadS);
  const slow = Math.max(P.minLeadM, v * (P.leadS + P.leadSlowS));
  let c = 0;
  for (const note of notes) {
    if (note.distanceM < distM - P.keepAfterM) continue;
    if (note.distanceM > distM + slow) break;
    if (note.distanceM > distM + (note.dir !== 'S' && note.severity <= 3 ? slow : ahead)) continue;
    out[c++] = note;
    if (c >= max) break;
  }
  out.length = c;
  return c;
}
