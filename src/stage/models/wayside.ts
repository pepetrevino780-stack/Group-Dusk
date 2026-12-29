// Models for wayside.ts: groups beside the road (local +Z faces it) and things over the road (+Z along it, +X to
// the left, y = 0 at the road). Built with a Kit, merged per stretch of road.
import * as THREE from 'three';
import { cabin, campfire, fence, logPile, tent, waterTower, western, windpump } from '../buildings';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';
import type { OverKind, PropKind } from '../wayside';
import * as A from './ancient';
import { barrels, oreCart, railCar, locomotive, rails, wagon, wheel } from './frontier';
import { igloo, shard, sled } from './ice';
import { cityOver, cityProp } from './cityProps';
import { caveOver, caveProp } from './caveProps';
import { coastOver, coastProp } from './coastProps';
import { hotOver, hotProp } from './hotProps';

const MOSS = [0x5a8a3e, 0x4a7a38, 0x78a04a];
const WOOD = [0x8a5f42, 0x6e4a34, 0xa07552];
const ROCKS: Readonly<Record<string, readonly number[]>> = { forest: [0x7a7280, 0x67606e, 0x8c8490], desert: [0xc2684a, 0xa04c3a, 0xdc9468], snow: [0x7a82a8, 0x666c94, 0x9098bc] };
const ICE = [0x9ccdf0, 0xb8e0fa, 0x7fb4e4, 0xd4efff];
const SNOW = 0xf2f6ff;
const of = (l: readonly number[], q: number): number => l[((q % l.length) + l.length) % l.length] ?? 0xffffff;

function rocks(k: Kit, tone: readonly number[], n: number, r: number, s0: number, s1: number, top?: number): void {
  for (let q = 0; q < n; q++) {
    const a = q * 2.4 + k.rng.float();
    const s = k.rng.range(s0, s1) * (q ? 0.75 : 1.2);
    const [x, z] = [Math.cos(a) * r * (q ? 0.55 : 0), Math.sin(a) * r * (q ? 0.5 : 0) - r * 0.15];
    k.add(of(tone, q), stone(k.rng, 0, s, s * 0.85, s, 0.24).translate(x, s * 0.4, z));
    if (top !== undefined) k.add(top, stone(k.rng, 0, s * 0.78, s * 0.2, s * 0.78, 0.14).translate(x, s * 1.14, z));
  }
}
function leaves(k: Kit, n: number, r: number): void {
  for (let q = 0; q < n; q++) {
    const a = q * 2.4;
    const [x, z, h] = [Math.cos(a) * r * k.rng.range(0.4, 1), Math.sin(a) * r * k.rng.range(0.4, 0.8), k.rng.range(0.8, 1.7)];
    for (let e = 0; e < 4; e++) k.add(of(MOSS, q + e), new THREE.ConeGeometry(0.34, h, 3).translate(0, h / 2, 0).rotateZ(0.7).rotateY(e * 1.57 + q).translate(x, 0, z));
  }
}

export function buildProp(k: Kit, kind: PropKind, r: number, biome: string, gy: GroundAt): void {
  const rng = k.rng;
  const rock = ROCKS[biome] ?? ROCKS['forest'] ?? [];
  switch (kind) {
    // ---- jungle
    case 'stela': {
      const h = rng.range(4.6, 6.4);
      k.add(of(A.OLDSTONE, 1), A.frustum(2.5, 0.7, 2, 0.86)).add(of(A.OLDSTONE, 0), A.frustum(1.6, h, 0.9, 0.84, 0, 0.7, 0));
      for (let q = 0; q < 3; q++) k.box(of(A.OLDSTONE, 2), 1.1, 0.5, 0.14, 0, 1.6 + q * 1.1, 0.44 - q * 0.03).box(q % 2 ? 0x2f9a8a : 0xc8402f, 0.34, 0.24, 0.2, 0, 1.6 + q * 1.1, 0.48 - q * 0.03);
      A.sunStone(k, 0, h * 0.86, 0.42, 0.62);
      leaves(k, 3, 2);
      break;
    }
    case 'idol':
      k.add(of(A.OLDSTONE, 2), A.frustum(3.4, 1, 3, 0.86)).add(of(A.OLDSTONE, 0), A.frustum(2.2, 2.6, 1.8, 0.86, 0, 1, 0), A.frustum(2, 1.9, 1.8, 0.94, 0, 3.7, 0.1));
      for (const s of [-1, 1]) k.add(of(A.OLDSTONE, 1), beam(s * 1.1, 3.2, 0.2, s * 1.2, 2, 1, 0.6), beam(s * 1.2, 2, 1, s * 0.4, 2.2, 1.3, 0.5)).pane(0x2a2430, 0.44, 0.34, s * 0.46, 4.9, 1.03).pane(0xffd060, 0.2, 0.2, s * 0.46, 4.9, 1.05, 0, true);
      k.box(0x2a2430, 1, 0.3, 0.1, 0, 4.1, 1.02).box(0xc8402f, 2.3, 0.3, 2, 0, 5.7, 0.1);
      for (let q = 0; q < 5; q++) k.add([0x2f9a8a, 0xe0a030, 0xc8402f][q % 3] ?? 0, box(0.3, 1.1, 0.16).translate(0, 0.6, 0).rotateZ((q - 2) * -0.3).translate((q - 2) * 0.42, 5.7, 0));
      leaves(k, 3, 2.6);
      break;
    case 'stairs':
      k.at(0, 0, -1.4, 0, () => A.temple(k, 8.4, 2, { paint: 0.5, fire: false }), 0.9);
      leaves(k, 4, r * 0.8);
      break;
    case 'wallRuin': A.wallBit(k, r * 1.9, rng.range(3.4, 5)); A.column(k, r * 0.4, 0, 2.4, rng.range(1.6, 4), 0.6, true); leaves(k, 4, r * 0.7); break;
    case 'columns':
      for (let q = 0; q < 4; q++) A.column(k, (q - 1.5) * 2.4, gy((q - 1.5) * 2.4, 0), rng.signed() * 0.6, rng.chance(0.4) ? 2.2 : 5.6, 0.62, rng.chance(0.5));
      k.add(of(A.OLDSTONE, 1), new THREE.CylinderGeometry(0.6, 0.6, 3.4, 9).rotateZ(Math.PI / 2).rotateY(0.4).translate(1, 0.5, 2.4));
      leaves(k, 3, r * 0.7);
      break;
    case 'brazierPair': for (const s of [-1, 1]) A.brazier(k, s * 1.9, 0, 0.3, 1.3); k.box(of(A.OLDSTONE, 0), 2.4, 1.2, 1, 0, 0.5, -0.6); leaves(k, 2, 2); break;
    case 'archRuin': k.at(0, 0, 0, rng.signed() * 0.3, () => A.arches(k, 2, 4, 6.4)); leaves(k, 4, r * 0.8); break;
    case 'headSmall': k.at(0, -0.6, 0, 0, () => A.face(k, rng.range(5, 6.4), rng.signed() * 0.3)); leaves(k, 4, r * 0.8); break;
    case 'dig':
      // Somebody is digging here: ropes, tent, crates, lamp
      k.at(-2.6, 0, -1.6, 0.3, () => tent(k, 3.4, 3, 2.3, 0xd8c48a));
      k.box(0x6a4a34, 4.4, 0.12, 3.6, 2.6, 0.05, 0.4).box(0x9a6a48, 4, 0.14, 3.2, 2.6, 0.06, 0.4);
      for (const [x, z] of [[0.4, -1.6], [4.8, -1.6], [0.4, 2.4], [4.8, 2.4]] as const) k.box(0xe0a040, 0.12, 1.1, 0.12, x, 0.5, z);
      for (const z of [-1.6, 2.4]) k.box(0xf0e0c0, 4.4, 0.06, 0.06, 2.6, 0.95, z);
      k.at(2.4, -1, 0.3, 0.3, () => A.face(k, 2.8, 0.2)).box(WOOD[2] ?? 0, 1.1, 0.9, 1, -0.6, 0.45, 2.4).box(WOOD[0] ?? 0, 0.9, 0.7, 0.9, -1.6, 0.35, 2.9);
      k.box(0x3a3444, 0.12, 2.6, 0.12, -0.4, 1.3, 0.6).shine(0xffe0a0, box(0.4, 0.5, 0.4, -0.4, 2.7, 0.6)).glow(-0.4, 2.7, 0.6, 4, 0xffc070, 0.7);
      break;
    case 'bigRoot':
      for (let q = 0; q < 5; q++) {
        const a = -0.5 + q * 1.05;
        const l = rng.range(2.6, 4.4);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        k.add(of(WOOD, q), beam(0, 3.2, 0, c * l * 0.6, 1.9, s * l * 0.6, 0.8), beam(c * l * 0.6, 1.9, s * l * 0.6, c * l, -0.3, s * l, 0.6));
      }
      k.add(WOOD[1] ?? 0, cyl(1.5, 1.9, 3.4, 0, 3.6, 0, 8)).add(WOOD[2] ?? 0, cyl(1.2, 1.4, 0.3, 0, 5.4, 0, 8));
      for (let q = 0; q < 5; q++) k.add(of([0xe08a4a, 0xf0c070, 0xd8604a], q), new THREE.ConeGeometry(0.5, 0.3, 7).translate(Math.cos(q * 1.3) * 1.7, 2.4 + q * 0.4, Math.sin(q * 1.3) * 1.7));
      leaves(k, 4, r * 0.7);
      break;
    case 'fallenLog':
      k.at(0, 0, 0, rng.signed() * 0.4, () => {
        k.add(WOOD[1] ?? 0, new THREE.CylinderGeometry(1, 1.25, r * 1.9, 9).rotateZ(Math.PI / 2).translate(0, 0.9, 0)).add(WOOD[2] ?? 0, new THREE.CylinderGeometry(0.9, 0.9, 0.1, 9).rotateZ(Math.PI / 2).translate(-r * 0.96, 0.9, 0));
        for (let q = 0; q < 4; q++) k.add(of(MOSS, q), stone(rng, 0, 1.3, 0.24, 0.8, 0.2).translate((q - 1.5) * r * 0.42, 1.95, 0));
        k.add(WOOD[1] ?? 0, beam(r * 0.3, 1.2, 0, r * 0.5, 3.4, 0.6, 0.4));
      });
      leaves(k, 5, r * 0.7);
      break;
    case 'mossRock': rocks(k, rock, 5, r, 1.6, 2.8, 0x6a9a48); leaves(k, 4, r * 0.8); break;
    case 'hutLeaf':
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(WOOD[0] ?? 0, cyl(0.14, 0.18, 4, a * 2, 1.2, b * 1.6, 5));
      k.box(WOOD[2] ?? 0, 4.8, 0.24, 4, 0, 1.4, 0).box(0xb08a58, 3.6, 2, 2.8, 0, 2.5, -0.3).pane(0x3a2a24, 1, 1.6, 0, 2.3, 1.13).add(0xc8a860, cone(3.7, 2.4, 0, 4.7, 0, 4).rotateY(0)).add(0xa88a4a, cone(2.6, 1.7, 0, 5.4, 0, 4));
      for (let q = 0; q < 3; q++) k.box(WOOD[1] ?? 0, 1.4, 0.12, 0.4, 0, 0.3 + q * 0.4, 3.1 - q * 0.4);
      k.glow(0, 2.4, 1.6, 2.4, 0xffb060, 0.6);
      break;
    case 'flowersBig':
      for (let q = 0; q < 5; q++) {
        const a = q * 2.4;
        const [x, z, h] = [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.45, rng.range(1.2, 2.4)];
        k.add(0x4a8a44, beam(x, 0, z, x + 0.2, h, z + 0.2, 0.14));
        for (let e = 0; e < 6; e++) k.add(of([0xff6a5a, 0xffb040, 0xf05ab0], q), new THREE.ConeGeometry(0.3, 0.9, 3).translate(0, 0.5, 0).rotateZ(1.05).rotateY(e * 1.05).translate(x + 0.2, h, z + 0.2));
        k.add(0xffe08a, stone(rng, 0, 0.24, 0.2, 0.24, 0.1).translate(x + 0.2, h + 0.15, z + 0.2));
      }
      leaves(k, 5, r * 0.8);
      break;
    // ---- desert
    case 'obelisk': {
      const h = rng.range(8, 11);
      const lean = rng.chance(0.4) ? 0.12 : 0;
      k.add(of(A.SANDSTONE, 1), A.frustum(3, 0.8, 3, 0.9)).add(of(A.SANDSTONE, 0), A.frustum(1.6, h, 1.6, 0.62).rotateZ(lean).translate(0, 0.8, 0)).add(0xf0c050, new THREE.ConeGeometry(0.72, 1.1, 4).rotateY(Math.PI / 4).translate(0, h + 0.5, 0).rotateZ(lean).translate(0, 0.8, 0));
      for (let q = 0; q < 5; q++) k.add(q % 2 ? 0x2a6a9a : 0x9a5a34, box(0.6, 0.36, 0.1).translate(0, 1.8 + q * 1.3, 0.8 - (1.8 + q * 1.3) * 0.3 / h).rotateZ(lean).translate(0, 0.8, 0));
      rocks(k, A.SANDSTONE, 2, r * 1.4, 0.4, 0.7);
      break;
    }
    case 'colRow':
      for (let q = 0; q < 4; q++) A.column(k, (q - 1.5) * 3.1, 0, rng.signed() * 0.3, [6.4, 6.4, 3, 6.4][q] ?? 5, 0.8, q === 2, A.SANDSTONE);
      k.box(of(A.SANDSTONE, 2), 4.8, 0.9, 1.7, -3.1, 7.6, 0);
      k.add(of(A.SANDSTONE, 1), new THREE.CylinderGeometry(0.78, 0.78, 3, 9).rotateZ(Math.PI / 2).rotateY(0.5).translate(2, 0.5, 2.8));
      break;
    case 'sandWall':
      A.wallBit(k, r * 1.8, rng.range(3, 4.4), A.SANDSTONE, false);
      for (let q = 0; q < 3; q++) k.box(q % 2 ? 0x2a6a9a : 0xb8503a, 1, 1, 0.12, (q - 1) * 2.2, 1.6, 0.72);
      k.add(0xeac890, stone(rng, 0, r * 0.7, 1, 2.4, 0.16).translate(r * 0.3, 0, 1.4));
      break;
    case 'pots':
      for (let q = 0; q < 5; q++) {
        const [x, z, s] = [Math.cos(q * 1.4) * 1.2, Math.sin(q * 1.4) * 0.9, rng.range(0.7, 1.2)];
        k.add(of([0xc8683a, 0xa8502e, 0xd88a50], q), cyl(0.36 * s, 0.56 * s, 0.7 * s, x, 1.05 * s, z, 8), cyl(0.56 * s, 0.3 * s, 0.7 * s, x, 0.35 * s, z, 8)).add(0x3a2a2a, cyl(0.26 * s, 0.26 * s, 0.05, x, 1.42 * s, z, 8));
        if (q % 2) k.add(0xf0d8a0, cyl(0.575 * s, 0.575 * s, 0.12 * s, x, 0.7 * s, z, 8));
      }
      break;
    case 'statueSit':
      k.box(of(A.SANDSTONE, 1), 5.4, 1, 6, 0, 0.4, 0).box(of(A.SANDSTONE, 2), 3.6, 5.6, 1.4, 0, 3.4, -1.7).box(of(A.SANDSTONE, 0), 3.4, 1.4, 3.4, 0, 3, 0);
      for (const s of [-1, 1]) k.box(of(A.SANDSTONE, 0), 1.1, 2.6, 1.1, s * 0.9, 2, 1.7).box(of(A.SANDSTONE, 1), 1.1, 0.5, 1.7, s * 0.9, 1.1, 2.1).box(of(A.SANDSTONE, 1), 0.8, 0.6, 2.8, s * 1.7, 4, 0.2);
      k.add(of(A.SANDSTONE, 0), A.frustum(2.4, 3, 1.7, 1.2, 0, 3.6, -0.4)).box(of(A.SANDSTONE, 0), 1.5, 1.7, 1.5, 0, 7.4, -0.2).box(0x2a6a9a, 2.2, 1.9, 1.2, 0, 7.4, -0.6).box(0xf0c050, 2.3, 0.3, 1.7, 0, 8.4, -0.4);
      for (const s of [-1, 1]) k.pane(0x3a2a2a, 0.34, 0.2, s * 0.36, 7.6, 0.56);
      break;
    case 'camel':
      for (const [x, z, yaw, s] of [[-1.8, 0, 0.3, 1], [1.9, -0.8, -0.5, 0.9]] as const) k.at(x, 0, z, yaw, () => {
        const C = [0xc89a5e, 0xb8864c, 0xdab07a];
        k.add(C[0] ?? 0, stone(rng, 0, 1.5, 0.75, 0.62, 0.08).translate(0, 2.1, 0), stone(rng, 0, 0.62, 0.7, 0.5, 0.08).translate(0, 2.8, 0));
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(C[1] ?? 0, beam(a * 0.95, 1.9, b * 0.28, a * 0.95, 0, b * 0.3, 0.2));
        k.add(C[0] ?? 0, beam(1.2, 2.2, 0, 2, 1.9, 0, 0.42), beam(2, 1.9, 0, 2.3, 3.2, 0, 0.34)).box(C[2] ?? 0, 0.95, 0.42, 0.42, 2.7, 3.3, 0).add(C[1] ?? 0, beam(-1.4, 2.2, 0, -1.7, 1.2, 0, 0.1));
        k.box(0xb8402f, 1.5, 0.12, 1.3, 0, 2.55, 0).box(0x2a7a8a, 0.8, 0.7, 0.4, 0, 2.2, 0.72).box(0x2a7a8a, 0.8, 0.7, 0.4, 0, 2.2, -0.72);
      }, s);
      break;
    case 'westHouse': western(k, rng.range(6.4, 8), 7.4, [0x9a7a5a, 0xa86a48, 0x8a7a7a][rng.int(0, 2)] ?? 0x9a7a5a); k.at(4.4, 0, 3.8, 0, () => barrels(k, 3)); break;
    case 'wagonBit': k.at(0, 0, 0, rng.signed() * 0.6, () => wagon(k, rng.chance(0.6))); wheel(k, 2.6, 0.5, 1.6, 0.6); break;
    case 'barrelBit': barrels(k, 5); k.box(WOOD[2] ?? 0, 1.1, 0.9, 1, -1.3, 0.45, 0); break;
    case 'windmill': windpump(k, rng.range(8, 11)); k.add(0x8a8494, cyl(1.7, 1.7, 0.8, 2.6, 0.35, 1, 10)).add(0x4a90a8, cyl(1.55, 1.55, 0.06, 2.6, 0.74, 1, 10)); break;
    case 'tankTower': waterTower(k, rng.range(5, 7.4), 0x8a5a40); break;
    case 'corral': {
      const R0 = r * 0.86;
      fence(k, Array.from({ length: 9 }, (_, q) => [Math.cos((q / 8) * Math.PI * 1.8 + 1.9) * R0, Math.sin((q / 8) * Math.PI * 1.8 + 1.9) * R0 * 0.8] as const), 0x9a7050, gy);
      k.at(0, 0, 0, 0.5, () => {
        // A horse and some hay
        const C = 0x7a4a34;
        k.add(C, stone(rng, 0, 1.15, 0.58, 0.5, 0.06).translate(0, 1.5, 0), beam(0.8, 1.7, 0, 1.4, 2.5, 0, 0.44)).box(C, 0.8, 0.36, 0.34, 1.75, 2.55, 0).add(0x2a1e24, beam(-1, 1.7, 0, -1.4, 0.8, 0, 0.16), box(0.2, 0.7, 0.12).rotateZ(0.6).translate(1, 2.5, 0));
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(C, beam(a * 0.75, 1.3, b * 0.24, a * 0.8, 0, b * 0.24, 0.18));
      });
      for (let q = 0; q < 3; q++) k.add(0xe0b850, new THREE.CylinderGeometry(0.6, 0.6, 1, 9).rotateX(Math.PI / 2).translate(-2.4 + q * 1.25, 0.6, -2));
      break;
    }
    case 'skull': {
      const B = 0xf0e4cc;
      k.add(B, stone(rng, 0, 1.2, 0.95, 1.3, 0.1).translate(0, 1.1, 0), A.frustum(1.3, 1.6, 0.8, 0.6).rotateX(1.9).translate(0, 1, 0.8));
      for (const s of [-1, 1]) k.add(B, beam(s * 0.9, 1.6, -0.2, s * 2.3, 2, 0, 0.36), beam(s * 2.3, 2, 0, s * 2.9, 3.2, 0.2, 0.22)).box(0x3a2a2a, 0.5, 0.42, 0.2, s * 0.55, 1.25, 1.08);
      for (let q = 0; q < 5; q++) for (const s of [-1, 1]) k.add(B, beam(0, 1.3 - q * 0.08, -2 - q * 0.8, s * 1.3, 1.5 - q * 0.1, -2 - q * 0.8, 0.16), beam(s * 1.3, 1.5 - q * 0.1, -2 - q * 0.8, s * 1.1, 0, -2 - q * 0.8, 0.14));
      break;
    }
    case 'minecart': rails(k, r * 1.8, 0); k.at(-1.6, 0.24, 0, 0, () => oreCart(k, true)); k.at(1.8, 0.24, 0, 0, () => oreCart(k, false)); rocks(k, rock, 3, r * 1.4, 0.4, 0.9); break;
    case 'poles':
      for (let q = -1; q <= 1; q++) {
        const x = q * r * 0.9;
        const y = gy(x, 0);
        k.box(WOOD[1] ?? 0, 0.26, 7.4, 0.26, x, y + 3.6, 0).box(WOOD[1] ?? 0, 0.16, 0.2, 2.2, x, y + 6.8, 0).box(0x3a6a8a, 0.16, 0.3, 0.16, x, y + 7, 0.9).box(0x3a6a8a, 0.16, 0.3, 0.16, x, y + 7, -0.9);
        if (q < 1) for (const z of [-0.9, 0.9]) k.add(0x2a2430, beam(x, y + 7.1, z, x + r * 0.45, (y + gy(x + r * 0.9, 0)) / 2 + 6.3, z, 0.05), beam(x + r * 0.45, (y + gy(x + r * 0.9, 0)) / 2 + 6.3, z, x + r * 0.9, gy(x + r * 0.9, 0) + 7.1, z, 0.05));
      }
      break;
    case 'tentRow':
      k.at(-2.4, 0, -0.6, 0.2, () => tent(k, 4, 4, 2.8, 0xb8402f));
      k.at(2.5, 0, -1, -0.3, () => tent(k, 3.6, 3.6, 2.5, 0x2a7a8a));
      k.at(0.4, 0, 2.6, 0, () => campfire(k));
      k.box(0xc8683a, 2.4, 0.06, 1.6, -1.6, 0.05, 2.4);
      break;
    case 'redRock': rocks(k, rock, 6, r, 1.8, 3.6); break;
    case 'cactusPatch':
      for (let q = 0; q < 5; q++) {
        const [x, z, h] = [Math.cos(q * 2.4) * r * 0.55, Math.sin(q * 2.4) * r * 0.5, rng.range(1.8, 4.6)];
        k.add(of([0x4a8a50, 0x5a9a58, 0x3f7a48], q), cyl(0.34, 0.4, h, x, h / 2, z, 7), stone(rng, 0, 0.36, 0.3, 0.36, 0.05).translate(x, h, z));
        for (const s of [-1, 1]) if (h > 2.6) k.add(0x4a8a50, beam(x, h * 0.45, z, x + s * 0.95, h * 0.5, z, 0.34), beam(x + s * 0.95, h * 0.5, z, x + s * 0.95, h * 0.78, z, 0.32));
        k.add(0xff6a8a, stone(rng, 0, 0.2, 0.16, 0.2, 0.1).translate(x, h + 0.32, z));
      }
      rocks(k, rock, 3, r * 1.2, 0.4, 0.8);
      break;
    // ---- the north
    case 'iceShards': for (let q = 0; q < 8; q++) shard(k, Math.cos(q * 2.4) * r * 0.55, -0.4, Math.sin(q * 2.4) * r * 0.45, rng.range(1.6, q ? 5.4 : 8), rng.range(0.4, 0.95), rng.signed() * 0.3, rng.float() * 6); k.glow(0, 2, 1, 4, 0x6ad0ff, 0.4); break;
    case 'iglooBit': igloo(k, rng.range(2.6, 3.2)); k.at(3.8, 0, 1.6, 0.6, () => sled(k)); break;
    case 'cabinSnow': k.snow = true; cabin(k, 7.4, 6, 0x8a5a40, 0x5a4a5a); k.at(5, 0, 0.6, 0, () => logPile(k, 4, 2.4)); break;
    case 'sledBit': sled(k); k.at(1.4, 0, -1.2, 1.4, () => sled(k)); for (let q = 0; q < 3; q++) k.box(of([0xd8483a, 0x3a7ab8, 0xf0b040], q), 0.8, 0.7, 0.7, -1.8 + q * 0.5, 0.35 + (q === 1 ? 0.7 : 0), 1.2); break;
    case 'snowman':
      k.add(SNOW, stone(rng, 1, 1.2, 1.1, 1.2, 0.03).translate(0, 0.9, 0), stone(rng, 1, 0.86, 0.82, 0.86, 0.03).translate(0, 2.4, 0), stone(rng, 1, 0.6, 0.58, 0.6, 0.03).translate(0, 3.5, 0)).add(0xff8a3a, cone(0.12, 0.8, 0, 0, 0, 5).rotateX(Math.PI / 2).translate(0, 3.5, 0.9)).add(0xd8483a, new THREE.TorusGeometry(0.56, 0.16, 5, 10).rotateX(Math.PI / 2).translate(0, 3, 0));
      for (const s of [-1, 1]) k.box(0x2a2440, 0.12, 0.12, 0.1, s * 0.22, 3.7, 0.55).add(0x6a4a3a, beam(s * 0.8, 2.6, 0, s * 1.7, 3.2, 0.2, 0.1));
      k.add(0x2a2440, cyl(0.62, 0.62, 0.08, 0, 4, 0, 9), cyl(0.4, 0.42, 0.7, 0, 4.35, 0, 9));
      break;
    case 'flagLine':
      for (let q = -2; q <= 2; q++) k.flag(q * r * 0.42, 4 + (q % 2) * 0.4, 0, 1.3, of([0xd8483a, 0xf0b040, 0x3a8ad8, 0xf4f4ff], q + 2), 4.2);
      for (let q = -2; q < 2; q++) k.add(0x4a4460, beam(q * r * 0.42, 3.4, 0, (q + 1) * r * 0.42, 3.4, 0, 0.05));
      break;
    case 'lanternPost': k.box(0x5a4038, 0.24, 4.2, 0.24, 0, 2, 0).box(0x5a4038, 1.1, 0.16, 0.16, 0.45, 4, 0).shine(0xffd080, box(0.44, 0.6, 0.44, 0.85, 3.4, 0)).box(SNOW, 0.62, 0.14, 0.62, 0.85, 3.78, 0).glow(0.85, 3.4, 0, 3.4, 0xffb860, 0.9); break;
    case 'bearSmall':
      // A little brother of the great bears, sitting
      k.at(0, 0, 0, rng.signed() * 0.3, () => {
        const C = [0x8c9ac8, 0x7a88b4, 0x9aa8d4];
        k.add(0x6a78a4, stone(rng, 0, 3, 0.9, 2.6, 0.14).translate(0, 0.1, 0)).add(C[0] ?? 0, stone(rng, 0, 1.7, 1.9, 1.5, 0.05).translate(0, 2.3, 0)).add(C[2] ?? 0, stone(rng, 0, 1, 1.3, 0.5, 0.05).translate(0, 2.2, 1.2)).add(C[0] ?? 0, stone(rng, 0, 1.15, 1.05, 1.05, 0.05).translate(0, 4.6, 0.2)).box(C[2] ?? 0, 0.8, 0.6, 0.8, 0, 4.35, 1.2).box(0x2a3050, 0.36, 0.26, 0.2, 0, 4.6, 1.62);
        for (const s of [-1, 1]) k.add(C[1] ?? 0, stone(rng, 0, 0.36, 0.36, 0.24, 0.05).translate(s * 0.8, 5.5, 0.1), beam(s * 1.3, 3.2, 0.3, s * 1.3, 1.2, 1.3, 0.8), stone(rng, 0, 0.75, 0.6, 1.2, 0.05).translate(s * 1.3, 0.9, 1.5)).shine(0x9ae8ff, box(0.18, 0.18, 0.1, s * 0.4, 4.9, 1.16));
        k.add(SNOW, stone(rng, 0, 0.95, 0.24, 0.85, 0.1).translate(0, 5.6, 0.1));
      });
      break;
    case 'iceBlockWall':
      for (let q = 0; q < 7; q++) {
        const h = 1 + ((q * 7) % 4);
        for (let y = 0; y < h; y++) k.box(of(ICE, q + y), 1.5, 1.1, 1.3, (q - 3) * 1.55 + (y % 2) * 0.2, 0.5 + y * 1.1, rng.signed() * 0.12);
        k.box(SNOW, 1.5, 0.24, 1.3, (q - 3) * 1.55, h * 1.1 + 0.05, 0);
      }
      break;
    case 'snowDriftRock': rocks(k, ROCKS['snow'] ?? rock, 5, r, 1.5, 3, SNOW); break;
    case 'baseBox':
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0x4a5070, 0.24, 2, 0.24, a * 2.8, 0.8, b * 1.2);
      k.box(rng.pick([0xe0503a, 0xf0a030, 0xe8ecf4]), 7, 2.8, 3.2, 0, 3, 0).box(SNOW, 6.6, 0.3, 2.9, 0, 4.5, 0).box(0x3a4060, 7.1, 0.3, 3.3, 0, 1.9, 0);
      for (let q = 0; q < 3; q++) k.pane(0xffe8b0, 1.1, 0.8, (q - 1) * 2, 3.2, 1.63, 0, rng.chance(0.8));
      k.add(0x8a90b0, beam(2.8, 4.4, 0, 2.8, 7.6, 0, 0.12)).add(0xf4f6ff, new THREE.SphereGeometry(0.9, 9, 4, 0, 6.3, 0, 1).rotateX(-2.2).translate(-2, 5.4, 0.5));
      break;
    case 'fishRack':
      for (const s of [-1, 1]) k.add(WOOD[0] ?? 0, beam(s * 2.4, 0, -0.8, s * 2, 2.8, 0, 0.16), beam(s * 2.4, 0, 0.8, s * 2, 2.8, 0, 0.16));
      k.add(WOOD[0] ?? 0, beam(-2.7, 2.7, 0, 2.7, 2.7, 0, 0.14));
      for (let q = 0; q < 8; q++) k.add(q % 2 ? 0xe8906a : 0xb8c4d8, cone(0.18, 1.1, 0, 0, 0, 4).rotateX(Math.PI).translate((q - 3.5) * 0.56, 2.1, 0));
      break;
    case 'frozenTree':
      k.add(0x8aa8d8, beam(0, -0.3, 0, 0.3, 4.4, 0, 0.5));
      for (let q = 0; q < 6; q++) {
        const a = q * 1.05;
        const y = 2 + q * 0.42;
        k.add(of(ICE, q), beam(0.15, y, 0, Math.cos(a) * 1.9, y + 1.5, Math.sin(a) * 1.9, 0.2), beam(Math.cos(a) * 1.2, y + 1, Math.sin(a) * 1.2, Math.cos(a + 0.5) * 2.2, y + 1, Math.sin(a + 0.5) * 2.2, 0.12));
        for (let e = 0; e < 2; e++) k.add(ICE[3] ?? 0, cone(0.12, 0.9, 0, 0, 0, 4).rotateX(Math.PI).translate(Math.cos(a) * (1.1 + e * 0.7), y + 0.5 + e * 0.6, Math.sin(a) * (1.1 + e * 0.7)));
      }
      break;
    default:
      if (!cityProp(k, kind, r, gy) && !caveProp(k, kind, r, gy) && !coastProp(k, kind, r, gy)) hotProp(k, kind, r, gy);
  }
}

/** @param half middle of the road to a foot; `feet` ground at the left (+X) and right foot. */
export function buildOver(k: Kit, kind: OverKind, half: number, feet: readonly [number, number], biome: string): void {
  const rng = k.rng;
  const F = [[1, feet[0]], [-1, feet[1]]] as const;
  const rock = ROCKS[biome] ?? ROCKS['forest'] ?? [];
  /** A row of boulders along an arch from foot to foot, clear of the road by `h` in the middle. */
  const arc = (tone: readonly number[], h: number, thick: number, n: number, each?: (x: number, y: number, s: number, q: number) => void): void => {
    for (let q = 0; q < n; q++) {
      const a = Math.PI * (q / (n - 1));
      const c = Math.cos(a);
      const x = c * (half + thick * 0.4);
      // Steep legs, flat top: room for the road and its jumps
      const y = (h + thick) * Math.sin(a) ** 0.55 + (c > 0 ? feet[0] : feet[1]) * Math.abs(c) ** 3;
      const s = thick * (1 + 0.55 * Math.abs(c)) * rng.range(0.9, 1.15);
      k.add(of(tone, q * 3 + (q >> 1)), stone(rng, 0, s * 1.5, s, s * 1.25, 0.14).translate(x, y, rng.signed() * 0.7));
      each?.(x, y, s, q);
    }
  };
  switch (kind) {
    case 'templeGate': {
      const S0 = A.OLDSTONE;
      for (const [s, y] of F) {
        k.add(of(S0, 0), A.frustum(5.4, 14.6 - y, 5, 0.82, s * half, y - 1.6, 0)).add(of(S0, 1), A.frustum(6.4, 2.6, 6, 0.92, s * half, y - 1.6, 0));
        for (const [yy, c] of [[4, 0xc8402f], [8, 0x2f9a8a], [11.4, 0xe0a030]] as const) k.box(c, 5.1 - yy * 0.06, 0.5, 4.8 - yy * 0.06, s * half, yy, 0);
        for (const z of [-1, 1]) k.at(s * half, 5.8, z * 2.4, z > 0 ? 0 : Math.PI, () => A.sunStone(k, 0, 0, 0, 1.1));
        A.brazier(k, s * (half - 1), y, 4, 1.3);
        A.vines(k, s * (half - 1.4), 12.8, 2.3, 2.4, 3.4);
      }
      k.box(of(S0, 2), half * 2 + 3.4, 2.1, 4.4, 0, 13.6, 0).box(0xc8402f, half * 2 + 4, 0.6, 5, 0, 14.9, 0).box(of(S0, 0), half * 1.2, 1.6, 3.8, 0, 16, 0);
      for (const z of [-1, 1]) k.at(0, 14.4, z * 2.5, z > 0 ? 0 : Math.PI, () => {
        A.sunStone(k, 0, 0, 0, 2.3);
        for (let q = 0; q < 9; q++) k.add([0x2f9a8a, 0xe0a030, 0xc8402f][q % 3] ?? 0, box(0.8, 2.6, 0.3).translate(0, 3.2, 0).rotateZ((q - 4) * 0.24).translate(0, 0, -0.4));
      });
      for (let q = 0; q < 5; q++) A.vines(k, (q - 2) * half * 0.36, 12.6, 2.2, 2.2, rng.range(1.4, 2.6));
      break;
    }
    case 'ruinArch': {
      const S0 = A.OLDSTONE;
      for (const [s, y] of F) for (let q = 0; q < 5; q++) k.box(of(S0, q), 4 - q * 0.22 + rng.signed() * 0.2, 2.6, 3.8 - q * 0.1, s * (half - q * 0.3), y + q * 2.5 + 0.4, rng.signed() * 0.14);
      const n = 13;
      for (let q = 0; q < n; q++) {
        const a = Math.PI * ((q + 0.5) / n);
        // Each stone along the curve, a little uneven
        const [tx, ty] = [-Math.sin(a) * (half - 1.4), Math.cos(a) * 4.4];
        k.add(of(S0, q), box((Math.hypot(tx, ty) * Math.PI) / n + 0.5, 2.5, 3.5 + (q % 2) * 0.3).rotateZ(Math.atan2(ty, tx) + rng.signed() * 0.03).translate(Math.cos(a) * (half - 1.4), 11.6 + Math.sin(a) * 4.4, 0));
      }
      for (let q = 0; q < 7; q++) A.vines(k, (q - 3) * half * 0.27, 13.4 - Math.abs(q - 3) * 0.5, q % 2 ? 1.8 : -1.8, 2, rng.range(1.2, 2.4));
      for (const [s, y] of F) k.add(of(MOSS, 0), stone(rng, 0, 3, 0.6, 2.4, 0.14).translate(s * (half + 0.4), y + 13.2, 0));
      break;
    }
    case 'rootArch':
      // Two giants whose branches have grown together
      for (const [s, y] of F) {
        k.add(WOOD[1] ?? 0, cyl(1.7, 2.7, 9, s * (half + 1), y + 3.8, 0, 8)).add(WOOD[0] ?? 0, beam(s * (half + 1), y + 7.6, 0, s * half * 0.62, 13, 0.6, 2.2), beam(s * half * 0.62, 13, 0.6, 0, 14.8, -0.4, 1.7), beam(s * (half + 1), y + 7.6, 0, s * (half + 5), y + 14, -2, 1.7), beam(s * half * 0.6, 13, 0.6, s * half * 0.5, 17.6, 2, 1.1));
        for (let q = 0; q < 5; q++) k.add(of(WOOD, q), beam(s * (half + 1), y + 2.2, 0, s * (half + 1) + Math.cos(q * 1.26) * 3.8, y - 0.6, Math.sin(q * 1.26) * 3.8, 0.8));
        for (const [x, yy, z, w] of [[half + 5, y + 16, -2, 5.6], [half * 0.5, 18.4, 2, 5], [half + 0.6, y + 13.6, 2.6, 3.8]] as const) k.add(of(MOSS, Math.round(w)), stone(rng, 1, w, w * 0.42, w * 0.9, 0.14).translate(s * x, yy, z));
      }
      k.add(MOSS[0] ?? 0, stone(rng, 1, 4.6, 1.6, 4, 0.14).translate(0, 16.4, -0.6));
      for (let q = 0; q < 9; q++) A.vines(k, (q - 4) * half * 0.2, 13.6 + 0.8 * Math.cos((q - 4) * 0.4), q % 2 ? 0.8 : -0.8, 1.1, rng.range(1.2, 3));
      break;
    case 'ropeBridge': {
      const H = 14.6;
      for (const [s, y] of F) {
        for (const z of [-1.2, 1.2]) k.add(WOOD[1] ?? 0, cyl(0.3, 0.4, H + 3 - y, s * half, (H + 3 + y) / 2, z, 6));
        k.box(WOOD[2] ?? 0, 3.6, 0.3, 3.6, s * (half + 1), H - 0.2, 0).add(0xc8a860, cone(3.2, 2.2, s * (half + 1), H + 4, 0, 4));
        for (let q = 0; q < 12; q++) k.box(WOOD[2] ?? 0, 0.16, 0.14, 1.5, s * (half + 2.8), y + q * (H - y) / 12, 0);
        for (const z of [-0.8, 0.8]) k.add(WOOD[0] ?? 0, beam(s * (half + 2.8), y, z, s * (half + 2.8), H, z, 0.2));
      }
      const n = 22;
      const at = (q: number): number => H - 1.7 * (1 - ((2 * q) / n - 1) ** 2);
      for (let q = 0; q < n; q++) {
        const [x0, x1] = [(q / n - 0.5) * half * 2, ((q + 1) / n - 0.5) * half * 2];
        if (q % 7 !== 3) k.box(of(WOOD, q), ((half * 2) / n) * 0.8, 0.16, 2.2, (x0 + x1) / 2, (at(q) + at(q + 1)) / 2, 0);
        for (const z of [-1.1, 1.1]) k.add(0xc8b088, beam(x0, at(q) + 1.4, z, x1, at(q + 1) + 1.4, z, 0.12), beam(x0, at(q), z, x0, at(q) + 1.4, z, 0.08));
      }
      break;
    }
    case 'logGantry':
      for (const [s, y] of F) {
        k.add(WOOD[0] ?? 0, beam(s * half, y - 1, -2.4, s * half, 12, 0, 0.7), beam(s * half, y - 1, 2.4, s * half, 12, 0, 0.7), beam(s * half, 8.6, 0, s * (half - 3.4), 11.6, 0, 0.5)).box(WOOD[1] ?? 0, 0.5, 0.5, 3.4, s * half, 4.4, 0);
        k.at(s * (half + 5), y, 0, 0, () => logPile(k, 5, 6));
      }
      k.add(WOOD[2] ?? 0, cyl(0.55, 0.6, half * 2 + 3, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(0, 12, 0), cyl(0.45, 0.5, half * 2 + 1, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(0, 13.1, 0));
      for (const q of [-1, 0, 1]) k.add(0xc8b088, beam(q * 5, 12, 0, q * 5, 10.6, 0, 0.1)).add(q ? 0xe0a040 : 0xd8483a, box(3.6, 1.1, 0.16, q * 5, 10.3, 0));
      break;
    case 'rockArch':
      arc(rock, 12.6, 2.7, 23, (x, y, s, q) => {
        if (biome === 'snow') k.add(SNOW, stone(rng, 0, s * 1.2, 0.7, s * 1.1, 0.1).translate(x, y + s * 0.9, 0));
        else if (biome === 'forest' && q % 2) k.add(of(MOSS, q), stone(rng, 0, s * 1.1, 0.5, s, 0.1).translate(x, y + s * 0.9, 0));
      });
      for (const [s, y] of F) k.at(s * (half + 5), y, 0, 0, () => rocks(k, rock, 5, 5, 1.4, 2.8));
      break;
    case 'trestle': {
      // A timber railway bridge, and the train is on it
      const H = 13.4;
      const W0 = half + 20;
      for (let q = -3; q <= 3; q++) {
        if (Math.abs(q) < 2) continue;
        const x = Math.sign(q) * (half + (Math.abs(q) - 2) * 9.4 + 1);
        const y = q > 0 ? feet[0] : feet[1];
        for (const z of [-1, 1]) k.add(WOOD[1] ?? 0, beam(x, y - 5, z * 3.4, x, H - 1, z * 1.4, 0.6));
        for (const yy of [2.5, 6.5, 10.5]) k.box(WOOD[0] ?? 0, 0.4, 0.4, 6.6 - yy * 0.35, x, yy, 0);
        k.add(WOOD[2] ?? 0, beam(x, 1.4, -2.8, x, 9.6, 2, 0.34), beam(x, 1.4, 2.8, x, 9.6, -2, 0.34));
        if (Math.abs(q) < 3) for (const z of [-1.5, 1.5]) k.add(WOOD[0] ?? 0, beam(x, 6, z, x + Math.sign(q) * 9.4, 11.6, z, 0.36), beam(x, 9, z, x - Math.sign(q) * 5, H - 1, z, 0.44));
      }
      k.box(WOOD[1] ?? 0, W0 * 2, 1.1, 0.7, 0, H - 0.8, -1.3).box(WOOD[1] ?? 0, W0 * 2, 1.1, 0.7, 0, H - 0.8, 1.3).box(WOOD[2] ?? 0, W0 * 2, 0.24, 4.2, 0, H - 0.2, 0);
      k.at(0, H, 0, 0, () => rails(k, W0 * 2, 0));
      k.at(7, H + 0.3, 0, 0, () => locomotive(k));
      for (let q = 0; q < 3; q++) k.at(-2.6 - q * 8, H + 0.3, 0, 0, () => railCar(k, [0x8a4a3a, 0xc8a050, 0x3a6a5a][q] ?? 0x8a4a3a, q === 1));
      break;
    }
    case 'sandGate':
      for (const [s, y] of F) {
        k.add(of(A.SANDSTONE, 0), A.frustum(8, 17 - y, 6, 0.78, s * (half + 1.4), y - 1.6, 0)).box(0x2a6a9a, 6.8, 0.8, 5.2, s * (half + 1.4), 15.4, 0).box(0xf0c050, 7.4, 0.5, 5.6, s * (half + 1.4), 16.2, 0);
        for (const z of [-1, 1]) for (let q = 0; q < 3; q++) k.box([0xb8503a, 0x2a6a9a, 0x3a8a5a][q] ?? 0, 1, 1.8, 0.2, s * (half + 1.4) + (q - 1) * 1.8, 6.4, z * 2.75);
        A.brazier(k, s * (half - 1.4), y, 3.4, 1.3);
      }
      k.box(of(A.SANDSTONE, 2), half * 2, 2.4, 4.4, 0, 14, 0).box(0x2a6a9a, half * 2, 0.6, 4.7, 0, 15.4, 0);
      for (const z of [-1, 1]) {
        k.add(0xf0c050, new THREE.CylinderGeometry(1.5, 1.5, 0.3, 14).rotateX(Math.PI / 2).translate(0, 14.2, z * 2.4));
        for (const s of [-1, 1]) for (let q = 0; q < 3; q++) k.add([0x2a6a9a, 0xb8503a, 0xf0c050][q] ?? 0, box(4.6 - q * 0.8, 0.5, 0.24).rotateZ(s * (0.14 + q * 0.1)).translate(s * (4 - q * 0.3), 14.6 - q * 0.55, z * 2.32));
      }
      break;
    case 'bones':
      // Ribs of something very large and very long ago
      for (let q = 0; q < 5; q++) {
        const z = (q - 2) * 6.4;
        const h = 14.6 - Math.abs(q - 2) * 0.7;
        for (const [s, y] of F) {
          const p = [[half + 0.6, y - 1], [half + 0.8, 6.4], [half * 0.76, 11.4], [half * 0.34, h], [0.4, h + 0.7]] as const;
          for (let e = 0; e < 4; e++) k.add(e % 2 ? 0xe4d6ba : 0xf0e4cc, beam(s * (p[e]?.[0] ?? 0), p[e]?.[1] ?? 0, z, s * (p[e + 1]?.[0] ?? 0), p[e + 1]?.[1] ?? 0, z, 1.25 - e * 0.13));
        }
        k.add(0xe4d6ba, stone(rng, 0, 1.3, 1.1, 1.9, 0.1).translate(0, h + 0.9, z));
        k.add(0xf0e4cc, beam(0, h + 1.4, z, 0, h + 3.4, z - 0.6, 0.7));
      }
      for (let q = 0; q < 4; q++) k.add(0xe4d6ba, cyl(0.55, 0.55, 6.6, 0, 0, 0, 7).rotateX(Math.PI / 2).translate(0, 14.6, (q - 1.5) * 6.4));
      break;
    case 'wireLine':
      for (const [s, y] of F) k.box(WOOD[1] ?? 0, 0.34, 13 - y, 0.34, s * half, (13 + y) / 2, 0).box(WOOD[1] ?? 0, 0.24, 0.24, 2.6, s * half, 12.2, 0);
      for (const z of [-1.1, 1.1]) for (let q = 0; q < 8; q++) {
        const f = (v: number): number => 12.3 - 1.5 * (1 - ((2 * v) / 8 - 1) ** 2);
        k.add(0x2a2430, beam((q / 8 - 0.5) * half * 2, f(q), z, ((q + 1) / 8 - 0.5) * half * 2, f(q + 1), z, 0.07));
      }
      for (let q = -2; q <= 2; q++) k.add(of([0xd8483a, 0xf0b040, 0x2a8a8a], q + 2), box(1.3, 1.5, 0.06, q * 4, 10.1, 1.1));
      break;
    case 'iceSpan':
      arc(ICE, 12, 2.4, 25, (x, y, s, q) => {
        k.add(SNOW, stone(rng, 0, s * 1.15, 0.6, s * 1.1, 0.1).translate(x, y + s * 0.86, 0));
        if (q > 5 && q < 19 && q % 2) for (let e = 0; e < 2; e++) k.add(ICE[3] ?? 0, cone(0.3, rng.range(1, 2), 0, 0, 0, 5).rotateX(Math.PI).translate(x + rng.signed(), y - s - 0.5, rng.signed() * 1.6));
      });
      for (const [s, y] of F) for (let q = 0; q < 5; q++) shard(k, s * (half + 3 + rng.float() * 5), y - 0.5, rng.signed() * 5, rng.range(3, 8), rng.range(0.6, 1.2), rng.signed() * 0.25, q);
      break;
    case 'snowPines':
      // Heavy branches leaning in over the road
      for (const [s, y] of F) for (const z of [-4, 3]) {
        k.add(0x5a4440, beam(s * (half + 2), y - 0.6, z, s * (half - 3.4), 15.4, z, 0.9));
        for (let q = 0; q < 5; q++) {
          const f = 0.3 + q * 0.17;
          const w = 4.4 - q * 0.72;
          k.at(s * (half + 2 - 5.4 * f), y + (15.4 - y) * f, z, 0, () => k.add(0x3f6a5c, new THREE.ConeGeometry(w, 2.8, 7).rotateZ(s * 0.32)).add(SNOW, new THREE.ConeGeometry(w * 0.82, 1.7, 7).translate(0, 0.8, 0).rotateZ(s * 0.32)));
        }
      }
      break;
    case 'cableLine':
      for (const [s, y] of F) {
        for (const z of [-1, 1]) k.add(0x4a5070, beam(s * (half + 2), y - 1, z * 2.2, s * (half + 2), 19, z * 0.6, 0.5));
        k.box(0x4a5070, 0.7, 0.7, 7, s * (half + 2), 19, 0);
      }
      for (const z of [-3, 3]) k.add(0x2a3048, beam(-half - 2, 18.8, z, half + 2, 18.8, z, 0.12));
      for (const [z, c, sp] of [[-3, 0xe0503a, 2.4], [3, 0x3a8ad8, 3]] as const) k.move('cable', z > 0 ? half + 2 : -half - 2, 18.8, z, sp, 0, [[box(0.14, 2.6, 0.14, 0, -1.3, 0), 0x2a3048], [box(3, 2.2, 2.2, 0, -3.6, 0), c], [box(3.04, 0.9, 2.24, 0, -3.3, 0), 0x9ad8ff], [box(3.1, 0.24, 2.3, 0, -2.5, 0), SNOW]], { way: new THREE.Vector3(z > 0 ? -half * 2 - 4 : half * 2 + 4, 0, 0) });
      break;
    case 'lampString':
      for (const [s, y] of F) k.box(WOOD[1] ?? 0, 0.36, 12 - y, 0.36, s * half, (12 + y) / 2, 0).box(SNOW, 0.6, 0.2, 0.6, s * half, 12.1, 0);
      for (let q = 0; q < 14; q++) {
        const f = (v: number): number => 11.8 - 2 * (1 - ((2 * v) / 14 - 1) ** 2);
        const x = (q / 14 - 0.5) * half * 2;
        k.add(0x2a2430, beam(x, f(q), 0, x + (half * 2) / 14, f(q + 1), 0, 0.07));
        if (q) k.shine(of([0xffd070, 0xff6a5a, 0x7ad8ff, 0xa0ff9a], q), box(0.42, 0.56, 0.42, x, f(q) - 0.4, 0)).glow(x, f(q) - 0.4, 0, 1.9, of([0xffc060, 0xff6a5a, 0x5ac0ff, 0x80ff80], q), 0.5);
      }
      break;
    default:
      if (!cityOver(k, kind, half, feet) && !caveOver(k, kind, half, feet) && !coastOver(k, kind, half, feet)) hotOver(k, kind, half, feet);
  }
}
