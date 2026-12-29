// Landmarks of the volcanic land and of the savanna. Local +Z faces the road.
import * as THREE from 'three';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';

export const BLACK = [0x3a3038, 0x463a42, 0x2c242c];
const GLASS = [0x2a2238, 0x3a2e52, 0x1c1826, 0x4a3c6a];
export const RED = [0xc8704a, 0xb05a3a, 0xd88a5a, 0xa04e34];
export const PALE = [0xe0a878, 0xcc9060, 0xf0c090];
const WOOD = [0x8a6442, 0x74523a, 0x9c7650];
const THATCH = [0xd8b060, 0xc89c4c, 0xb88a40];
const MUD = [0xd89a68, 0xc88450, 0xe4b080];
export const of = (l: readonly number[], q: number): number => l[((Math.round(q) % l.length) + l.length) % l.length] ?? 0xffffff;
const LAVA = 0xff7a1e;
const HOT = 0xffc84a;

/** A cone of its own, with a burning mouth, streams down the front and smoke. */
export function fireCone(k: Kit, r: number, h: number): void {
  const n = 13;
  const rows = 5;
  const R = (f: number): number => r * (0.2 + 0.8 * (1 - f) ** 1.6);
  const bump = Array.from({ length: n }, () => 0.9 + k.rng.float() * 0.2);
  for (let q = 0; q < rows; q++) {
    const [a, b] = [q / rows, (q + 1) / rows];
    const g = new THREE.CylinderGeometry(R(b), R(a), h / rows, n, 1, true);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const j = Math.round(((Math.atan2(p.getX(i), p.getZ(i)) + Math.PI * 2) / (Math.PI * 2)) * n) % n;
      const e = bump[j] ?? 1;
      p.setXYZ(i, p.getX(i) * e, p.getY(i), p.getZ(i) * e);
    }
    k.add(of(BLACK, q), g.translate(0, h * (a + b) * 0.5 - 1, 0));
  }
  k.shine(HOT, new THREE.CircleGeometry(R(1) * 0.98, 13).rotateX(-Math.PI / 2).translate(0, h - 1.6, 0));
  for (const [a, w] of [[0.1, 1.5], [-0.62, 1], [0.86, 1.1], [2.6, 1]] as const) {
    let t: number = a;
    for (let q = 0; q < 9; q++) {
      const [f0, f1] = [1 - q / 9, 1 - (q + 1) / 9];
      const t2 = t + k.rng.signed() * 0.16;
      const P = (f: number, e: number): readonly [number, number, number] => [Math.sin(e) * (R(f) * 1.12 + 0.25), f * h - 0.9, Math.cos(e) * (R(f) * 1.12 + 0.25)];
      const [p0, p1] = [P(f0, t), P(f1, t2)];
      k.shine(q < 3 ? HOT : LAVA, beam(...p0, ...p1, w * (1.1 - q * 0.075)));
      t = t2;
    }
    const e = [Math.sin(t) * r * 1.16, Math.cos(t) * r * 1.16] as const;
    k.shine(LAVA, new THREE.CircleGeometry(w * 2.4, 8).rotateX(-Math.PI / 2).translate(e[0], 0.35, e[1])).glow(e[0], 1.4, e[1], 7, LAVA, 0.7);
  }
  k.glow(0, h, 0, r * 0.7, 0xff8a2a, 1).glow(0, h * 0.5, r * 0.6, r * 0.5, 0xff6a1a, 0.5);
  for (const q of [-1, 0, 1]) k.puff(q * 2, h, 0);
}

/** A wall of basalt columns with curtains of lava falling into a pool. */
export function lavaCliff(k: Kit, r: number): void {
  for (let row = 0; row < 3; row++) for (let q = 0; q < 15; q++) {
    const x = (q - 7) * 2.6 + (row % 2) * 1.3;
    const gap = Math.abs(x) < 3 || Math.abs(x - 10.6) < 1.6;
    const h = 11 + row * 4.5 + 3.4 * Math.sin(q * 1.7 + row) - Math.abs(q - 7) * 0.7 - (gap && row < 2 ? 5 : 0);
    k.add(of(BLACK, q + row), cyl(1.52, 1.56, h + 3, x, h / 2 - 1.5, -row * 2.4 - 3, 6));
  }
  k.fall(0, 16.4, -4.4, 5.4, 16.2, 3.4, false, 'lava').fall(10.6, 14, -4.6, 2.6, 13.8, 2.6, false, 'lava');
  k.shine(LAVA, new THREE.CircleGeometry(1, 16).scale(r * 0.86, r * 0.42, 1).rotateX(-Math.PI / 2).translate(1, 0.3, r * 0.24)).shine(HOT, new THREE.CircleGeometry(1, 11).scale(r * 0.4, r * 0.18, 1).rotateX(-Math.PI / 2).translate(1, 0.36, r * 0.12));
  for (let q = 0; q < 15; q++) k.add(of(BLACK, q), stone(k.rng, 0, k.rng.range(1.4, 2.6), k.rng.range(1, 2.2), 1.8, 0.24).translate(1 + Math.cos(q * 0.42) * r * 0.9, 0.4, r * 0.24 + Math.sin(q * 0.42) * r * 0.45));
  k.glow(1, 3, r * 0.24, r * 0.9, LAVA, 0.9).glow(0, 10, -1, 9, 0xff8a2a, 0.7).puff(0, 4, r * 0.2);
}

/** Shards of black glass, taller than a house, all leaning away from one point. */
export function obsidianCrown(k: Kit, r: number): void {
  for (let q = 0; q < 15; q++) {
    const a = q * 2.4;
    const d = r * 0.13 * Math.sqrt(q) * 1.3;
    const h = (q === 0 ? 25 : 20 - q * 0.9) * k.rng.range(0.8, 1.15);
    const w = 2.6 - q * 0.08;
    const tip = 1.25 + q * 0.02;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    const g = new THREE.CylinderGeometry(w * 0.62, w, h, 5).translate(0, h / 2, 0).toNonIndexed();
    const c = new THREE.ConeGeometry(w * 0.62, h * 0.32, 5).translate(0, h * 1.16, 0).toNonIndexed();
    const lean = q ? 0.1 + d * 0.026 : 0.05;
    for (const e of [g, c]) e.rotateZ(-lean).rotateY(-a).translate(x * tip, -1.4, z * tip);
    k.add(of(GLASS, q), g).add(of(GLASS, q + 1), c);
    if (q % 3 === 1) k.shine(0x9a6aff, beam(x * tip, 0.2, z * tip, x * tip * 1.5, h * 0.4, z * tip * 1.5, 0.24));
  }
  for (let q = 0; q < 12; q++) k.add(of(GLASS, q), cone(0.8, k.rng.range(1.6, 4), Math.cos(q * 0.53) * r * 0.86, 1, Math.sin(q * 0.53) * r * 0.86, 4));
  k.glow(0, 4, 0, r * 0.8, 0x8a5aff, 0.5).glow(0, 1, 4, 7, LAVA, 0.5);
}

/** A research station somebody left in a hurry. */
export function outpost(k: Kit, r: number): void {
  const PANEL = [0xd8dce0, 0xb8c0c8, 0xe8e4dc];
  k.box(0x5a5660, r * 1.7, 0.4, r * 1.1, 0, 0.1, 0);
  // Main dome, one plate missing
  k.at(-r * 0.36, 0, -r * 0.16, 0, () => {
    const d = new THREE.IcosahedronGeometry(8.4, 2).toNonIndexed();
    const p = d.getAttribute('position');
    const keep: number[] = [];
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const [x, z] = [p.getX(i), p.getZ(i)];
      if (y < -0.4 || (x > 2 && z > 1 && y > 2.6)) continue;
      for (let q = 0; q < 3; q++) keep.push(p.getX(i + q), p.getY(i + q), p.getZ(i + q));
    }
    k.add(PANEL[0] ?? 0, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)));
    k.shine(0xffb46a, new THREE.CircleGeometry(6, 10).rotateX(-Math.PI / 2).translate(0, 0.6, 0)).glow(2.6, 4.4, 2.6, 6, 0xffb46a, 0.7);
    for (let q = 0; q < 6; q++) k.add(0x7a8490, beam(2.4 + q * 0.3, 7.4 - q * 0.6, 1.6 + q * 0.5, 3.6 + q * 0.5, 6 - q * 0.8, 3.4 + q * 0.4, 0.2));
    k.box(0x7a8490, 3.4, 3.2, 3, 0, 1.6, 8.6).pane(0x2a2a34, 2, 2.4, 0, 1.4, 10.12);
  });
  // Labs on legs
  for (const [x, z, w, c] of [[r * 0.3, -r * 0.24, 13, 0], [r * 0.58, r * 0.06, 9, 2]] as const) k.at(x, 0, z, x > r * 0.5 ? -0.5 : 0.08, () => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(0x4a4e58, beam(a * w * 0.44, 0, b * 2.2, a * w * 0.38, 2, b * 1.6, 0.3));
    k.box(of(PANEL, c), w, 3.4, 4.6, 0, 3.7, 0).box(0xe0703a, w + 0.1, 0.5, 4.7, 0, 5, 0).box(0x5a6470, w * 0.9, 0.4, 4, 0, 5.6, 0);
    for (let q = 0; q < Math.floor(w / 2.2); q++) k.pane(q % 3 === 1 ? 0xffd890 : 0x2a3444, 1.3, 1.1, (q + 0.5) * 2.2 - w / 2 + 0.3, 3.9, 2.32, 0, q % 3 === 1);
    k.add(0x4a4e58, beam(w * 0.3, 2, 2.4, w * 0.3 + 0.6, 0, 5, 0.9));
  });
  // Mast with a dish, leaning
  k.add(0xd0484a, beam(r * 0.06, 0, -r * 0.42, r * 0.12, 21, -r * 0.5, 0.5));
  for (let q = 0; q < 6; q++) k.add(q % 2 ? 0xf0ece4 : 0xd0484a, beam(r * 0.06 - 1.4 + q * 0.2, 0.4 + q * 3.2, -r * 0.42, r * 0.06 + 1.4 - q * 0.14, 3.2 + q * 3.2, -r * 0.44, 0.16));
  k.add(0xe8e4dc, new THREE.SphereGeometry(2.6, 9, 4, 0, Math.PI * 2, 0, 1.1).rotateX(1.2).translate(r * 0.1, 14, -r * 0.4)).shine(0xff4a3a, box(0.6, 0.6, 0.6, r * 0.12, 21.4, -r * 0.5)).glow(r * 0.12, 21.4, -r * 0.5, 4, 0xff4a3a, 0.9);
  for (let q = 0; q < 3; q++) k.at(-r * 0.05 + q * 4.2, 0, r * 0.32, 0.3, () => k.add(0x2a3a6a, box(3.4, 0.16, 2.2).rotateX(0.7).rotateZ(q === 1 ? 0.3 : 0).translate(0, 1.5, 0)).add(0x7a8490, cyl(0.1, 0.12, 1.4, 0, 0.7, 0, 5)));
  for (const [x, z, c, y] of [[-r * 0.74, r * 0.26, 0xe0703a, 0], [-r * 0.74, r * 0.26, 0x3a7a8a, 2.5], [r * 0.8, -r * 0.3, 0xe0b03a, 0]] as const) k.box(c, 6, 2.5, 2.5, x, 1.3 + y, z).box(0x3a3a44, 0.12, 2.1, 2.1, x + 3.02, 1.3 + y, z);
  k.sign('LAB', 3.4, 1.4, r * 0.3, 6.8, -r * 0.24 + 2);
}

/** Steps of hexagonal columns, an amphitheatre nobody built. */
export function basaltSteps(k: Kit, r: number): void {
  for (let a = 0; a < 21; a++) for (let e = 0; e < 5; e++) {
    const t = Math.PI * (0.92 + (a / 20) * 1.16);
    const d = r * (0.4 + e * 0.135);
    const h = 1.4 + e * 3 + 2.4 * Math.abs(Math.sin(a * 1.9 + e * 2.3)) + (a > 7 && a < 13 ? e * 1.7 : 0);
    k.add(of(BLACK, a + e * 2), cyl(1.5, 1.52, h + 2, Math.cos(t) * d, h / 2 - 1, Math.sin(t) * d * 0.9, 6));
  }
  k.shine(LAVA, new THREE.CircleGeometry(r * 0.26, 11).rotateX(-Math.PI / 2).translate(0, 0.3, -r * 0.04)).glow(0, 2, 0, r * 0.7, LAVA, 0.8);
}

/** Yellow terraces, steam, warm pools. */
export function ventField(k: Kit, r: number): void {
  for (let q = 0; q < 5; q++) k.add(of([0xe8c84a, 0xd8a838, 0xf0dc7a], q), cyl(r * (0.5 - q * 0.08), r * (0.58 - q * 0.08), 1.5, -r * 0.08, 0.5 + q * 1.4, -r * 0.12, 11));
  k.shine(0x4ae0c8, new THREE.CircleGeometry(r * 0.14, 10).rotateX(-Math.PI / 2).translate(-r * 0.08, 7, -r * 0.12));
  for (const [x, z, s] of [[-r * 0.6, r * 0.24, 4.4], [r * 0.52, r * 0.16, 5.4], [r * 0.3, r * 0.5, 3.4]] as const) k.add(0xe8c84a, cyl(s, s * 1.24, 0.8, x, 0.1, z, 10)).shine(0x4ae0c8, new THREE.CircleGeometry(s * 0.8, 10).rotateX(-Math.PI / 2).translate(x, 0.54, z)).glow(x, 1, z, s * 1.4, 0x4ae0c8, 0.4);
  for (const [x, z, h] of [[r * 0.24, -r * 0.4, 7], [-r * 0.52, -r * 0.4, 5], [r * 0.6, -r * 0.24, 4]] as const) k.add(0xa87a4a, cone(h * 0.5, h, x, h / 2 - 0.4, z, 8)).add(0x4a3a34, cyl(h * 0.12, h * 0.14, 0.5, x, h - 0.9, z, 7)).puff(x, h, z);
  k.puff(-r * 0.08, 7.4, -r * 0.12);
}

/** A drill tower with pipes and tanks. */
export function drillRig(k: Kit): void {
  const S = 0xd0783a;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(S, beam(a * 4.4, 0, b * 4.4, a * 1.2, 22, b * 1.2, 0.5));
  for (let q = 0; q < 6; q++) {
    const [w, w2] = [4.4 - q * 0.54, 4.4 - (q + 1) * 0.54];
    const [y, y2] = [q * 3.7, (q + 1) * 3.7];
    for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const) k.add(q % 2 ? 0xe8e0d4 : S, beam(a * w, y, b * w, c * w2, y2, d * w2, 0.22), beam(a * w2, y2, b * w2, c * w2, y2, d * w2, 0.26));
  }
  k.box(0x5a5660, 14, 1, 12, 0, 0.6, 0).box(0x3a3a44, 3.6, 1.6, 3.6, 0, 22.8, 0).add(0xa8a49c, cyl(0.4, 0.4, 22, 0, 11, 0, 7)).shine(0xff4a3a, box(0.6, 0.6, 0.6, 0, 24.2, 0)).glow(0, 24.2, 0, 4.6, 0xff4a3a, 0.9);
  for (const [x, c] of [[8.4, 0xb8b0a8], [12.4, 0xe0b03a]] as const) k.add(c, cyl(1.7, 1.7, 5.4, x, 2.6, -2, 11), cone(1.8, 1, x, 5.7, -2, 11));
  k.add(0x8a8c94, beam(8.4, 1, 0, 0, 1.6, 0, 0.6), beam(12.4, 1, 0, 8.4, 1, 0, 0.5)).box(0xe8e0d4, 5, 3, 4, -9, 1.7, 0).pane(0xffd890, 2, 1.1, -9, 2.2, 2.03, 0, true);
  k.shine(LAVA, new THREE.CircleGeometry(1.5, 9).rotateX(-Math.PI / 2).translate(0, 1.16, 0)).glow(0, 2, 0, 6, LAVA, 0.7).puff(0, 2, 0);
}

// ---------------------------------------------------------------- savanna

/** Giant baobab: bottle trunk, root-like crown. */
export function baobabGiant(k: Kit, h: number): void {
  const B = [0xb08a78, 0xa07a68, 0xc09c88];
  const w = h * 0.2;
  for (let q = 0; q < 5; q++) {
    const R = (f: number): number => w * (1.16 - 0.5 * f * f + 0.12 * Math.sin(f * 5));
    k.add(of(B, q), cyl(R((q + 1) / 5), R(q / 5), (h * 0.62) / 5 + 0.05, 0, ((q + 0.5) * h * 0.62) / 5 - 0.6, 0, 11));
  }
  for (let q = 0; q < 8; q++) k.add(of(B, q), beam(Math.cos(q * 0.785) * w * 0.7, 1.6, Math.sin(q * 0.785) * w * 0.7, Math.cos(q * 0.785) * w * 1.7, -0.6, Math.sin(q * 0.785) * w * 1.7, 1.5));
  for (let q = 0; q < 9; q++) {
    const a = q * 0.698 + k.rng.float() * 0.3;
    const y0 = h * (0.54 + 0.05 * (q % 3));
    const [x1, y1, z1] = [Math.cos(a) * h * 0.27, y0 + h * k.rng.range(0.12, 0.24), Math.sin(a) * h * 0.27];
    k.add(of(B, q), beam(Math.cos(a) * w * 0.4, y0, Math.sin(a) * w * 0.4, x1, y1, z1, h * 0.05));
    for (const e of [-0.45, 0.35]) {
      const [x2, y2, z2] = [Math.cos(a + e) * h * 0.44, y1 + h * k.rng.range(0.04, 0.12), Math.sin(a + e) * h * 0.44];
      k.add(of(B, q + 1), beam(x1, y1, z1, x2, y2, z2, h * 0.026));
      k.add(of([0x8aa04a, 0x748c3e, 0xa0b05a], q), stone(k.rng, 0, h * 0.115, h * 0.05, h * 0.115, 0.14).translate(x2, y2 + h * 0.02, z2));
    }
  }
}

function hut(k: Kit, s: number, q: number): void {
  k.add(of(MUD, q), cyl(2.5 * s, 2.6 * s, 2.5 * s, 0, 1.1 * s, 0, 11));
  // A band of painted triangles
  for (let e = 0; e < 11; e++) {
    const a = ((e + 0.5) / 11) * Math.PI * 2;
    k.pane(of([0xf4e4c4, 0x7a3a2a, 0x3a6a6a], e + q), 0.8 * s, 0.4 * s, Math.sin(a) * 2.52 * s, 1.75 * s, Math.cos(a) * 2.52 * s, a);
  }
  k.pane(0x4a2e22, 1.1 * s, 1.75 * s, 0, 0.85 * s, 2.55 * s).add(of(WOOD, q), beam(-0.65 * s, 0, 2.6 * s, -0.65 * s, 1.9 * s, 2.5 * s, 0.16), beam(0.65 * s, 0, 2.6 * s, 0.65 * s, 1.9 * s, 2.5 * s, 0.16));
  k.add(of(THATCH, q), cone(3.7 * s, 1.9 * s, 0, 3.1 * s, 0, 11), cone(2.7 * s, 1.9 * s, 0, 3.9 * s, 0, 11)).add(of(THATCH, q + 2), cone(1.5 * s, 1.5 * s, 0, 4.8 * s, 0, 9)).add(of(WOOD, 1), cyl(0.12 * s, 0.2 * s, 0.8 * s, 0, 5.8 * s, 0, 6));
}

/** Round houses with painted walls round a yard: granaries, a well, a great tree for shade. */
export function hutVillage(k: Kit, r: number, gy: GroundAt): void {
  for (let q = 0; q < 8; q++) {
    const a = -Math.PI * 0.93 + (q / 7) * Math.PI * 0.86;
    const d = r * (0.66 + 0.12 * (q % 2));
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d * 0.8 + r * 0.16];
    k.at(x, Math.max(0, gy(x, z)) + 0.1, z, Math.atan2(-x, r * 0.5 - z), () => hut(k, 1 + 0.18 * ((q * 7) % 3), q));
  }
  for (const [x, z] of [[-r * 0.2, r * 0.3], [r * 0.34, r * 0.36]] as const) k.at(x, 0, z, 0.4, () => {
    // Granary on legs
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(of(WOOD, 0), cyl(0.14, 0.18, 1.6, a * 0.9, 0.8, b * 0.9, 5));
    k.add(of(MUD, 2), cyl(1.5, 1.2, 2.2, 0, 2.6, 0, 9)).add(of(THATCH, 0), cone(2.1, 1.9, 0, 4.6, 0, 9));
  });
  k.add(0xb8a088, cyl(1.5, 1.6, 1.1, 0, 0.5, r * 0.06, 10)).shine(0x3a90a0, new THREE.CircleGeometry(1.2, 9).rotateX(-Math.PI / 2).translate(0, 1.08, r * 0.06));
  for (const s of [-1, 1]) k.add(of(WOOD, 1), cyl(0.12, 0.14, 3, s * 1.6, 1.5, r * 0.06, 5));
  k.add(of(WOOD, 0), beam(-1.8, 2.9, r * 0.06, 1.8, 2.9, r * 0.06, 0.2));
  for (let q = 0; q < 26; q++) {
    const a = 0.12 + (q / 25) * (Math.PI - 0.24);
    if (q > 10 && q < 15) continue;
    k.add(of(WOOD, q), cyl(0.09, 0.12, 1.3 + (q % 3) * 0.24, Math.cos(a) * r * 0.92, 0.6, Math.sin(a) * r * 0.62 + r * 0.1, 5));
  }
  for (let q = 0; q < 5; q++) k.add(of([0xb0603a, 0x8a4a30, 0xd08a50], q), stone(k.rng, 0, 0.5, 0.62, 0.5, 0.05).translate(-r * 0.05 + q * 0.95, 0.45, r * 0.42));
  k.at(r * 0.1, 0, -r * 0.62, 0, () => baobabGiant(k, 15));
}

/** Boulders that look like an elephant walking: body, head, ears, trunk to the ground. */
export function elephantRock(k: Kit): void {
  const P = (c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rough = 0.12): void => void k.add(of(RED, c), stone(k.rng, 1, sx, sy, sz, rough).translate(x, y, z));
  P(0, 0, 11, 0, 9.4, 7, 6.6);
  P(2, -5.6, 11.4, 0, 6, 6.2, 6);
  for (const [x, z, c] of [[-7, 3, 1], [-6.4, -3, 0], [5.4, 3, 1], [5, -3, 3]] as const) {
    P(c, x, 5.4, z, 2.7, 5, 2.7);
    P(c + 1, x, 0.8, z, 3, 2.6, 3);
  }
  P(0, 11.2, 14, 0, 4.7, 5, 4.4);
  P(2, 9.4, 13.6, 4.4, 3.3, 4.8, 1.2, 0.08);
  P(1, 9.4, 13.6, -4.4, 3.3, 4.8, 1.2, 0.08);
  for (const [x, y, s] of [[14.8, 11, 2.2], [15.9, 8, 1.9], [16.4, 5, 1.7], [16.9, 2, 1.8]] as const) P(y > 6 ? 0 : 1, x, y, 0, s, 2.1, s);
  for (const z of [-1.9, 1.9]) k.add(0xf0d8b0, beam(13.8, 10.8, z, 17.4, 8.6, z * 1.2, 0.8), beam(17.4, 8.6, z * 1.2, 19, 9.6, z * 1.2, 0.5));
  k.add(0x3a2420, stone(k.rng, 0, 0.55, 0.55, 0.3, 0.04).translate(13.6, 15.4, 3.6));
  for (let q = 0; q < 9; q++) P(q, Math.cos(q * 0.7) * 17, 0.6, Math.sin(q * 0.7) * 8, 2.2, 1.6, 2, 0.2);
}

export function elephant(k: Kit, s: number, c = 0x9a8a88): void {
  const D = 0x84747a;
  k.add(c, stone(k.rng, 1, 2.1 * s, 1.55 * s, 1.35 * s, 0.05).translate(0, 2.7 * s, 0), stone(k.rng, 1, 1.05 * s, 1.1 * s, 0.95 * s, 0.05).translate(2.4 * s, 3.3 * s, 0));
  for (const [x, z] of [[1.2, 0.7], [1.2, -0.7], [-1.2, 0.7], [-1.2, -0.7]] as const) k.add(D, cyl(0.46 * s, 0.42 * s, 2.2 * s, x * s, 1 * s, z * s, 7));
  k.add(D, box(0.16 * s, 1.5 * s, 1.2 * s).rotateY(0.6).translate(1.8 * s, 3.3 * s, 1.25 * s), box(0.16 * s, 1.5 * s, 1.2 * s).rotateY(-0.6).translate(1.8 * s, 3.3 * s, -1.25 * s));
  k.add(c, beam(3.2 * s, 3.1 * s, 0, 3.7 * s, 1.7 * s, 0, 0.5 * s), beam(3.7 * s, 1.7 * s, 0, 3.8 * s, 0.5 * s, 0, 0.36 * s)).add(0xf8f0dc, beam(3 * s, 2.6 * s, 0.45 * s, 4 * s, 2.3 * s, 0.55 * s, 0.16 * s), beam(3 * s, 2.6 * s, -0.45 * s, 4 * s, 2.3 * s, -0.55 * s, 0.16 * s)).add(D, beam(-2 * s, 2.9 * s, 0, -2.4 * s, 1.5 * s, 0, 0.12 * s));
}

export function giraffe(k: Kit, s: number, q = 0): void {
  const C = of([0xe8b058, 0xdca048], q);
  const B = 0xa05c30;
  k.add(C, stone(k.rng, 1, 1.25 * s, 0.85 * s, 0.7 * s, 0.05).translate(0, 3.3 * s, 0), beam(0.8 * s, 3.6 * s, 0, 1.8 * s, 6.7 * s, 0, 0.44 * s), box(0.95 * s, 0.4 * s, 0.4 * s).rotateZ(-0.3).translate(2.2 * s, 6.8 * s, 0));
  for (const [x, z] of [[0.8, 0.36], [0.8, -0.36], [-0.8, 0.36], [-0.8, -0.36]] as const) k.add(C, cyl(0.17 * s, 0.13 * s, 2.9 * s, x * s, 1.45 * s, z * s, 5));
  for (let e = 0; e < 8; e++) k.add(B, box(0.34 * s, 0.3 * s, 0.05).translate(((e % 4) - 1.5) * 0.52 * s, (3.05 + Math.floor(e / 4) * 0.5) * s, 0.69 * s), box(0.34 * s, 0.3 * s, 0.05).translate(((e % 4) - 1.5) * 0.52 * s, (3.05 + Math.floor(e / 4) * 0.5) * s, -0.69 * s));
  for (let e = 0; e < 4; e++) k.add(B, box(0.24 * s, 0.34 * s, 0.5 * s).rotateZ(-0.3).translate((1.02 + e * 0.23) * s, (4.3 + e * 0.7) * s, 0));
  for (const z of [-0.12, 0.12]) k.add(B, cyl(0.05 * s, 0.05 * s, 0.4 * s, 1.95 * s, 7.15 * s, z * s, 4));
}

export function grazer(k: Kit, s: number, q: number, zebra: boolean): void {
  const C = zebra ? 0xf4ece0 : of([0xc88a50, 0xb87a44], q);
  k.add(C, stone(k.rng, 0, 1 * s, 0.56 * s, 0.5 * s, 0.04).translate(0, 1.35 * s, 0), beam(0.8 * s, 1.5 * s, 0, 1.25 * s, 2.15 * s, 0, 0.36 * s), box(0.62 * s, 0.3 * s, 0.28 * s).rotateZ(-0.35).translate(1.5 * s, 2.15 * s, 0));
  for (const [x, z] of [[0.6, 0.24], [0.6, -0.24], [-0.6, 0.24], [-0.6, -0.24]] as const) k.add(zebra ? 0xf4ece0 : 0xf0d8b0, cyl(0.1 * s, 0.08 * s, 1.1 * s, x * s, 0.55 * s, z * s, 5));
  if (zebra) for (let e = 0; e < 5; e++) k.add(0x2a2428, box(0.12 * s, 0.9 * s, 0.92 * s).rotateZ(0.12).translate((e - 2) * 0.34 * s, 1.36 * s, 0));
  else for (const z of [-0.12, 0.12]) k.add(0x4a3428, beam(1.3 * s, 2.3 * s, z * s, 1 * s, 3.1 * s, z * 2 * s, 0.07 * s));
}

/** Elephants at the water, giraffes behind them. */
export function waterhole(k: Kit, r: number): void {
  for (const [x, z, s, yaw] of [[-r * 0.62, 1, 1.25, 0.4], [-r * 0.74, r * 0.36, 0.7, 0.2], [-r * 0.4, -r * 0.58, 1.1, -0.9]] as const) k.at(x, 0.2, z, yaw, () => elephant(k, s));
  for (const [x, z, s, yaw] of [[r * 0.6, -r * 0.42, 1.1, 2.6], [r * 0.8, -r * 0.2, 0.95, 2.9]] as const) k.at(x, 0.2, z, yaw, () => giraffe(k, s, Math.round(s * 10)));
  for (let q = 0; q < 5; q++) k.at(r * (0.5 + (q % 3) * 0.14), 0.2, r * (0.24 + q * 0.09), 2.8 + (q % 2) * 0.7, () => grazer(k, 0.95, q, q % 2 === 0));
}

export function herd(k: Kit, r: number, kind: 'elephants' | 'giraffes'): void {
  for (let q = 0; q < 5; q++) k.at((q - 2) * r * 0.42, 0.1, (q % 2) * r * 0.36 - r * 0.2, k.rng.signed() * 0.4 + (q === 3 ? Math.PI : 0), () => (kind === 'elephants' ? elephant(k, q === 2 ? 0.66 : 1.2) : giraffe(k, q === 1 ? 0.7 : 1.15, q)));
}

/** Tents, a jeep with a rack, a lookout, a fire. */
export function safariCamp(k: Kit, r: number): void {
  for (let q = 0; q < 4; q++) k.at((q - 1.5) * r * 0.46, 0, -r * 0.3 + Math.abs(q - 1.5) * 2, (1.5 - q) * 0.16, () => {
    const c = of([0xe8d4a4, 0xd8c08a], q);
    k.add(c, box(4.8, 0.14, 7).rotateZ(0.72).translate(-1.72, 2.7, 0), box(4.8, 0.14, 7).rotateZ(-0.72).translate(1.72, 2.7, 0)).box(0xc8a870, 5.4, 1.4, 6.4, 0, 0.7, 0).pane(0xffd890, 1.7, 2, 0, 1.4, 3.24, 0, true).add(of(WOOD, 0), cyl(0.12, 0.14, 4.4, 0, 2.1, 3.7, 5), beam(-3, 0.6, 5.4, 0, 4, 3.6, 0.07), beam(3, 0.6, 5.4, 0, 4, 3.6, 0.07));
    k.glow(0, 2, 3.6, 3.4, 0xffc878, 0.6);
  });
  k.at(r * 0.5, 0, r * 0.3, -0.5, () => jeep(k));
  k.at(-r * 0.72, 0, r * 0.1, 0.3, () => lookout(k, 10));
  for (let q = 0; q < 7; q++) k.add(0x8a7a70, stone(k.rng, 0, 0.44, 0.4, 0.44, 0.2).translate(Math.cos(q * 0.9) * 1.5, 0.2, r * 0.3 + Math.sin(q * 0.9) * 1.5));
  k.shine(0xff9a3a, cone(0.7, 1.9, 0, 0.9, r * 0.3, 5)).shine(0xffd860, cone(0.4, 1.1, 0.2, 0.7, r * 0.3 + 0.2, 5)).glow(0, 1.2, r * 0.3, 5, 0xff9a3a, 0.9).puff(0, 1.6, r * 0.3);
}

export function jeep(k: Kit): void {
  k.box(0xb8a468, 4.4, 1, 2.1, 0, 1.15, 0).box(0xb8a468, 1.5, 0.3, 2, 1.4, 1.75, 0).box(0x5a4a34, 2.4, 0.2, 1.9, -0.7, 1.7, 0).add(0x3a3a34, beam(0.5, 1.7, 0.95, 0.2, 2.9, 0.95, 0.12), beam(0.5, 1.7, -0.95, 0.2, 2.9, -0.95, 0.12), beam(-2, 1.7, 0.95, -2, 2.9, 0.95, 0.12), beam(-2, 1.7, -0.95, -2, 2.9, -0.95, 0.12)).box(0xe0cc8a, 2.8, 0.14, 2.2, -0.9, 2.95, 0).box(0x8a5a34, 1.2, 0.5, 1.2, -1, 3.3, 0);
  for (const x of [-1.4, 1.5]) for (const z of [-1.05, 1.05]) k.add(0x2a2428, new THREE.CylinderGeometry(0.62, 0.62, 0.4, 10).rotateX(Math.PI / 2).translate(x, 0.62, z)).add(0xd8cca0, new THREE.CylinderGeometry(0.28, 0.28, 0.44, 8).rotateX(Math.PI / 2).translate(x, 0.62, z));
  k.shine(0xfff0c0, box(0.1, 0.3, 0.34, 2.22, 1.3, 0.7), box(0.1, 0.3, 0.34, 2.22, 1.3, -0.7));
}

export function lookout(k: Kit, h: number): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(of(WOOD, a + b), beam(a * 1.9, -0.3, b * 1.9, a * 1.3, h, b * 1.3, 0.3));
  for (let q = 0; q < 3; q++) k.add(of(WOOD, q), beam(-1.8, 0.5 + q * h * 0.3, 1.8, 1.6, (q + 1) * h * 0.3, 1.6, 0.16), beam(1.8, 0.5 + q * h * 0.3, -1.8, -1.6, (q + 1) * h * 0.3, -1.6, 0.16));
  k.box(of(WOOD, 2), 3.8, 0.3, 3.8, 0, h, 0);
  for (const [x, z, w, d] of [[0, 1.8, 3.8, 0.12], [0, -1.8, 3.8, 0.12], [1.8, 0, 0.12, 3.8], [-1.8, 0, 0.12, 3.8]] as const) k.box(of(WOOD, 0), w, 0.9, d, x, h + 0.6, z);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(of(WOOD, 1), cyl(0.1, 0.1, 2.4, a * 1.7, h + 1.3, b * 1.7, 5));
  k.add(of(THATCH, 0), new THREE.ConeGeometry(3.5, 1.9, 4).rotateY(Math.PI / 4).translate(0, h + 3.3, 0));
}

/** An arch the wind cut out of red rock, big enough for a herd. */
export function greatArch(k: Kit, w: number, h: number): void {
  for (let q = 0; q < 15; q++) {
    const a = Math.PI * (q / 14);
    const s = 3.4 + 3 * Math.abs(Math.cos(a)) ** 1.5;
    k.add(of(RED, q + (q >> 2)), stone(k.rng, 0, s * 1.25, s * 0.95, s * 1.2, 0.16).translate(Math.cos(a) * w * 0.5, Math.sin(a) ** 0.6 * h - 1, k.rng.signed() * 0.8));
    if (q > 2 && q < 12) k.add(of(PALE, q), stone(k.rng, 0, s * 1.15, 0.8, s, 0.1).translate(Math.cos(a) * w * 0.5, Math.sin(a) ** 0.6 * h - 1 + s * 0.86, 0));
  }
  for (const [x, hh] of [[-w * 0.86, h * 0.8], [w * 0.84, h * 0.56], [w * 1.04, h * 0.36]] as const) for (let q = 0; q < 4; q++) k.add(of(RED, q), stone(k.rng, 0, 3.8 - q * 0.42, hh * 0.17, 3.6 - q * 0.4, 0.14).translate(x, ((q + 0.4) * hh) / 4, k.rng.signed()));
}

/** Fins and balanced boulders on a heap, a pride of lions asleep on top. */
export function kopjeCrown(k: Kit, r: number): void {
  for (let q = 0; q < 24; q++) {
    const a = q * 2.4;
    const d = r * 0.15 * Math.sqrt(q);
    const s = 4.6 - q * 0.1;
    k.add(of([...PALE, ...RED], q), stone(k.rng, 1, s * k.rng.range(0.9, 1.4), s * k.rng.range(0.7, 1), s, 0.1).translate(Math.cos(a) * d, Math.max(0.6, 9 - d * 1.05), Math.sin(a) * d * 0.8));
  }
  k.add(of(PALE, 0), stone(k.rng, 1, 7.6, 1.5, 4.6, 0.07).translate(0, 13.2, 0.6)).add(of(RED, 2), stone(k.rng, 1, 3.4, 4.4, 3.2, 0.08).translate(-5.6, 17, -2));
  for (const [x, z, yaw, mane] of [[1.6, 1.6, 0.4, true], [4.4, 0.4, 2.6, false], [-1.6, 2.2, 0.1, false]] as const) k.at(x, 14.6, z, yaw, () => {
    k.add(0xd89a50, stone(k.rng, 0, 1.3, 0.6, 0.62, 0.04).translate(0, 0.5, 0), stone(k.rng, 0, 0.5, 0.46, 0.46, 0.04).translate(1.4, 1, 0), box(0.9, 0.24, 0.24, 1.6, 0.2, 0.34), box(0.9, 0.24, 0.24, 1.6, 0.2, -0.34));
    if (mane) k.add(0x8a4a28, stone(k.rng, 0, 0.62, 0.8, 0.78, 0.08).translate(1.12, 1, 0));
  });
}

/** Hot-air balloons over the grass. */
export function balloons(k: Kit): void {
  const C = [[0xe8503a, 0xf8d060], [0x3a7ab0, 0xf4ece0], [0xf08a2a, 0x7a3a8a]] as const;
  C.forEach((c, q) => {
    const [x, y, z, s] = [[0, 30, 0, 1.2], [-26, 44, -18, 1], [30, 22, -10, 0.9]][q] ?? [0, 30, 0, 1];
    const parts: Array<[THREE.BufferGeometry, number]> = [];
    const n = 12;
    for (let e = 0; e < n; e++) {
      const pts: THREE.Vector2[] = [];
      for (let v = 0; v <= 7; v++) {
        const f = v / 7;
        pts.push(new THREE.Vector2((0.16 + 0.84 * Math.sin(Math.min(1, f * 1.24) * Math.PI * 0.5) * (f > 0.62 ? Math.cos(((f - 0.62) / 0.38) * 1.5) : 1)) * 6 * (s ?? 1), (f * 15 - 6) * (s ?? 1)));
      }
      parts.push([new THREE.LatheGeometry(pts, 1, (e / n) * Math.PI * 2, (Math.PI * 2) / n), e % 2 ? c[0] : c[1]]);
    }
    parts.push([box(1.8, 1.4, 1.8, 0, -10 * (s ?? 1), 0), 0x9a6a40]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) parts.push([beam(a * 0.8, -9.4 * (s ?? 1), b * 0.8, a * 1.4, -6 * (s ?? 1), b * 1.4, 0.08), 0x5a4030]);
    k.move('sway', x ?? 0, y ?? 30, z ?? 0, 0.25 + q * 0.06, 0.05, parts).glow(x ?? 0, (y ?? 30) - 6, z ?? 0, 5, 0xffb84a, 0.5);
  });
  k.box(0x9a6a40, 2.4, 1.6, 2.4, 8, 0.8, 8).box(0xe8503a, 5, 0.4, 3.4, 13, 0.2, 9);
}

/** Stalls with cloth roofs, baskets and jars. */
export function marketPlace(k: Kit, r: number): void {
  for (let q = 0; q < 8; q++) k.at((q % 4 - 1.5) * r * 0.5, 0, (q < 4 ? -0.36 : 0.2) * r, k.rng.signed() * 0.12, () => stall(k, q));
  k.at(r * 0.9, 0, -r * 0.1, 0, () => baobabGiant(k, 12));
}

export function stall(k: Kit, q: number): void {
  const C = [0xe8503a, 0xf0b040, 0x2f8a8a, 0xd8508a, 0x5a7a3a];
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(of(WOOD, a + q), cyl(0.09, 0.12, b > 0 ? 2.6 : 3.2, a * 2, b > 0 ? 1.3 : 1.6, b * 1.4, 5));
  for (let e = 0; e < 6; e++) k.add(e % 2 ? 0xf8ecd0 : of(C, q), box(0.76, 0.1, 3.5).rotateX(0.2).translate((e - 2.5) * 0.76, 3, 0));
  k.box(of(WOOD, 2), 3.6, 0.9, 1.2, 0, 0.5, 0.6);
  for (let e = 0; e < 6; e++) k.add(of([0xf0b040, 0xe8603a, 0x7aa04a, 0xb0603a], e + q), stone(k.rng, 0, 0.26, 0.24, 0.26, 0.05).translate((e - 2.5) * 0.56, 1.14, 0.6));
}

export { hut, WOOD, THATCH, MUD, GLASS, LAVA, HOT };

/** What lines the road in a savanna village: round thatched huts and low mud houses with beams through the walls,
 *  painted bands and cloth awnings. Fills the same w x d as the other houses. */
export function savannaHouse(k: Kit, w: number, d: number, n: number, shop: boolean, sink: number): void {
  if (!shop && n % 3 !== 0) {
    const s = Math.min(w, d) / 5.6;
    const wide = w / d > 1.35;
    if (wide) k.at(w * 0.24, 0, 0, 0, () => hut(k, s * 0.92, n)).at(-w * 0.26, 0, d * 0.06, 0, () => hut(k, s * 0.78, n + 1));
    else hut(k, s * 1.04, n);
    k.add(of(MUD, n), cyl(s * 2.4, s * 2.6, sink + 0.4, wide ? w * 0.24 : 0, -sink / 2, 0, 11));
    k.glow(wide ? w * 0.24 : 0, 1.3 * s, 2.8 * s, 2.2, 0xffb060, 0.5);
    return;
  }
  const h = 3.3 + (n % 2) * 0.9;
  const c = of(MUD, n);
  const front = d / 2;
  // Walls that lean in a little, a parapet with rounded teeth
  const g = new THREE.CylinderGeometry(0.93, 1, h + sink, 4, 1).rotateY(Math.PI / 4).scale(w / 1.42, 1, d / 1.42).translate(0, (h - sink) / 2, 0);
  k.add(c, g).add(of(MUD, n + 1), box(w * 0.97, 0.36, d * 0.97, 0, h, 0));
  for (let q = 0; q < 5; q++) k.add(c, stone(k.rng, 0, 0.5, 0.66, 0.42, 0.06).translate((q / 4 - 0.5) * w * 0.86, h + 0.36, front * 0.88));
  for (let q = 0; q < Math.floor(w / 1.1); q++) k.add(of(WOOD, q), box(0.17, 0.17, 0.9, (q + 0.5) * 1.1 - w / 2 + 0.2, h - 0.62, front * 0.96));
  // Painted band and door
  for (let q = 0; q < Math.floor(w / 0.8); q++) k.pane(of([0xf4e4c4, 0x7a3a2a, 0x2f7a7a], q + n), 0.62, 0.5, (q + 0.5) * 0.8 - w / 2 + 0.3, 0.75, front * 1.005);
  k.pane(of([0x2f7a7a, 0x7a3a2a, 0x3a5a9a], n), 1.2, 2.1, -w * 0.22, 1.1, front + 0.03).pane(0xffd890, 0.8, 0.8, w * 0.2, 1.95, front, 0, true).add(of(WOOD, 1), box(1.5, 0.18, 0.24, -w * 0.22, 2.22, front));
  if (shop) {
    const C = [0xe8503a, 0xf0b040, 0x2f8a8a, 0xd8508a];
    for (let q = 0; q < 6; q++) k.add(q % 2 ? 0xf8ecd0 : of(C, n), box(w * 0.14, 0.08, 1.9).rotateX(0.22).translate((q - 2.5) * w * 0.14, 2.75, front + 0.9));
    for (const s of [-1, 1]) k.add(of(WOOD, 0), cyl(0.07, 0.09, 2.6, s * w * 0.4, 1.25, front + 1.7, 5));
    for (let q = 0; q < 5; q++) k.add(of([0xf0b040, 0xe8603a, 0x7aa04a, 0xb0603a], q + n), stone(k.rng, 0, 0.34, 0.34, 0.34, 0.05).translate(w * 0.06 + q * 0.62, 0.4, front + 0.6));
  }
  k.glow(w * 0.2, 1.9, front + 0.5, 2, 0xffb060, 0.5);
}
