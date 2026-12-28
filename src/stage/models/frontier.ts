// The old west: a street with a saloon, a station with its train, a gold mine. Local +Z faces the road.
import * as THREE from 'three';
import { waterTower, western, windowAt, windpump } from '../buildings';
import type { Kit, Word } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, gable, gableEnds, stone } from '../shapes';

const WOOD = [0x9a6a48, 0x8a5c40, 0xa87a54, 0x7a4e36];
const IRON = 0x34303e;

/** Two floors, a balcony all along, and the loudest front in town. */
export function saloon(k: Kit, w = 14, d = 11, wall = 0xb0463a): void {
  const h = 7.4;
  const trim = 0xf0dcb8;
  k.box(wall, w, h, d, 0, h / 2 - 0.2, 0);
  for (let q = 1; q < 16; q++) k.box(0x8a3630, w + 0.04, 0.05, d + 0.04, 0, q * 0.46, 0);
  k.at(0, 0, 0, Math.PI / 2, () => k.add(0x6a4236, ...gable(d, w, 2.4, h - 0.2, 0.3)).add(wall, gableEnds(d, w, 2.4, h - 0.2)));
  // False front with a rounded top
  k.box(wall, w + 0.5, 3.6, 0.35, 0, h + 1.2, d / 2 + 0.1).box(wall, w * 0.56, 1.4, 0.35, 0, h + 3.4, d / 2 + 0.1);
  for (const [ww, y] of [[w + 1, h + 3], [w * 0.6, h + 4.1]] as const) k.box(trim, ww, 0.3, 0.6, 0, y, d / 2 + 0.15);
  k.sign('SALOON', w * 0.52, w * 0.13, 0, h + 1.5, d / 2 + 0.36);
  // Boardwalk, balcony, posts
  for (const y of [0.1, 3.7]) k.box(WOOD[0] ?? 0, w + 1.4, 0.24, 3, 0, y, d / 2 + 1.5);
  k.add(0x6a4236, box(w + 1.6, 0.16, 3.2).rotateX(0.14).translate(0, 7.1, d / 2 + 1.5));
  for (let q = 0; q <= 5; q++) {
    const x = (q / 5 - 0.5) * (w + 1);
    k.box(trim, 0.2, 7, 0.2, x, 3.5, d / 2 + 2.8);
    for (const y of [3.3, 6.7]) for (const s of [-1, 1]) if (Math.abs(x + s * 0.4) < w / 2 + 0.6) k.add(trim, beam(x, y - 0.6, d / 2 + 2.8, x + s * 0.7, y, d / 2 + 2.8, 0.12));
  }
  k.box(trim, w + 1, 0.12, 0.12, 0, 4.75, d / 2 + 2.8);
  for (let q = 0; q < Math.round(w * 1.8); q++) k.box(trim, 0.08, 0.9, 0.08, ((q + 0.5) / Math.round(w * 1.8) - 0.5) * w, 4.25, d / 2 + 2.8);
  for (let f = 0; f < 2; f++) for (let q = 0; q < 5; q++) {
    const x = (q - 2) * w * 0.19;
    if (f === 0 && q === 2) {
      k.pane(0xffc870, 1.9, 2.5, x, 1.45, d / 2 + 0.05, 0, true);
      for (const s of [-1, 1]) k.add(WOOD[2] ?? 0, box(0.86, 1.1, 0.08).rotateY(s * 0.5).translate(x + s * 0.5, 1.4, d / 2 + 0.3));
    } else windowAt(k, 1.15, 1.6, x, 1.9 + f * 3.6, d / 2 + 0.02, 0, trim, 0.9, f ? 0x3a6a5a : undefined);
  }
  for (const s of [-1, 1]) for (let q = 0; q < 3; q++) windowAt(k, 1, 1.4, s * w * 0.5, 1.9 + (q % 2) * 3.6, (q - 1) * d * 0.3, (s * Math.PI) / 2, trim, 0.6);
  for (let q = 0; q < 4; q++) k.shine(0xffd080, box(0.24, 0.3, 0.24, (q - 1.5) * w * 0.27, 3.35, d / 2 + 2.5));
  k.glow(0, 2, d / 2 + 2, 6, 0xffb058, 0.6).glow(0, 5.4, d / 2 + 1.6, 4, 0xffb058, 0.4);
  k.box(0x7a4a48, 0.8, 3.4, 0.8, -w * 0.3, h + 2.4, -d * 0.25).puff(-w * 0.3, h + 4.2, -d * 0.25);
}

export function wagon(k: Kit, cover: boolean): void {
  k.box(WOOD[1] ?? 0, 3.8, 0.7, 1.7, 0, 1.15, 0).box(WOOD[3] ?? 0, 4, 0.16, 1.9, 0, 1.5, 0).add(WOOD[2] ?? 0, beam(1.9, 0.9, 0, 4.3, 0.4, 0, 0.12));
  for (const x of [-1.25, 1.25]) for (const z of [-1.05, 1.05]) wheel(k, x, 0.72, z, 0.72);
  if (cover) for (let q = 0; q < 5; q++) k.add(q % 2 ? 0xf0e4cc : 0xe0d0b4, new THREE.CylinderGeometry(1.12, 1.12, 0.8, 9, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate((q - 2) * 0.78, 1.6, 0), new THREE.CylinderGeometry(1.1, 1.1, 0.8, 9, 1, true, 0, Math.PI).scale(1, 1, -1).rotateZ(Math.PI / 2).translate((q - 2) * 0.78, 1.6, 0));
}

export function wheel(k: Kit, x: number, y: number, z: number, r: number, c = 0x6a4430): void {
  k.add(c, new THREE.TorusGeometry(r * 0.9, r * 0.1, 4, 12).translate(x, y, z)).add(IRON, cyl(r * 0.18, r * 0.18, 0.24, 0, 0, 0, 6).rotateX(Math.PI / 2).translate(x, y, z));
  for (let q = 0; q < 4; q++) k.add(c, box(r * 1.7, r * 0.11, r * 0.09).rotateZ((q / 4) * Math.PI).translate(x, y, z));
}

export function barrels(k: Kit, n: number): void {
  for (let q = 0; q < n; q++) k.add(q % 3 ? (WOOD[0] ?? 0) : (WOOD[3] ?? 0), cyl(0.4, 0.4, 1, (q % 3) * 0.9, 0.5 + (q > 2 ? 1 : 0), (q % 2) * 0.5, 8)).add(IRON, cyl(0.42, 0.42, 0.08, (q % 3) * 0.9, 0.75 + (q > 2 ? 1 : 0), (q % 2) * 0.5, 8));
}

function hitching(k: Kit, x: number, z: number, w: number): void {
  for (const s of [-1, 1]) k.box(WOOD[1] ?? 0, 0.16, 1.2, 0.16, x + (s * w) / 2, 0.6, z);
  k.add(WOOD[2] ?? 0, cyl(0.07, 0.07, w + 0.6, 0, 0, 0, 5).rotateZ(Math.PI / 2).translate(x, 1.05, z)).box(WOOD[3] ?? 0, w * 0.6, 0.5, 0.7, x, 0.3, z + 0.9).box(0x5aa0b8, w * 0.52, 0.06, 0.5, x, 0.55, z + 0.9);
}

/** A street of wooden fronts, side by side along the road, and what stands about. */
export function westTown(k: Kit, r: number, gy: GroundAt, dead = false): void {
  const rng = k.rng;
  const list: ReadonlyArray<readonly [number, number, Word | undefined]> = [[8, 0xd0a068, 'STORE'], [7, 0x8aa088, 'BANK'], [7.4, 0xc88a5a, 'SHERIFF'], [6.6, 0xb8a890, 'BARBER'], [8.4, 0x9a7a9a, 'HOTEL']];
  let x = -r * 0.86;
  list.forEach(([w, c, word], q) => {
    if (q === 2) {
      if (dead) k.at(x + 7, gy(x + 7, -5), -6, 0, () => western(k, 13, 10, 0x9a7a68));
      else k.at(x + 7.6, gy(x + 7.6, -5), -6, 0, () => saloon(k));
      x += 16.4;
    }
    k.at(x + w / 2, gy(x + w / 2, -5), -5 - (q % 2) * 0.8, rng.signed() * 0.03, () => western(k, w, 8.4, dead ? 0xa08a7a : c, dead && q !== 1 ? undefined : word));
    x += w + 1.6;
  });
  k.at(-r * 0.62, gy(-r * 0.62, -r * 0.62), -r * 0.66, 0.2, () => waterTower(k, 8, 0x9a6a48));
  k.at(r * 0.5, gy(r * 0.5, -r * 0.6), -r * 0.62, 0, () => windpump(k, 10));
  k.at(-r * 0.42, gy(-r * 0.42, 8), 7.5, 0.4, () => wagon(k, true));
  k.at(r * 0.4, gy(r * 0.4, 8), 8.4, -0.7, () => wagon(k, false));
  k.at(-r * 0.12, gy(0, 4), 3.6, 0, () => barrels(k, 5));
  k.at(r * 0.64, gy(r * 0.64, 4), 3.4, 0.4, () => barrels(k, 4));
  if (!dead) for (const s of [-0.62, 0.05, 0.5]) k.at(0, gy(s * r, 5), 0, 0, () => hitching(k, s * r, 5.4, 3.4));
  // Church at the end of the street
  k.at(r * 0.78, gy(r * 0.78, -r * 0.3), -r * 0.34, -0.5, () => {
    k.box(dead ? 0xb8a898 : 0xf0e6da, 5.6, 4.6, 8.4, 0, 2, 0);
    k.at(0, 0, 0, Math.PI / 2, () => k.add(0x7a4a3a, ...gable(8.4, 5.6, 2.8, 4.2, 0.3)).add(dead ? 0xb8a898 : 0xf0e6da, gableEnds(8.4, 5.6, 2.8, 4.2)));
    k.box(dead ? 0xb8a898 : 0xf0e6da, 2.2, 8, 2.2, 0, 4, 4.4).add(0x7a4a3a, cone(1.9, 3, 0, 9.5, 4.4, 4).rotateY(0)).pane(0x5a3a34, 1.2, 2.2, 0, 1.2, 5.53).add(0xe0b040, cyl(0.45, 0.6, 0.7, 0, 7, 5.3, 8));
  });
}

/** Steam engine; its chimney smokes. Length runs along x. */
export function locomotive(k: Kit): void {
  const BODY = 0x2f4a48;
  k.box(IRON, 9.4, 0.5, 2.1, 0, 1.25, 0).add(BODY, cyl(1.05, 1.05, 5.6, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(1.4, 2.6, 0)).add(0xb8402f, cyl(1.12, 1.12, 0.3, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(4.2, 2.6, 0));
  for (const x of [-0.6, 1, 2.6]) k.add(0xe0b040, cyl(1.09, 1.09, 0.14, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(x, 2.6, 0));
  k.add(IRON, cyl(0.62, 0.26, 1.7, 3.5, 4.4, 0, 9)).puff(3.5, 5.5, 0).add(0xe0b040, cyl(0.34, 0.42, 0.9, 1.7, 3.9, 0, 8), cyl(0.3, 0.38, 0.7, 0.2, 3.9, 0, 8));
  // Cab
  k.box(0xb8402f, 2.8, 2.9, 2.6, -3, 2.9, 0).box(IRON, 3.4, 0.22, 3, -3, 4.5, 0);
  for (const s of [-1, 1]) k.pane(0xffd080, 1.3, 1, -3, 3.4, s * 1.32, s > 0 ? 0 : Math.PI, true);
  k.shine(0xfff0c0, cyl(0.42, 0.42, 0.3, 0, 0, 0, 9).rotateZ(Math.PI / 2).translate(4.6, 3.8, 0)).glow(5, 3.8, 0, 4, 0xffe0a0, 0.8);
  for (let q = 0; q < 6; q++) k.add(0xb8402f, beam(4.6, 1.5, (q - 2.5) * 0.36, 6, 0.4, (q - 2.5) * 0.18, 0.13));
  for (const z of [-1.02, 1.02]) {
    for (const [x, rr] of [[-2.2, 0.86], [-0.2, 0.86], [1.8, 0.86], [3.6, 0.5]] as const) wheel(k, x, rr + 0.08, z, rr, 0xb8402f);
    k.box(0xc8c0d0, 4.4, 0.16, 0.14, -0.2, 0.95, z * 1.14);
  }
}

export function railCar(k: Kit, c: number, ore = false): void {
  k.box(IRON, 7, 0.4, 2, 0, 1.1, 0);
  if (ore) {
    k.box(c, 7, 1.4, 2.4, 0, 2, 0);
    for (let q = 0; q < 6; q++) k.add(q % 2 ? 0xe0b040 : 0x8a7a70, stone(k.rng, 0, 0.8, 0.6, 0.9, 0.2).translate((q - 2.5) * 1.1, 2.8, 0));
  } else {
    k.box(c, 7, 2.6, 2.5, 0, 2.6, 0).box(0x4a3a40, 7.5, 0.25, 2.9, 0, 4, 0).box(0xf0dcb8, 7.04, 0.16, 2.54, 0, 1.6, 0);
    for (let q = 0; q < 4; q++) for (const s of [-1, 1]) k.pane(0xffd890, 0.9, 1, (q - 1.5) * 1.6, 2.9, s * 1.27, s > 0 ? 0 : Math.PI, q !== 2);
  }
  for (const z of [-0.95, 0.95]) for (const x of [-2.4, 2.4]) wheel(k, x, 0.55, z, 0.5);
}

export function rails(k: Kit, len: number, z: number): void {
  for (const s of [-0.75, 0.75]) k.box(0x8a8498, len, 0.16, 0.12, 0, 0.22, z + s);
  for (let q = 0; q < len / 1.1; q++) k.box(WOOD[3] ?? 0, 0.34, 0.14, 2.5, (q + 0.5) * 1.1 - len / 2, 0.08, z);
}

/** Small-town station: platform, roof on posts, a waiting train. */
export function station(k: Kit, r: number): void {
  rails(k, r * 2.1, 5);
  k.at(2, 0.24, 5, 0, () => locomotive(k));
  k.at(-7.4, 0.24, 5, 0, () => railCar(k, 0x8a4a3a));
  k.at(-15.4, 0.24, 5, 0, () => railCar(k, 0xc8a050));
  k.box(WOOD[1] ?? 0, 26, 1, 4.4, -4, 0.4, 0.6);
  k.at(-4, 0.8, -5, 0, () => {
    const wall = 0xd8b078;
    k.box(wall, 15, 4.4, 7, 0, 2.1, 0).add(0x8a4438, ...gable(15, 7, 2.6, 4.2, 0.9)).add(wall, gableEnds(15, 7, 2.6, 4.2));
    for (let q = 0; q < 5; q++) q === 2 ? k.pane(0x5a3a34, 1.7, 2.6, 0, 1.4, 3.53) : windowAt(k, 1.2, 1.5, (q - 2) * 2.9, 2, 3.5, 0, 0xf0e4d0, 0.9);
    k.add(0x8a4438, box(17, 0.18, 4.2).rotateX(0.16).translate(0, 3.9, 5.2));
    for (let q = 0; q < 5; q++) k.box(0xf0e4d0, 0.2, 3.8, 0.2, (q - 2) * 3.8, 1.8, 7);
    k.sign('STATION', 5.4, 1.35, 0, 5.6, 3.9).box(0x7a4a48, 0.9, 2.4, 0.9, 5, 6.6, -1).puff(5, 8, -1);
    k.glow(0, 2.6, 5, 6, 0xffb868, 0.55);
  });
  k.at(r * 0.6, 0, -3, 0, () => waterTower(k, 6, 0x8a5a40));
  k.add(0x8a5a40, beam(r * 0.6 - 1, 6.6, 0, r * 0.6 - 4, 5.4, 3.6, 0.36));
  for (const s of [-1, 1]) {
    k.box(IRON, 0.22, 7, 0.22, s * r * 0.86, 3.5, 7.6).add(0xd8402f, box(2, 0.44, 0.1, s * r * 0.86 - 0.9, 6.5, 7.7)).shine(s > 0 ? 0x5aff9a : 0xff5a4a, box(0.34, 0.34, 0.2, s * r * 0.86, 5.6, 7.8));
  }
  k.at(6, 0.9, 0.4, 0, () => barrels(k, 4));
}

/** Gold mine in a mound of rock: timbered mouth, headframe with a turning wheel, trestle, ore carts. */
export function mine(k: Kit, r: number, rock: (y: number) => number): void {
  const rng = k.rng;
  for (let q = 0; q < 15; q++) {
    const a = (q / 15) * Math.PI * 1.1 - 0.05 * Math.PI;
    const s = rng.range(3.4, 5.6);
    k.add(rock(q * 1.7), stone(rng, 0, s, s * 1.2, s, 0.2).translate(Math.cos(a) * r * 0.5 - r * 0.2, s * 0.35, -Math.sin(a) * r * 0.36 - r * 0.32));
  }
  for (let q = 0; q < 5; q++) k.add(rock(q * 2.3 + 1), stone(rng, 0, 5.4, 6.4 + q, 5, 0.18).translate(-r * 0.2 + (q - 2) * 4.6, 4.4 + (2 - Math.abs(q - 2)) * 1.6, -r * 0.5));
  // Mouth
  const [mx, mz] = [-r * 0.2, -r * 0.18];
  k.pane(0x120c10, 5, 5, mx, 2.4, mz).glow(mx, 2.6, mz + 0.6, 4, 0xffa050, 0.7).shine(0xffc070, box(0.4, 0.5, 0.3, mx, 4.3, mz + 0.3));
  for (const s of [-1, 1]) k.box(WOOD[1] ?? 0, 0.7, 5.6, 0.7, mx + s * 2.7, 2.7, mz + 0.2);
  k.box(WOOD[0] ?? 0, 7.4, 0.9, 1, mx, 5.6, mz + 0.2).sign('GOLD MINE', 5.6, 1.4, mx, 7, mz + 0.4);
  k.at(mx, 0, mz + 7, Math.PI / 2, () => rails(k, 15, 0));
  for (const [z, gold] of [[4, true], [9.4, true]] as const) k.at(mx, 0.3, mz + z, Math.PI / 2, () => oreCart(k, gold));
  // Headframe
  k.at(r * 0.45, 0, -r * 0.1, -0.2, () => {
    const h = 14;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.add(WOOD[1] ?? 0, beam(x * 3, -0.5, z * 2.6, x * 1.2, h, z * 1.2, 0.5));
    for (const y of [4, 8, 12]) {
      const s = 3 - (1.8 * y) / h;
      for (const e of [-1, 1]) k.box(WOOD[2] ?? 0, s * 2 + 0.4, 0.34, 0.34, 0, y, e * s * 0.9).box(WOOD[2] ?? 0, 0.34, 0.34, s * 1.8 + 0.4, e * s, y, 0);
    }
    k.add(WOOD[0] ?? 0, beam(1, h, 0, 8.4, 0, 0, 0.5)).box(WOOD[3] ?? 0, 4, 0.3, 3.6, 0, h, 0).add(0x7a4438, ...gable(4.4, 3.8, 1.5, h + 3.4, 0.4));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.box(WOOD[1] ?? 0, 0.24, 3.4, 0.24, x * 1.9, h + 1.7, z * 1.5);
    const w: Array<[THREE.BufferGeometry, number]> = [[new THREE.TorusGeometry(1.35, 0.13, 4, 14), IRON]];
    for (let q = 0; q < 3; q++) w.push([box(2.6, 0.14, 0.12).rotateZ((q / 3) * Math.PI), IRON]);
    k.move('spinZ', 0, h + 1.7, 0, 0.8, 0, w);
    k.box(IRON, 0.08, h, 0.08, -1.3, h / 2, 0);
    k.at(7.5, 0, -4, 0, () => western(k, 7, 6, 0xa07050));
  });
  for (let q = 0; q < 9; q++) k.add(q % 3 ? rock(q) : 0xe0b040, stone(rng, 0, rng.range(0.4, 1.1), rng.range(0.3, 0.8), rng.range(0.4, 1), 0.24).translate(rng.signed() * r * 0.5, 0.2, rng.range(0, r * 0.4)));
}

export function oreCart(k: Kit, gold: boolean): void {
  k.add(0x6a6478, new THREE.CylinderGeometry(1.05 * Math.SQRT1_2 * 1.4, 0.75 * Math.SQRT1_2 * 1.4, 1.2, 4, 1).rotateY(Math.PI / 4).scale(1.5, 1, 1).translate(0, 1.15, 0)).box(IRON, 2.2, 0.2, 1.1, 0, 0.5, 0);
  for (const x of [-0.75, 0.75]) for (const z of [-0.72, 0.72]) wheel(k, x, 0.32, z, 0.32, 0x4a4456);
  for (let q = 0; q < 5; q++) k.add(gold ? (q % 2 ? 0xffd04a : 0xe0a030) : 0x6a6070, stone(k.rng, 0, 0.5, 0.42, 0.46, 0.24).translate((q - 2) * 0.42, 1.85 + (q % 2) * 0.16, k.rng.signed() * 0.3));
}
