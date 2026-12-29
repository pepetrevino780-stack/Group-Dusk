// Beside and over the streets of the city (wayside.ts). Every maker returns false when the kind is not one of its own.
import * as THREE from 'three';
import { block, house, parked, warehouse } from '../buildings';
import type { Kit, Word } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';
import { CARS, chimney, glassWall, pick, site } from './city';

const STEEL = 0x6a7088;
const DARK = 0x2a2a3c;
const CONC = 0xa09eb0;
const BOX = [0xd8483a, 0x3a7ab8, 0xe0a030, 0x3a9a7a, 0xf0ecf4, 0x8a4a8a];

export function streetLamp(k: Kit, x: number, y: number, z: number, h: number, c: number, reach = 2.4): void {
  k.box(DARK, 0.24, h, 0.24, x, y + h / 2, z).box(DARK, 0.18, 0.18, reach, x, y + h - 0.1, z + reach / 2).shine(c, box(0.5, 0.16, 1.1, x, y + h - 0.24, z + reach)).glow(x, y + h - 0.5, z + reach, 4.6, c, 0.8);
}

export function cityProp(k: Kit, kind: string, r: number, _gy: GroundAt): boolean {
  const rng = k.rng;
  switch (kind) {
    case 'lampPair': for (const s of [-1, 1]) streetLamp(k, s * r * 0.8, 0, 0, 8, 0xffd8a0); break;
    case 'lampNeon': streetLamp(k, 0, 0, 0, 7.4, pick([0xff6ad0, 0x5ae0ff, 0xffd070], rng.int(0, 2))); break;
    case 'carsParked':
      for (let q = 0; q < 3; q++) k.at((q - 1) * 5, 0, 0.6, rng.signed() * 0.04, () => parked(k, pick(CARS, rng.int(0, 9)), rng.chance(0.25)));
      streetLamp(k, -r * 0.9, 0, -1.4, 7.6, 0xffd8a0);
      break;
    case 'busStop':
      k.box(STEEL, 0.16, 2.8, 0.16, -2.6, 1.4, -0.7).box(STEEL, 0.16, 2.8, 0.16, 2.6, 1.4, -0.7).box(0x4a90b0, 6, 0.18, 2.2, 0, 2.9, 0).pane(0x9ad0e8, 5, 2, 0, 1.5, -0.7).pane(0xffe8b0, 1.3, 1.9, 2.1, 1.5, -0.64, 0, true).box(0x8a5a40, 3, 0.14, 0.6, -0.8, 0.6, -0.2).glow(1.8, 2, 0.4, 3, 0xffe0a0, 0.6);
      k.at(-1, 0, 3.6, 0, () => {
        k.box(0xd8563a, 10, 2.9, 2.6, 0, 2, 0).box(DARK, 10.04, 1.1, 2.64, 0, 2.5, 0).box(0xf4f0e8, 10.02, 0.3, 2.62, 0, 1.4, 0);
        for (const x of [-3.2, 3]) for (const z of [-1.2, 1.2]) k.add(0x1c1a26, cyl(0.52, 0.52, 0.3, 0, 0, 0, 9).rotateX(Math.PI / 2).translate(x, 0.52, z));
        for (let q = 0; q < 5; q++) k.pane(0xffe0a0, 1.4, 0.8, (q - 2) * 1.85, 2.5, 1.34, 0, true);
      });
      break;
    case 'billboard': {
      const c = pick([0xff5a9a, 0x3ad0e8, 0xffb03a, 0x9a6aff], rng.int(0, 3));
      for (const s of [-1, 1]) k.box(STEEL, 0.4, 7, 0.4, s * 2.6, 3.5, -0.3);
      k.box(DARK, 9, 4.6, 0.5, 0, 8, 0).pane(c, 8.4, 4, 0, 8, 0.28, 0, true);
      // A picture of nothing in particular: sun, hills, a car
      k.shine(0xfff0b0, new THREE.CircleGeometry(1.1, 12).translate(2.2, 8.9, 0.32)).add(0x2a1a4a, new THREE.CircleGeometry(2.4, 3).rotateZ(Math.PI / 2).scale(1.4, 0.8, 1).translate(-1.8, 7, 0.32)).shine(0xffffff, box(2.8, 0.5, 0.04, -2.2, 9.2, 0.32), box(1.8, 0.3, 0.04, -2.7, 8.5, 0.32)).box(DARK, 9.4, 0.2, 1, 0, 5.6, 0.5).glow(0, 8, 1.6, 9, c, 0.5);
      break;
    }
    case 'vendRow':
      for (let q = 0; q < 4; q++) {
        const c = pick([0xd8483a, 0x3a7ab8, 0xf0ecf4, 0x3a9a7a], q);
        k.box(c, 1.3, 2.3, 1, (q - 1.5) * 1.5, 1.15, -0.4).pane(0xd8f4ff, 1, 1.2, (q - 1.5) * 1.5, 1.5, 0.12, 0, true);
      }
      k.glow(0, 1.6, 0.8, 4, 0x9ae0ff, 0.7);
      break;
    case 'neonShop': {
      const w = rng.pick(['NOODLES', 'SUSHI', 'RAMEN', 'ARCADE', 'KARAOKE', 'CLUB', '24H', 'JAZZ', 'MUSIC'] as const) as Word;
      const c = pick([0xff4ac0, 0x3ae0ff, 0xffd04a, 0x9a5aff, 0x5affa0], rng.int(0, 4));
      const h = rng.pick([9, 12.4, 15.8]);
      k.box(pick([0x3a2a54, 0x2a3454, 0x4a2a44], rng.int(0, 2)), 10, h, 8, 0, h / 2 - 0.3, -1.4).box(DARK, 10.6, 0.5, 8.6, 0, h, -1.4);
      glassWall(k, 9, h - 5, 0, h / 2 + 1.8, 2.62, 0, 5, Math.round((h - 5) / 3), 0.6, [0xffd890, c, 0x9ad8ff]);
      k.pane(0xffc878, 6, 2.6, -1.4, 1.5, 2.64, 0, true).pane(0xffe8c0, 1.4, 2.4, 3.4, 1.3, 2.66, 0, true).box(c, 10.2, 0.4, 1.8, 0, 3.4, 3.2).sign(w, 6.4, 1.6, -0.6, 4.6, 3.1).sign(w, 5.6, 1.4, 5.3, h * 0.62, 3.6, Math.PI / 2, true);
      for (const s of [-1, 1]) k.shine(c, box(0.24, h, 0.24, s * 5.05, h / 2, 2.7));
      k.shine(c, box(10.2, 0.24, 0.24, 0, h - 0.4, 2.7)).glow(0, h * 0.5, 4, 8, c, 0.5).glow(-1, 2, 4, 4, 0xffb060, 0.7);
      break;
    }
    case 'containers': for (let q = 0; q < 6; q++) k.box(pick(BOX, rng.int(0, 9)), 6.1, 2.6, 2.5, (q % 2) * 6.4 - 3.2, 1.3 + Math.floor(q / 4) * 2.62, -(Math.floor(q / 2) % 2) * 2.8 + 0.6, ); streetLamp(k, r * 0.95, 0, -2, 9, 0xffc890); break;
    case 'forklift':
      k.box(0xf0b030, 2.6, 1, 1.5, 0, 0.9, 0).box(DARK, 0.14, 1.6, 1.4, -0.4, 2.1, 0).box(0xf0b030, 1.6, 0.14, 1.5, 0, 2.9, 0).box(DARK, 0.2, 3.4, 0.2, 1.5, 1.8, -0.5).box(DARK, 0.2, 3.4, 0.2, 1.5, 1.8, 0.5).box(STEEL, 1.4, 0.1, 1, 2.2, 0.7, 0).box(0x9a6a48, 1.3, 1.2, 1.3, 2.3, 1.4, 0);
      for (const x of [-0.8, 0.9]) for (const z of [-0.7, 0.7]) k.add(0x1c1a26, cyl(0.4, 0.4, 0.3, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(x, 0.4, z));
      for (let q = 0; q < 5; q++) k.box(pick([0x9a6a48, 0xb08058], q), 1.2, 1, 1.2, -2.6 - (q % 2) * 1.3, 0.5 + Math.floor(q / 2) * 1, -0.8);
      break;
    case 'pipeRack':
      for (let q = 0; q < 4; q++) k.box(STEEL, 0.4, 7, 0.4, (q - 1.5) * r * 0.6, 3.5, -1.4).box(STEEL, 0.4, 7, 0.4, (q - 1.5) * r * 0.6, 3.5, 1.4).box(STEEL, 0.4, 0.4, 3.4, (q - 1.5) * r * 0.6, 6.8, 0).box(STEEL, 0.4, 0.4, 3.4, (q - 1.5) * r * 0.6, 4.4, 0);
      for (let q = 0; q < 6; q++) k.add(pick([0xc8cce0, 0xe0803a, 0x4a8a8a, 0xd0b048], q), cyl(0.36, 0.36, r * 2.1, 0, 0, 0, 7).rotateZ(Math.PI / 2).translate(0, q < 3 ? 7.4 : 5, (q % 3) * 1 - 1));
      break;
    case 'silos':
      for (let q = 0; q < 3; q++) k.add(pick([0xd0d4e0, 0xe0803a, 0xb8bccc], q), cyl(1.7, 1.7, 8 + q, (q - 1) * 3.7, 4.4 + q / 2, 0, 11), cone(1.8, 1.4, (q - 1) * 3.7, 9 + q + 0.1, 0, 11));
      k.box(STEEL, 11, 0.2, 0.9, 0, 6, 1.9);
      break;
    case 'smokeStack': k.box(0x8a5a4e, 8, 5, 6, 0, 2.3, -0.6).box(0x5a4a54, 8.4, 0.5, 6.4, 0, 5, -0.6); for (let q = 0; q < 3; q++) k.pane(0xffc070, 1.3, 1.6, (q - 1) * 2.4, 2.8, 2.44, 0, true); chimney(k, 2.4, -1.6, 17, 1.1); break;
    case 'oldHouse': {
      const W = [0xe0c4a0, 0xc88a6a, 0xd8a86a, 0xb8c0b0, 0xe8d8c0, 0xc06a54];
      const q = rng.int(0, 11);
      house(k, { w: 9, d: 8, floors: 2 + (q % 2), wall: pick(W, q), trim: 0x5a3a34, roof: pick([0x9a4a3c, 0x7a3e3a, 0xa85a44], q), shape: q % 3 ? 'gable' : 'cross', ...(q % 2 ? { timber: 0x5a3a34 } : {}), chimney: true, shutters: pick([0x3a6a5a, 0x5a7a9a], q), shop: rng.pick(['BAKERY', 'BOOKS', 'CAFE', 'FLOWERS'] as const), awning: pick([0xd8483a, 0x2f8a7a, 0xe0a030], q), sink: 2, lit: 0.8 });
      break;
    }
    case 'marketStalls':
      for (let q = 0; q < 3; q++) k.at((q - 1) * 4, 0, 0, 0, () => {
        const c = pick([0xd8483a, 0x2f8a7a, 0xe0a030], q);
        for (const x of [-1.5, 1.5]) k.box(0x8a6048, 0.14, 2.6, 0.14, x, 1.3, 0.9).box(0x8a6048, 0.14, 3, 0.14, x, 1.5, -0.9);
        for (let e = 0; e < 6; e++) k.add(e % 2 ? 0xf4ecdc : c, box(0.62, 0.1, 2.6).rotateX(0.2).translate((e - 2.5) * 0.6, 2.9, 0));
        k.box(0xa87a54, 3.2, 0.9, 1.2, 0, 0.5, 0.6);
        for (let e = 0; e < 7; e++) k.add(pick([0xe0563a, 0xf0b040, 0x6aa84a, 0xc84a8a], e + q), stone(rng, 0, 0.26, 0.24, 0.26, 0.1).translate((e - 3) * 0.42, 1.1, 0.6));
        k.glow(0, 2.2, 0.6, 2.2, 0xffc070, 0.5);
      });
      break;
    case 'statueCity': k.box(CONC, 3.2, 2.6, 3.2, 0, 1.2, 0).box(0xb8b6c8, 3.6, 0.3, 3.6, 0, 2.6, 0).add(0x5a8a7a, cone(0.9, 3, 0, 4.2, 0, 7), stone(rng, 0, 0.5, 0.55, 0.5, 0.05).translate(0, 6.1, 0), beam(0.5, 5, 0, 1.7, 6.7, 0.2, 0.32), beam(-0.5, 5, 0, -1.2, 3.8, 0.5, 0.32)).shine(0xffe0a0, box(0.4, 0.6, 0.4, 1.8, 7.1, 0.2)); break;
    case 'treeTubs': for (let q = 0; q < 3; q++) k.box(0x7a7890, 1.8, 1, 1.8, (q - 1) * 3.6, 0.5, 0).box(0x5a4a44, 0.24, 2, 0.24, (q - 1) * 3.6, 1.8, 0).add(pick([0x5a9a50, 0xe0a03a, 0x4a8a58], q), stone(rng, 1, 1.5, 1.9, 1.5, 0.14).translate((q - 1) * 3.6, 3.9, 0)); break;
    case 'palmPlanter':
      k.box(0xd8d0e0, 3, 0.9, 3, 0, 0.45, 0).add(0x9a7a5a, cyl(0.24, 0.36, 9, 0, 5, 0, 7));
      for (let q = 0; q < 9; q++) k.add(pick([0x3f8a4a, 0x5aa858], q), box(2.9, 0.12, 0.7).translate(1.4, 0, 0).rotateZ(-0.42).rotateY(q * 0.7).translate(0, 9.6, 0));
      for (let q = 0; q < 5; q++) k.shine(0xffd890, box(0.3, 0.3, 0.3, Math.sin(q * 1.9) * 0.36, 1.4 + q * 1.6, Math.cos(q * 1.9) * 0.36));
      k.glow(0, 4, 0.8, 3.4, 0xffc070, 0.5);
      break;
    case 'subway':
      k.box(CONC, 6, 1.1, 4, 0, 0.4, 0).pane(0x15121e, 4.4, 1.6, 0, 1.1, 2.03).box(0x3a8a6a, 5.6, 0.24, 4, 0, 3.6, 0);
      for (const s of [-1, 1]) k.box(0x3a8a6a, 0.24, 3, 0.24, s * 2.6, 2.2, 1.8).box(0x3a8a6a, 0.24, 3, 0.24, s * 2.6, 2.2, -1.8).shine(0xffffff, stone(rng, 1, 0.46, 0.46, 0.46, 0.01).translate(s * 2.6, 4.2, 1.8)).glow(s * 2.6, 4.2, 1.8, 2.6, 0xe0ffe8, 0.7);
      k.sign('METRO', 4.4, 1.1, 0, 2.9, 2.1);
      break;
    case 'scaffold':
      for (let a = 0; a < 5; a++) for (const z of [-1, 1]) k.box(0xc8a03a, 0.16, 12, 0.16, (a - 2) * 2.6, 6, z);
      for (let q = 1; q < 6; q++) k.box(0x9a7048, 11, 0.16, 2.2, 0, q * 2.3, 0).box(0xc8a03a, 11, 0.12, 0.12, 0, q * 2.3 + 1, 1);
      k.box(0xb0aebe, 10.6, 11.4, 2.4, 0, 5.6, -2.4).pane(0x3aa07a, 6, 7, 1.6, 7, 1.1);
      break;
    case 'digger':
      for (const s of [-1, 1]) k.box(DARK, 4.4, 1, 0.8, 0, 0.5, s * 1.2);
      k.box(0xf0a830, 3.6, 1.4, 2.6, -0.3, 1.8, 0).box(DARK, 1.5, 1.5, 1.2, 0.8, 3, 0.6).box(0xf0a830, 1.7, 0.2, 1.4, 0.8, 3.8, 0.6).add(0xf0a830, beam(1.2, 2.2, -0.5, 4, 5.4, -0.5, 0.55), beam(4, 5.4, -0.5, 5.6, 2.4, -0.5, 0.42)).add(STEEL, box(1.2, 1, 1.5, 5.6, 1.8, -0.5));
      for (let q = 0; q < 3; q++) k.add(0x8a6a54, cone(1.9 - q * 0.3, 1.5, -3.4 + q * 0.7, 0.6, -2.4 + q, 7));
      break;
    case 'roadWorks':
      for (let q = 0; q < 5; q++) k.add(0xf0703a, cone(0.44, 1.2, (q - 2) * 2, 0.6, 1.4, 7)).add(0xffffff, cyl(0.26, 0.32, 0.24, (q - 2) * 2, 0.7, 1.4, 7));
      for (const x of [-2.2, 2.2]) {
        for (let e = 0; e < 6; e++) k.box(e % 2 ? 0xf4f0e8 : 0xe0563a, 0.6, 0.7, 0.16, x + (e - 2.5) * 0.6, 1.4, 0);
        for (const s of [-1, 1]) k.box(DARK, 0.14, 1.8, 0.6, x + s * 1.6, 0.8, 0).shine(0xffb03a, box(0.3, 0.3, 0.2, x + s * 1.6, 1.95, 0));
        k.glow(x, 2, 0.3, 2.4, 0xffa030, 0.8);
      }
      k.add(0x8a8698, cyl(1, 1, 1.8, 0, 1, -2.4, 10));
      break;
    case 'mixer':
      k.box(0xd8563a, 2.2, 2.4, 2.4, 3, 1.9, 0).box(DARK, 1.2, 0.9, 2.44, 3.4, 2.5, 0).box(DARK, 7.4, 0.5, 2, 0, 1, 0).add(0xf0ecf4, cyl(1.2, 1.6, 2, 0, 0, 0, 10).rotateZ(-1.94).translate(0.4, 2.8, 0), cyl(0.7, 1.6, 2.6, 0, 0, 0, 10).rotateZ(1.2).translate(-1.7, 3.6, 0));
      for (const x of [-2.6, -1.2, 2.8]) for (const z of [-1, 1]) k.add(0x1c1a26, cyl(0.56, 0.56, 0.36, 0, 0, 0, 9).rotateX(Math.PI / 2).translate(x, 0.56, z));
      break;
    case 'towerRest': k.at(0, 0, -2, 0, () => site(k, 9, 3), 0.62); break;
    case 'cityBlock': block(k, 11, 9, rng.int(3, 5), pick([0x8a7a98, 0xa86a5a, 0x7a8aa0, 0xb08a70], rng.int(0, 3)), 0xe8dcd8, rng.chance(0.4) ? rng.pick(['HOTEL', 'CINEMA', 'MUSIC'] as const) : undefined); break;
    case 'hallSmall': warehouse(k, 12, 9, pick([0x9a6a5a, 0x6a7a92, 0x8a8a6a], rng.int(0, 2)), 0x4a4a5c, rng.chance(0.5) ? 'DOCKS' : undefined); break;
    case 'truck':
      k.box(pick(CARS, rng.int(0, 9)), 2.4, 2.8, 2.5, 4.2, 1.9, 0).box(DARK, 0.8, 1, 2.54, 4.9, 2.4, 0).box(pick(BOX, rng.int(0, 9)), 8, 2.9, 2.5, -1.4, 2.5, 0);
      for (const x of [-4.4, -3, 1.4, 4.2]) for (const z of [-1, 1]) k.add(0x1c1a26, cyl(0.54, 0.54, 0.36, 0, 0, 0, 9).rotateX(Math.PI / 2).translate(x, 0.54, z));
      k.shine(0xfff0c0, box(0.1, 0.3, 1.9, 5.44, 1, 0));
      break;
    default: return false;
  }
  return true;
}

export function cityOver(k: Kit, kind: string, half: number, feet: readonly [number, number]): boolean {
  const F = [[1, feet[0]], [-1, feet[1]]] as const;
  const rng = k.rng;
  switch (kind) {
    case 'flyover': {
      // Another road crosses, high up, with its own traffic
      const [H, W] = [12, half + 34];
      k.box(CONC, W * 2, 1.5, 11, 0, H, 0).box(0x3a3a48, W * 2, 0.1, 9.6, 0, H + 0.8, 0);
      for (const z of [-5.4, 5.4]) k.box(0xc0becc, W * 2, 1.1, 0.4, 0, H + 1.2, z);
      for (let q = 0; q < 16; q++) k.box(0xf0ece0, 2.4, 0.04, 0.24, (q / 15 - 0.5) * W * 1.9, H + 0.87, 0);
      for (const [s, y] of F) for (const x of [half, half + 22]) k.add(CONC, cyl(1.3, 1.6, H - y, s * x, (H + y) / 2 - 0.4, 0, 10)).box(CONC, 3, 1.4, 10, s * x, H - 1.2, 0);
      for (let q = 0; q < 5; q++) streetLamp(k, (q / 4 - 0.5) * W * 1.6, H + 0.8, -5.2, 6, 0xffd8a0);
      for (const [z, c, v] of [[-2.4, 0, 13], [2.4, 1, 11], [-2.4, 2, 13], [2.4, 3, 11]] as const) k.move('cable', z < 0 ? -W : W, H + 0.85, z, v, 0, [[box(4.4, 0.9, 1.9, 0, 0.8, 0), pick(CARS, c * 3 + rng.int(0, 3))], [box(2.3, 0.7, 1.7, -0.2, 1.6, 0), DARK], [box(0.1, 0.2, 1.6, z < 0 ? 2.24 : -2.24, 0.8, 0), 0xfff0c0], [box(0.1, 0.2, 1.6, z < 0 ? -2.24 : 2.24, 0.8, 0), 0xff4a4a]], { way: new THREE.Vector3(z < 0 ? W * 2 : -W * 2, 0, 0), at: c * 0.27 });
      k.sign('TOWER', 6, 1.5, half * 0.3, H - 2, 5.7).sign('DOCKS', 6, 1.5, -half * 0.3, H - 2, 5.7);
      break;
    }
    case 'skybridge': {
      const H = 13.6;
      for (const [s, y] of F) {
        k.box(0x46527c, 11, 34 - y, 12, s * (half + 5), (34 + y) / 2, 0).box(0x7a88b8, 11.6, 0.8, 12.6, s * (half + 5), 34, 0);
        for (const z of [-1, 1]) glassWall(k, 9.6, 29 - y, s * (half + 5), (32 + y) / 2, z * 6.02, z > 0 ? 0 : Math.PI, 4, 9, 0.55);
        glassWall(k, 10, 29 - y, s * (half - 0.52), (32 + y) / 2, 0, (-s * Math.PI) / 2, 4, 9, 0.55);
      }
      for (const y of [H, H + 9]) {
        k.box(0x8a98c8, half * 2, 0.7, 5, 0, y, 0).box(0x8a98c8, half * 2, 0.5, 5, 0, y + 3.8, 0);
        for (const z of [-1, 1]) glassWall(k, half * 2 - 1, 3.2, 0, y + 1.9, z * 2.3, z > 0 ? 0 : Math.PI, 14, 1, 0.8, [0xffe8b8, 0x9ad8ff]);
      }
      k.shine(0x5ad8ff, box(half * 2, 0.24, 0.24, 0, H - 0.4, 2.5), box(half * 2, 0.24, 0.24, 0, H - 0.4, -2.5)).glow(0, H - 0.6, 2.6, 7, 0x5ad8ff, 0.5);
      break;
    }
    case 'monorail': {
      const [H, W] = [12.4, half + 40];
      k.box(0xc8c6d6, W * 2, 1.5, 1.4, 0, H, 0);
      for (const [s, y] of F) for (const x of [half, half + 24]) k.add(0xb0aec0, cyl(0.9, 1.3, H - y, s * x, (H + y) / 2, 0, 9)).box(0xb0aec0, 1.6, 1, 4, s * x, H - 1, 0);
      const cars: Array<[THREE.BufferGeometry, number]> = [];
      for (let q = 0; q < 4; q++) {
        const x = (q - 1.5) * 8.2;
        cars.push([box(7.8, 3.2, 2.9, x, 2.4, 0), 0xf4f4fa], [box(7.84, 0.6, 2.94, x, 1.4, 0), 0xe0563a], [box(6.6, 1.1, 2.98, x, 2.9, 0), 0x2a3a5a]);
      }
      for (const s of [-1, 1]) cars.push([cone(1.9, 3, 0, 0, 0, 6).rotateZ((-s * Math.PI) / 2).translate(s * 17.4, 2.2, 0), 0xf4f4fa], [box(0.3, 0.3, 2, s * 17.6, 1.7, 0), 0xfff0c0]);
      k.move('cable', -W, H, 0, 17, 0, cars, { way: new THREE.Vector3(W * 2, 0, 0), at: rng.float() });
      break;
    }
    case 'signGantry':
      for (const [s, y] of F) k.box(STEEL, 0.9, 13 - y, 0.9, s * half, (13 + y) / 2, 0);
      for (const y of [11, 13]) k.box(STEEL, half * 2, 0.4, 0.4, 0, y, 0);
      for (let q = 0; q < 14; q++) k.add(STEEL, beam((q / 14 - 0.5) * half * 2, q % 2 ? 11 : 13, 0, ((q + 1) / 14 - 0.5) * half * 2, q % 2 ? 13 : 11, 0, 0.2));
      for (const [x, w] of [[-half * 0.45, 'DOCKS'], [0, 'TOWER'], [half * 0.45, 'MARKET']] as const) k.box(0x2a6a5a, half * 0.38, 3.4, 0.3, x, 11.6, 0.5).sign(w, half * 0.32, half * 0.08, x, 12.2, 0.7).add(0xffffff, box(0.3, 1.1, 0.1, x, 10.8, 0.7), cone(0.5, 0.6, x, 11.5, 0.7, 3));
      break;
    case 'neonArch': {
      const c = [0xff4ac0, 0x3ae0ff, 0xffd04a] as const;
      for (const [s, y] of F) k.box(0x2a2240, 2.2, 14 - y, 2.2, s * half, (14 + y) / 2, 0).box(0x3a3058, 3, 1.4, 3, s * half, y + 0.6, 0);
      const n = 22;
      for (const [r0, col, z] of [[1, c[0], 0.7], [0.9, c[1], 0], [0.8, c[2], -0.7]] as const) for (let q = 0; q < n; q++) {
        const p = (v: number): readonly [number, number] => [Math.cos((Math.PI * v) / n) * half * r0, 11.6 + (1 - r0) * -6 + Math.sin((Math.PI * v) / n) * 7.4 * r0];
        const [a, b] = [p(q), p(q + 1)];
        k.shine(col, beam(a[0], a[1], z, b[0], b[1], z, 0.34));
        if (q % 4 === 2) k.glow(a[0], a[1], z, 4.4, col, 0.55);
      }
      k.sign('CLUB', 9, 2.25, 0, 17, 1).sign('CLUB', 9, 2.25, 0, 17, -1, Math.PI);
      for (const [s] of F) for (let q = 0; q < 4; q++) k.shine(pick(c, q), box(2.3, 0.24, 2.3, s * half, 3 + q * 2.6, 0));
      break;
    }
    case 'pipeBridge':
      for (const [s, y] of F) for (const z of [-1.6, 1.6]) k.box(STEEL, 0.6, 13 - y, 0.6, s * half, (13 + y) / 2, z).add(STEEL, beam(s * half, 5, z, s * half, 11, -z, 0.3));
      for (const z of [-1.6, 1.6]) {
        k.box(STEEL, half * 2, 0.5, 0.5, 0, 11, z).box(STEEL, half * 2, 0.4, 0.4, 0, 14, z);
        for (let q = 0; q < 12; q++) k.add(STEEL, beam((q / 12 - 0.5) * half * 2, q % 2 ? 11 : 14, z, ((q + 1) / 12 - 0.5) * half * 2, q % 2 ? 14 : 11, z, 0.24));
      }
      for (let q = 0; q < 4; q++) k.add(pick([0xc8cce0, 0xe0803a, 0x4a8a8a, 0xd0b048], q), cyl(0.5, 0.5, half * 2 + 16, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(0, 11.8 + (q > 1 ? 1.2 : 0), q % 2 ? 0.6 : -0.6));
      k.puff(half * 0.5, 14.6, 0).glow(-half * 0.5, 11, 2.2, 4, 0xffa050, 0.6);
      break;
    case 'oldBridge': {
      // Stone arches with little houses on top
      const S0 = [0xb8a490, 0xa89480, 0xc4b09c];
      const H = 13;
      for (const [s, y] of F) {
        for (const x of [half, half + 13]) k.box(pick(S0, 0), 3.6, H - y, 8, s * x, (H + y) / 2 - 0.5, 0).box(pick(S0, 1), 4.4, 1, 8.8, s * x, y + 0.6, 0);
        for (let q = 0; q < 7; q++) {
          const a = Math.PI * ((q + 0.5) / 7);
          k.add(pick(S0, q), box(2.4, 1.4, 8).rotateZ(a - Math.PI / 2).translate(s * (half + 6.5) + Math.cos(a) * 5, H - 4.4 + Math.sin(a) * 3, 0));
        }
      }
      const n = 17;
      for (let q = 0; q < n; q++) {
        const a = Math.PI * ((q + 0.5) / n);
        const [tx, ty] = [-Math.sin(a) * (half - 1.6), Math.cos(a) * 3];
        k.add(pick(S0, q), box((Math.hypot(tx, ty) * Math.PI) / n + 0.4, 1.5, 8).rotateZ(Math.atan2(ty, tx)).translate(Math.cos(a) * (half - 1.6), H - 3.4 + Math.sin(a) * 3, 0));
      }
      k.box(pick(S0, 1), (half + 20) * 2, 1.2, 9, 0, H + 0.6, 0);
      for (let q = 0; q < 7; q++) k.at((q - 3) * half * 0.4, H + 1.1, 0, q % 2 ? 0 : Math.PI, () => house(k, { w: 6, d: 6.4, floors: 1 + (q % 2), wall: pick([0xe0c4a0, 0xc88a6a, 0xd8a86a, 0xb8c0b0], q), trim: 0x5a3a34, roof: pick([0x9a4a3c, 0x7a3e3a], q), shape: 'gable', chimney: q % 2 === 0, sink: 0, lit: 0.9 }));
      break;
    }
    case 'craneBeam':
      for (const [s, y] of F) for (const z of [-3, 3]) k.add(0xf0b030, beam(s * half, y, z * 1.4, s * half, 14, z * 0.5, 0.7));
      for (const z of [-1.5, 1.5]) k.box(0xf0b030, half * 2 + 6, 1.4, 0.7, 0, 14.4, z);
      for (let q = 0; q < 10; q++) k.box(q % 2 ? 0x2a2a3c : 0xf0b030, (half * 2) / 10, 0.5, 0.1, ((q + 0.5) / 10 - 0.5) * half * 2, 14.4, 1.9);
      k.move('cable', -half * 0.7, 14, 0, 1.6, 0, [[box(4, 1.6, 4, 0, 1.2, 0), 0xe0563a], [box(0.1, 2.6, 0.1, -1, -0.9, 0), DARK], [box(0.1, 2.6, 0.1, 1, -0.9, 0), DARK], [box(7, 0.6, 1.2, 0, -2.4, 0), 0xb0584a]], { way: new THREE.Vector3(half * 1.4, 0, 0) });
      k.shine(0xffb03a, box(0.5, 0.5, 0.5, half, 15.6, 0), box(0.5, 0.5, 0.5, -half, 15.6, 0)).glow(half, 15.6, 0, 4, 0xffa030, 0.8).glow(-half, 15.6, 0, 4, 0xffa030, 0.8);
      break;
    case 'scaffoldGate':
      for (const [s, y] of F) for (let a = 0; a < 3; a++) for (const z of [-2, 2]) k.box(0xc8a03a, 0.2, 15 - y, 0.2, s * (half + a * 2.4), (15 + y) / 2, z);
      for (const y of [11, 13, 15]) {
        k.box(0x9a7048, half * 2 + 10, 0.2, 4.2, 0, y, 0);
        for (const z of [-2, 2]) k.box(0xc8a03a, half * 2 + 10, 0.16, 0.16, 0, y + 1, z);
      }
      for (let q = 0; q < 12; q++) for (const z of [-2, 2]) k.add(0xc8a03a, beam((q / 12 - 0.5) * half * 2, q % 2 ? 11 : 15, z, ((q + 1) / 12 - 0.5) * half * 2, q % 2 ? 15 : 11, z, 0.16));
      k.pane(0x3aa07a, half * 0.8, 3.4, -half * 0.4, 13, 2.2).pane(0xf08a3a, half * 0.7, 3.4, half * 0.5, 13, 2.2).sign('DANGER', 5, 1.25, 0, 10.2, 2.3);
      for (let q = 0; q < 6; q++) k.shine(0xffe0a0, box(0.4, 0.4, 0.4, (q / 5 - 0.5) * half * 1.8, 10.7, 0)).glow((q / 5 - 0.5) * half * 1.8, 10.4, 0, 3, 0xffd080, 0.5);
      break;
    default: return false;
  }
  return true;
}
