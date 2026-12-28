// The far north: bears cut from ice and stone, castles and cathedrals of ice, a research base, a rescue post.
// Local +Z faces the road.
import * as THREE from 'three';
import { house } from '../buildings';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';
import { frustum } from './ancient';

const SNOW = 0xf2f6ff;
const ICE = [0x9ccdf0, 0xb8e0fa, 0x7fb4e4, 0xd4efff];
const ROCK = [0x7a88b4, 0x8c9ac8, 0x6a78a4, 0x9aa8d4];
const some = (k: Kit, l: readonly number[]): number => l[k.rng.int(0, l.length - 1)] ?? 0xffffff;

/** Tall crystal of ice, leaning a little. */
export function shard(k: Kit, x: number, y: number, z: number, h: number, r: number, lean = 0, dir = 0): void {
  const c = some(k, ICE);
  const n = 5 + k.rng.int(0, 1);
  k.add(c, new THREE.CylinderGeometry(r * 0.72, r, h * 0.72, n).translate(0, h * 0.36, 0).rotateZ(lean).rotateY(dir).translate(x, y, z)).add(ICE[3] ?? 0, new THREE.ConeGeometry(r * 0.72, h * 0.28, n).translate(0, h * 0.86, 0).rotateZ(lean).rotateY(dir).translate(x, y, z));
}

/** The great bear, up on his hind legs on a block of rock. */
export function bearUp(k: Kit, h: number): void {
  const u = h / 16;
  k.at(0, 0, 0, 0, () => {
    const [A, B, C] = [ROCK[1] ?? 0, ROCK[0] ?? 0, ROCK[3] ?? 0];
    k.add(ROCK[2] ?? 0, frustum(12, 3.4, 10, 0.86, 0, -1, 0)).box(SNOW, 10.6, 0.6, 8.8, 0, 2.6, 0);
    for (const s of [-1, 1]) {
      k.add(B, frustum(3.2, 4.6, 3.8, 0.86, s * 1.9, 2.4, 0.2)).box(A, 3, 1.3, 4.6, s * 2, 3.2, 1);
      for (let q = 0; q < 3; q++) k.add(0x3a4468, cone(0.26, 0.9, 0, 0, 0, 4).rotateX(Math.PI / 2).translate(s * 2 + (q - 1) * 0.8, 3, 3.6));
    }
    k.add(A, frustum(7, 7.4, 5.6, 0.8, 0, 6, 0)).add(C, frustum(4.4, 6, 0.8, 0.8, 0, 6.4, 2.5));
    k.add(SNOW, stone(k.rng, 0, 3.3, 0.7, 2.6, 0.1).translate(0, 13.4, -0.4));
    // Arms: one raised, one across
    for (const s of [-1, 1]) {
      const up = s > 0;
      k.add(B, beam(s * 2.9, 12.2, 0.4, s * 4.9, up ? 14.4 : 9.4, 2, 2.1), beam(s * 4.9, up ? 14.4 : 9.4, 2, s * 4.6, up ? 17.4 : 9, up ? 3.4 : 4.4, 1.8));
      k.add(A, stone(k.rng, 0, 1.3, 1.2, 1.3, 0.1).translate(s * 4.6, up ? 17.8 : 8.9, up ? 3.7 : 4.9));
      for (let q = 0; q < 4; q++) k.add(0x3a4468, cone(0.2, 0.9, 0, 0, 0, 4).rotateX(up ? 0.5 : 2.2).translate(s * 4.6 + (q - 1.5) * 0.5, up ? 18.9 : 8.3, up ? 4.3 : 5.8));
    }
    // Head
    k.add(A, frustum(4.6, 3.8, 4.2, 0.8, 0, 13.6, 0.8)).add(C, frustum(2.2, 1.9, 2.6, 0.84, 0, 14, 3.4)).box(0x2a3050, 1, 0.6, 0.5, 0, 15.5, 4.6).box(0x4a2a40, 1.6, 0.4, 1.8, 0, 14, 3.6);
    for (const s of [-1, 1]) {
      k.add(B, cyl(0.85, 0.85, 0.7, 0, 0, 0, 7).rotateX(Math.PI / 2).translate(s * 1.8, 17.6, 0.5)).shine(0x9ae8ff, box(0.5, 0.34, 0.2, s * 1.05, 16.1, 2.86));
      for (const e of [-1, 1]) if (s > 0) k.add(0xffffff, cone(0.2, 0.6, 0, 0, 0, 4).rotateX(Math.PI).translate(e * 0.5, 14, 4.5));
    }
    k.add(SNOW, stone(k.rng, 0, 1.8, 0.4, 1.6, 0.1).translate(0, 17.6, 0.6)).glow(0, 16, 4, 5, 0x7adfff, 0.7);
  }, u);
}

/** A bear on all fours, walking along a ridge. */
export function bearWalk(k: Kit, l: number): void {
  k.at(0, 0, 0, 0, () => {
    const [A, B, C] = [ROCK[1] ?? 0, ROCK[0] ?? 0, ROCK[3] ?? 0];
    k.add(ROCK[2] ?? 0, stone(k.rng, 0, 9, 2.2, 5, 0.12).translate(0, -0.2, 0));
    k.add(A, frustum(5.4, 9.4, 5, 0.9).rotateZ(Math.PI / 2).translate(4.6, 6.2, 0)).add(B, stone(k.rng, 0, 3.4, 3.2, 2.9, 0.08).translate(-3.8, 6.4, 0), stone(k.rng, 0, 3.4, 3.7, 3, 0.08).translate(3.4, 6.9, 0));
    for (const [x, z, d] of [[-4.2, -1.6, 0.5], [-3.8, 1.7, -0.7], [3.6, -1.7, -0.6], [4.2, 1.7, 0.8]] as const) k.add(z > 0 ? A : B, beam(x, 5.2, z, x + d, 1.6, z, 2)).box(C, 2.6, 0.9, 2, x + d + 0.4, 1.7, z);
    k.at(7.4, 7.4, 0, 0, () => {
      k.add(A, stone(k.rng, 0, 2.3, 2.1, 2, 0.08).translate(0, 0, 0)).add(C, frustum(1.5, 2.2, 1.5, 0.8).rotateZ(-Math.PI / 2 - 0.1).translate(1.6, -0.4, 0)).box(0x2a3050, 0.4, 0.5, 0.7, 3.9, -0.2, 0);
      for (const s of [-1, 1]) k.add(B, cyl(0.55, 0.55, 0.4, 0, 0, 0, 7).rotateZ(Math.PI / 2).translate(-0.4, 2, s * 1.2)).shine(0x9ae8ff, box(0.2, 0.3, 0.34, 1.9, 0.5, s * 1.1));
    });
    k.add(SNOW, stone(k.rng, 0, 6.4, 0.7, 2, 0.12).translate(0, 9.5, 0), stone(k.rng, 0, 1.6, 0.4, 1.3, 0.1).translate(7.2, 9.3, 0));
  }, l / 18);
}

/** Arch of ice, high enough for a ship. */
export function iceArch(k: Kit, w: number, h: number): void {
  const n = 11;
  for (let q = 0; q < n; q++) {
    const a = Math.PI * (q / (n - 1));
    const [x, y] = [Math.cos(a) * w * 0.5, Math.sin(a) * h * 0.82];
    const s = 2.6 + 2.4 * Math.abs(Math.cos(a)) + k.rng.float();
    k.add(some(k, ICE), stone(k.rng, 0, s * 1.25, s * 1.15, s * 1.4, 0.16).translate(x, y, k.rng.signed()));
    if (q > 2 && q < n - 3) for (let e = 0; e < 3; e++) k.add(ICE[3] ?? 0, cone(0.4, k.rng.range(1.6, 4), 0, 0, 0, 5).rotateX(Math.PI).translate(x + k.rng.signed() * 2, y - s - 0.8, k.rng.signed() * 2));
    if (Math.abs(Math.cos(a)) < 0.8) k.add(SNOW, stone(k.rng, 0, s * 1.1, 0.8, s * 1.2, 0.1).translate(x, y + s * 0.95, 0));
  }
  for (const s of [-1, 1]) for (let q = 0; q < 5; q++) k.add(q % 2 ? SNOW : some(k, ICE), stone(k.rng, 0, k.rng.range(1.4, 3.2), k.rng.range(1, 2), k.rng.range(1.4, 3), 0.18).translate(s * (w * 0.5 + k.rng.signed() * 4), 0.2, k.rng.signed() * 5));
}

/** Castle of ice: towers with pointed roofs, a wall, a gate that shines from inside. */
export function iceCastle(k: Kit, r: number): void {
  const rng = k.rng;
  const tower = (x: number, z: number, rr: number, h: number): void => {
    k.add(ICE[0] ?? 0, new THREE.CylinderGeometry(rr * 0.86, rr, h + 3, 8).translate(x, h / 2 - 1.5, z)).add(ICE[3] ?? 0, cyl(rr * 1.12, rr * 0.9, rr * 0.5, x, h, z, 8)).add(ICE[2] ?? 0, cone(rr * 1.12, rr * 3, x, h + rr * 1.7, z, 8)).add(SNOW, cone(rr * 0.66, rr * 1.7, x, h + rr * 2.4, z, 8));
    for (let q = 0; q < 6; q++) shard(k, x + Math.cos(q * 1.05) * rr * 0.9, h * 0.12, z + Math.sin(q * 1.05) * rr * 0.9, h * rng.range(0.4, 0.75), rr * 0.3, -0.08, -q * 1.05);
    for (let q = 0; q < 3; q++) k.pane(0x5ad8ff, rr * 0.26, rr * 0.8, x + (q - 1) * rr * 0.4, h * (0.45 + 0.18 * (q % 2)), z + rr * (q === 1 ? 0.93 : 0.8), (q - 1) * 0.5, true);
  };
  tower(0, -r * 0.42, r * 0.16, r * 0.92);
  tower(-r * 0.24, -r * 0.3, r * 0.11, r * 0.62);
  tower(r * 0.26, -r * 0.34, r * 0.12, r * 0.7);
  for (const s of [-1, 1]) {
    tower(s * r * 0.62, r * 0.12, r * 0.1, r * 0.42);
    tower(s * r * 0.55, -r * 0.5, r * 0.09, r * 0.46);
    tower(s * r * 0.17, r * 0.26, r * 0.075, r * 0.36);
    k.at(s * r * 0.4, 0, r * 0.2, s * 0.32, () => {
      k.box(ICE[1] ?? 0, r * 0.42, r * 0.22 + 4, 2, 0, r * 0.11 - 2, 0);
      for (let q = 0; q < 6; q++) k.box(ICE[3] ?? 0, r * 0.036, 1.3, 2.3, (q - 2.5) * r * 0.07, r * 0.22 + 0.5, 0);
    });
    k.at(s * r * 0.59, 0, -r * 0.2, Math.PI / 2, () => k.box(ICE[1] ?? 0, r * 0.6, r * 0.2 + 4, 2, 0, r * 0.1 - 2, 0));
    k.at(s * r * 0.3, 0, r * 0.52, -s * 0.3, () => bearWalk(k, r * 0.2));
  }
  k.box(ICE[1] ?? 0, r * 0.3, r * 0.3, 3, 0, r * 0.12, r * 0.25).pane(0x2a5a9a, r * 0.15, r * 0.2, 0, r * 0.1, r * 0.25 + 1.53).pane(0x9af0ff, r * 0.1, r * 0.15, 0, r * 0.075, r * 0.25 + 1.56, 0, true);
  k.glow(0, r * 0.12, r * 0.25 + 3, 12, 0x5ad0ff, 0.8).glow(0, r * 0.6, -r * 0.2, 8, 0x5ad0ff, 0.5);
  k.flag(0, r * 1.52, -r * 0.42, 3, 0x5a7aff, 5);
  for (let q = 0; q < 14; q++) shard(k, rng.signed() * r * 0.85, -0.4, (rng.chance(0.5) ? 1 : -1) * r * rng.range(0.55, 0.8), rng.range(2, 6), rng.range(0.5, 1.2), rng.signed() * 0.3, rng.float() * 6);
}

/** Pillars and ribs of ice like a great church, light at the far end. */
export function cathedral(k: Kit, r: number): void {
  const rng = k.rng;
  const h = r * 0.8;
  for (let q = 0; q < 5; q++) {
    const z = r * 0.42 - q * r * 0.24;
    const w = r * (0.4 - q * 0.02);
    for (const s of [-1, 1]) {
      shard(k, s * w, -1, z, h * rng.range(0.98, 1.15), r * 0.075, s * 0.05, 0);
      shard(k, s * w * 1.3, -1, z - 2, h * rng.range(0.55, 0.75), r * 0.07, -s * 0.12, 0);
      // Ribs meet over the middle
      k.add(ICE[1] ?? 0, beam(s * w * 0.95, h * 0.62, z, s * w * 0.4, h * 0.98, z, r * 0.055), beam(s * w * 0.4, h * 0.98, z, 0, h * 1.12, z, r * 0.05));
    }
    k.add(ICE[3] ?? 0, cone(0.7, 4.4, 0, 0, 0, 5).rotateX(Math.PI).translate(0, h * 1.02, z));
  }
  shard(k, 0, -1, -r * 0.62, h * 1.7, r * 0.15);
  for (const s of [-1, 1]) {
    shard(k, s * r * 0.24, -1, -r * 0.6, h * 1.25, r * 0.11, -s * 0.05);
    shard(k, s * r * 0.46, -1, -r * 0.52, h * 0.85, r * 0.1, -s * 0.12);
  }
  // Rose window in the back wall
  const [y, z] = [h * 0.66, -r * 0.44];
  for (let q = 0; q < 12; q++) k.shine([0x5ad8ff, 0x9a8aff, 0x7af0e0][q % 3] ?? 0x5ad8ff, box(r * 0.035, r * 0.15, 0.4).translate(0, r * 0.13, 0).rotateZ((q / 12) * Math.PI * 2).translate(0, y, z));
  k.shine(0xe8fbff, new THREE.CircleGeometry(r * 0.05, 10).translate(0, y, z + 0.3)).glow(0, y, z + 2, r * 0.5, 0x6ad0ff, 0.9).glow(0, h * 0.2, 0, r * 0.4, 0x5a9aff, 0.5);
  k.add(0xa8d8f4, new THREE.CircleGeometry(r * 0.4, 14).rotateX(-Math.PI / 2).scale(0.9, 1, 1.4).translate(0, 0.12, 0));
  for (let q = 0; q < 12; q++) shard(k, (rng.chance(0.5) ? 1 : -1) * r * rng.range(0.55, 0.9), -0.4, rng.signed() * r * 0.6, rng.range(2, 9), rng.range(0.6, 1.6), rng.signed() * 0.3, rng.float() * 6);
}

/** Boxes on stilts, a dome, aerials: people who count snowflakes. */
export function polarBase(k: Kit, r: number): void {
  const R = 0xe0503a;
  const module = (x: number, z: number, l: number, c: number): Kit => k.at(x, 0, z, 0, () => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(0x4a5070, beam(a * l * 0.4, -1, b * 2, a * l * 0.36, 2.4, b * 1.6, 0.3));
    k.box(c, l, 3.4, 4.6, 0, 4, 0).box(0x3a4060, l + 0.1, 0.4, 4.7, 0, 2.7, 0).box(SNOW, l - 0.4, 0.4, 4.2, 0, 5.9, 0);
    for (const e of [-1, 1]) k.add(c, new THREE.CylinderGeometry(1.7, 2.3, 0.8, 8).rotateZ((e * -Math.PI) / 2).translate(e * (l / 2 + 0.3), 4, 0));
    const n = Math.round(l / 2.4);
    for (let q = 0; q < n; q++) k.pane(0xfff0c0, 1.2, 0.9, ((q + 0.5) / n - 0.5) * l * 0.9, 4.3, 2.33, 0, k.rng.chance(0.85));
  });
  module(-4, 0, 17, R);
  module(-9, -8, 12, 0xf0f0f4);
  module(8, -7, 13, 0xf0a030);
  k.box(0x8a90b0, 2, 2.4, 5, -9, 4, -4).box(0x8a90b0, 2, 2.4, 4, 5, 4, -3.6);
  for (let q = 0; q < 6; q++) k.box(0x4a5070, 1.6, 0.12, 0.6, -4, 0.3 + q * 0.4, 5 - q * 0.44);
  // Dome of triangles
  k.at(r * 0.62, 0, 3, 0, () => void k.add(0xf0f4ff, new THREE.IcosahedronGeometry(5.6, 2).translate(0, 2.2, 0)).add(0xc0c8e8, cyl(5.6, 5.8, 1.6, 0, 0.4, 0, 14)).glow(0, 6, 3, 7, 0xbfe0ff, 0.4));
  // Dish and masts
  k.at(-r * 0.66, 0, 3, 0.4, () => {
    k.add(0x8a90b0, cyl(0.6, 1, 4.4, 0, 2.2, 0, 8)).add(0xf4f6ff, new THREE.SphereGeometry(4, 12, 5, 0, Math.PI * 2, 0, 0.95).rotateX(-2.2).translate(0, 5.6, 3.2)).add(0x4a5070, beam(0, 5, 0.8, 0, 8.8, 3.4, 0.2));
  });
  for (const [x, z, h] of [[2, -13, 17], [-15, -12, 13]] as const) {
    k.add(R, beam(x - 0.8, 0, z, x, h, z, 0.22), beam(x + 0.8, 0, z, x, h, z, 0.22)).glow(x, h, z, 3, 0xff3a3a, 0.9).shine(0xff5a4a, box(0.3, 0.4, 0.3, x, h, z));
    for (let q = 1; q < 6; q++) k.box(0xf0f0f4, 1.7 * (1 - q / 6.4), 0.12, 0.12, x, (q * h) / 6, z);
  }
  k.at(8, 0, 7, -0.6, () => snowcat(k)).flag(-13, 8, 8, 1.8, 0x3a8aff, 8);
  for (let q = 0; q < 6; q++) k.add([0x3a78b8, R, 0xf0a030][q % 3] ?? R, cyl(0.42, 0.42, 1.1, 14 + (q % 3), 0.5 + (q > 2 ? 1.1 : 0), -1 + (q % 2) * 0.4, 8));
}

export function snowcat(k: Kit, c = 0xf0a030): void {
  for (const s of [-1, 1]) k.add(0x2a2e48, box(5, 1.1, 1, 0, 0.6, s * 1.3)).add(0x4a5070, box(5.2, 0.24, 1.1, 0, 1.2, s * 1.3));
  k.box(c, 4.4, 1, 2.6, 0, 1.6, 0).box(c, 2.2, 1.7, 2.4, 0.4, 2.9, 0).box(SNOW, 2.4, 0.2, 2.5, 0.4, 3.8, 0).pane(0x9ad8ff, 2, 1.1, 1.53, 3, 0, Math.PI / 2, true);
  for (const s of [-1, 1]) k.pane(0x9ad8ff, 1.6, 0.9, 0.4, 3, s * 1.22, s > 0 ? 0 : Math.PI, true).shine(0xfff0c0, box(0.2, 0.3, 0.4, 2.25, 1.8, s * 0.8));
  k.add(0xd8402f, box(0.3, 1.2, 4.4).rotateZ(0.2).translate(3, 0.9, 0)).glow(2.8, 1.9, 0, 3, 0xffe0a0, 0.6);
}

/** Mountain rescue: a steep hut, a landing place and a helicopter with turning blades. */
export function rescue(k: Kit, r: number): void {
  k.at(-r * 0.36, 0, -r * 0.2, 0.12, () => {
    house(k, { w: 12, d: 9, floors: 2, wall: 0x8a5a44, trim: 0xf4ecec, roof: 0xd8502f, shape: 'gable', chimney: true, porch: true, shutters: 0xd8502f, lit: 0.95 });
    k.box(0xf4ecec, 3, 3, 0.2, -3.2, 5.2, 4.62).add(0xd8502f, cone(1.1, 1.6, 0, 0, 0, 3).scale(1, 1, 0.1).translate(-3.2, 5.1, 4.76));
  });
  k.at(-r * 0.74, 0, r * 0.1, 0.3, () => {
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.add(0x4a5070, beam(x * 1.6, -1, z * 1.6, x * 0.8, 11, z * 0.8, 0.26));
    k.box(0xd8502f, 3.4, 2.4, 3.4, 0, 12, 0).box(SNOW, 3.8, 0.4, 3.8, 0, 13.4, 0).shine(0xfff0c0, box(3.44, 0.9, 3.44, 0, 12.3, 0)).glow(0, 12.4, 2, 7, 0xffe0a0, 0.8);
  });
  k.at(r * 0.42, 0, 1, -0.5, () => {
    k.add(0x5a6088, cyl(7, 7.2, 0.6, 0, 0.1, 0, 16)).add(0xf0a030, new THREE.RingGeometry(5.2, 5.8, 16).rotateX(-Math.PI / 2).translate(0, 0.44, 0));
    for (let q = 0; q < 8; q++) k.shine(0xff8a3a, box(0.3, 0.3, 0.3, Math.cos(q * 0.785) * 6.6, 0.6, Math.sin(q * 0.785) * 6.6));
    k.add(0xe0402f, stone(k.rng, 1, 2.6, 1.5, 1.4, 0.02).translate(0.4, 2.4, 0)).add(0x9ad8ff, stone(k.rng, 1, 1.5, 1.1, 1.2, 0.02).translate(1.9, 2.6, 0)).add(0xe0402f, beam(-1.6, 2.7, 0, -6, 3.3, 0, 0.5)).box(0xf4ecec, 0.9, 1.7, 0.16, -6, 3.9, 0).box(0xf4ecec, 5.3, 0.3, 2.86, 0.2, 2.3, 0);
    for (const s of [-1, 1]) k.box(0x2a2e48, 4.4, 0.14, 0.14, 0.2, 0.7, s * 1.2).add(0x2a2e48, beam(-0.8, 0.7, s * 1.2, -0.6, 1.6, s * 0.7, 0.1), beam(1.4, 0.7, s * 1.2, 1.2, 1.6, s * 0.7, 0.1));
    k.add(0x4a5070, cyl(0.2, 0.3, 0.8, 0.2, 4, 0, 6));
    k.move('spinY', 0.2, 4.4, 0, 9, 0, [[box(10, 0.08, 0.4), 0x3a4060], [box(0.4, 0.08, 10), 0x3a4060]]);
    k.glow(1.6, 1.4, 0, 3, 0xffe0a0, 0.6);
  });
  k.at(r * 0.7, 0, -r * 0.5, 0.2, () => snowcat(k, 0xe0402f));
}

/** Painted houses on stilts, racks of fish, sledges, a few igloos. */
export function arcticVillage(k: Kit, r: number, gy: GroundAt): void {
  const C = [0xd8483a, 0x3a7ab8, 0xf0b040, 0x3a9a7a, 0xe8784a, 0x7a5ab8, 0xe8e4f0];
  const rng = k.rng;
  let n = 0;
  for (const [x, z, w, y0] of [[-24, -6, 8, 0.2], [-13, -12, 7, 0.1], [-2, -7, 9, 0], [10, -12, 7.4, -0.1], [20, -5, 8, -0.3], [-18, -21, 7, 0.1], [2, -22, 8, 0], [15, -23, 7, -0.2]] as const) {
    const [X, Z] = [(x / 34) * r, (z / 34) * r];
    k.at(X, gy(X, Z), Z, y0, () => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0x5a4a50, 0.36, 2.6, 0.36, a * w * 0.42, 0.2, b * 2.6);
      k.at(0, 1.3, 0, 0, () => house(k, { w, d: 6.4, floors: 1, wall: C[n % C.length] ?? 0xd8483a, trim: 0xf6f2f6, roof: [0x4a4a6a, 0x6a3a40][n % 2] ?? 0x4a4a6a, shape: n % 3 ? 'gable' : 'cross', chimney: true, sink: 0, rise: 3, lit: 0.95 }));
      for (let q = 0; q < 4; q++) k.box(0x8a6a58, 1.8, 0.14, 0.5, -w * 0.02, 0.3 + q * 0.3, 5 - q * 0.45);
    });
    n++;
  }
  for (const [x, z, s] of [[-28, 5, 1], [27, 5, 1.1], [31, -4, 0.8]] as const) k.at((x / 34) * r, gy((x / 34) * r, (z / 34) * r), (z / 34) * r, -x * 0.012, () => igloo(k, 3.2 * s));
  for (const [x, z] of [[-9, 4], [8, 3]] as const) k.at(x, 0, z, 0.1, () => {
    for (const s of [-1, 1]) k.add(0x7a5a50, beam(s * 2.8, 0, -0.8, s * 2.4, 3, 0, 0.16), beam(s * 2.8, 0, 0.8, s * 2.4, 3, 0, 0.16));
    k.add(0x7a5a50, beam(-3.2, 2.9, 0, 3.2, 2.9, 0, 0.14));
    for (let q = 0; q < 9; q++) k.add(q % 2 ? 0xe8906a : 0xc86a4a, cone(0.16, 1, 0, 0, 0, 4).rotateX(Math.PI).translate((q - 4) * 0.6, 2.3, 0));
  });
  for (const x of [-3.4, 15]) k.at(x, 0, 6, rng.float(), () => sled(k));
  k.box(0x8a6a58, 0.4, 9, 0.4, 0, 4.5, 2).flag(0, 9, 2, 2, 0xd8483a);
  for (let q = 0; q < 9; q++) k.shine([0xffd070, 0xff7a5a, 0x7ad8ff][q % 3] ?? 0xffd070, box(0.3, 0.3, 0.3, (q - 4) * 3.4, 5.4 + Math.abs(q - 4) * 0.35, 1.6)).glow((q - 4) * 3.4, 5.4 + Math.abs(q - 4) * 0.35, 1.6, 1.3, 0xffc070, 0.4);

}

export function igloo(k: Kit, r: number): void {
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * (Math.PI / 2);
    const b = ((q + 1) / 4) * (Math.PI / 2);
    k.add(q % 2 ? 0xe4ecff : SNOW, new THREE.CylinderGeometry(Math.cos(b) * r, Math.cos(a) * r, (Math.sin(b) - Math.sin(a)) * r, 10).rotateY(q * 0.3).translate(0, ((Math.sin(a) + Math.sin(b)) / 2) * r, 0));
  }
  k.add(0xe4ecff, new THREE.CylinderGeometry(r * 0.36, r * 0.36, r * 0.9, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0.1, r * 1.05));
  k.box(0xe4ecff, r * 0.72, r * 0.5, r * 0.9, 0, r * 0.2, r * 1.1).pane(0xffb858, r * 0.4, r * 0.42, 0, r * 0.22, r * 1.56, 0, true).glow(0, r * 0.3, r * 1.7, r * 0.9, 0xffb058, 0.6);
}

export function sled(k: Kit): void {
  for (const s of [-1, 1]) k.box(0x8a5a40, 2.8, 0.1, 0.12, 0, 0.12, s * 0.45).add(0x8a5a40, beam(1.4, 0.12, s * 0.45, 1.9, 0.7, s * 0.45, 0.1));
  k.box(0xa8744c, 2.3, 0.1, 1, -0.1, 0.5, 0).box(0x3a7ab8, 0.9, 0.6, 0.8, -0.6, 0.85, 0).box(0xd8483a, 0.7, 0.5, 0.7, 0.4, 0.8, 0);
}
