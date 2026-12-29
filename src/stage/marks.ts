// The landmarks: one or more per stage, so drivers know where they are. Each stands on its own flat pad
// (scenery.ts), front toward the road. Built from buildings.ts parts.
import * as THREE from 'three';
import type { Biome } from '../types';
import { adobe, barn, block, cabin, campfire, church, fence, garage, gasStation, house, lodge, logPile, marquee, parked, silo, tent, townHall, warehouse, waterTower, western, windpump, type HouseLook } from './buildings';
import type { Kit, Word } from './kit';
import { plantModel } from './plantModels';
import type { PlantKind } from './flora';
import type { MarkKind } from './scenery';
import { beam, box, cone, cyl, stone } from './shapes';
import * as A from './models/ancient';
import * as Q from './models/coast';
import * as H from './models/hot';
import * as U from './models/cave';
import * as Y from './models/city';
import * as W from './models/frontier';
import * as I from './models/ice';
import { strata } from './landColor';

/** Height of the ground at a local point, above the landmark's origin. */
export type GroundAt = (x: number, z: number) => number;

const hexAt = (y: number): number => strata(y).getHex();

/** A plant set down by hand (its colours are baked in already). */
function plant(k: Kit, kind: PlantKind, x: number, y: number, z: number, s: number): void {
  k.at(x, y, z, k.rng.float() * 6.3, () => k.raw(plantModel(kind)), s);
}

/** Rock wall of leaning columns, width w along x, highest in the middle, front at z = 0. */
function cliff(k: Kit, w: number, h: number, deep: number, color: (y: number) => number, cap: number | null, notch = 0): void {
  const cols = Math.max(6, Math.round(w / 3.4));
  for (let row = 0; row < 3; row++) for (let q = 0; q < cols; q++) {
    const f = ((q + 0.5 + row * 0.3) / cols - 0.5) * 2;
    const x = (f * w) / 2;
    const arch = Math.sqrt(Math.max(0.08, 1 - f * f * 0.86));
    let top = h * arch * (0.72 + 0.36 * k.rng.float()) * (0.6 + 0.2 * row);
    const z = -row * deep * 0.33 - k.rng.float() * 1.6 - (1 - arch) * 3;
    if (Math.abs(x) < notch) top = Math.min(top, h * (0.52 + 0.24 * row));
    const s = (w / cols) * (0.95 + 0.5 * k.rng.float());
    // Two or three blocks on top of each other
    const n = top > 9 ? 3 : 2;
    for (let b = 0; b < n; b++) {
      const y0 = (top * b) / n - (b ? 0 : 1.5);
      const y1 = (top * (b + 1)) / n;
      const g = new THREE.CylinderGeometry(s * (0.62 - b * 0.05), s * (0.7 - b * 0.04), y1 - y0, 5 + (q % 3)).rotateY(k.rng.float() * 3).rotateZ(k.rng.signed() * 0.05).translate(x, (y0 + y1) / 2, z - b * 0.5);
      k.add(color((y0 + y1) / 2 + q * 0.7), g);
    }
    if (cap !== null) k.add(cap, stone(k.rng, 0, s * 0.74, 0.5, s * 0.74, 0.12).translate(x, top + 0.05, z - (n - 1) * 0.5));
  }
}

const FOREST_ROCK = [0x7a6e7e, 0x8a7e8c, 0x6a5f70, 0x958896];
const ICE = [0x7a88bc, 0x8c9acc, 0x6a76a8, 0x9aa8d8];
const pick = (list: readonly number[]) => (y: number): number => list[Math.abs(Math.floor(y * 1.7)) % list.length] ?? 0x808080;

/** Banded table mountain. */
function butte(k: Kit, r: number, h: number, seedY: number): void {
  const n = 16;
  const pts = Array.from({ length: n }, (_, q) => {
    const a = ((q + 0.3 * k.rng.signed()) / n) * Math.PI * 2;
    // Buttresses and clefts
    const rr = r * (q % 2 ? 0.8 : 1.04) * (0.9 + 0.22 * k.rng.float());
    return [Math.cos(a) * rr * 1.25, Math.sin(a) * rr] as const;
  });
  const ring = (f: number, y: number): THREE.Vector3[] => pts.map(([x, z]) => new THREE.Vector3(x * f, y, z * f));
  const wall = (a: THREE.Vector3[], b: THREE.Vector3[], c: number): void => {
    const g: number[] = [];
    for (let q = 0; q < n; q++) {
      const [p0, p1, q0, q1] = [a[q], a[(q + 1) % n], b[q], b[(q + 1) % n]] as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
      for (const v of [p0, q0, p1, p1, q0, q1]) g.push(v.x, v.y, v.z);
    }
    k.add(c, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)));
  };
  // Scree, then bands that step in and out
  wall(ring(1.55, -3), ring(1.02, h * 0.34), 0xc26844);
  let last = ring(1.02, h * 0.34);
  const steps = Array.from({ length: 16 }, () => k.rng.float());
  const rngOf = (b: number): number => steps[b % 16] ?? 0.5;
  const bands = Math.max(4, Math.round(h / 5));
  for (let b = 0; b < bands; b++) {
    const y1 = h * (0.34 + (0.66 * (b + 1 + (b + 1 < bands ? 0.62 * (rngOf(b) - 0.5) : 0))) / bands);
    const out = 0.94 + (b % 2 ? 0.022 : 0) - 0.02 * rngOf(b);
    const lo = ring(out - b * 0.018, last[0]?.y ?? 0);
    wall(last, lo, hexAt(seedY + b * 3.1));
    const hi = ring(out - b * 0.018 - 0.02, y1);
    wall(lo, hi, hexAt(seedY + b * 3.1));
    last = hi;
  }
  const g: number[] = [];
  for (let q = 0; q < n; q++) for (const v of [new THREE.Vector3(0, h + 0.6, 0), last[(q + 1) % n], last[q]] as THREE.Vector3[]) g.push(v.x, v.y, v.z);
  k.add(0xe09a62, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)));
  for (let q = 0; q < 12; q++) {
    const a = k.rng.float() * 6.3;
    const s = k.rng.range(0.8, 2.6);
    k.add(hexAt(seedY + q * 2), stone(k.rng, 0, s, s * 0.8, s, 0.24).translate(Math.cos(a) * r * 1.75, s * 0.2 - 0.4, Math.sin(a) * r * 1.5));
  }
}

function hoodoo(k: Kit, h: number, r: number, x: number, z: number, y: number): void {
  const n = Math.max(3, Math.round(h / 2.2));
  let q = y - 1;
  for (let b = 0; b < n; b++) {
    const hh = (h + 1) / n;
    const rr = r * (1 - 0.5 * (b / n)) * (b % 2 ? 0.78 : 1.06);
    k.add(hexAt(b * 3.1 + x), new THREE.CylinderGeometry(rr * 0.9, rr, hh, 7).rotateY(b).translate(x + k.rng.signed() * 0.12, q + hh / 2, z));
    q += hh;
  }
  k.add(0x9c4232, stone(k.rng, 0, r * 0.95, r * 0.42, r * 0.95, 0.16).translate(x, q + r * 0.2, z));
}

const VILLAGE: Readonly<Record<Biome, ReadonlyArray<Omit<HouseLook, 'w' | 'd' | 'floors'>>>> = {
  forest: [
    { wall: 0xe0c4a0, trim: 0x6a4030, roof: 0x9a4436, shape: 'gable', timber: 0x6a4030, chimney: true, shutters: 0x4a7a5a },
    { wall: 0xb87a5a, trim: 0xf0e4d4, roof: 0x5a4a6a, shape: 'cross', chimney: true, balcony: true },
    { wall: 0x8aa0a8, trim: 0xf0e8e0, roof: 0x4a4460, shape: 'mansard', shutters: 0x2f5a78 },
    { wall: 0xd8a06a, trim: 0x5a3a34, roof: 0x7a3a34, shape: 'hip', shutters: 0x7a3a34, chimney: true },
    { wall: 0xc8b8c8, trim: 0x5a4a6a, roof: 0x3f4a6a, shape: 'gable', chimney: true, porch: true },
    { wall: 0xa85a4c, trim: 0xf0e4d4, roof: 0x4a3a50, shape: 'flat', balcony: true },
  ],
  desert: [
    { wall: 0xe0a878, trim: 0xf4e0c8, roof: 0xb85a40, shape: 'flat', shutters: 0x2f7a7a, balcony: true },
    { wall: 0xd88a5c, trim: 0x7a4434, roof: 0xa84a3a, shape: 'hip', porch: true },
    { wall: 0xf0d0a8, trim: 0x8a5a44, roof: 0xb8563c, shape: 'gable', shutters: 0x3a7a8a },
    { wall: 0xc87858, trim: 0xf4e0c8, roof: 0x8a4438, shape: 'flat' },
  ],
  snow: [
    { wall: 0x8a5a44, trim: 0xf0e0cc, roof: 0x7a3a40, shape: 'cross', chimney: true, balcony: true, shutters: 0xa8443a },
    { wall: 0xd8c8c0, trim: 0x6a4434, roof: 0x5a4a6a, shape: 'gable', chimney: true, timber: 0x6a4434, shutters: 0x3a6a8a },
    { wall: 0xa8483e, trim: 0xf4ecec, roof: 0x4a4a6a, shape: 'cross', chimney: true, porch: true },
    { wall: 0x4a7a98, trim: 0xf4ecec, roof: 0x4a4460, shape: 'gable', chimney: true, shutters: 0xf4ecec },
    { wall: 0xc89a5a, trim: 0x5a3a34, roof: 0x6a3a40, shape: 'hip', chimney: true, balcony: true },
  ],
  city: [
    { wall: 0x9a5a50, trim: 0xf0e4dc, roof: 0x4a4458, shape: 'flat', shutters: 0x3a5a6a },
    { wall: 0x7a8498, trim: 0xf0eef4, roof: 0x3f4458, shape: 'flat', balcony: true },
    { wall: 0xc8a888, trim: 0x5a4a4a, roof: 0x4a4458, shape: 'mansard' },
    { wall: 0x5a6a7a, trim: 0xe0d8e4, roof: 0x3a3a50, shape: 'flat', balcony: true },
  ],
  tunnel: [
    { wall: 0x7a6a78, trim: 0xa89aa8, roof: 0x5a4a58, shape: 'flat' },
    { wall: 0x6a5a50, trim: 0x9a8a78, roof: 0x4a3a34, shape: 'gable' },
  ],
  coast: [
    { wall: 0xf4ecdc, trim: 0x3a8ab0, roof: 0xd8704a, shape: 'hip', shutters: 0x3a8ab0, balcony: true },
    { wall: 0xf8d8b0, trim: 0xffffff, roof: 0xc85a40, shape: 'gable', shutters: 0x3a9a8a, porch: true },
    { wall: 0xf0b0a0, trim: 0xffffff, roof: 0xc86848, shape: 'hip', shutters: 0xffffff, balcony: true },
    { wall: 0xa8d8e0, trim: 0xffffff, roof: 0x5a7a9a, shape: 'gable', shutters: 0xffffff, porch: true },
    { wall: 0xf8f4ec, trim: 0xd86a4a, roof: 0xe08a5a, shape: 'flat', shutters: 0xd86a4a, balcony: true },
  ],
  volcano: [
    { wall: 0x5a525c, trim: 0x9a8a88, roof: 0x3a3238, shape: 'flat' },
    { wall: 0x6a5a58, trim: 0xa89a90, roof: 0x4a3a3c, shape: 'hip', chimney: true },
  ],
  savanna: [
    { wall: 0xd89a64, trim: 0xf0d8b0, roof: 0xb87a40, shape: 'flat' },
    { wall: 0xc87a50, trim: 0xf0d8b0, roof: 0x9a5a38, shape: 'hip', porch: true },
    { wall: 0xe8c088, trim: 0x7a4a30, roof: 0xb06a40, shape: 'gable', shutters: 0x3a7a7a },
  ],
};

const SHOPS: Readonly<Record<Biome, readonly Word[]>> = {
  forest: ['BAKERY', 'CAFE', 'BOOKS', 'FLOWERS', 'MARKET', 'PIZZA', 'MUSIC', 'NOODLES', 'BARBER', 'CINEMA', 'JAZZ'],
  desert: ['DINER', 'SALOON', 'STORE', 'MOTEL', 'TYRES', 'CAFE', 'RADIO'],
  snow: ['SKI RENT', 'CAFE', 'BAKERY', 'HOTEL', 'MARKET', 'FISH', 'BOOKS'],
  city: ['NOODLES', 'SUSHI', 'ARCADE', '24H', 'CINEMA', 'JAZZ', 'RAMEN', 'KARAOKE', 'CAFE', 'MUSIC', 'CLUB'],
  tunnel: ['METRO', 'EXIT', 'LAB'],
  coast: ['SEAFOOD', 'SURF', 'ICE CREAM', 'BOATS', 'CAFE', 'BAR', 'HOTEL', 'MARKET', 'FISH'],
  volcano: ['LAB', 'GARAGE', 'DANGER'],
  savanna: ['STORE', 'MARKET', 'RADIO', 'GARAGE', 'CAFE'],
};

/** A house of the place: never two of the same kind next to each other. */
export function villageHouse(k: Kit, biome: Biome, w: number, d: number, floors: number, n: number, shop: boolean, neon?: Word, sink = 0.8): void {
  const list = VILLAGE[biome];
  const L = list[n % list.length];
  if (!L) return;
  if (biome === 'savanna') return H.savannaHouse(k, w, d, n, shop, sink);
  const words = SHOPS[biome];
  house(k, { ...L, w, d, floors, sink, ...(shop ? { shop: words[(n * 5 + 1) % words.length] ?? 'CAFE', awning: [0xd8483a, 0x2f8a7a, 0xe0a030, 0x3a5aa8, 0x8a4a9a][n % 5] ?? 0xd8483a, porch: false } : {}), ...(floors < 2 ? { balcony: false } : {}), ...(neon ? { neon } : {}) });
}

/** Big leaves and palms that have grown over the edges of an old place. */
function jungle(k: Kit, r: number, gy: GroundAt, n: number): void {
  for (let q = 0; q < n; q++) {
    // Round the back and the sides, never in front
    const a = Math.PI * (1.08 + (0.84 * (q + 0.5)) / n) + k.rng.signed() * 0.1;
    const d = r * k.rng.range(0.88, 1.02);
    const [x, Z] = [Math.cos(a) * d, -Math.abs(Math.sin(a)) * d];
    plant(k, q % 3 === 0 ? 'junglePalm' : q % 3 === 1 ? 'bigLeaf' : 'fern', x, gy(x, Z), Z, k.rng.range(0.9, 1.5));
  }
}

export function buildMark(k: Kit, kind: MarkKind, biome: Biome, r: number, gy: GroundAt, up = 0): void {
  const rng = k.rng;
  const round = (n: number, from: number, to: number, f: (x: number, z: number, q: number) => void): void => {
    for (let q = 0; q < n; q++) {
      const a = ((q + rng.float() * 0.6) / n) * Math.PI * 2;
      const d = rng.range(from, to);
      f(Math.cos(a) * d, Math.sin(a) * d, q);
    }
  };
  switch (kind) {
    case 'temple': A.temple(k, r * 1.32, 6, { broken: 0.35 }); jungle(k, r, gy, 9); break;
    case 'templeSmall': A.temple(k, r * 1.2, 4, { broken: 0.6, paint: 0.45 }); jungle(k, r, gy, 6); break;
    case 'face': A.face(k, 10, rng.signed() * 0.12); jungle(k, r, gy, 4); break;
    case 'faces':
      A.face(k, 11, 0.06);
      k.at(-10, gy(-10, 3), 3, 0.35, () => A.face(k, 7.4, -0.2));
      k.at(10.5, gy(10, 2), 2, -0.4, () => A.face(k, 6.4, 0.26));
      jungle(k, r, gy, 7);
      break;
    case 'gate': A.gate(k, 9, 7.4); jungle(k, r, gy, 5); break;
    case 'plaza': A.plaza(k, r * 1.35, r * 1.05); jungle(k, r, gy, 6); break;
    case 'arches': A.arches(k, 5, r * 0.34, 10); jungle(k, r, gy, 6); break;
    case 'kapok': A.kapok(k, 36); jungle(k, r, gy, 5); break;
    case 'ruins':
      A.wallBit(k, 16, 5);
      k.at(-9, gy(-9, 5), 5, 1.1, () => A.wallBit(k, 10, 4));
      k.at(9, gy(9, 4), 4, -0.9, () => A.wallBit(k, 11, 4.4));
      for (const [x, z, h] of [[-4, 6, 5.4], [0, 7, 2], [4, 6, 5.4]] as const) A.column(k, x, gy(x, z), z, h, 0.8, h < 3);
      A.brazier(k, 0, 0, 3.4);
      jungle(k, r, gy, 7);
      break;
    case 'lostCity': A.lostCity(k, r, gy); jungle(k, r, gy, 12); break;
    case 'pyramid': A.pyramid(k, r * 1.62); round(5, r * 0.96, r, (x, z) => z > 0 && plant(k, 'palm', x, gy(x, z), z, rng.range(0.8, 1.2))); break;
    case 'pyramids':
      k.at(-r * 0.1, 0, -r * 0.2, 0, () => A.pyramid(k, r * 1.18));
      k.at(r * 0.72, gy(r * 0.72, r * 0.06), r * 0.06, 0.1, () => A.pyramid(k, r * 0.52, { door: false, cap: 0xd4a868 }));
      k.at(-r * 0.76, gy(-r * 0.76, r * 0.2), r * 0.2, -0.1, () => A.pyramid(k, r * 0.4, { door: false, cap: 0xd4a868 }));
      break;
    case 'sphinx': k.at(0, 0, -2, 0, () => A.sphinx(k, 1.6)); for (const s of [-1, 1]) A.brazier(k, s * 8, 0, 14, 1.1); break;
    case 'pylon':
      A.pylon(k, r * 1.5, 15);
      for (const s of [-1, 1]) for (let q = 0; q < 2; q++) A.column(k, s * (4 + q * 4), 0, -8, 9, 0.9, rng.chance(0.3), A.SANDSTONE);
      break;
    case 'hall': A.hall(k, 5, 3, r * 0.36, 8.6); break;
    case 'buried': A.buried(k, 1.2); break;
    case 'sunkHall':
      k.at(0, -1.6, -4, 0, () => A.pylon(k, 26, 12));
      for (const s of [-1, 1]) for (let q = 0; q < 4; q++) A.column(k, s * (4.6 + (q % 2)), -2.4, 3 + q * 4.4, rng.chance(0.35) ? 3.4 : 8, 0.95, rng.chance(0.35), A.SANDSTONE);
      k.at(-17, -1, 8, 0.6, () => A.buried(k, 0.8));
      for (let q = 0; q < 8; q++) {
        const a = Math.PI * (q / 7);
        plant(k, q % 3 === 1 ? 'agave' : 'palm', Math.cos(a) * r * 1.05, gy(Math.cos(a) * r * 1.05, -Math.sin(a) * r * 1.02), -Math.sin(a) * r * 1.02, rng.range(0.8, 1.3));
      }
      break;
    case 'westTown': k.at(0, 0, 16, 0, () => W.westTown(k, r, (x, z) => gy(x, z + 16))); break;
    case 'station': k.at(0, 0, 9, 0, () => W.station(k, r)); break;
    case 'mine': W.mine(k, r, hexAt); break;
    case 'bearUp': I.bearUp(k, 19); break;
    case 'bearWalk': I.bearWalk(k, 22); break;
    case 'iceArch': I.iceArch(k, 25, 19); break;
    case 'iceCastle': I.iceCastle(k, r); break;
    case 'cathedral': I.cathedral(k, r); break;
    case 'polarBase': I.polarBase(k, r); break;
    case 'rescue': I.rescue(k, r); break;
    case 'arcticVillage': k.at(0, 0, 13, 0, () => I.arcticVillage(k, r, (x, z) => gy(x, z + 13))); break;
    case 'shards': for (let q = 0; q < 14; q++) I.shard(k, rng.signed() * r * 0.7, -0.6, rng.signed() * r * 0.5, rng.range(3, q ? 11 : 17), rng.range(0.7, 1.9), rng.signed() * 0.3, rng.float() * 6); k.glow(0, 4, 3, 7, 0x6ad0ff, 0.5); break;
    case 'fireCone': H.fireCone(k, r * 0.86, 34); break;
    case 'lavaCliff': H.lavaCliff(k, r); break;
    case 'obsidianCrown': H.obsidianCrown(k, r); break;
    case 'outpost': H.outpost(k, r); break;
    case 'basaltSteps': H.basaltSteps(k, r); break;
    case 'ventField': H.ventField(k, r); break;
    case 'drillRig': H.drillRig(k); break;
    case 'baobabGiant': H.baobabGiant(k, rng.range(24, 28)); break;
    case 'hutVillage': H.hutVillage(k, r, gy); break;
    case 'elephantRock': H.elephantRock(k); break;
    case 'waterhole': H.waterhole(k, r); break;
    case 'elephants': case 'giraffes': H.herd(k, r, kind); break;
    case 'safariCamp': H.safariCamp(k, r); break;
    case 'greatArch': H.greatArch(k, 28, 21); break;
    case 'kopjeCrown': H.kopjeCrown(k, r); break;
    case 'balloons': H.balloons(k); break;
    case 'marketPlace': H.marketPlace(k, r); break;
    case 'lighthouse': Q.lighthouse(k, rng.range(22, 27)); break;
    case 'fishTown': Q.fishTown(k, r, gy); break;
    case 'stiltHuts': Q.stiltHuts(k, r); break;
    case 'resort': Q.resort(k, r); break;
    case 'seaArch': Q.seaArch(k, 22 + up * 0.35, 17 + up); break;
    case 'wreck': Q.wreck(k, 30); break;
    case 'beachClub': Q.beachClub(k, r); break;
    case 'seaFort': Q.seaFort(k, r, up); break;
    case 'sailBoats': for (let q = 0; q < 6; q++) Q.moored(k, Math.cos(q * 2.4) * r * 0.36 * Math.sqrt(q + 0.4), Math.sin(q * 2.4) * r * 0.34 * Math.sqrt(q + 0.4), rng.float() * 6.3, rng.range(6, 11), Q.of(Q.HULL, q), q % 3 === 2 ? { cabin: true } : { sail: Q.of([0xfcf8f0, 0xff8a5a, 0xffc04a, 0x4ab0c0], q) }); break;
    case 'crystalGiant': U.crystalGiant(k, r, true); break;
    case 'crystalPinkGiant': U.crystalGiant(k, r, false); break;
    case 'shroomGrove': for (let q = 0; q < 9; q++) U.mushroomTall(k, Math.cos(q * 2.4) * r * 0.27 * Math.sqrt(q), Math.sin(q * 2.4) * r * 0.24 * Math.sqrt(q), q ? rng.range(6, 14) : 19, [0x5a3a9a, 0x3a5aa8, 0x8a3a8a][q % 3] ?? 0, [0xff5ae0, 0x4ae8e0, 0xffa04a][q % 3] ?? 0); break;
    case 'hoist': U.hoist(k, r); break;
    case 'platform': U.platform(k, r, rng.pick([0x3a8ab0, 0xd8563a, 0x4aa07a])); break;
    case 'deadStation': U.deadStation(k, r); break;
    case 'blastDoor': U.blastDoor(k, r); break;
    case 'dripstone': U.dripstone(k, r); break;
    case 'outfall': U.outfall(k, r); break;
    case 'abyssPillar': U.abyssPillar(k, r); break;
    case 'labDome': U.labDome(k, r); break;
    case 'reactor': U.reactor(k, r); break;
    case 'skyTower': Y.skyTower(k, rng.range(88, 104)); break;
    case 'plazaCity': Y.plazaCity(k, r); break;
    case 'wheelBig': Y.wheelBig(k, r, rng.pick([0xff5ac0, 0x5ae0ff])); break;
    case 'factory': Y.factory(k, r); break;
    case 'gasWorks': Y.gasWorks(k, r); break;
    case 'site': Y.site(k, r, rng.int(7, 10)); break;
    case 'docks': Y.docks(k, r); break;
    case 'theatre': Y.theatre(k, rng.pick(['CINEMA', 'JAZZ'] as const), rng.pick([0xff5a8a, 0x5ae0ff])); break;
    case 'parkingDeck': Y.parkingDeck(k, 25, 16, 5); break;
    case 'oldSquare': Y.oldSquare(k, r, gy); break;
    case 'carLot': Y.carLot(k); break;
    case 'falls':
    case 'icefall': {
      const ice = kind === 'icefall';
      const h = ice ? 24 : 22;
      k.at(0, 0, -5, 0, () => {
        cliff(k, r * 2.1, h, 13, pick(ice ? ICE : FOREST_ROCK), ice ? 0xf2f5ff : 0x6f8a48, 3.4);
        // Two steps, then the pool
        k.fall(0, h * 0.56, 0.6, 5.4, h * 0.6, 1.6, ice).fall(0.4, h * 0.94, -4.4, 4.2, h * 0.4, 1.1, ice);
      });
      if (ice) for (let q = 0; q < 26; q++) {
        const x = rng.signed() * 5.2;
        const l = rng.range(2.5, 8);
        k.add(rng.chance(0.5) ? 0xa8d8f8 : 0xd8f0ff, cone(rng.range(0.25, 0.6), l, 0, 0, 0, 5).rotateX(Math.PI).translate(x, h * 0.58 - l / 2 + rng.float() * 2, -3 + rng.float()));
      }
      k.add(ice ? 0xb8d8f4 : 0x9fd4e4, new THREE.CircleGeometry(8.4, 14).rotateX(-Math.PI / 2).scale(1, 1, 0.66).translate(0, 0.16, 2));
      if (!ice) k.add(0xf0faff, new THREE.CircleGeometry(4.2, 11).rotateX(-Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.22, -2.2));
      round(17, 8, 10.5, (x, z) => k.add(pick(ice ? ICE : FOREST_ROCK)(x + z), stone(rng, 0, rng.range(0.7, 1.7), rng.range(0.6, 1.2), rng.range(0.7, 1.7)).translate(x, 0.1, z * 0.72 + 2)));
      for (let q = 0; q < 7; q++) plant(k, ice ? 'snowPine' : q % 2 ? 'pine' : 'pineYoung', (q - 3) * 6.4 + rng.signed() * 2, Math.abs(q - 3) < 1 ? h * 0.9 : h * (0.62 - Math.abs(q - 3) * 0.12), -14 - rng.float() * 3, rng.range(0.8, 1.2));
      break;
    }
    case 'cabins': {
      const roof = k.snow ? 0x6a3a40 : 0x6a4636;
      k.at(-2, 0, -4, 0.05, () => cabin(k, 9, 7, 0xa06a42, roof, 2));
      k.at(-13, gy(-13, 2), 2, 0.5, () => cabin(k, 6, 5.4, 0x8a5a3a, 0x7a3a34));
      k.at(11, gy(11, 1), 1, -0.45, () => cabin(k, 6.4, 5.6, 0xb07a4c, 0x4a5a6a));
      k.at(3, 0, 8, 0, () => campfire(k));
      k.at(-6.4, 0, 4.4, 0.3, () => logPile(k, 4, 2));
      for (const [x, z, a] of [[1, 7, 0.7], [5, 7.4, -0.6]] as const) k.at(x, 0, z, a, () => k.add(0x7a5038, cyl(0.28, 0.28, 2, 0, 0.3, 0, 6).rotateZ(Math.PI / 2).translate(0, 0.3, 0)));
      fence(k, [[-16, 9], [-9, 12], [0, 13], [9, 12], [15, 8]], 0x9a6a44, gy);
      for (let q = 0; q < 5; q++) k.glow((q - 2) * 5, 2.4, 9 - Math.abs(q - 2), 1.6, 0xffc060, 0.5);
      break;
    }
    case 'sawmill': {
      k.at(-3, 0, -7, 0, () => {
        // Open shed: posts and a long roof, saw inside
        for (let q = 0; q <= 4; q++) for (const z of [-4, 4]) k.box(0x7a5038, 0.4, 5, 0.4, (q - 2) * 5, 2.5, z);
        k.add(0x8a4a3c, box(22, 0.25, 6).rotateX(0.38).translate(0, 6, 2.5), box(22, 0.25, 6).rotateX(-0.38).translate(0, 6, -2.5));
        k.box(0x9a6a44, 16, 1, 1.6, 0, 0.7, 0).add(0xd8d8e8, cyl(1.5, 1.5, 0.1, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(2, 1.6, 0));
        k.add(0x7a5038, cyl(0.45, 0.45, 7, 0, 0, 0, 7).rotateZ(Math.PI / 2).translate(-3, 1.6, 0));
        k.sign('SAWMILL', 7, 1.75, 0, 5.6, 5.4);
        k.glow(0, 3.6, 2, 5, 0xffc070, 0.6).glow(-7, 3.6, 2, 3, 0xffc070, 0.5);
      });
      k.at(12, 0, -9, 0, () => {
        house(k, { w: 7, d: 7, floors: 2, wall: 0xa8583e, trim: 0xf0e0cc, roof: 0x4a4460, shape: 'gable' });
        k.add(0x6a4a50, cyl(0.6, 0.9, 13, 5.2, 6.5, -1, 8)).puff(5.2, 13.4, -1);
      });
      k.at(-15, 0, 3, 0.2, () => logPile(k, 5, 6));
      k.at(-6, 0, 5, -0.1, () => logPile(k, 4, 5));
      k.at(7, 0, 4, 1.5, () => logPile(k, 3, 5));
      for (let q = 0; q < 4; q++) k.box(0xe0b880, 3.4, 0.22, 1.6, 13, 0.3 + q * 0.34, 5).box(0x9a6a44, 0.2, 0.12, 1.6, 12 + (q % 2) * 2, 0.14 + q * 0.34, 5);
      break;
    }
    case 'lookout': {
      const h = 15;
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.add(0x7a5038, beam(x * 3.2, -1, z * 3.2, x * 1.9, h, z * 1.9, 0.36));
      for (const [y0, y1, s0, s1] of [[1, 5.5, 3.05, 2.7], [5.5, 10, 2.7, 2.3], [10, 14.4, 2.3, 1.95]] as const) for (const e of [-1, 1]) {
        k.add(0x8a5e42, beam(-s0, y0, e * s0, s1, y1, e * s1, 0.18), beam(s0, y0, e * s0, -s1, y1, e * s1, 0.18), beam(e * s0, y0, -s0, e * s1, y1, s1, 0.18), beam(e * s0, y0, s0, e * s1, y1, -s1, 0.18));
        k.box(0x8a5e42, s1 * 2, 0.18, 0.18, 0, y1, e * s1).box(0x8a5e42, 0.18, 0.18, s1 * 2, e * s1, y1, 0);
      }
      k.box(0x9a6a44, 6.6, 0.3, 6.6, 0, h, 0);
      for (const s of [-1, 1]) k.box(0xe0b478, 6.6, 0.1, 0.1, 0, h + 1.1, s * 3.2).box(0xe0b478, 0.1, 0.1, 6.6, s * 3.2, h + 1.1, 0);
      k.box(0xa8483a, 4.4, 1.1, 4.4, 0, h + 0.7, 0).shine(0xffd890, box(4.2, 1.4, 4.2, 0, h + 1.95, 0)).box(0xa8483a, 4.4, 0.3, 4.4, 0, h + 2.8, 0);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]] as const) k.box(0xf0e0cc, 0.2, 1.5, 0.2, x * 2.15, h + 1.95, z * 2.15);
      k.add(0x4a5a4a, cone(4.4, 1.9, 0, h + 3.8, 0, 4).rotateY(Math.PI / 4)).glow(0, h + 2, 0, 9, 0xffc870, 0.7).flag(0, h + 7, 0, 1.6, 0xff8a3d, 2.6);
      for (let q = 0; q < 10; q++) k.box(0x8a5e42, 1.1, 0.12, 0.4, 3.9, 0.5 + q * 0.55, 3 - q * 0.62);
      k.add(0x7a5038, beam(3.4, 0, 3.4, 3.4, 5.6, -3, 0.16), beam(4.4, 0, 3.4, 4.4, 5.6, -3, 0.16));
      break;
    }
    case 'castle': {
      const S = 0x9a90a0;
      const tower = (x: number, z: number, rr: number, h: number, broken: boolean): void => {
        const y = Math.min(0, gy(x, z));
        k.add(S, cyl(rr, rr * 1.12, h - y, x, (h + y) / 2, z, 10));
        const n = 10;
        for (let q = 0; q < n; q++) {
          if (broken && q > 4) continue;
          k.add(0x8a7f92, box(rr * 0.42, 1.1, 0.6, 0, 0, rr).rotateY((q / n) * Math.PI * 2).translate(x, h + 0.5, z));
        }
        if (broken) for (let q = 0; q < 5; q++) k.add(S, stone(rng, 0, 1.1, 0.8, 1).translate(x + rng.signed() * rr * 1.7, y + 0.4, z + rr * 1.3 + rng.float()));
        else k.add(0x7a3f4a, cone(rr * 1.34, rr * 1.9, x, h + 1.6 + rr * 0.95, z, 10));
        for (let q = 0; q < 3; q++) k.pane(q === 1 ? 0xffc870 : 0x2a2744, 0.5, 1.5, x + (q - 1) * rr * 0.62, h * 0.55 + q, z + rr * 0.86, (q - 1) * 0.6, q === 1);
      };
      const wall = (x0: number, z0: number, x1: number, z1: number, h: number): void => {
        const l = Math.hypot(x1 - x0, z1 - z0);
        const yaw = Math.atan2(-(z1 - z0), x1 - x0);
        k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, yaw, () => {
          k.box(S, l, h + 5, 1.6, 0, h / 2 - 2.5, 0);
          for (let q = 0; q < Math.floor(l / 1.7); q++) if (rng.chance(0.86)) k.box(0x8a7f92, 0.95, 1, 0.5, (q + 0.5) * 1.7 - l / 2, h + 0.5, 0.55);
        });
      };
      tower(-14, 5, 3.4, 13, false);
      tower(14, 5, 3.2, 9, true);
      tower(-10, -13, 3, 11, false);
      tower(11, -13, 3.6, 17, false);
      wall(-11, 6, -3, 7, 7);
      wall(3, 7, 11, 6, 6.2);
      wall(-13, 2, -11, -10, 7);
      wall(14, 2, 12, -10, 6);
      wall(-8, -14, 8, -14, 7);
      // Gate house
      for (const s of [-1, 1]) k.box(S, 2.4, 13, 3, s * 3, 3.5, 7);
      k.box(S, 8.4, 2.6, 3, 0, 8.6, 7).pane(0x2a2036, 3.7, 7, 0, 3.6, 7.6).pane(0xff9a4a, 2.2, 4, 0, 2, 7.62, 0, true);
      for (let q = 0; q < 5; q++) k.box(0x8a7f92, 1, 1, 0.6, (q - 2) * 1.8, 10.4, 8.2);
      k.at(1, 0, -5, 0, () => {
        k.box(0xa89ca8, 11, 10, 8, 0, 4, 0).add(0x7a3f4a, cone(8, 5.5, 0, 11.7, 0, 4).rotateY(Math.PI / 4));
        for (let q = 0; q < 6; q++) k.pane(0xffc870, 0.8, 1.8, ((q % 3) - 1) * 3.2, 3.6 + Math.floor(q / 3) * 3.3, 4.03, 0, true);
      });
      k.flag(-14, 24.4, 5, 2.6, 0xd8483a, 4).flag(11, 29.4, -13, 2.6, 0xffd166, 4);
      for (const s of [-1, 1]) k.glow(s * 2.4, 4, 9.2, 4.5, 0xff9a4a, 0.8).shine(0xff9a4a, cone(0.22, 0.7, s * 2.4, 4, 8.8, 5));
      break;
    }
    case 'observatory': {
      k.add(0xe4dce4, cyl(6, 6.4, 6, 0, 2.6, 0, 16)).add(0xb8b0c0, cyl(6.7, 6.7, 0.5, 0, 5.8, 0, 16));
      k.add(0xf4f0f8, new THREE.SphereGeometry(6.2, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 6, 0));
      // Open slit with the telescope looking out
      k.at(0, 6, 0, 0.5, () => {
        for (let q = 0; q < 6; q++) k.add(0x2a2744, box(1.9, 1.35, 0.2).rotateX(-0.28 - q * 0.22).translate(0, 6.22 * Math.sin(0.28 + q * 0.22), 6.22 * Math.cos(0.28 + q * 0.22)));
        k.add(0x5a5a8a, cyl(0.7, 0.9, 5, 0, 0, 0, 8).rotateX(0.75).translate(0, 3.9, 4.2)).shine(0x9ad8ff, cyl(0.6, 0.6, 0.1, 0, 0, 0, 8).rotateX(0.75).translate(0, 5.76, 5.95));
      });
      k.at(11, 0, -1, 0, () => house(k, { w: 9, d: 7, floors: 1, wall: 0xd0c4d0, trim: 0x5a5a7a, roof: 0x5a5a7a, shape: 'flat', lit: 1 }));
      k.at(-10, 0, 3, 0, () => k.add(0xe4dce4, cyl(2.3, 2.4, 2.6, 0, 1.2, 0, 10), new THREE.SphereGeometry(2.35, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 2.5, 0)));
      for (let q = 0; q < 7; q++) k.pane(0xffd890, 0.9, 1.4, Math.sin((q - 3) * 0.42) * 6.3, 2.8, Math.cos((q - 3) * 0.42) * 6.3, (q - 3) * 0.42, true);
      k.glow(0, 3, 7.4, 6, 0xffc870, 0.5).glow(0, 12.8, 0, 2.4, 0xff3a3a, 0.9).shine(0xff5a4a, box(0.3, 0.4, 0.3, 0, 12.4, 0));
      break;
    }
    case 'watermill': {
      k.at(-1, 0, -3, 0, () => house(k, { w: 9, d: 8, floors: 2, wall: 0xb09890, trim: 0x6a4434, roof: 0x7a3f38, shape: 'gable', timber: 0x6a4434, chimney: true }));
      const wheel: Array<[THREE.BufferGeometry, number]> = [];
      for (let q = 0; q < 12; q++) {
        const a = (q / 12) * Math.PI * 2;
        wheel.push([box(0.28, 0.9, 1.7, 0, 3.1, 0).rotateZ(a), 0x7a5038], [box(1.75, 0.2, 0.2, 0, 3.45, 0.75).rotateZ(a), 0x9a6a44], [box(1.75, 0.2, 0.2, 0, 3.45, -0.75).rotateZ(a), 0x9a6a44]);
        if (q % 2) wheel.push([box(0.18, 3.2, 0.18, 0, 1.6, 0.6).rotateZ(a), 0x6a4434]);
      }
      k.move('spinZ', 5.2, 2.6, 1.4, 0.7, 0, wheel, { yaw: Math.PI / 2 });
      k.add(0x8a5e42, box(1.6, 0.25, 9, 5.2, 6.3, -3.4)).add(0x8ad0e4, box(1.2, 0.2, 9, 5.2, 6.45, -3.4));
      for (const z of [-7, -4]) k.box(0x7a5038, 0.3, 6.4, 0.3, 5.2, 3.1, z);
      k.fall(5.2, 6.3, 1.3, 1.3, 5.6, 0.4, false).add(0x9fd4e4, new THREE.CircleGeometry(3.4, 10).rotateX(-Math.PI / 2).translate(5.4, 0.14, 2.4));
      round(9, 3.6, 4.2, (x, z) => k.add(0x7a6e7e, stone(rng, 0, 0.7, 0.5, 0.7).translate(5.4 + x, 0.1, 2.4 + z)));
      fence(k, [[-11, 5], [-3, 8], [1, 8]], 0x9a6a44, gy);
      break;
    }
    case 'camp': {
      const c = biome === 'desert' ? [0xf0e0c0, 0xd86a4a, 0x3a8a8a] : [0xe8783a, 0x3a8a8a, 0xe0b83a];
      k.at(-5, 0, -3, 0.35, () => tent(k, 4, 5, 2.4, c[0] ?? 0xe8783a));
      k.at(4.5, 0, -4, -0.3, () => tent(k, 3.4, 4.4, 2.1, c[1] ?? 0x3a8a8a));
      k.at(-9, 0, 4, 0.9, () => tent(k, 3, 4, 1.9, c[2] ?? 0xe0b83a));
      k.at(0, 0, 3, 0, () => campfire(k));
      k.at(9, 0, 3, -1.2, () => parked(k, 0x3a7a98, true));
      k.at(6.6, 0, 7, 0.4, () => k.box(0x9a6a44, 2.2, 0.1, 0.9, 0, 0.8, 0).box(0x7a5038, 0.1, 0.8, 0.8, -0.8, 0.4, 0).box(0x7a5038, 0.1, 0.8, 0.8, 0.8, 0.4, 0).shine(0xffd890, box(0.2, 0.3, 0.2, 0.4, 1, 0)).glow(0.4, 1, 0, 2, 0xffc060, 0.7));
      // A string of lamps between two poles
      for (const s of [-1, 1]) k.box(0x6a4430, 0.14, 3.6, 0.14, s * 7, 1.8, 5);
      for (let q = 1; q < 12; q++) {
        const f = q / 12;
        const y = 3.5 - Math.sin(f * Math.PI) * 0.9;
        k.shine([0xffd84a, 0xff7a5a, 0x7affc0][q % 3] ?? 0xffd84a, box(0.17, 0.22, 0.17, -7 + 14 * f, y, 5));
        if (q % 3 === 0) k.glow(-7 + 14 * f, y, 5, 1.5, 0xffc060, 0.5);
      }
      break;
    }
    case 'farm': {
      k.at(-8, 0, -7, 0.18, () => barn(k));
      k.at(-15.4, 0, -9, 0, () => silo(k, 2.1, 9));
      k.at(8, 0, -6, -0.12, () => villageHouse(k, biome, 9, 7.4, 2, 4, false));
      k.at(18, gy(18, 3), 3, 0, () => windpump(k, 9.5));
      for (let r0 = 0; r0 < 5; r0++) for (let q = 0; q < 13; q++) k.add(r0 % 2 ? 0xc8b050 : 0x7a9a44, box(1.1, 0.5 + 0.2 * rng.float(), 0.7, -12 + q * 1.3, 0.25, 4 + r0 * 1.9));
      for (let q = 0; q < 5; q++) k.add(0xe0b858, cyl(0.85, 0.85, 1.3, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(9 + (q % 3) * 2.2, 0.85 + (q > 2 ? 1.6 : 0), 6 + (q % 2)));
      fence(k, [[-15, 2.6], [-15, 14], [6, 14], [6, 2.6]], 0xe8dcd0, gy);
      k.at(3, 0, 1, 0.6, () => {
        // Tractor
        k.box(0xd8483a, 2.4, 0.9, 1.1, 0.5, 1.2, 0).box(0xd8483a, 1.2, 0.5, 1.3, -0.9, 1.2, 0).box(0x2a2744, 1.1, 1.2, 1.2, -0.7, 2.1, 0).box(0xd8483a, 1.4, 0.15, 1.5, -0.7, 2.8, 0);
        for (const s of [-1, 1]) k.add(0x1c1a26, cyl(0.85, 0.85, 0.4, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(-0.9, 0.85, s * 0.95), cyl(0.48, 0.48, 0.3, 0, 0, 0, 9).rotateX(Math.PI / 2).translate(1.2, 0.48, s * 0.75));
      });
      break;
    }
    case 'quarry': {
      k.at(0, 0, -15, 0, () => cliff(k, r * 1.9, 17, 12, pick([0xb0a49c, 0x9a8e8c, 0xc4b8ac, 0x8a7e80]), 0x7a9048));
      // Gravel cones, conveyor and digger
      for (const [x, z, h, c] of [[-14, 4, 6, 0xb0a498], [-6, 9, 4, 0x9a8e88], [13, -2, 7, 0xc0b4a4]] as const) k.add(c, cone(h * 1.5, h, x, h / 2 - 0.3, z, 9));
      k.add(0xe0a030, beam(4, 1, 3, 13, 8.6, -2, 0.9)).add(0x3a3450, beam(4, 1.5, 3, 13, 9.1, -2, 0.6));
      for (const f of [0.35, 0.75]) k.box(0x6a6480, 0.3, 1 + 7.4 * f, 0.3, 4 + 9 * f, (1 + 7.4 * f) / 2, 3 - 5 * f);
      k.at(-1, 0, 6, 0.5, () => digger(k));
      k.at(6, 0, 13, 0, () => garage(k, 9, 6, 0xc8a878, 'GARAGE'));
      k.at(-18, 0, 13, 0.3, () => {
        k.box(0xe0a030, 5.5, 1.7, 2.6, -0.6, 2.2, 0).box(0xe0a030, 1.8, 2, 2.4, 3.2, 1.9, 0).box(0x2a2744, 0.1, 0.9, 2, 4.12, 2.4, 0);
        for (const x of [-2.2, -0.6, 3]) for (const s of [-1, 1]) k.add(0x1c1a26, cyl(0.75, 0.75, 0.6, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, 0.75, s * 1.25));
      });
      for (const s of [-1, 1]) k.box(0x8a8498, 0.25, 9, 0.25, s * 16, 4.5, 16).shine(0xfff4d8, box(1.6, 0.8, 0.3, s * 16, 9, 16)).glow(s * 16, 9, 16.5, 8, 0xffe8c0, 0.8);
      break;
    }
    case 'church':
    case 'chapel':
      k.at(0, 0, -3, 0, () => church(k, kind === 'chapel' ? 0xa8a0b4 : 0xf0e6dc, kind === 'chapel' ? 0x4a5078 : 0x6a4a5a));
      fence(k, [[-9, 7], [-3, 9], [3, 9], [9, 7]], k.snow ? 0x7a6a78 : 0xe8dcd0, gy);
      for (const [x, z] of [[-7, 3], [7, 2], [-6, -5]] as const) plant(k, k.snow ? 'snowPineYoung' : 'pineYoung', x, gy(x, z), z, 1.1);
      break;
    case 'town':
    case 'alpine': {
      const alpine = kind === 'alpine';
      k.at(0, 0, -14, 0, () => (alpine ? church(k, 0xe8e0ec, 0x4a5078) : townHall(k)));
      const spots: ReadonlyArray<readonly [number, number, number, number]> = [[-15, -12, 0.25, 3], [15, -12, -0.25, 3], [-25, -2, 0.6, 2], [25, -2, -0.6, 2], [-16, 5, 0.4, 2], [16.5, 5, -0.4, 2], [-5, -26, 0, 4], [9, -26, 0, 3], [-20, -23, 0.2, 4], [22, -22, -0.2, 4], [-27, 9, 0.7, 1], [28, 9, -0.7, 1]];
      spots.forEach(([x, z, a, f], q) => {
        const y = gy(x, z);
        k.at(x, y, z, a, () => {
          if (!alpine && f === 4) block(k, 10, 9, 4 + (q % 3), [0x8a7a98, 0xa86a5a, 0x7a8aa0][q % 3] ?? 0x8a7a98, 0xe8dcd8, q % 2 ? 'HOTEL' : undefined);
          else villageHouse(k, biome, rng.range(7.5, 9.5), rng.range(6.5, 8), Math.min(3, f), q, q < 6, q === 1 ? 'HOTEL' : undefined, 2);
        });
      });
      // The square
      k.add(alpine ? 0xc8cce8 : 0xb8a8b0, new THREE.CircleGeometry(11, 20).rotateX(-Math.PI / 2).translate(0, 0.09, 2)).add(alpine ? 0xb0b8dc : 0xa090a0, new THREE.RingGeometry(6.4, 7.4, 20).rotateX(-Math.PI / 2).translate(0, 0.13, 2));
      if (alpine) plant(k, 'snowPineTall', 0, 0, 2, 1.1);
      else {
        k.add(0xb0a4b4, cyl(2.6, 2.8, 0.7, 0, 0.4, 2, 12), cyl(0.4, 0.6, 2.2, 0, 1.4, 2, 8), cyl(1.2, 0.5, 0.4, 0, 2.5, 2, 10)).add(0x8ad0e4, cyl(2.3, 2.3, 0.1, 0, 0.76, 2, 12));
        k.fall(0, 2.6, 2.4, 0.9, 1.9, 0.9, false);
      }
      for (let q = 0; q < 8; q++) lampPost(k, Math.cos(q * 0.785) * 10, Math.sin(q * 0.785) * 9 + 2);
      for (const [x, a, c] of [[-9, 0.2, 0xd8483a], [-5, 0.1, 0x3a7a98], [9, -0.2, 0xe0b83a]] as const) k.at(x, 0, 13.5, a, () => parked(k, c, x > 0));
      break;
    }
    case 'arch': {
      // A span of rock: stones along a half circle, thicker at the feet
      const n = 15;
      for (let q = 0; q <= n; q++) {
        const a = (q / n) * Math.PI;
        const foot = 1 + 1.15 * Math.abs(Math.cos(a)) ** 3;
        const x = Math.cos(a) * 10.5;
        const y = Math.sin(a) * 13 - 1;
        for (let b = 0; b < 2; b++) k.add(hexAt(y + b * 2), stone(rng, 0, 2.5 * foot, 2.3, 2.9 * foot, 0.16, 0.8).translate(x + rng.signed() * 0.4, y + b * 1.1, rng.signed() * 0.7));
      }
      for (const [x, h] of [[-15, 8], [15.5, 11], [19, 6]] as const) hoodoo(k, h, 2, x, -3, gy(x, -3));
      round(14, 12, 17, (x, z) => k.add(hexAt(x + z), stone(rng, 0, rng.range(0.6, 1.9), rng.range(0.5, 1.3), rng.range(0.6, 1.9), 0.24).translate(x, gy(x, z) + 0.1, z)));
      break;
    }
    case 'butte':
      butte(k, r * rng.range(0.52, 0.62), rng.range(34, 50), rng.float() * 20);
      k.at(-r * 1.02, 0, r * 0.2, 0.4, () => butte(k, 5.5, rng.range(16, 24), rng.float() * 20));
      if (rng.chance(0.6)) k.at(r * 1.05, 0, -r * 0.2, 0, () => butte(k, 4, rng.range(20, 30), rng.float() * 20));
      break;
    case 'hoodoos':
      for (let q = 0; q < 17; q++) {
        const a = q * 2.4;
        const d = 3 + 3.7 * Math.sqrt(q);
        const [x, z] = [Math.cos(a) * d * 1.2, Math.sin(a) * d];
        hoodoo(k, rng.range(5, 15) * (1.1 - d / 40), rng.range(1.1, 2.1), x, z, gy(x, z));
      }
      break;
    case 'gasStop':
      gasStation(k);
      k.at(-15, 0, -3, 0.3, () => waterTower(k, 8, 0xc8a878));
      k.at(12, 0, -6, -0.2, () => house(k, { w: 9, d: 6, floors: 1, wall: 0x3a8a8a, trim: 0xf4e8d8, roof: 0xd8483a, shape: 'flat', shop: 'DINER', awning: 0xd8483a, neon: 'OPEN' }));
      k.at(-5, 0, 10.5, 0, () => parked(k, 0xe0b83a));
      k.at(13, 0, 5, 1.3, () => parked(k, 0x3a7a98, true));
      break;
    case 'ghostTown':
      [['SALOON', 9, 0xb07a54], ['STORE', 7, 0xc09468], [undefined, 6, 0x9a6a4c], ['HOTEL', 8, 0xa8744e]].forEach(([w, ww, c], q) => k.at(-17 + q * 10.4, gy(-17 + q * 10.4, -6), -6 + (q % 2), 0, () => western(k, ww as number, 7, c as number, w as Word | undefined)));
      k.at(-22, gy(-22, 5), 5, 0.9, () => western(k, 6, 5, 0x9a7050));
      k.at(21, gy(21, 4), 4, 0, () => waterTower(k, 7, 0x9a6a4c));
      k.at(8, 0, 9, 0, () => windpump(k, 8));
      k.at(-6, 0, 6, 0.5, () => {
        // Wagon
        k.box(0x8a5a3a, 3.4, 0.8, 1.7, 0, 1.15, 0);
        k.add(0xf0e4d0, new THREE.CylinderGeometry(1.05, 1.05, 3.2, 9, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 1.6, 0));
        for (const x of [-1.2, 1.2]) for (const s of [-1, 1]) k.add(0x6a4230, new THREE.TorusGeometry(0.62, 0.09, 4, 12).translate(x, 0.65, s * 1));
      });
      for (let q = 0; q < 6; q++) k.add(0x8a5a3a, cyl(0.38, 0.34, 0.95, -11 + (q % 3) * 0.9, 0.48 + (q > 3 ? 0.95 : 0), 0.6 + (q % 2) * 0.7, 9));
      fence(k, [[12, 8], [18, 12], [23, 9]], 0x9a7050, gy);
      break;
    case 'oasis': {
      for (let q = 0; q < 17; q++) {
        const a = (q / 17) * Math.PI * 2 + rng.float() * 0.2;
        const d = 16.5 + rng.float() * 5;
        plant(k, 'palm', Math.cos(a) * d, gy(Math.cos(a) * d, Math.sin(a) * d) - 0.1, Math.sin(a) * d, rng.range(0.85, 1.35));
      }
      round(22, 15, 19, (x, z) => plant(k, rng.chance(0.5) ? 'reeds' : 'agave', x, gy(x, z), z, rng.range(1, 1.6)));
      for (const [x, z, c] of [[-20, 9, 0xf0e0c0], [21, 8, 0xd86a4a], [24, -1, 0xf0e0c0]] as const) k.at(x, gy(x, z), z, Math.atan2(-x, 14 - z), () => marquee(k, 4.5, 4.5, c, 0x3a8a8a));
      k.at(3, gy(3, 22), 22, 0, () => campfire(k));
      break;
    }
    case 'pumpjacks':
      for (const [x, z, a, s] of [[-10, -3, 0.4, 1.1], [2, -8, 0.1, 1.25], [12, -1, -0.5, 1]] as const) k.at(x, gy(x, z), z, a, () => pumpjack(k), s);
      k.at(-2, 0, 7, 0, () => {
        for (const x of [-3, 3]) k.add(0xc8a878, cyl(2.4, 2.4, 3.6, x, 1.8, 0, 12)).add(0x8a3f38, cyl(2.5, 2.5, 0.25, x, 3.7, 0, 12));
        k.add(0x6a5a60, beam(-9, 0.5, 1, 9, 0.5, 1, 0.3));
      });
      k.box(0x5a5468, 0.5, 13, 0.5, 15, 6.5, 8).shine(0xff9a3a, cone(0.7, 2.4, 15, 14.2, 8, 6)).glow(15, 14, 8, 9, 0xff8a3a, 0.8);
      break;
    case 'windpumps':
      windpump(k, 11);
      k.at(-6, gy(-6, -2), -2, 0, () => windpump(k, 8));
      k.at(6, gy(6, 1), 1, -0.3, () => western(k, 5, 4.5, 0xa8744e));
      k.add(0x8a8498, cyl(1.7, 1.7, 0.8, -1, 0.4, 5, 12)).add(0x5ab4b0, cyl(1.5, 1.5, 0.1, -1, 0.78, 5, 12));
      break;
    case 'dish':
      for (const [x, z, s, a] of [[-9, -5, 1.25, 0.6], [9, -7, 1, 0.2], [0, 7, 0.6, -0.4]] as const) k.at(x, gy(x, z), z, a, () => dish(k), s);
      k.at(12, 0, 5, -0.3, () => house(k, { w: 8, d: 6, floors: 1, wall: 0xe0d0c4, trim: 0x5a6a8a, roof: 0x5a6a8a, shape: 'flat', lit: 1 }));
      fence(k, [[-15, 11], [-5, 14], [5, 14], [16, 11]], 0x8a8498, gy);
      break;
    case 'pueblo':
      [[-12, -6, 9, 8, 3], [2, -9, 11, 9, 4], [14, -4, 8, 7, 2], [-4, 3, 7, 6, 2], [8, 6, 6, 5, 1], [-15, 6, 6, 6, 1]].forEach(([x = 0, z = 0, w = 8, d = 7, f = 2], q) => k.at(x, gy(x, z), z, 0, () => adobe(k, w, d, f, [0xd89868, 0xe0a878, 0xc88858][q % 3])));
      for (let q = 0; q < 6; q++) k.add(0xb8563c, cyl(0.4, 0.28, 0.9, -8 + q * 3.4, 0.45, 11 - (q % 2), 8));
      k.at(0, 0, 13, 0, () => campfire(k));
      break;
    case 'lodge':
      k.at(0, 0, -5, 0, () => lodge(k));
      k.at(-15, gy(-15, -2), -2, 0.4, () => cabin(k, 6.5, 5.5, 0x9a6a44, 0x7a3a40));
      k.at(15, gy(15, 0), 0, -0.4, () => garage(k, 8, 6, 0x9a7a6a, 'SKI RENT'));
      for (let q = 0; q < 9; q++) k.at(6 + q * 0.42, 0, 8, 0, () => k.add([0xd8483a, 0x3a9ad8, 0xffd84a, 0x5ad08a][q % 4] ?? 0xd8483a, box(0.13, 2, 0.06).rotateX(-0.18).translate(0, 1, 0)));
      k.box(0x7a5038, 4.4, 0.14, 0.14, 7.7, 1.2, 7.8);
      k.at(-7, 0, 9, 0, () => campfire(k));
      for (const [x, c] of [[-14, 0xd8483a], [14, 0xf4f0f8]] as const) k.flag(x, 8, 10, 2, c, 8);
      break;
    case 'igloos':
      for (const [x, z, s, a] of [[-6, -4, 1.25, 0.3], [5, -6, 1.5, -0.1], [11, 3, 1, -0.7], [-11, 4, 0.9, 0.9]] as const) k.at(x, gy(x, z), z, a, () => igloo(k), s);
      k.at(0, 0, 5, 0, () => campfire(k));
      k.at(5, 0, 7, 0.8, () => k.box(0x9a6a44, 2.6, 0.1, 0.8, 0, 0.4, 0).add(0x7a5038, beam(-1.5, 0.12, 0.4, 1.7, 0.12, 0.4, 0.1), beam(-1.5, 0.12, -0.4, 1.7, 0.12, -0.4, 0.1)).box(0xd8483a, 1.1, 0.6, 0.7, -0.4, 0.75, 0));
      for (let q = 0; q < 6; q++) k.flag(-12 + q * 4.8, 3.2, 10 - Math.abs(q - 2.5), 1, [0xd8483a, 0xffd166, 0x2de2e6][q % 3] ?? 0xd8483a, 3.2);
      break;
    case 'glacier': {
      const c = (y: number): number => [0x7ab8ee, 0x9ed2f8, 0xc8e8ff, 0x5a9ae0][Math.abs(Math.floor(y * 1.3)) % 4] ?? 0x9ed2f8;
      k.at(0, 0, 4, 0, () => cliff(k, r * 2.2, 27, 24, c, 0xf6f9ff));
      for (let q = 0; q < 16; q++) {
        const x = rng.signed() * r;
        const h = rng.range(2, 7);
        k.add(c(q), cone(rng.range(1, 2.4), h, 0, 0, 0, 5).rotateZ(rng.signed() * 0.3).translate(x, gy(x, 13) + h * 0.4, 9 + rng.float() * 8));
      }
      for (const x of [-9, 6, 15]) k.pane(0x2a5ab8, 4.5, 5.5, x, 2.2, 5.6);
      break;
    }
    case 'beacon': {
      k.add(0xf4eef4, cyl(2.3, 3.3, 17, 0, 8, 0, 12));
      for (const y of [4, 11]) k.add(0xd8483a, cyl(3.12 - y * 0.062, 3.34 - y * 0.062 + 0.02, 3.4, 0, y, 0, 12));
      k.add(0x3a3450, cyl(3.1, 3.1, 0.35, 0, 16.6, 0, 12)).shine(0xfff0b8, cyl(1.5, 1.5, 2.2, 0, 17.9, 0, 8)).add(0xd8483a, cone(2.2, 1.8, 0, 19.9, 0, 12));
      for (let q = 0; q < 8; q++) k.box(0x3a3450, 0.12, 2.2, 0.12, Math.cos(q * 0.785) * 1.62, 17.9, Math.sin(q * 0.785) * 1.62).box(0x3a3450, 0.08, 1, 0.08, Math.cos(q * 0.785) * 2.95, 17.2, Math.sin(q * 0.785) * 2.95);
      k.glow(0, 18, 0, 13, 0xffe8a8, 1);
      // Two beams of light that sweep round
      k.move('spinY', 0, 18, 0, 0.55, 0, [[new THREE.ConeGeometry(4.2, 46, 6, 1, true).rotateZ(Math.PI / 2).translate(23, 0, 0), 0xfff0c0], [new THREE.ConeGeometry(4.2, 46, 6, 1, true).rotateZ(-Math.PI / 2).translate(-23, 0, 0), 0xfff0c0]], { shine: true });
      k.at(6.4, 0, 1, -0.4, () => house(k, { w: 6, d: 5, floors: 1, wall: 0xf0e8f0, trim: 0xd8483a, roof: 0xb83a3a, shape: 'gable', chimney: true, lit: 1, sink: 2 }));
      break;
    }
    case 'ship':
      k.at(0, 0, 0, 0.35, () => ship(k));
      for (let q = 0; q < 14; q++) {
        const a = q * 0.45;
        k.add(q % 2 ? 0xc8e8ff : 0xeef6ff, box(rng.range(2, 4.5), 0.5, rng.range(1.5, 3.2)).rotateZ(rng.signed() * 0.35).rotateY(a).translate(Math.cos(a) * 15, 0.3, Math.sin(a) * 8));
      }
      break;
    case 'huts':
      [[-12, 5, 0xd8483a], [-4, 11, 0x3a9ad8], [5, 8, 0xe0b83a], [13, 3, 0x5aa87a], [2, -3, 0xb05aa0], [-9, -7, 0xe8783a]].forEach(([x = 0, z = 0, c = 0], q) => k.at(x, 0.1, z, q * 0.8 - 1.6, () => {
        k.box(c, 3, 2.3, 2.6, 0, 1.25, 0).add(0xf0f4ff, box(3.5, 0.25, 1.9).rotateX(0.5).translate(0, 2.75, 0.75), box(3.5, 0.25, 1.9).rotateX(-0.5).translate(0, 2.75, -0.75));
        k.pane(0xf4ecec, 0.9, 1.7, -0.6, 1, 1.32).pane(0xffd890, 0.7, 0.7, 0.7, 1.5, 1.33, 0, true).box(0x4a4460, 0.2, 1.4, 0.2, 0.9, 3.2, -0.4).puff(0.9, 4, -0.4).glow(0.7, 1.5, 1.8, 2, 0xffb860, 0.6);
        k.add(0x1a3a78, new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2).translate(2.6, 0.08, 1.2));
      }));
      for (let q = 0; q < 8; q++) k.flag(-14 + q * 4, 2.6, 16 - Math.abs(q - 3.5) * 1.1, 0.9, [0xd8483a, 0xffd166][q % 2] ?? 0xd8483a, 2.6);
      break;
    case 'skijump': {
      // In-run on a trestle, take-off, landing slope
      const pts = Array.from({ length: 13 }, (_, q) => {
        const f = q / 12;
        return [-22 + 36 * f, 3 + 27 * (1 - f) ** 1.7] as const;
      });
      for (let q = 0; q + 1 < pts.length; q++) {
        const [a, b] = [pts[q] ?? [0, 0], pts[q + 1] ?? [0, 0]];
        const [l, ang] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[1] - a[1], b[0] - a[0])];
        const g = (w: number, h: number, y: number, z = 0): THREE.BufferGeometry => box(l * 1.02, h, w).translate(0, y, z).rotateZ(ang).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
        k.add(0x6a7098, g(4.2, 0.5, -0.4)).add(0xf4f7ff, g(3.4, 0.25, 0)).add(0xd8483a, g(0.16, 0.9, 0.4, 2.1), g(0.16, 0.9, 0.4, -2.1));
        if (q % 2 === 0) for (const s of [-1, 1]) k.add(0x55597a, beam(a[0], a[1] - 0.5, s * 1.8, a[0], gy(a[0], s * 3) - 1, s * 3, 0.32));
      }
      k.at(-24, 30, 0, 0, () => k.box(0x4a5078, 5, 4, 5.4, 0, 1.2, 0).shine(0xffe0a0, box(5.1, 1.2, 4.6, 0, 1.8, 0)).box(0xf0f4ff, 5.6, 0.4, 6, 0, 3.4, 0).flag(0, 9, 0, 2.4, 0xd8483a, 5).glow(2.8, 2, 0, 6, 0xffd890, 0.7));
      k.box(0x55597a, 1.2, 34, 1.2, -25.4, 13, 0).box(0x55597a, 0.6, 34, 0.6, -22.6, 13, 2.2).box(0x55597a, 0.6, 34, 0.6, -22.6, 13, -2.2);
      for (let q = 0; q < 6; q++) k.flag(16 + (q % 2) * 0.1, 4, (q - 2.5) * 3.4, 1.4, [0xffd166, 0x2de2e6, 0xd8483a][q % 3] ?? 0xffd166, 4);
      for (const s of [-1, 1]) k.box(0x8a8498, 0.3, 12, 0.3, 4, 6, s * 8).shine(0xfff4d8, box(1.8, 0.9, 0.3, 4, 12, s * 8)).glow(4, 12, s * 8, 8, 0xf0ecff, 0.8);
      break;
    }
    case 'gondola': {
      // Valley station, pylons up the slope behind, cabins on the rope
      k.at(0, 0, 1, 0, () => {
        k.box(0x8a5a44, 9, 4, 7, 0, 1.6, 0).add(0xf0f4ff, box(10, 0.35, 5.4).rotateX(0.3).translate(0, 4.5, 2.3), box(10, 0.35, 5.4).rotateX(-0.3).translate(0, 4.5, -2.3)).shine(0xffd890, box(7.4, 1.6, 0.06, 0, 2.2, 3.54));
        k.sign('OPEN', 4, 1, 0, 3.7, 3.8).glow(0, 2.4, 4.4, 5, 0xffc070, 0.6);
      });
      const far = 104;
      const at = (d: number): number => Math.max(gy(0, -d) + 11, 9);
      const top = Math.max(at(far), at(far * 0.5) + 6, 30);
      const rope = (d: number): number => 7 + ((top - 7) * d) / far;
      for (const d of [22, 50, 78, far]) {
        const y = rope(d);
        const g = gy(0, -d);
        k.add(0x6a7098, beam(-1, g - 1, -d, -0.3, y, -d, 0.4), beam(1, g - 1, -d, 0.3, y, -d, 0.4)).box(0x55597a, 6.4, 0.4, 0.4, 0, y + 0.1, -d);
      }
      for (const s of [-1, 1]) k.add(0x2a2744, beam(s * 2.8, 6.9, -2, s * 2.8, top, -far, 0.09));
      const C = [0xd8483a, 0xffd166, 0x2de2e6, 0x5ad08a];
      for (let q = 0; q < 8; q++) {
        const s = q % 2 ? 1 : -1;
        const color = C[q % 4] ?? 0xd8483a;
        k.move('cable', s * 2.8, 6.9, -2, s * 4.5, 0, [[box(1.9, 1.9, 1.9, 0, -2.6, 0), color], [box(2, 0.8, 2, 0, -2.4, 0), 0x2a2744], [box(0.12, 1.8, 0.12, 0, -0.8, 0), 0x2a2744], [box(2.1, 0.2, 2.1, 0, -1.6, 0), 0xf0f4ff]], { way: new THREE.Vector3(0, top - 6.9, -far + 2), at: q / 8 });
      }
      break;
    }
    case 'lake': {
      // Boat house on the shore, a jetty and two boats
      const s = r * 0.93;
      k.at(-9, gy(-9, s) + 0.2, s - 2, Math.PI, () => cabin(k, 7, 6, 0x8a5a3c, k.snow ? 0x6a3a40 : 0x3f5a6a));
      const y0 = Math.max(1, gy(2, s - 1) * 0.5 + 0.6);
      for (let q = 0; q < 15; q++) k.box(q % 2 ? 0xa87a50 : 0x9a6a44, 2.2, 0.14, 0.95, 2, y0, s - q);
      for (let q = 0; q < 6; q++) for (const e of [-1, 1]) k.box(0x6a4430, 0.2, 3, 0.2, 2 + e * 1.1, y0 - 0.9, s - q * 2.8);
      k.box(0x6a4430, 0.12, 1.6, 0.12, 3, y0 + 0.8, s - 14).shine(0xffd890, box(0.3, 0.36, 0.3, 3, y0 + 1.7, s - 14)).glow(3, y0 + 1.7, s - 14, 4, 0xffc060, 0.8);
      if (!k.snow) for (const [x, z, a, c] of [[5, s - 9, 0.2, 0xd8483a], [-1.6, s - 15, -0.5, 0x3a7a98]] as const) k.move('bob', x, 0.75, z, 0.9, 0.09, [[new THREE.CylinderGeometry(0.75, 0.42, 0.7, 5).scale(1, 1, 2.3), c], [box(1, 0.08, 0.35, 0, 0.25, 0.3), 0xe0b478], [box(1, 0.08, 0.35, 0, 0.25, -0.7), 0xe0b478]], { yaw: a });
      break;
    }
  }
}

function lampPost(k: Kit, x: number, z: number): void {
  k.box(0x2a2440, 0.13, 3.6, 0.13, x, 1.8, z).shine(0xffe0a0, box(0.42, 0.5, 0.42, x, 3.8, z)).add(0x2a2440, cone(0.45, 0.35, x, 4.2, z, 4)).glow(x, 3.8, z, 3, 0xffc070, 0.7);
}

function digger(k: Kit): void {
  const Y = 0xe0a030;
  for (const s of [-1, 1]) k.box(0x2a2638, 4.4, 1, 0.8, 0, 0.5, s * 1.2);
  k.box(Y, 3.6, 1.4, 2.6, -0.3, 1.8, 0).box(0x2a2744, 1.5, 1.5, 1.2, 0.8, 3, 0.6).box(Y, 1.7, 0.2, 1.4, 0.8, 3.8, 0.6);
  k.add(Y, beam(1.2, 2.2, -0.5, 4.6, 5.8, -0.5, 0.55), beam(4.6, 5.8, -0.5, 7, 2.6, -0.5, 0.42)).add(0x6a6480, box(1.2, 1, 1.5, 7, 2, -0.5));
}

function pumpjack(k: Kit): void {
  const R = 0xb8483a;
  k.box(0x6a5a60, 8, 0.4, 2.4, 0, 0.1, 0).add(R, beam(-1, 0.2, 0.9, 0, 5, 0, 0.3), beam(-1, 0.2, -0.9, 0, 5, 0, 0.3), beam(1.4, 0.2, 0.9, 0, 5, 0, 0.3), beam(1.4, 0.2, -0.9, 0, 5, 0, 0.3)).box(0x4a4460, 1.8, 1.6, 1.6, -3, 1, 0);
  k.move('nod', 0, 5.2, 0, 1.15, 0.24, [[box(8.6, 0.55, 0.5, 0.2, 0, 0), R], [new THREE.CylinderGeometry(1.5, 1.5, 0.6, 7, 1, false, -0.4, 1.7).rotateX(Math.PI / 2).translate(3.6, -0.3, 0), 0xd86a4a], [box(1.2, 1.4, 0.9, -4, -0.3, 0), 0x4a4460], [box(0.08, 4.4, 0.08, 4.9, -2.4, 0), 0x2a2744]]);
}

function dish(k: Kit): void {
  const W = 0xe8e0e8;
  k.add(0x8a8498, cyl(1.6, 2.6, 7, 0, 3, 0, 8)).box(0x6a6480, 2.4, 2.2, 2.4, 0, 7, 0);
  k.at(0, 8.4, 0, 0, () => {
    const bowl = new THREE.LatheGeometry([0, 2, 4, 6, 7.5].map((x) => new THREE.Vector2(x, x * x * 0.05)), 14);
    const back = bowl.clone().scale(1, 1, 1);
    const flip = bowl.toNonIndexed();
    const p = flip.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const t = [p.getX(i), p.getY(i), p.getZ(i)] as const;
      p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
      p.setXYZ(i + 1, ...t);
    }
    const tilt = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(0.85).translate(0, 0.4, 0.9);
    k.add(W, tilt(back)).add(0xc8bcd0, tilt(flip.translate(0, -0.12, 0)));
    for (let q = 0; q < 3; q++) k.add(0x6a6480, tilt(beam(Math.cos(q * 2.1) * 5, 1.2, Math.sin(q * 2.1) * 5, 0, 5.6, 0, 0.16)));
    k.add(0x6a6480, tilt(cyl(0.5, 0.5, 0.9, 0, 5.8, 0, 6))).shine(0xff5a4a, tilt(box(0.3, 0.3, 0.3, 0, 6.5, 0)));
    const g = new THREE.Vector3(0, 6.5, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.85);
    k.glow(g.x, g.y + 0.4, g.z + 0.9, 2.2, 0xff3a3a, 0.9);
  });
}

function igloo(k: Kit): void {
  for (let r = 0; r < 5; r++) {
    const a0 = (r / 5) * (Math.PI / 2);
    const a1 = ((r + 1) / 5) * (Math.PI / 2);
    k.add(r % 2 ? 0xe4ecff : 0xf6f9ff, new THREE.CylinderGeometry(Math.cos(a1) * 3 + 0.01, Math.cos(a0) * 3, (Math.sin(a1) - Math.sin(a0)) * 2.7, 11).rotateY(r * 0.28).translate(0, ((Math.sin(a0) + Math.sin(a1)) / 2) * 2.7, 0));
  }
  k.add(0xe4ecff, new THREE.CylinderGeometry(1.15, 1.15, 2, 9, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 3.4));
  k.shine(0xffb060, new THREE.CircleGeometry(0.85, 9, 0, Math.PI).translate(0, 0.02, 4.42)).glow(0, 0.6, 5, 2.6, 0xffa050, 0.7);
}

function ship(k: Kit): void {
  // Hull from cross sections
  const n = 9;
  const sec = Array.from({ length: n }, (_, q) => {
    const f = q / (n - 1);
    const w = 3.6 * Math.sin(Math.PI * Math.min(1, 0.22 + f * 0.95)) ** 0.6;
    const up = 4 + 3.2 * Math.abs(f - 0.42) ** 1.8 * 3;
    return { x: -15 + 32 * f, w: q === n - 1 ? 0.15 : w, up };
  });
  const g: number[] = [];
  const deck: number[] = [];
  for (let q = 0; q + 1 < n; q++) {
    const [a, b] = [sec[q], sec[q + 1]] as [(typeof sec)[number], (typeof sec)[number]];
    for (const s of [-1, 1]) {
      const v = [[a.x, a.up, a.w * s], [b.x, b.up, b.w * s], [b.x * 0.97, -1, b.w * s * 0.5], [a.x * 0.97, -1, a.w * s * 0.5]] as const;
      for (const i of s > 0 ? [0, 3, 1, 1, 3, 2] : [0, 1, 3, 1, 2, 3]) g.push(...(v[i] ?? [0, 0, 0]));
    }
    for (const v of [[a.x, a.up - 0.8, a.w], [b.x, b.up - 0.8, b.w], [a.x, a.up - 0.8, -a.w], [b.x, b.up - 0.8, b.w], [b.x, b.up - 0.8, -b.w], [a.x, a.up - 0.8, -a.w]] as const) deck.push(...v);
  }
  k.at(0, 0, 0, 0, () => {
    k.add(0xb03a38, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3))).add(0xb08a68, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(deck, 3)));
    k.pane(0xf0e8ee, 0.1, 0.1, 0, 0, 0);
    k.box(0xf0e8ee, 8, 3, 5, -7, 5.4, 0).box(0xf0e8ee, 5.4, 2.6, 4.4, -7.4, 8, 0).box(0x2a2744, 5.6, 0.2, 4.6, -7.4, 9.4, 0).shine(0xffd890, box(5.5, 0.9, 3.6, -7.4, 8.4, 0), box(6.6, 0.7, 5.1, -7, 5.8, 0));
    k.add(0xd8883a, cyl(1, 1.15, 3.6, -8.6, 11, 0, 10)).add(0x2a2744, cyl(1.05, 1.05, 0.7, -8.6, 12.6, 0, 10));
    for (const [x, h] of [[1, 12], [9, 9]] as const) k.box(0xe0a050, 0.35, h, 0.35, x, 3 + h / 2, 0).add(0xe0a050, beam(x, 6, 0, x + 5, 11, 0, 0.22)).add(0x2a2744, beam(x + 5, 11, 0, x + 5, 6, 0, 0.06));
    k.flag(1, 15.6, 0, 2, 0xffd166).glow(-4, 8.4, 0, 6, 0xffc870, 0.7).glow(9, 12, 0, 3, 0xff4a4a, 0.7);
    k.box(0xf0f4ff, 6, 0.3, 4.6, -7.4, 9.65, 0).box(0xf0f4ff, 6, 0.3, 3.4, 5, 4, 0);
  });
}

export { lampPost, waterTower, warehouse, garage, block, parked, marquee };
