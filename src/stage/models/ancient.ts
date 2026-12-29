// Old stones: the stepped temples, faces and gates of the forest, and the pyramids, lions and columns of the
// desert. Invented buildings in the spirit of real ones, none a copy. Local +Z faces the road, y = 0 is the ground.
import * as THREE from 'three';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';

const ST = [0x8f8c7c, 0xa09c88, 0x7c7a6a, 0xaaa690];
const MOSS = [0x5f7f3e, 0x76974a, 0x4c6e3a];
const RED = 0xa8402f;
const GOLD = 0xe0b040;
const TEAL = 0x2f8f86;
const DARK = 0x241e2a;
const any = (k: Kit, list: readonly number[]): number => list[k.rng.int(0, list.length - 1)] ?? 0x888888;

/** Four-sided block that narrows upward: w/d at the foot, times `top` at the top. */
export const frustum = (w: number, h: number, d: number, top: number, x = 0, y = 0, z = 0): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2, h, 4, 1).rotateY(Math.PI / 4).scale(w, 1, d).translate(x, y + h / 2, z);

/** Leaves hanging over an edge at (x, y, z): a cushion and a few strands. */
export function vines(k: Kit, x: number, y: number, z: number, w: number, drop: number): void {
  const n = Math.max(2, Math.round(w / 0.9));
  k.add(any(k, MOSS), stone(k.rng, 0, w * 0.55, 0.4, 0.7, 0.2).translate(x, y + 0.1, z - 0.2));
  for (let q = 0; q < n; q++) {
    const l = drop * (0.35 + 0.65 * k.rng.float());
    k.add(any(k, MOSS), box(0.26, l, 0.12, x + ((q + 0.5) / n - 0.5) * w, y - l / 2, z + 0.12));
  }
}

/** A bowl of fire on a stone foot. */
export function brazier(k: Kit, x: number, y: number, z: number, s = 1): void {
  k.add(ST[2] ?? 0, frustum(1 * s, 1.5 * s, 1 * s, 0.7, x, y, z)).add(0x5a4438, cyl(0.85 * s, 0.4 * s, 0.6 * s, x, y + 1.75 * s, z, 8));
  k.shine(0xff8a2a, cone(0.5 * s, 1.3 * s, x, y + 2.6 * s, z, 5)).shine(0xffe07a, cone(0.26 * s, 0.8 * s, x + 0.05, y + 2.45 * s, z + 0.08, 5)).glow(x, y + 2.5 * s, z, 5 * s, 0xff8a3a, 0.85);
}

/** Head of a feathered snake at the foot of a stair, looking along +Z. */
function serpent(k: Kit, x: number, y: number, z: number, s: number): void {
  k.at(x, y, z, 0, () => {
    k.box(ST[1] ?? 0, 1.7, 1.5, 2.6, 0, 0.75, 0).box(ST[0] ?? 0, 1.9, 0.6, 1.5, 0, 1.75, -0.4).box(RED, 1.2, 0.35, 1.2, 0, 0.75, 1.1);
    for (const e of [-1, 1]) k.box(0xf4ead0, 0.2, 0.5, 0.2, e * 0.5, 0.95, 1.6).add(GOLD, cyl(0.3, 0.3, 0.2, 0, 0, 0, 6).rotateZ(Math.PI / 2).translate(e * 0.95, 1.5, 0.4)).add(DARK, cyl(0.15, 0.15, 0.25, 0, 0, 0, 6).rotateZ(Math.PI / 2).translate(e * 0.95, 1.5, 0.4));
    for (let q = 0; q < 5; q++) k.add([TEAL, RED, GOLD, RED, TEAL][q] ?? TEAL, box(0.5, 1.5, 0.3).translate(0, 1.2, 0).rotateZ((q - 2) * 0.42).translate(0, 1.1, -1.1));
  }, s);
}

/** A round carved stone with rings and rays, facing +Z. */
export function sunStone(k: Kit, x: number, y: number, z: number, r: number): void {
  const disc = (rr: number, c: number, off: number, n = 14): void => void k.add(c, new THREE.CylinderGeometry(rr, rr, 0.24, n).rotateX(Math.PI / 2).translate(x, y, z + off));
  disc(r, ST[0] ?? 0, 0);
  disc(r * 0.84, GOLD, 0.1);
  disc(r * 0.66, TEAL, 0.18);
  disc(r * 0.46, GOLD, 0.26, 10);
  k.box(RED, r * 0.34, r * 0.18, 0.2, x, y - r * 0.17, z + 0.42);
  for (const s of [-1, 1]) k.box(DARK, r * 0.13, r * 0.13, 0.2, x + s * r * 0.17, y + r * 0.1, z + 0.42);
  for (let q = 0; q < 12; q++) k.add(q % 2 ? RED : GOLD, box(r * 0.12, r * 0.28, 0.2).translate(0, r * 1.02, 0).rotateZ((q / 12) * Math.PI * 2).translate(x, y, z));
}

/** Stepped temple with a stair up the front. `w` at the foot, `n` tiers. */
export function temple(k: Kit, w: number, n: number, o: { broken?: number; paint?: number; fire?: boolean } = {}): void {
  const rng = k.rng;
  const h = w * 0.092;
  const out = (w * 0.62) / 2 / n;
  const paintIt = o.paint ?? 0.6;
  for (let q = 0; q < n; q++) {
    const s = w - q * out * 2;
    k.add(ST[q % 3] ?? 0, frustum(s, h, s, 0.94, 0, q * h - (q ? 0 : 1.5), 0)).box(ST[(q + 1) % 4] ?? 0, s * 0.965, h * 0.17, s * 0.965, 0, (q + 1) * h - h * 0.08, 0);
    if (rng.chance(paintIt)) k.box(q % 2 ? TEAL : RED, s * 0.972, h * 0.2, s * 0.972, 0, (q + 0.62) * h, 0);
    // Panels in the walls
    const m = Math.max(3, Math.round(s / 4.4));
    for (let e = 0; e < m; e++) for (const side of [-1, 1]) {
      const at = ((e + 0.5) / m - 0.5) * s * 0.92;
      if (Math.abs(at) > w * 0.13) k.box(e % 2 ? GOLD : (ST[2] ?? 0), s * 0.045, h * 0.34, 0.24, at, (q + 0.32) * h, s * 0.487);
      k.box(ST[2] ?? 0, 0.24, h * 0.34, s * 0.05, side * s * 0.487, (q + 0.32) * h, at);
    }
    if (rng.chance(0.75)) vines(k, (rng.float() - 0.5) * s * 0.8 + (rng.chance(0.5) ? 1 : -1) * w * 0.1, (q + 1) * h, s * 0.48, rng.range(2, 5), h * 0.9);
    if (o.broken && rng.float() < o.broken) for (let e = 0; e < 4; e++) k.add(ST[e % 4] ?? 0, stone(rng, 0, rng.range(0.7, 1.7), rng.range(0.5, 1.1), rng.range(0.7, 1.5), 0.24).translate((rng.chance(0.5) ? 1 : -1) * s * 0.46 + rng.signed() * 2, (q + 1) * h + 0.3, s * 0.4 + rng.signed() * 2));
  }
  const top = n * h;
  // Stair with side walls
  const sw = w * 0.17;
  const run = (w - (w - n * out * 2)) / 2 + 1.6;
  const steps = Math.round(top / 0.55);
  for (let q = 0; q < steps; q++) k.box(q % 2 ? (ST[1] ?? 0) : (ST[3] ?? 0), sw, 0.6, run / steps + 0.5, 0, (q + 0.5) * (top / steps) - 0.05, w / 2 + 1.6 - ((q + 0.5) * run) / steps);
  for (const s of [-1, 1]) {
    k.add(ST[0] ?? 0, beam(s * sw * 0.6, 0.2, w / 2 + 1.7, s * sw * 0.6, top + 0.3, w / 2 + 1.6 - run, w * 0.034)).add(GOLD, beam(s * sw * 0.6, 0.2 + w * 0.02, w / 2 + 1.7, s * sw * 0.6, top + 0.3 + w * 0.02, w / 2 + 1.6 - run, w * 0.012));
    serpent(k, s * sw * 0.6, 0, w / 2 + 2.4, w * 0.028);
    if (o.fire !== false) brazier(k, s * sw * 1.25, 0, w / 2 + 2.4, w * 0.03);
  }
  // House on top
  const s = w - n * out * 2;
  const H = s * 0.42;
  k.add(ST[1] ?? 0, frustum(s * 0.78, H, s * 0.6, 0.95, 0, top, 0)).box(RED, s * 0.84, H * 0.16, s * 0.66, 0, top + H, 0).box(GOLD, s * 0.88, H * 0.07, s * 0.7, 0, top + H * 1.11, 0);
  k.pane(DARK, s * 0.18, H * 0.66, 0, top + H * 0.33, s * 0.305).shine(0xff9a4a, box(s * 0.1, H * 0.3, 0.1, 0, top + H * 0.16, s * 0.302));
  for (const e of [-1, 1]) k.box(TEAL, s * 0.05, H * 0.8, s * 0.05, e * s * 0.15, top + H * 0.4, s * 0.33).box(ST[2] ?? 0, s * 0.05, H * 0.8, s * 0.05, e * s * 0.33, top + H * 0.4, s * 0.33);
  k.glow(0, top + H * 0.4, s * 0.45, w * 0.14, 0xff8a3a, 0.7);
  // Crest
  for (let q = 0; q < 7; q++) k.add([TEAL, GOLD, RED, GOLD, RED, GOLD, TEAL][q] ?? GOLD, box(s * 0.055, H * (1 - Math.abs(q - 3) * 0.12), 0.3).translate(0, H * 0.5, 0).rotateZ(-(q - 3) * 0.2).translate(0, top + H * 1.1, 0));
  sunStone(k, 0, top + H * 1.35, 0.3, s * 0.13);
}

/** Great stone face, tilted, half sunk, with a garden on its head. */
export function face(k: Kit, h: number, tilt: number): void {
  const rng = k.rng;
  const u = h / 8;
  const g = (f: () => void): void => void k.at(0, -h * 0.14, 0, 0, f, u);
  g(() => {
    const S = ST[0] ?? 0;
    const lean = (geo: THREE.BufferGeometry): THREE.BufferGeometry => geo.rotateZ(tilt).rotateX(-0.06);
    const b = (c: number, w: number, hh: number, d: number, x: number, y: number, z: number): void => void k.add(c, lean(box(w, hh, d, x, y, z)));
    k.add(S, lean(frustum(5.4, 8, 4.6, 0.92)));
    b(ST[1] ?? 0, 6.2, 1.2, 5.2, 0, 7.4, 0);
    b(ST[2] ?? 0, 5.6, 0.8, 0.7, 0, 5.9, 2.3);
    b(ST[1] ?? 0, 1.1, 2.3, 1, 0, 4.7, 2.6);
    b(ST[2] ?? 0, 1.7, 0.5, 1, 0, 3.7, 2.7);
    for (const s of [-1, 1]) {
      k.add(ST[3] ?? 0, lean(new THREE.CylinderGeometry(0.72, 0.72, 0.5, 8).rotateX(Math.PI / 2).translate(s * 1.45, 5, 2.35))).add(DARK, lean(new THREE.CylinderGeometry(0.4, 0.4, 0.56, 8).rotateX(Math.PI / 2).translate(s * 1.45, 5, 2.4)));
      k.add(ST[1] ?? 0, lean(new THREE.CylinderGeometry(1, 1, 0.7, 8).rotateZ(Math.PI / 2).translate(s * 2.95, 4.3, 0.4))).add(TEAL, lean(new THREE.CylinderGeometry(0.5, 0.5, 0.8, 8).rotateZ(Math.PI / 2).translate(s * 3, 4.3, 0.4)));
    }
    for (const [w, hh, c] of [[3.3, 1.7, ST[2] ?? 0], [2.7, 1.2, ST[3] ?? 0], [2, 0.6, DARK]] as const) b(c, w, hh, 0.5, 0, 2.3, 2.2 + (3.4 - w) * 0.16);
    for (let q = 0; q < 4; q++) b(0xd8d0b8, 0.36, 0.5, 0.2, (q - 1.5) * 0.48, 2.3, 2.72);
    for (let q = 0; q < 5; q++) k.add([TEAL, RED, GOLD, RED, TEAL][q] ?? TEAL, lean(box(0.9, 1.9 - Math.abs(q - 2) * 0.25, 0.5, (q - 2) * 1.12, 8.7 - Math.abs(q - 2) * 0.16, 0.6)));
    k.add(MOSS[1] ?? 0, lean(stone(rng, 0, 3, 0.8, 2.4, 0.2).translate(0.3, 8.1, -0.8)));
    k.at(0, 0, 0, 0, () => vines(k, -1.8, 7.3, 2.75, 2, 3));
  });
  for (let q = 0; q < 5; q++) k.add(ST[q % 4] ?? 0, stone(rng, 0, rng.range(0.5, 1.5), rng.range(0.4, 1), rng.range(0.5, 1.4), 0.26).translate((rng.chance(0.5) ? 1 : -1) * h * rng.range(0.4, 0.8), 0.1, rng.range(0, h * 0.5)));
}

/** Old gate with two carved posts and a double beam; walls that crumble away from it. */
export function gate(k: Kit, h: number, w: number): void {
  const rng = k.rng;
  for (const s of [-1, 1]) {
    k.add(ST[0] ?? 0, frustum(2.4, h, 2.4, 0.84, s * w * 0.5, -0.6, 0)).box(ST[1] ?? 0, 3, 0.9, 3, s * w * 0.5, 0.2, 0);
    for (let q = 0; q < 4; q++) k.box([RED, GOLD, TEAL, GOLD][q] ?? RED, 2.2 - q * 0.06, 0.3, 2.3 - q * 0.06, s * w * 0.5, 1.8 + q * (h * 0.19), 0.1);
    // Broken wall
    let x = w * 0.5 + 1.6;
    let hh = h * 0.62;
    for (let q = 0; q < 5; q++) {
      k.box(ST[q % 4] ?? 0, 1.9, hh + 1, 1.3, s * x, hh / 2 - 0.5, rng.signed() * 0.12);
      x += 1.85;
      hh *= rng.range(0.55, 0.92);
    }
    for (let q = 0; q < 4; q++) k.add(ST[q % 4] ?? 0, stone(rng, 0, 1, 0.6, 0.9, 0.2, 0.7).translate(s * (x + rng.signed() * 2), 0.2, rng.range(0, 3)));
  }
  k.box(ST[1] ?? 0, w + 4.4, 1.5, 2.8, 0, h + 0.1, 0).box(RED, w + 4.8, 0.4, 3.1, 0, h + 1, 0).box(ST[0] ?? 0, w + 2.6, 1.3, 2.4, 0, h + 1.8, 0).box(GOLD, w + 3, 0.28, 2.6, 0, h + 2.5, 0);
  sunStone(k, 0, h + 2, 1.3, 1.5);
  for (const s of [-1, 1]) vines(k, s * w * 0.3, h - 0.6, 1.3, 2.2, 2.6);
  for (let q = 0; q < 4; q++) k.box(ST[q % 4] ?? 0, w * 0.9 + 1 - q * 0.4, 0.3, 1.2, 0, 0.1 + q * 0.26, 3.6 - q * 1.1);
}

/** Ceremonial square: a low platform, columns, an altar with the round stone. */
export function plaza(k: Kit, w: number, d: number): void {
  const rng = k.rng;
  for (const [q, s] of [1, 0.93].entries()) k.box(ST[q] ?? 0, w * s, 0.9, d * s, 0, 0.1 + q * 0.7, 0);
  k.box(RED, w * 0.95, 0.2, d * 0.95, 0, 0.85, 0);
  const n = Math.round(w / 3.2);
  for (let x = 0; x < n; x++) for (let z = 0; z < Math.round(d / 3.2); z++) if (rng.chance(0.4)) k.box(any(k, [0xb4ae98, 0x9a9682, 0xa87a58]), 2.8, 0.1, 2.8, ((x + 0.5) / n - 0.5) * w * 0.9, 1.27, ((z + 0.5) / Math.round(d / 3.2) - 0.5) * d * 0.88);
  for (const s of [-1, 1]) for (let q = 0; q < 4; q++) {
    const h = rng.chance(0.3) ? rng.range(1.4, 3) : 6;
    const [x, z] = [(q - 1.5) * w * 0.25, s * d * 0.36 - 1];
    if (s > 0 && Math.abs(x) < w * 0.16) continue;
    column(k, x, 1.2, z, h, 0.8, h < 6);
  }
  k.add(ST[1] ?? 0, frustum(6, 1.8, 6, 0.8, 0, 1.2, -d * 0.12)).box(GOLD, 5, 0.25, 5, 0, 3, -d * 0.12);
  k.box(ST[0] ?? 0, 1.4, 2.6, 1.4, 0, 4, -d * 0.12 - 1);
  sunStone(k, 0, 6, -d * 0.12 - 0.4, 2.7);
  for (const s of [-1, 1]) {
    brazier(k, s * w * 0.42, 1.2, d * 0.4, 1.1);
    serpent(k, s * 3.4, 0, d * 0.52, 1.1);
  }
  for (let q = 0; q < 4; q++) k.box(ST[(q + 1) % 4] ?? 0, 5.4, 0.36, 0.8, 0, 0.2 + q * 0.3, d * 0.5 + 1.5 - q * 0.6);
}

/** Round pillar of drums. */
export function column(k: Kit, x: number, y: number, z: number, h: number, r: number, broken = false, tone: readonly number[] = ST): void {
  const n = Math.max(2, Math.round(h / (r * 2.2)));
  k.box(tone[1] ?? 0, r * 2.9, r * 0.6, r * 2.9, x, y + r * 0.3, z);
  for (let q = 0; q < n; q++) k.add(tone[q % 3] ?? 0, cyl(r * (0.98 - q * 0.015), r * (1 - q * 0.012), h / n - 0.05, x + k.rng.signed() * 0.05 * (broken ? 2 : 1), y + r * 0.6 + ((q + 0.5) * h) / n, z, 9));
  if (broken) k.add(tone[1] ?? 0, stone(k.rng, 0, r * 0.8, r * 0.5, r * 0.8, 0.3).translate(x, y + h + r * 0.6, z));
  else k.add(tone[3] ?? 0, cyl(r * 1.45, r * 0.95, r * 1.1, x, y + h + r * 1.1, z, 9)).box(tone[1] ?? 0, r * 3, r * 0.6, r * 3, x, y + h + r * 1.9, z);
}

/** Tall arches in a row, the last ones fallen. */
export function arches(k: Kit, n: number, span: number, h: number, tone: readonly number[] = ST, moss = true): void {
  const rng = k.rng;
  for (let q = 0; q <= n; q++) {
    const x = (q - n / 2) * span;
    const gone = q === n || (q === 0 && rng.chance(0.5));
    const hh = gone ? h * rng.range(0.35, 0.6) : h;
    k.add(tone[q % 3] ?? 0, frustum(span * 0.3, hh + 2, span * 0.34, 0.86, x, -2, 0)).box(tone[1] ?? 0, span * 0.36, 0.6, span * 0.4, x, 0.2, 0);
    if (gone) {
      for (let e = 0; e < 5; e++) k.add(tone[e % 4] ?? 0, stone(rng, 0, 1.3, 0.8, 1.1, 0.24, 0.75).translate(x + rng.signed() * span * 0.5, 0.3, rng.range(-1, 4)));
      continue;
    }
    k.box(tone[1] ?? 0, span * 0.34, 0.7, span * 0.38, x, h - 0.3, 0);
    if (q + 1 > n || (q + 1 === n && rng.chance(0.6))) continue;
    const r = span * 0.36;
    for (let e = 0; e < 7; e++) {
      const a = Math.PI * ((e + 0.5) / 7);
      k.add(tone[e % 4] ?? 0, box(span * 0.2, r * 0.56, span * 0.3).rotateZ(a - Math.PI / 2).translate(x + span / 2 + Math.cos(a) * r * 1.12, h + Math.sin(a) * r * 1.05, 0));
    }
    k.box(tone[0] ?? 0, span * 1.02, 1.1, span * 0.32, x + span / 2, h + r * 1.55, 0).box(tone[3] ?? 0, span * 1.02, 0.35, span * 0.38, x + span / 2, h + r * 1.55 + 0.7, 0);
    if (moss) vines(k, x + span / 2 + rng.signed() * 2, h + r * 1.5, span * 0.17, 2.6, 3.2);
  }
}

/** Forest giant: roots like walls, a crown above everything. */
export function kapok(k: Kit, h: number): void {
  const rng = k.rng;
  const B = [0x8a7460, 0x7a6452, 0x9a8468];
  k.add(B[0] ?? 0, cyl(h * 0.038, h * 0.062, h * 0.74, 0, h * 0.35, 0, 9));
  for (let q = 0; q < 8; q++) {
    const a = (q / 8) * Math.PI * 2 + rng.float() * 0.3;
    const l = h * rng.range(0.13, 0.2);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, h * 0.2, -0.25, l, -0.8, -0.35, 0, -0.8, -0.35, 0, h * 0.2, 0.25, 0, -0.8, 0.35, l, -0.8, 0.35, 0, h * 0.2, -0.25, 0, h * 0.2, 0.25, l, -0.8, 0.35, 0, h * 0.2, -0.25, l, -0.8, 0.35, l, -0.8, -0.35], 3));
    k.add(B[q % 3] ?? 0, g.rotateY(a));
  }
  for (let q = 0; q < 7; q++) {
    const a = q * 2.4 + rng.float() * 0.4;
    const y = h * (0.6 + q * 0.03);
    const l = h * (0.34 - q * 0.02);
    const [x, z] = [Math.cos(a) * l, Math.sin(a) * l];
    k.add(B[1] ?? 0, beam(0, y, 0, x, y + l * 0.42, z, h * 0.018));
    k.add(any(k, [0x4c7a34, 0x5f8e3c, 0x3f6e34]), stone(rng, 0, l * 0.6, h * 0.075, l * 0.56, 0.16).translate(x, y + l * 0.5, z));
    if (q % 2) for (let e = 0; e < 3; e++) k.add(MOSS[e] ?? 0, box(0.16, h * 0.2, 0.16, x * (0.7 + e * 0.14), y + l * 0.3 - h * 0.1, z * (0.7 + e * 0.14)));
  }
  k.add(0x5f8e3c, stone(rng, 0, h * 0.3, h * 0.11, h * 0.3, 0.16).translate(0, h * 0.88, 0)).add(0x7aa84a, stone(rng, 0, h * 0.2, h * 0.08, h * 0.2, 0.16).translate(h * 0.04, h * 0.96, 0));
}

/** Broken bit of wall with a doorway. */
export function wallBit(k: Kit, w: number, h: number, tone: readonly number[] = ST, moss = true): void {
  const n = Math.max(3, Math.round(w / 1.5));
  const door = k.rng.int(1, n - 2);
  let hh = h * k.rng.range(0.6, 1);
  for (let q = 0; q < n; q++) {
    const x = ((q + 0.5) / n - 0.5) * w;
    hh = Math.max(h * 0.25, Math.min(h, hh + k.rng.signed() * h * 0.32));
    if (q === door) k.box(tone[1] ?? 0, w / n + 0.8, 0.7, 1.2, x, h * 0.78, 0);
    else k.box(tone[q % 4] ?? 0, w / n + 0.04, hh + 0.8, 0.9 + k.rng.float() * 0.2, x, hh / 2 - 0.4, 0);
    if (moss && k.rng.chance(0.35)) vines(k, x, hh, 0.42, w / n, hh * 0.6);
  }
}

// ---------------------------------------------------------------- desert

const SAND = [0xe0b87c, 0xd4a868, 0xecc890, 0xc8985a];
const BLUE = 0x2f6ab0;

/** Great pyramid in courses, its cap still smooth. */
export function pyramid(k: Kit, w: number, o: { door?: boolean; cap?: number; steps?: number } = {}): void {
  const rng = k.rng;
  const h = w * 0.64;
  const n = o.steps ?? Math.max(8, Math.round(w / 3.4));
  for (let q = 0; q < n; q++) {
    const s = w * (1 - q / n);
    const cap = q >= n - Math.max(1, Math.round(n * 0.14));
    k.add(cap ? (o.cap ?? 0xf0cc68) : (SAND[(q * 3 + (q % 2)) % 4] ?? 0), frustum(s, h / n + 0.02, s, cap ? 1 - 1 / Math.max(1.02, n - q) : 0.985 - 0.35 / Math.max(4, n - q), 0, (q * h) / n - (q ? 0 : 2), 0));
  }
  // Loose blocks and worn corners
  for (let q = 0; q < 16; q++) {
    const y = rng.float() ** 2 * h * 0.6;
    const s = (w / 2) * (1 - y / h);
    const side = rng.int(0, 3);
    const at = rng.signed() * s;
    const [x, z] = side === 0 ? [at, s + 0.4] : side === 1 ? [s + 0.4, at] : side === 2 ? [-s - 0.4, at] : [at, -s - 0.4];
    k.add(SAND[q % 4] ?? 0, box(rng.range(1, 2.4), rng.range(0.7, 1.4), rng.range(1, 2)).rotateY(rng.float()).translate(x, y + 0.2, z));
  }
  if (o.door === false) return;
  const dz = w / 2 - 3.4;
  k.box(SAND[1] ?? 0, 7, 8, 7, 0, 3.4, dz + 1).box(SAND[2] ?? 0, 8.4, 1.4, 8, 0, 7.8, dz + 1).box(BLUE, 8.6, 0.35, 8.2, 0, 7, dz + 1).pane(DARK, 3, 4.8, 0, 2.6, dz + 4.53).pane(0xff9a4a, 1.7, 3, 0, 1.6, dz + 4.55, 0, true);
  for (let q = 0; q < 8; q++) k.box(SAND[q % 2 ? 2 : 0] ?? 0, 4.4, 0.3, 1, 0, 0.1 - q * 0.02 + (7 - q) * 0.12, dz + 5 + q * 0.9);
  for (const s of [-1, 1]) {
    k.add(SAND[2] ?? 0, frustum(1.5, 6.4, 1.5, 0.7, s * 5.4, 0, dz + 7)).add(0xf0cc68, frustum(1.05, 1.2, 1.05, 0.02, s * 5.4, 6.4, dz + 7));
    brazier(k, s * 2.9, 0, dz + 9, 0.9);
  }
}

/** Resting stone lion with a royal head. */
export function sphinx(k: Kit, s: number): void {
  k.at(0, 0, 0, 0, () => {
    const c = (q: number): number => SAND[q % 4] ?? 0;
    k.box(c(3), 9.5, 1.6, 24, 0, 0, -1).box(c(1), 9.8, 0.4, 24.4, 0, 0.9, -1);
    k.add(c(0), frustum(7, 5.4, 15, 0.86, 0, 0.8, -4)).add(c(2), frustum(7.6, 5, 5.4, 0.8, 0, 0.8, -9.4));
    k.add(c(1), frustum(6, 7.4, 4.6, 0.78, 0, 0.8, 3.4));
    for (const e of [-1, 1]) {
      k.box(c(2), 2, 1.9, 9, e * 2.5, 1.8, 7.6).box(c(0), 2.3, 1.3, 1.6, e * 2.5, 1.5, 11.9);
      for (let q = 0; q < 3; q++) k.box(c(3), 0.12, 0.8, 0.5, e * 2.5 + (q - 1) * 0.6, 1.5, 12.6);
      k.add(c(1), frustum(2.2, 3.6, 5, 0.7, e * 3.9, 0.8, -8.4));
    }
    // Head cloth in stripes, face, crown snake
    for (let q = 0; q < 8; q++) k.add(q % 2 ? BLUE : 0xf0cc68, frustum(5.8 - q * 0.26, 0.76, 4.2 - q * 0.18, 0.97, 0, 6.6 + q * 0.74, 3.4));
    k.add(0xf0cc68, frustum(4, 1, 3, 0.6, 0, 12.4, 3.4));
    k.add(c(2), frustum(3.4, 4.4, 1.4, 1, 0, 7.4, 5.2)).box(c(0), 0.8, 1.5, 0.7, 0, 9.4, 6.2).box(0x9a5a3a, 1.5, 0.3, 0.3, 0, 8.2, 6);
    for (const e of [-1, 1]) k.box(0xfff4e0, 0.9, 0.36, 0.2, e * 0.95, 10, 5.95).box(DARK, 0.4, 0.4, 0.24, e * 0.95, 10, 5.98).box(DARK, 1.2, 0.18, 0.2, e * 1, 10.5, 5.96);
    k.box(BLUE, 0.8, 1.8, 0.8, 0, 6.7, 5.9).add(0xf0cc68, cone(0.4, 1.5, 0, 12.6, 5.2, 5));
    k.add(c(1), beam(3.4, 1.4, -11.5, 4.6, 1.4, -6, 0.9));
  }, s);
}

/** Two sloping towers with a gate between them, pictures on the walls, flags. */
export function pylon(k: Kit, w: number, h: number): void {
  for (const s of [-1, 1]) {
    k.add(SAND[0] ?? 0, frustum(w * 0.4, h, 5, 0.84, s * w * 0.3, -0.5, 0)).box(SAND[2] ?? 0, w * 0.37, 0.9, 5, s * w * 0.3, h, 0).box(BLUE, w * 0.355, 0.4, 4.7, s * w * 0.3, h - 0.8, 0);
    // Figures in two rows: simple shapes of people with raised hands
    for (let q = 0; q < 3; q++) for (const r of [0, 1]) {
      const [x, y, z] = [s * w * 0.3 + (q - 1) * w * 0.095, h * (0.24 + r * 0.3), 2.52 - (r ? h * 0.018 : h * 0.006)];
      const c = [0xa84a34, BLUE, 0x3a8a6a][(q + r) % 3] ?? BLUE;
      k.pane(c, w * 0.035, h * 0.13, x, y, z).pane(0x9a5a3a, w * 0.022, h * 0.035, x, y + h * 0.085, z).pane(0x9a5a3a, w * 0.045, h * 0.02, x + s * w * 0.025, y + h * 0.045, z).pane(0xf0cc68, w * 0.026, h * 0.02, x, y + h * 0.11, z);
    }
    k.box(0x6a4a38, 0.3, h * 1.25, 0.3, s * w * 0.13, h * 0.62, 3.1).flag(s * w * 0.13, h * 1.25, 3.1, 2.4, s > 0 ? BLUE : 0xc8483a);
    k.add(SAND[2] ?? 0, frustum(2, h * 0.95, 2, 0.62, s * w * 0.18, 0, 8)).add(0xf0cc68, frustum(1.24, 1.8, 1.24, 0.02, s * w * 0.18, h * 0.95, 8));
    brazier(k, s * w * 0.1, 0, 5.4, 1.1);
  }
  k.box(SAND[1] ?? 0, w * 0.26, h * 0.2, 4.2, 0, h * 0.62, 0).box(0xf0cc68, w * 0.27, 0.4, 4.4, 0, h * 0.73, 0).box(DARK, w * 0.16, h * 0.54, 3, 0, h * 0.26, -0.2);
  k.add(0xf0cc68, new THREE.CylinderGeometry(1, 1, 0.3, 12).rotateX(Math.PI / 2).translate(0, h * 0.62, 2.2));
  for (const s of [-1, 1]) k.add(BLUE, box(2.6, 0.8, 0.24).rotateZ(s * 0.14).translate(s * 2.2, h * 0.63, 2.2));
}

/** Hall of columns, roof mostly gone. */
export function hall(k: Kit, nx: number, nz: number, gap: number, h: number): void {
  const rng = k.rng;
  k.box(SAND[3] ?? 0, nx * gap + 2, 1, nz * gap + 2, 0, 0, 0);
  const up: boolean[][] = [];
  for (let x = 0; x < nx; x++) {
    up[x] = [];
    for (let z = 0; z < nz; z++) {
      const ok = rng.chance(0.74);
      (up[x] as boolean[])[z] = ok;
      column(k, (x - (nx - 1) / 2) * gap, 0.4, (z - (nz - 1) / 2) * gap, ok ? h : rng.range(1.5, h * 0.7), gap * 0.18, !ok, SAND);
      if (ok) k.add(BLUE, cyl(gap * 0.185, gap * 0.185, 0.5, (x - (nx - 1) / 2) * gap, h * 0.82, (z - (nz - 1) / 2) * gap, 9));
    }
  }
  for (let x = 0; x + 1 < nx; x++) for (let z = 0; z < nz; z++) if (up[x]?.[z] && up[x + 1]?.[z] && rng.chance(0.8)) k.box(SAND[z % 3] ?? 0, gap * 1.08, 1, gap * 0.42, (x + 0.5 - (nx - 1) / 2) * gap, h + gap * 0.52, (z - (nz - 1) / 2) * gap);
  // One that fell
  for (let q = 0; q < 4; q++) k.add(SAND[q % 3] ?? 0, cyl(gap * 0.17, gap * 0.17, 1.9, 0, 0, 0, 9).rotateZ(Math.PI / 2 + 0.05).rotateY(0.3).translate(-nx * gap * 0.3 + q * 2.1, 0.9, nz * gap * 0.62 + q * 0.5));
}

/** A giant of stone up to his chest in the sand. */
export function buried(k: Kit, s: number): void {
  k.at(0, 0, 0, 0.18, () => {
    const c = (q: number): number => SAND[q % 4] ?? 0;
    k.add(c(0), frustum(13, 4.6, 7, 0.8, 0, -1.4, 0).rotateZ(0.05)).add(c(1), frustum(5, 2.4, 4.6, 0.8, 0.2, 2.8, 0));
    k.add(c(2), frustum(5.4, 5.6, 5.2, 1.06, 0.2, 4.6, 0.3)).box(c(1), 1, 2, 1, 0.2, 7.2, 3.2).box(c(3), 2.2, 0.5, 0.6, 0.2, 5.6, 3);
    for (const e of [-1, 1]) k.box(c(3), 1.6, 0.5, 0.7, 0.2 + e * 1.4, 8.7, 2.9).box(DARK, 1, 0.55, 0.3, 0.2 + e * 1.4, 8, 3.02).box(c(0), 0.7, 1.7, 1.2, 0.2 + e * 2.9, 7, 0.2);
    for (let q = 0; q < 5; q++) k.add(q % 2 ? 0xc8985a : 0xf0cc68, frustum(6.6 - q * 0.5, 0.8, 6 - q * 0.45, 0.97, 0.2, 10 + q * 0.78, 0.2));
    k.box(c(1), 1.6, 3, 1.6, 0.2, 3.6, 3);
    // The other hand, further off
    k.add(c(0), frustum(2.4, 3.4, 2, 1, 9, -0.6, 4)).add(c(2), frustum(3, 2.2, 1.8, 1.05, 9, 2.6, 4));
    for (let q = 0; q < 4; q++) k.add(c(q), beam(8 + q * 0.7, 4.4, 4, 7.8 + q * 0.8, 6.6 - Math.abs(q - 1.5) * 0.4, 4.3, 0.56));
    k.add(c(3), beam(10.4, 3.6, 4, 11.6, 4.9, 4.2, 0.6));
    k.add(0xe8c890, stone(k.rng, 0, 9, 1.3, 6, 0.14).translate(-2, -0.4, 3));
  }, s);
}

export const SANDSTONE = SAND;
export const OLDSTONE = ST;

/** A whole forgotten city on its own hill: one great temple, two smaller ones, gates, walls, a square. */
export function lostCity(k: Kit, r: number, gy: GroundAt): void {
  k.at(-r * 0.12, 0, -r * 0.42, 0, () => temple(k, r * 0.92, 7, { broken: 0.3, paint: 0.8 }));
  k.at(r * 0.66, gy(r * 0.66, -r * 0.1), -r * 0.1, -0.5, () => temple(k, r * 0.42, 4, { broken: 0.5, paint: 0.5, fire: false }));
  k.at(-r * 0.72, gy(-r * 0.72, r * 0.05), r * 0.05, 0.6, () => temple(k, r * 0.36, 4, { broken: 0.6, paint: 0.4, fire: false }));
  k.at(r * 0.12, 0, r * 0.4, 0, () => plaza(k, r * 0.5, r * 0.34));
  k.at(r * 0.62, 0, r * 0.52, -0.35, () => face(k, r * 0.22, 0.1));
  k.at(-r * 0.6, 0, r * 0.6, 0.3, () => gate(k, 7.5, 6));
}
