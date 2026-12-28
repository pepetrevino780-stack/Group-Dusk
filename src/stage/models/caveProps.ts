// Beside and over the roads under the ground (wayside.ts). Every maker returns false when the kind is not its own.
import * as THREE from 'three';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';
import { DARK, ROCK, STEEL, WOOD, crystal, metroCar, mushroomTall, of } from './cave';
import { barrels, oreCart, rails } from './frontier';

const lamp = (k: Kit, x: number, y: number, z: number, c = 0xffc870, size = 4.4): void => void k.shine(c, box(0.42, 0.56, 0.42, x, y, z)).glow(x, y, z, size, c, 0.9);

export function caveProp(k: Kit, kind: string, r: number, _gy: GroundAt): boolean {
  const rng = k.rng;
  switch (kind) {
    case 'crystalsBlue':
    case 'crystalsPink': {
      const [a, b, c] = kind === 'crystalsBlue' ? [0x2a8af0, 0x4ad0ff, 0xd8faff] : [0x9a3af0, 0xf06aff, 0xffe0ff];
      for (let q = 0; q < 6; q++) crystal(k, Math.cos(q * 2.4) * r * 0.3 * Math.sqrt(q), -0.5, Math.sin(q * 2.4) * r * 0.25 * Math.sqrt(q), rng.range(2.4, q ? 5.4 : 8), rng.range(0.5, 0.95), q ? rng.range(0.1, 0.4) : 0.05, -q * 2.4, q % 2 ? a : b, c);
      k.glow(0, 3.4, 1.4, 8, b, 0.7);
      break;
    }
    case 'shrooms': for (let q = 0; q < 4; q++) mushroomTall(k, Math.cos(q * 2.4) * q * 1.3, Math.sin(q * 2.4) * q * 1.1, rng.range(2.6, q ? 5 : 7.4), of([0x5a3a9a, 0x3a5aa8, 0x8a3a8a], q), of([0xff5ae0, 0x4ae8e0, 0xffa04a], q)); break;
    case 'dripPair':
      for (const s of [-1, 1]) {
        const h = rng.range(5, 10);
        let y = -0.6;
        for (let e = 0; e < 5; e++) {
          const w = 1.5 * (1 - e / 6.4);
          k.add(of([0xb89a88, 0xa08478, 0xd0b4a0], e), new THREE.CylinderGeometry(w * 0.8, w * (e % 2 ? 0.95 : 1.12), h / 5 + 0.05, 7).translate(s * r * 0.45, y + h / 10, s * 0.8));
          y += h / 5;
        }
        k.add(0xd0b4a0, cone(0.34, 1.4, s * r * 0.45, y + 0.5, s * 0.8, 6));
      }
      break;
    case 'poolGlow':
      k.add(of(ROCK, 1), cyl(r * 0.9, r, 0.8, 0, 0.2, 0, 12)).shine(0x4ae0e8, new THREE.CircleGeometry(r * 0.78, 12).rotateX(-Math.PI / 2).translate(0, 0.64, 0)).glow(0, 1, 0, r * 1.4, 0x4ae0e8, 0.55);
      for (let q = 0; q < 7; q++) k.add(of(ROCK, q), stone(rng, 0, 0.9, 0.7, 0.8, 0.2).translate(Math.cos(q * 0.9) * r * 0.86, 0.6, Math.sin(q * 0.9) * r * 0.86));
      break;
    case 'mineProps':
      for (const s of [-1, 1]) k.box(WOOD[0] ?? 0, 0.6, 5.4, 0.6, s * 2.6, 2.6, 0).add(WOOD[1] ?? 0, beam(s * 2.6, 3.8, 0, s * 1.2, 5.2, 0, 0.4));
      k.box(WOOD[2] ?? 0, 6.6, 0.7, 0.8, 0, 5.5, 0).pane(0x0c0a12, 5, 5, 0, 2.5, -0.3);
      lamp(k, 0, 4.7, 0.6);
      k.at(-3.8, 0, 1.4, 0, () => barrels(k, 4));
      k.at(3.4, 0, 1.6, 0.3, () => oreCart(k, true));
      break;
    case 'cartTrack': rails(k, r * 1.8, 0); k.at(-2.2, 0.24, 0, 0, () => oreCart(k, rng.chance(0.5))); k.at(1.6, 0.24, 0, 0, () => oreCart(k, rng.chance(0.5))); lamp(k, r * 0.6, 2.2, -1); k.box(WOOD[1] ?? 0, 0.24, 2.4, 0.24, r * 0.6, 1.1, -1); break;
    case 'drill':
      k.box(0xe0a030, 4.4, 1.6, 2.4, -0.6, 1.4, 0).box(DARK, 4.8, 0.9, 2.8, -0.6, 0.5, 0).box(0xe0a030, 1.6, 1.4, 2, -1.8, 2.8, 0).pane(0x9ad0e0, 1.4, 0.9, -1.8, 2.9, 1.02, 0, true);
      k.add(STEEL, new THREE.ConeGeometry(1.5, 3.4, 9).rotateZ(-Math.PI / 2).translate(3.4, 1.6, 0));
      for (let q = 0; q < 4; q++) k.add(0x4a4e5c, new THREE.TorusGeometry(1.4 - q * 0.32, 0.16, 4, 9).rotateY(Math.PI / 2).translate(2 + q * 0.7, 1.6, 0));
      lamp(k, -1, 3.9, 0, 0xfff0c0);
      break;
    case 'crates': for (let q = 0; q < 6; q++) k.box(of(WOOD, q), 1.5, 1.4, 1.5, (q % 3) * 1.7 - 1.7, 0.7 + (q > 2 ? 1.4 : 0) * (q % 3 === 1 ? 1 : 0) + (q > 2 && q % 3 !== 1 ? 0 : 0), q > 2 && q % 3 !== 1 ? -1.8 : 0); lamp(k, 0, 3.2, 0.2); break;
    case 'metroWagon': k.at(0, 0.3, 0, 0, () => metroCar(k, r * 1.7, rng.pick([0x3a8ab0, 0xd8563a, 0x4aa07a]), true)); rails(k, r * 2, 0); break;
    case 'tilePanel': k.box(0xd8dce4, r * 1.8, 5, 0.5, 0, 2.4, 0).box(0x3a8ab0, r * 1.8, 0.7, 0.6, 0, 3.4, 0).sign('EXIT', 3.2, 0.8, -r * 0.4, 4.4, 0.4).pane(0xffe8b0, 3, 2, r * 0.35, 1.9, 0.3, 0, true).glow(r * 0.35, 2.4, 1.2, 4.4, 0xffe0a0, 0.6); break;
    case 'signalRed': k.box(DARK, 0.2, 4.4, 0.2, 0, 2.2, 0).box(DARK, 0.8, 1.9, 0.5, 0, 4.4, 0).shine(0xff4a3a, box(0.44, 0.44, 0.1, 0, 4.9, 0.28)).shine(0x5affa0, box(0.44, 0.44, 0.1, 0, 4, 0.28)).glow(0, 4.9, 0.6, 3.6, 0xff4a3a, 0.8); break;
    case 'brickNiche': {
      const B = [0x8a4e40, 0x7a4438, 0x9a5a48];
      k.box(B[0] ?? 0, r * 1.9, 6.6, 1.6, 0, 3, -1).pane(0x100c14, 3.6, 3.4, 0, 1.7, -0.17).add(0x100c14, new THREE.CircleGeometry(1.8, 10, 0, Math.PI).translate(0, 3.4, -0.17));
      for (let q = 0; q < 9; q++) k.add(of(B, q), box(0.9, 0.8, 0.5).rotateZ((q / 8) * Math.PI - Math.PI / 2).translate(Math.cos((q / 8) * Math.PI) * 2.1, 3.4 + Math.sin((q / 8) * Math.PI) * 2.1, 0));
      for (let q = 0; q < 6; q++) k.box(0x6a3a30, r * 1.92, 0.1, 1.64, 0, 0.8 + q, -1);
      lamp(k, 3.2, 3.6, 0.2);
      break;
    }
    case 'lavaPool':
      k.add(0x2a1e24, cyl(r * 0.94, r * 1.06, 0.9, 0, 0.1, 0, 11)).shine(0xff7a1a, new THREE.CircleGeometry(r * 0.8, 11).rotateX(-Math.PI / 2).translate(0, 0.58, 0)).shine(0xffd05a, new THREE.CircleGeometry(r * 0.42, 7).rotateX(-Math.PI / 2).translate(r * 0.1, 0.62, 0));
      for (let q = 0; q < 8; q++) k.add(of([0x2a1e24, 0x3a2a30], q), stone(rng, 0, 1.1, rng.range(0.6, 1.8), 1, 0.24).translate(Math.cos(q * 0.785) * r * 0.9, 0.5, Math.sin(q * 0.785) * r * 0.9));
      k.glow(0, 1, 0, r * 1.8, 0xff7a2a, 0.75).puff(0, 1, 0);
      break;
    case 'basaltRow': for (let q = 0; q < 9; q++) k.add(of([0x3a343e, 0x2e2832, 0x4a424e], q), cyl(0.95, 0.95, rng.range(2.4, 7.4), (q % 5 - 2) * 1.8 + (q > 4 ? 0.9 : 0), 1.8, q > 4 ? -1.6 : 0, 6)); break;
    case 'lockers':
      for (let q = 0; q < 6; q++) k.box(q % 2 ? 0x5a6a5a : 0x4e5e50, 1.2, 3, 1, (q - 2.5) * 1.24, 1.5, -0.6).box(DARK, 0.1, 0.4, 0.1, (q - 2.5) * 1.24 + 0.4, 1.6, -0.06);
      k.shine(0xff4a3a, box(0.6, 0.4, 0.3, 0, 3.8, -0.6)).glow(0, 3.8, 0.2, 4.4, 0xff4a3a, 0.8);
      k.at(3.4, 0, 1.6, 0, () => barrels(k, 3));
      break;
    case 'generator':
      k.box(0x5a6a5a, 6, 2.8, 2.8, 0, 1.6, 0).box(DARK, 6.4, 0.4, 3.2, 0, 0.2, 0).add(0x8a8c94, cyl(0.5, 0.5, 3, -2, 4.4, 0, 8), cyl(0.5, 0.5, 2.4, -0.6, 4, 0, 8));
      for (let q = 0; q < 4; q++) k.box(DARK, 0.2, 1.8, 0.1, 0.6 + q * 0.5, 1.8, 1.42);
      k.pane(0x5affa0, 1.1, 0.7, -1.8, 2, 1.43, 0, true).puff(-2, 6, 0).glow(-1.8, 2, 2, 3, 0x5affa0, 0.5);
      break;
    case 'fanWall': k.box(0x7a7c86, 7, 6.4, 1.4, 0, 3, -0.8).add(DARK, new THREE.CylinderGeometry(2.5, 2.5, 0.3, 18).rotateX(Math.PI / 2).translate(0, 3.2, 0)).add(0x9a9ca6, new THREE.TorusGeometry(2.6, 0.24, 4, 18).translate(0, 3.2, 0.1)); k.move('spinZ', 0, 3.2, 0.24, 2.6, 0, [[box(4.6, 0.8, 0.1), 0x6a6c76], [box(0.8, 4.6, 0.1), 0x5a5c66], [cyl(0.5, 0.5, 0.3, 0, 0, 0, 8).rotateX(Math.PI / 2), DARK]]); break;
    case 'pipeStack':
      for (let q = 0; q < 5; q++) k.add(of([0x9a9aa8, 0xb06a3a, 0x6a8a7a], q), new THREE.CylinderGeometry(0.9, 0.9, r * 1.7, 11, 1, true).rotateZ(Math.PI / 2).translate(0, 0.9 + (q > 2 ? 1.6 : 0), (q % 3) * 1.9 - 1.6 + (q > 2 ? 0.95 : 0)));
      break;
    case 'grate':
      k.box(0x7a5a50, 7, 5.6, 1.6, 0, 2.6, -1).pane(0x0c0a10, 4.4, 3.6, 0, 2.1, -0.17);
      for (let q = 0; q < 6; q++) k.box(0x5a5460, 0.2, 3.8, 0.2, (q - 2.5) * 0.8, 2.1, 0);
      k.fall(0, 1.4, 0, 3.4, 1.3, 1, false);
      lamp(k, 2.8, 4.6, 0, 0xc8ff9a);
      break;
    case 'valves': for (let q = 0; q < 3; q++) k.add(of([0xb06a3a, 0x6a8a7a, 0x9a9aa8], q), cyl(0.5, 0.5, 4.4, (q - 1) * 2, 2, -0.6, 8), cyl(0.7, 0.7, 0.4, (q - 1) * 2, 1.2, -0.6, 8)).add(0xd8402f, new THREE.TorusGeometry(0.6, 0.12, 4, 10).translate((q - 1) * 2, 2.6, 0.2)); k.puff(0, 4.4, -0.6); break;
    case 'tankBright': {
      const c = rng.pick([0x4affc0, 0x5ab8ff, 0xff7ad0, 0xd0ff5a]);
      k.add(0xc0c8d8, cyl(1.7, 1.9, 0.9, 0, 0.4, 0, 12), cyl(1.8, 1.6, 0.8, 0, 6.6, 0, 12)).shine(c, cyl(1.35, 1.35, 5.4, 0, 3.6, 0, 12)).glow(0, 3.6, 1.4, 7, c, 0.7);
      for (let e = 0; e < 4; e++) k.box(0x8a94a8, 0.18, 5.8, 0.18, Math.cos(e * 1.57 + 0.78) * 1.5, 3.5, Math.sin(e * 1.57 + 0.78) * 1.5);
      break;
    }
    case 'consoles':
      for (let q = 0; q < 3; q++) k.at((q - 1) * 3, 0, 0, (q - 1) * -0.3, () => {
        k.box(0xd8e0ec, 2.6, 1.2, 1.4, 0, 0.6, 0).box(0xd8e0ec, 2.6, 2.2, 0.4, 0, 2.2, -0.5);
        for (let e = 0; e < 2; e++) k.pane([0x5affc0, 0x5ab8ff, 0xffb04a][(q + e) % 3] ?? 0, 1, 1, (e - 0.5) * 1.2, 2.4, -0.28, 0, true);
      });
      k.glow(0, 2.4, 1, 5, 0x7ae0ff, 0.5);
      break;
    case 'labWall': k.box(0xe4eaf4, r * 1.9, 6, 0.8, 0, 2.8, -0.6).shine(0x5ae0ff, box(r * 1.9, 0.24, 0.1, 0, 4.8, -0.16), box(r * 1.9, 0.24, 0.1, 0, 0.9, -0.16)).pane(0x9af0ff, r * 0.7, 2.6, r * 0.4, 2.9, -0.17, 0, true).sign('LAB', 3.4, 0.85, -r * 0.45, 3, -0.1).glow(r * 0.4, 3, 1, 5, 0x9af0ff, 0.5); break;
    case 'caveRocks': for (let q = 0; q < 6; q++) k.add(of(ROCK, q), stone(rng, 0, rng.range(1.4, 3) * (q ? 0.7 : 1.2), rng.range(1.2, 3.2), rng.range(1.4, 2.6), 0.24).translate(Math.cos(q * 2.4) * r * 0.5 * (q ? 1 : 0), 0.8, Math.sin(q * 2.4) * r * 0.4 * (q ? 1 : 0))); break;
    case 'caveLamp': k.box(WOOD[1] ?? 0, 0.26, 4.4, 0.26, 0, 2.2, 0).box(WOOD[1] ?? 0, 1.2, 0.18, 0.18, 0.5, 4.2, 0); lamp(k, 0.9, 3.7, 0, 0xffc060, 5.4); break;
    case 'torchRing': for (let q = 0; q < 3; q++) k.box(DARK, 0.2, 2.8, 0.2, (q - 1) * 2.4, 1.4, 0).shine(0xffa03a, cone(0.4, 1.1, (q - 1) * 2.4, 3.3, 0, 6)).glow((q - 1) * 2.4, 3.3, 0, 3.6, 0xff9a3a, 0.8); break;
    default: return false;
  }
  return true;
}

export function caveOver(k: Kit, kind: string, half: number, feet: readonly [number, number]): boolean {
  const F = [[1, feet[0]], [-1, feet[1]]] as const;
  const rng = k.rng;
  /** A rib like a tunnel ring: from foot to foot, `h` clear in the middle. */
  const ring = (h: number, n: number, put: (x: number, y: number, a: number, len: number, q: number) => void): void => {
    for (let q = 0; q < n; q++) {
      const at = (v: number): readonly [number, number] => {
        const a = (Math.PI * v) / n;
        return [Math.cos(a) * half, (feet[0] + feet[1]) / 2 + (h - (feet[0] + feet[1]) / 2) * Math.max(0, Math.sin(a)) ** 0.62];
      };
      const [a, b] = [at(q), at(q + 1)];
      put((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.5, q);
    }
  };
  switch (kind) {
    case 'timberFrame':
      for (const [s, y] of F) {
        k.add(WOOD[0] ?? 0, beam(s * half, y - 1, 0, s * (half - 2.4), 12, 0, 1.1), beam(s * (half - 1.6), 8, 0, s * (half - 7), 12.2, 0, 0.8));
        lamp(k, s * (half - 3.4), 10.2, 0.7, 0xffc060, 5.4);
      }
      k.box(WOOD[2] ?? 0, half * 2 - 1, 1.2, 1.3, 0, 12.7, 0).box(WOOD[1] ?? 0, half * 1.7, 0.5, 5, 0, 13.6, 0);
      lamp(k, 0, 11.3, 0, 0xffc060, 5.4);
      break;
    case 'concreteRing':
      ring(12.4, 13, (x, y, a, l, q) => k.add(q % 2 ? 0x8a8c98 : 0x9a9ca8, box(l, 1.3, 2.4).rotateZ(a).translate(x, y, 0)).shine(0xe8f8ff, box(l * 0.7, 0.14, 0.4).rotateZ(a).translate(x * 0.965, y - 0.7, 0)));
      k.glow(0, 11, 0, 9, 0xc8ecff, 0.6);
      break;
    case 'brickArch': {
      const B = [0x8a4e40, 0x7a4438, 0x9a5a48];
      ring(12.4, 17, (x, y, a, l, q) => k.add(of(B, q), box(l, 2, 4.4).rotateZ(a).translate(x, y, 0)));
      for (const [s, y] of F) k.box(B[0] ?? 0, 4.4, 5, 5, s * (half + 1), y + 1.6, 0).box(0xa89a90, 5, 0.7, 5.6, s * (half + 1), y + 4.3, 0);
      lamp(k, half * 0.55, 9.4, 2.4);
      lamp(k, -half * 0.55, 9.4, 2.4);
      break;
    }
    case 'crystalArch':
      for (const [s, y] of F) for (let q = 0; q < 6; q++) crystal(k, s * (half + 1 - q * 0.6), y - 1 + q * 0.4, rng.signed() * 2.4, 15 - q * 1.7, 1.4 - q * 0.14, s * (0.34 + q * 0.09), 0, q % 2 ? 0x2a8af0 : 0xb05af0, 0xe8faff);
      k.glow(half * 0.7, 8, 1, 11, 0x4ac8ff, 0.7).glow(-half * 0.7, 8, 1, 11, 0xc06aff, 0.7);
      break;
    case 'dripArch':
      for (let q = 0; q < 25; q++) {
        const a = Math.PI * (q / 24);
        const [x, y] = [Math.cos(a) * (half + 1), 12.6 * Math.sin(a) ** 0.55 + (Math.cos(a) > 0 ? feet[0] : feet[1]) * Math.abs(Math.cos(a))];
        k.add(of([0xb89a88, 0xa08478, 0xd0b4a0], q), stone(rng, 0, 2.6 + Math.abs(Math.cos(a)) * 1.6, 1.9, 2.4, 0.16).translate(x, y + 1.6, 0));
        if (q > 5 && q < 19) for (let e = 0; e < 2; e++) k.add(0xd0b4a0, cone(0.36, rng.range(1, 2.2), 0, 0, 0, 5).rotateX(Math.PI).translate(x + rng.signed() * 1.2, y - 0.6, rng.signed() * 1.6));
      }
      break;
    case 'chainBridge': {
      const H = 13.4;
      for (const [s, y] of F) for (const z of [-1.6, 1.6]) k.box(0x4a4450, 1.4, H + 5 - y, 1.4, s * half, (H + 5 + y) / 2, z);
      const n = 20;
      const at = (q: number): number => H - 1.4 * (1 - ((2 * q) / n - 1) ** 2);
      for (let q = 0; q < n; q++) {
        const [x0, x1] = [(q / n - 0.5) * half * 2, ((q + 1) / n - 0.5) * half * 2];
        k.box(of(WOOD, q), ((half * 2) / n) * 0.86, 0.2, 3, (x0 + x1) / 2, (at(q) + at(q + 1)) / 2, 0);
        for (const z of [-1.6, 1.6]) {
          const c = (v: number): number => H + 4.4 - 4 * (1 - ((2 * v) / n - 1) ** 2);
          k.add(DARK, beam(x0, c(q), z, x1, c(q + 1), z, 0.22), beam(x0, at(q), z, x0, c(q), z, 0.1));
        }
        if (q % 5 === 2) lamp(k, x0, at(q) + 1.4, 1.6, 0x8ae8ff, 3.4);
      }
      break;
    }
    case 'pipeCross':
      for (const [s, y] of F) k.box(0x5a5460, 1.2, 12 - y, 1.2, s * half, (12 + y) / 2, 0).box(0x5a5460, 1.2, 12 - y, 1.2, s * half, (12 + y) / 2, 3);
      for (let q = 0; q < 4; q++) k.add(of([0xb06a3a, 0x6a8a7a, 0x9a9aa8, 0x8a7a4a], q), cyl(0.8, 0.8, half * 2 + 12, 0, 0, 0, 9).rotateZ(Math.PI / 2).translate(0, 12 + (q > 1 ? 1.7 : 0), (q % 2) * 2.4));
      for (let q = 0; q < 6; q++) k.add(0x5a5460, cyl(1, 1, 0.4, 0, 0, 0, 9).rotateZ(Math.PI / 2).translate((q / 5 - 0.5) * half * 1.8, 12, 0), cyl(1, 1, 0.4, 0, 0, 0, 9).rotateZ(Math.PI / 2).translate((q / 5 - 0.5) * half * 1.8 + 2, 12, 2.4));
      k.fall(half * 0.72, 11.6, 0, 0.8, 11.4 - feet[0], 0.2, false).puff(-half * 0.3, 14, 1);
      break;
    case 'steelFrame':
      for (const [s, y] of F) {
        k.box(0x6a6c76, 1.8, 13 - y, 2.6, s * half, (13 + y) / 2, 0);
        for (let q = 0; q < 5; q++) k.box(q % 2 ? 0x24222e : 0xe0b030, 1.9, 0.6, 2.7, s * half, y + 0.7 + q * 0.6, 0);
        k.shine(0xff3a2a, box(0.8, 0.8, 0.6, s * (half - 1.4), 11.4, 1.3)).glow(s * (half - 1.4), 11.4, 1.8, 5, 0xff3a2a, 0.9);
      }
      k.box(0x6a6c76, half * 2, 1.6, 2.6, 0, 13, 0).box(0x7a7c88, half * 2, 0.4, 3.2, 0, 13.9, 0).sign('BUNKER 09', 8, 2, 0, 11.4, 0.6);
      break;
    case 'labRing':
      ring(12.4, 15, (x, y, a, l, q) => k.add(0xe4eaf4, box(l, 1.1, 1.8).rotateZ(a).translate(x, y, 0)).shine(q % 3 ? 0x5ae0ff : 0x9affd8, box(l * 0.8, 0.2, 1.9).rotateZ(a).translate(x * 0.968, y - 0.55, 0)));
      k.glow(half * 0.6, 9, 0, 8, 0x5ae0ff, 0.6).glow(-half * 0.6, 9, 0, 8, 0x5ae0ff, 0.6).glow(0, 11.4, 0, 8, 0x5ae0ff, 0.6);
      break;
    case 'lavaFall':
      // Black arch with a curtain of lava at each side
      for (let q = 0; q < 17; q++) {
        const a = Math.PI * (q / 16);
        k.add(of([0x2e262c, 0x3a3038, 0x241c22], q), stone(rng, 0, 2.8 + Math.abs(Math.cos(a)) * 1.8, 2.1, 2.6, 0.18).translate(Math.cos(a) * (half + 1), 12.8 * Math.sin(a) ** 0.55 + 1.8, 0));
      }
      for (const [s, y] of F) k.fall(s * (half + 0.4), 12.4, 2, 3, 12.6 - y, 1.2, false, 'lava').glow(s * half, 6, 3.4, 11, 0xff7a2a, 0.8);
      break;
    default: return false;
  }
  return true;
}
