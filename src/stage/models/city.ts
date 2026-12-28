// Landmarks of the city: a spire, a big wheel, works with smoking chimneys, cranes over a half-built tower, the docks.
// Local +Z faces the road.
import * as THREE from 'three';
import { block, church, garage, house, parked, townHall, warehouse, windowAt } from '../buildings';
import type { Kit, Word } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, gable, gableEnds, stone } from '../shapes';
import { frustum } from './ancient';

export const CARS = [0xd8483a, 0x3a7a98, 0xe0b83a, 0xf0ecf4, 0x3a3a4a, 0x7a9a5a, 0xd88a3a];
const STEEL = 0x7a8098;
const DARK = 0x2a2a3c;
export const pick = (l: readonly number[], q: number): number => l[((q % l.length) + l.length) % l.length] ?? 0xffffff;

/** Rows of lit windows on a face that looks along +Z (yaw turns it). */
export function glassWall(k: Kit, w: number, h: number, x: number, y: number, z: number, yaw: number, nx: number, ny: number, lit = 0.5, tone: readonly number[] = [0xffd890, 0xffe8b8, 0x9ad8ff]): void {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  k.pane(0x1c2a44, w, h, x + s * 0.02, y, z + c * 0.02, yaw);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (k.rng.chance(lit)) {
    const u = ((i + 0.5) / nx - 0.5) * w;
    k.pane(pick(tone, k.rng.int(0, 9)), (w / nx) * 0.76, (h / ny) * 0.62, x + c * u + s * 0.05, y + ((j + 0.5) / ny - 0.5) * h, z - s * u + c * 0.05, yaw, true);
  }
}

/** The tall one: eight-sided, stepping in, with a crown of light and a needle. */
export function skyTower(k: Kit, h: number): void {
  const n = 5;
  let y = 0;
  for (let q = 0; q < n; q++) {
    const hh = h * [0.3, 0.24, 0.2, 0.15, 0.11][q]!;
    const w = 17 - q * 2.9;
    k.at(0, y, 0, 0, () => {
      k.add(pick([0x4a5a86, 0x546496, 0x5e70a6, 0x6a7cb4, 0x7688c0], q), new THREE.CylinderGeometry((w / 2) * 1.02, (w / 2) * 1.08, hh, 8).rotateY(Math.PI / 8).translate(0, hh / 2, 0));
      for (let a = 0; a < 8; a++) {
        const yaw = (a / 8) * Math.PI * 2;
        const r = (w / 2) * 0.985;
        glassWall(k, w * 0.33, hh * 0.92, Math.sin(yaw) * r, hh / 2, Math.cos(yaw) * r, yaw, 2, Math.round(hh / 3.6), 0.5, [0x9ad8ff, 0xffe8b8, 0xbfe8ff]);
      }
      k.shine(pick([0x5ad8ff, 0xffb04a], q), new THREE.CylinderGeometry(w * 0.55, w * 0.55, 0.5, 8).rotateY(Math.PI / 8).translate(0, hh, 0));
    });
    y += hh;
  }
  k.add(0xc8d0e8, cyl(0.3, 1.6, h * 0.26, 0, y + h * 0.13, 0, 6)).shine(0xff5a5a, box(0.7, 1, 0.7, 0, y + h * 0.27, 0)).glow(0, y + h * 0.27, 0, 7, 0xff4a4a, 0.9).glow(0, h * 0.75, 6, 14, 0x5ab8ff, 0.45);
  k.box(0x3a4468, 24, 4, 20, 0, 1.6, 0).box(0x9ab0d8, 25, 0.5, 21, 0, 3.8, 0);
  for (let q = 0; q < 6; q++) k.pane(0xffe0a8, 3, 2.6, (q - 2.5) * 3.8, 1.8, 10.06, 0, true);
  k.sign('TOWER', 6, 1.5, 0, 5.2, 10.4);
}

/** A square with a fountain, trees in tubs, benches, and people's houses round it. */
export function plazaCity(k: Kit, r: number): void {
  k.add(0x9a96aa, new THREE.CircleGeometry(r * 0.95, 26).rotateX(-Math.PI / 2).translate(0, 0.07, 0)).add(0xb4b0c4, new THREE.RingGeometry(r * 0.52, r * 0.62, 26).rotateX(-Math.PI / 2).translate(0, 0.11, 0));
  k.add(0xc8c4d8, cyl(6.4, 6.8, 1, 0, 0.5, 0, 16), cyl(2.6, 3.4, 1.6, 0, 1.5, 0, 12), cyl(0.7, 1, 3, 0, 3.4, 0, 8), cyl(2.4, 0.9, 0.7, 0, 5, 0, 12)).add(0x6ac8e8, cyl(6, 6, 0.1, 0, 1, 0, 16));
  for (let q = 0; q < 6; q++) k.at(0, 0, 0, q * 1.047, () => k.fall(0, 5.2, 2.2, 1.1, 4.1, 1.8, false));
  k.glow(0, 2, 0, 8, 0x5ac8ff, 0.7);
  for (let q = 0; q < 10; q++) {
    const a = (q / 10) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78];
    k.box(0x6a6880, 1.6, 0.9, 1.6, x, 0.4, z).add(pick([0x5a9a50, 0xe0a03a, 0x4a8a58], q), stone(k.rng, 1, 1.7, 2, 1.7, 0.14).translate(x, 3, z)).box(0x5a4a44, 0.24, 1.8, 0.24, x, 1.4, z);
    if (q % 2) k.box(0x8a5a40, 2.2, 0.16, 0.7, Math.cos(a) * r * 0.45, 0.55, Math.sin(a) * r * 0.45);
  }
  k.at(0, 0, -r * 0.74, 0, () => townHall(k));
}

/** The big wheel at the fair, turning. */
export function wheelBig(k: Kit, r: number, neon: number): void {
  const h = r * 0.98;
  const y = h + 3;
  for (const z of [-1.8, 1.8]) for (const s of [-1, 1]) k.add(0xd8dcf0, beam(s * h * 0.55, 0, z * 1.6, 0, y, z, 0.7));
  const parts: Array<[THREE.BufferGeometry, number]> = [];
  for (const z of [-1.2, 1.2]) parts.push([new THREE.TorusGeometry(h, 0.28, 4, 28).translate(0, 0, z), 0xf0f0ff], [new THREE.TorusGeometry(h * 0.62, 0.16, 4, 24).translate(0, 0, z), 0xc8ccec]);
  for (let q = 0; q < 14; q++) {
    const a = (q / 14) * Math.PI * 2;
    parts.push([box(h * 2, 0.16, 0.16).rotateZ(a / 2), 0xd0d4ec]);
    parts.push([box(2.4, 2.2, 2, Math.cos(a) * h, Math.sin(a) * h, 0), pick(CARS, q)]);
  }
  parts.push([new THREE.CylinderGeometry(1.4, 1.4, 4.4, 10).rotateX(Math.PI / 2), 0xffd166]);
  k.move('spinZ', 0, y, 0, 0.16, 0, parts);
  // Lamps round the rim stand still: the wheel turns behind them
  for (let q = 0; q < 28; q++) {
    const a = (q / 28) * Math.PI * 2;
    k.shine(q % 2 ? neon : 0xffe8a0, box(0.5, 0.5, 0.3, Math.cos(a) * (h + 0.2), y + Math.sin(a) * (h + 0.2), 1.6));
    if (q % 4 === 0) k.glow(Math.cos(a) * h, y + Math.sin(a) * h, 2, 4.4, neon, 0.6);
  }
  k.glow(0, y, 2, 9, neon, 0.7).box(0x4a4a68, r * 1.5, 1.1, 8, 0, 0.4, 0).sign('ARCADE', 7, 1.75, 0, 3, 5);
  for (const [x, c] of [[-r * 0.72, 0xd8483a], [r * 0.72, 0x2f8a9a]] as const) k.at(x, 0, 5, 0, () => {
    k.add(c, cone(3.2, 2.2, 0, 4.4, 0, 8)).add(0xf4ecdc, cyl(2.8, 2.8, 3, 0, 1.6, 0, 8)).pane(0xffe0a0, 2, 1.6, 0, 1.8, 2.72, 0, true).glow(0, 2.6, 3, 3, 0xffc070, 0.6);
  });
}

export function chimney(k: Kit, x: number, z: number, h: number, r: number, c = 0xa85a4a): void {
  k.add(c, cyl(r * 0.72, r, h, x, h / 2, z, 9)).add(0xf0e8e8, cyl(r * 0.78, r * 0.8, h * 0.09, x, h * 0.86, z, 9), cyl(r * 0.82, r * 0.84, h * 0.09, x, h * 0.68, z, 9)).puff(x, h + 0.6, z).puff(x + 0.8, h + 1.6, z);
  k.shine(0xff5a4a, box(0.4, 0.5, 0.4, x, h + 0.2, z + r * 0.7)).glow(x, h, z + r, 3, 0xff4a3a, 0.7);
}

/** Works: halls with saw-tooth roofs, three chimneys, tanks, pipes and a conveyor. */
export function factory(k: Kit, r: number): void {
  k.at(-r * 0.2, 0, -r * 0.1, 0, () => warehouse(k, r * 0.9, 16, 0x9a6a5a, 0x5a4a54, 'GARAGE'));
  k.at(r * 0.52, 0, -r * 0.3, 0, () => warehouse(k, r * 0.6, 20, 0x7a7e92, 0x4a4e62));
  for (const [x, h] of [[-0.62, 30], [-0.4, 36], [-0.18, 26]] as const) chimney(k, x * r, -r * 0.62, h, 2.1);
  for (const [x, z, rr, h] of [[0.62, 0.3, 4.2, 9], [0.86, 0.12, 3.4, 12], [0.4, 0.42, 3, 7]] as const) {
    k.add(0xd0d4e0, cyl(rr, rr, h, x * r, h / 2, z * r, 14)).add(0xb0b4c4, cyl(0.4, rr, rr * 0.4, x * r, h + rr * 0.2, z * r, 14)).add(0xe0803a, cyl(rr * 1.02, rr * 1.02, 0.7, x * r, h * 0.72, z * r, 14));
    for (let q = 0; q < 6; q++) k.box(STEEL, 0.12, 0.12, 0.9, x * r + rr * 0.7, 1 + q * (h / 6), z * r + rr * 0.8);
  }
  for (const y of [5.4, 6.4]) k.add(y > 6 ? 0xe0803a : 0xb0b4c4, beam(-r * 0.2, y, r * 0.18, r * 0.62, y, r * 0.22, 0.6));
  for (let q = 0; q < 4; q++) k.box(STEEL, 0.4, 5.4, 0.4, -r * 0.14 + q * r * 0.22, 2.7, r * 0.2);
  // Conveyor up to a hopper
  k.add(0xc8a03a, beam(-r * 0.86, 0.6, r * 0.3, -r * 0.44, 11, -r * 0.24, 1.3)).add(0x5a5e74, cyl(3, 1.2, 4, -r * 0.42, 12, -r * 0.28, 8)).box(0x5a5e74, 0.5, 10, 0.5, -r * 0.42, 5, -r * 0.28);
  for (let q = 0; q < 3; q++) k.add(0x6a5a54, cone(3.6 - q * 0.5, 2.8 - q * 0.4, -r * 0.9 + q * 5, 1.2, r * 0.5 - q, 9));
  k.glow(-r * 0.2, 4, r * 0.15, 6, 0xffa050, 0.6).glow(r * 0.52, 5, 2, 5, 0xffa050, 0.5);
}

/** Round gas holders in their frames and a flare. */
export function gasWorks(k: Kit, r: number): void {
  for (const [x, z, rr, h, c] of [[-0.45, -0.2, 0.36, 15, 0x4a8a8a], [0.36, -0.3, 0.32, 19, 0x9a6a5a], [0.62, 0.34, 0.2, 9, 0xd0d4e0]] as const) {
    const R = rr * r;
    k.add(c, cyl(R * 0.94, R * 0.94, h * 0.8, x * r, h * 0.4, z * r, 18), cyl(R * 0.3, R * 0.94, h * 0.12, x * r, h * 0.86, z * r, 18));
    for (let q = 0; q < 10; q++) {
      const a = (q / 10) * Math.PI * 2;
      k.box(DARK, 0.4, h, 0.4, x * r + Math.cos(a) * R, h / 2, z * r + Math.sin(a) * R);
    }
    for (const y of [0.34, 0.67, 1]) k.add(DARK, new THREE.TorusGeometry(R, 0.22, 4, 20).rotateX(Math.PI / 2).translate(x * r, h * y, z * r));
  }
  k.add(STEEL, cyl(0.6, 0.9, 27, -r * 0.05, 13.5, r * 0.2, 7)).shine(0xffa03a, cone(1.7, 5.6, -r * 0.05, 30, r * 0.2, 6)).shine(0xffe88a, cone(0.9, 3.4, -r * 0.05, 29, r * 0.2, 6)).glow(-r * 0.05, 29.6, r * 0.2, 15, 0xff8a3a, 1);
  for (let q = 0; q < 5; q++) k.add(pick([0xc8cce0, 0xe0803a, 0x4a8a8a], q), beam(-r * 0.7, 1 + q * 0.8, r * 0.5, r * 0.5, 1 + q * 0.8, r * 0.56, 0.5));
}

export function towerCrane(k: Kit, x: number, z: number, h: number, yaw: number, c = 0xf0b030): void {
  k.at(x, 0, z, 0, () => {
    k.box(0x8a8898, 4.4, 1.4, 4.4, 0, 0.5, 0);
    const lattice = (n: number, len: number, w: number, put: (g: THREE.BufferGeometry) => void): void => {
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) put(box(0.22, len, 0.22, (a * w) / 2, len / 2, (b * w) / 2));
      for (let q = 0; q < n; q++) for (const s of [-1, 1]) put(beam(-w / 2, (q / n) * len, (s * w) / 2, w / 2, ((q + 1) / n) * len, (s * w) / 2, 0.14));
    };
    lattice(Math.round(h / 3), h, 1.8, (g) => k.add(c, g));
    // The arm turns slowly, with something on the hook
    const parts: Array<[THREE.BufferGeometry, number]> = [];
    lattice(9, 27, 1.2, (g) => parts.push([g.rotateZ(-Math.PI / 2), c]));
    lattice(3, 9, 1.2, (g) => parts.push([g.rotateZ(Math.PI / 2), c]));
    parts.push([box(3, 2, 2, -8, -0.8, 0), 0x6a6878], [box(1.8, 1.8, 1.8, 1.6, -0.6, 1.4), 0xf4f0e8], [beam(0, 4.4, 0, 20, 0.6, 0, 0.12), DARK], [beam(0, 4.4, 0, -8, 0.6, 0, 0.12), DARK], [box(0.4, 4.6, 0.4, 0, 2.3, 0), c], [box(0.1, 9, 0.1, 17, -4.6, 0), DARK], [box(4.4, 0.6, 1, 17, -9.3, 0), 0xb0584a]);
    k.move('sway', 0, h + 0.4, 0, 0.07, 1.3, parts.map(([g, col]) => [g.rotateY(yaw), col]));
    k.shine(0xff4a4a, box(0.5, 0.6, 0.5, 0, h + 5, 0)).glow(0, h + 5, 0, 4.4, 0xff3a3a, 0.9);
  });
}

/** Bones of a tower going up: slabs, columns, a net, two cranes. */
export function site(k: Kit, r: number, floors: number): void {
  const [w, d, f] = [r * 0.72, r * 0.52, 3.8];
  for (let q = 0; q <= floors; q++) {
    k.box(q % 2 ? 0xa8a4b4 : 0x9c98aa, w + 0.8, 0.5, d + 0.8, 0, q * f, -r * 0.2);
    if (q === floors) break;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) if (b !== 1 || a % 4 === 0) k.box(0xb8b4c4, 0.7, f, 0.7, (a / 4 - 0.5) * w * 0.94, (q + 0.5) * f, -r * 0.2 + (b / 2 - 0.5) * d * 0.94);
    if (q < floors - 3) glassWall(k, w * 0.46, f * 0.8, -w * 0.25, (q + 0.5) * f, -r * 0.2 + d / 2 + 0.3, 0, 5, 1, 0.3);
    else if (q % 2) k.pane(0xf08a3a, w * 0.42, f * 0.9, w * 0.2, (q + 0.5) * f, -r * 0.2 + d / 2 + 0.42);
    if (q % 2) k.shine(0xffe0a0, box(0.4, 0.4, 0.4, -w * 0.1, (q + 0.8) * f, -r * 0.2 + d * 0.2)).glow(-w * 0.1, (q + 0.7) * f, -r * 0.2 + d * 0.5, 4, 0xffc870, 0.5);
  }
  for (let q = 0; q < 9; q++) k.box(0xc87a3a, 0.16, 2.4, 0.16, (q / 8 - 0.5) * w * 0.9, floors * f + 1.2, -r * 0.2 + d * 0.42);
  towerCrane(k, -w * 0.72, -r * 0.42, floors * f + 13, 0.6);
  towerCrane(k, w * 0.78, -r * 0.1, floors * f + 4, 2.4, 0xe0563a);
  // Yard: pipes, a mixer, cabins, a pit
  for (let q = 0; q < 6; q++) k.add(0xb8b4c4, new THREE.CylinderGeometry(0.8, 0.8, 5, 10, 1, true).rotateZ(Math.PI / 2).translate(-r * 0.4 + (q > 3 ? 0 : 0), 0.8 + (q > 3 ? 1.4 : 0), r * 0.42 + (q % 4) * 1.7));
  for (const [x, y] of [[0, 0], [0, 2.7], [7.4, 0]] as const) k.box(y ? 0x3a8ab0 : 0xf0b030, 6.8, 2.6, 2.6, r * 0.3 + x, 1.3 + y, r * 0.62).pane(0xffe0a0, 1.4, 1, r * 0.3 + x + 1.6, 1.6 + y, r * 0.62 + 1.33, 0, true);
}

/** Quay with a container crane, stacks and a freighter behind. */
export function docks(k: Kit, r: number): void {
  const C = [0xd8483a, 0x3a7ab8, 0xe0a030, 0x3a9a7a, 0xf0ecf4, 0x8a4a8a];
  k.box(0x8a8898, r * 1.9, 1.2, r * 0.9, 0, -0.3, r * 0.34).box(0xe0b030, r * 1.9, 0.14, 0.4, 0, 0.36, -r * 0.08);
  for (const cx of [-0.42, 0.3]) k.at(cx * r, 0, 0, 0, () => {
    const c = cx < 0 ? 0xe0563a : 0x3a7ab8;
    for (const x of [-4.6, 4.6]) for (const z of [-2, 9]) k.add(c, beam(x, 0, z, x * 0.9, 22, z, 0.9));
    for (const y of [9, 21]) for (const z of [-2, 9]) k.box(c, 9.4, 0.9, 0.9, 0, y, z);
    for (const x of [-4.2, 4.2]) k.box(c, 0.9, 0.9, 11, x, 21, 3.5).box(c, 0.9, 1.1, 38, x * 0.4, 23.4, -6);
    k.add(c, beam(0, 23, 8, 0, 33, 1, 0.8), beam(0, 33, 1, 0, 24, -23, 0.3), beam(0, 33, 1, 0, 24, 11, 0.3)).box(0xf0f0f8, 3, 2.4, 3, 0, 21.4, -6).box(DARK, 0.12, 9, 0.12, -1, 17, -14).box(DARK, 0.12, 9, 0.12, 1, 17, -14).box(pick(C, 2), 6, 2.5, 2.5, 0, 12, -14);
    k.shine(0xfff0c0, box(1, 0.4, 0.4, 0, 20.8, 9.6)).glow(0, 20, 10, 8, 0xffe0a0, 0.7).shine(0xff4a4a, box(0.5, 0.6, 0.5, 0, 33.4, 1));
  });
  for (let q = 0; q < 26; q++) {
    const [a, b, y] = [q % 7, Math.floor(q / 14), Math.floor((q % 14) / 7)];
    if ((q * 7) % 9 === 0) continue;
    k.box(pick(C, q * 5 + (q >> 2)), 6.1, 2.6, 2.5, -r * 0.7 + a * 7.4, 1.6 + y * 2.62, r * 0.5 + b * 3.4);
  }
  // Freighter
  k.at(0, -2, -r * 0.42, 0, () => {
    const l = r * 1.7;
    k.add(0x3a3a54, new THREE.BoxGeometry(l, 8, 11).translate(0, 3, 0)).add(0xb0403a, box(l * 1.002, 2, 11.04, 0, 0, 0)).add(0x3a3a54, new THREE.ConeGeometry(7.8, 13, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 0.72, 1).translate(l / 2 + 5, 3.2, 0));
    k.box(0xf0f0f8, 9, 13, 9.6, -l * 0.4, 13, 0).box(0xf0f0f8, 11, 2.2, 13, -l * 0.4, 18, 0).box(0xe0563a, 3.6, 6, 4, -l * 0.44, 22, 0);
    for (let q = 0; q < 5; q++) k.pane(0xffe8b0, 1.2, 0.9, -l * 0.4 + (q - 2) * 1.8, 18.2, 6.54, 0, true);
    for (let q = 0; q < 24; q++) k.box(pick(C, q * 3 + 1), 6, 2.6, 8.4, -l * 0.26 + (q % 8) * 6.5, 8.4 + Math.floor(q / 8) * 2.6, 0);
  });
}

export function theatre(k: Kit, word: Word, neon: number): void {
  k.box(0x8a3a4a, 22, 13, 15, 0, 6, -3).box(0xe0c070, 22.6, 0.8, 15.6, 0, 12.6, -3).box(0x6a2a3a, 12, 8, 3, 0, 15.6, 2.6);
  for (let q = 0; q < 6; q++) k.add(0xf0dca8, cyl(0.6, 0.7, 9, (q - 2.5) * 3.7, 5, 5.2, 9)).pane(0xffd890, 2, 5.4, (q - 2.5) * 3.7 + 1.85, 4.6, 4.56, 0, q < 5);
  // Marquee with running lamps
  k.box(0x2a2038, 17, 2.4, 5, 0, 5.2, 7).sign(word, 11, 2.75, 0, 16.4, 4.3).sign('MUSIC', 6, 1.5, 0, 5.3, 9.6);
  for (let q = 0; q < 26; q++) k.shine(q % 2 ? neon : 0xffe8a0, box(0.4, 0.4, 0.3, (q / 25 - 0.5) * 16.6, 6.6, 9.56), box(0.4, 0.4, 0.3, (q / 25 - 0.5) * 16.6, 3.9, 9.56));
  k.glow(0, 5, 10, 11, neon, 0.7).glow(0, 16, 6, 9, neon, 0.5);
  for (const s of [-1, 1]) {
    k.box(0x2a2038, 2.2, 15, 2.2, s * 9.4, 13, 4.6);
    for (let q = 0; q < 7; q++) k.shine(q % 2 ? 0xffe8a0 : neon, box(2.3, 0.5, 2.3, s * 9.4, 7 + q * 2, 4.6));
  }
}

/** Parking on five decks, cars behind the rails, a ramp in front. */
export function parkingDeck(k: Kit, w: number, d: number, n: number): void {
  for (let q = 0; q <= n; q++) {
    k.box(0xa8a6b6, w, 0.6, d, 0, q * 3.4, 0);
    if (q < n) {
      for (let a = 0; a < 5; a++) for (const z of [-1, 1]) k.box(0x9896a8, 0.8, 3.4, 0.8, (a / 4 - 0.5) * w * 0.94, q * 3.4 + 1.7, z * d * 0.45);
      k.box(0x2a2a40, w * 0.9, 2.4, 0.2, 0, q * 3.4 + 1.5, -d * 0.2);
      for (let a = 0; a < 4; a++) k.shine(0xfff0c8, box(w * 0.14, 0.14, 0.4, (a / 3 - 0.5) * w * 0.8, q * 3.4 + 3, 1));
    }
    k.box(pick([0xe0a03a, 0x3a8ab0, 0xd8563a, 0x4aa07a], q), w + 0.2, 0.9, 0.24, 0, q * 3.4 + 0.7, d / 2);
    for (let a = 0; a < 5; a++) if (k.rng.chance(0.6)) k.at((a / 4 - 0.5) * w * 0.8, q * 3.4 + 0.3, d * 0.3, Math.PI / 2, () => parked(k, pick(CARS, a + q * 3)));
  }
  k.sign('PARKING', 8, 2, 0, n * 3.4 + 3, d * 0.4).glow(0, 6, d / 2 + 1, 7, 0xffe0a0, 0.45);
}

/** Old quarter: a church on a square, half-timbered houses shoulder to shoulder, an arcade. */
export function oldSquare(k: Kit, r: number, gy: GroundAt): void {
  k.add(0xa89a94, new THREE.CircleGeometry(r * 0.62, 22).rotateX(-Math.PI / 2).translate(0, 0.08, r * 0.18));
  k.at(0, 0, -r * 0.42, 0, () => church(k, 0xd8c4b0, 0x8a4a44), 1.5);
  const W = [0xe0c4a0, 0xc88a6a, 0xd8a86a, 0xb8c0b0, 0xe8d8c0, 0xc06a54];
  for (let q = 0; q < 12; q++) {
    const s = q < 6 ? -1 : 1;
    const i = q % 6;
    const a = 0.5 + i * 0.42;
    const [x, z] = [s * Math.sin(a) * r * 0.82, r * 0.18 - Math.cos(a) * r * 0.74 * -1 * (i < 3 ? 1 : 1) * (i < 3 ? -0.9 : -0.9)];
    k.at(x, gy(x, z), z, Math.atan2(-x, r * 0.18 - z), () => house(k, { w: 6.6, d: 7, floors: 2 + (q % 3 === 1 ? 1 : 0), wall: pick(W, q), trim: 0x5a3a34, roof: pick([0x9a4a3c, 0x7a3e3a, 0xa85a44], q), shape: q % 3 ? 'gable' : 'cross', timber: 0x5a3a34, chimney: true, shutters: pick([0x3a6a5a, 0x5a7a9a], q), sink: 2, lit: 0.7 }));
  }
  k.add(0xb0a4b4, cyl(2.4, 2.8, 0.8, 0, 0.4, r * 0.3, 10), cyl(0.6, 0.8, 2.8, 0, 1.8, r * 0.3, 7)).add(0x6a9a8a, stone(k.rng, 0, 0.6, 1.6, 0.5, 0.1).translate(0, 4.4, r * 0.3));
  void gable;
  void gableEnds;
}

export function carLot(k: Kit): void {
  garage(k, 15, 9, 0x5a6a8a, 'GARAGE');
  for (let q = 0; q < 5; q++) k.at(-9 + q * 4.6, 0, 9, Math.PI / 2 + 0.2, () => parked(k, pick(CARS, q)));
}

export { block, frustum, windowAt };
