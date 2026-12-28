// Beside and over the roads of the volcanic land and the savanna (wayside.ts). Makers return false when the kind is not
// their own.
import * as THREE from 'three';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';
import { BLACK, GLASS, HOT, LAVA, MUD, PALE, RED, THATCH, WOOD, baobabGiant, elephant, giraffe, grazer, hut, jeep, lookout, of, stall } from './hot';

export function hotProp(k: Kit, kind: string, r: number, _gy: GroundAt): boolean {
  const rng = k.rng;
  switch (kind) {
    case 'lavaCrack': {
      // A split in the ground with fire in it, and the plates it pushed up
      let [x, z] = [-r, rng.signed() * 1.4];
      for (let q = 0; q < 8; q++) {
        const [x2, z2] = [x + r * 0.25, rng.signed() * 1.6];
        k.shine(q % 3 ? LAVA : HOT, beam(x, 0.3, z, x2, 0.3, z2, 1.5 - Math.abs(q - 3.5) * 0.2));
        for (const s of [-1, 1]) k.add(of(BLACK, q), stone(rng, 0, 0.9, s < 0 ? rng.range(0.7, 1.9) : 0.4, 0.8, 0.24).translate((x + x2) / 2, 0.1, (z + z2) / 2 + s * 1.7));
        [x, z] = [x2, z2];
      }
      k.glow(-r * 0.3, 0.8, 0, 5, LAVA, 0.6).glow(r * 0.4, 0.8, 0, 5, LAVA, 0.6);
      break;
    }
    case 'steamVent': for (let q = 0; q < 3; q++) { const [x, z, h] = [(q - 1) * 2.6, (q % 2) * 1.6 - 0.6, 1.8 + ((q * 5) % 3) * 0.7]; k.add(of([0x8a6a4a, 0xa88a52], q), cone(h * 0.66, h, x, h / 2 - 0.2, z, 8)).add(0xe8c84a, cyl(h * 0.16, h * 0.22, 0.36, x, h - 0.5, z, 8)).puff(x, h, z); } break;
    case 'sulfurPool':
      k.add(0xe8c84a, cyl(r * 0.92, r * 1.04, 0.6, 0, 0.1, 0, 12)).add(0xf4e48a, cyl(r * 0.76, r * 0.8, 0.5, 0, 0.3, 0, 12)).shine(0x4ae0c8, new THREE.CircleGeometry(r * 0.66, 11).rotateX(-Math.PI / 2).translate(0, 0.6, 0)).glow(0, 1, 0, r * 1.1, 0x4ae0c8, 0.4).puff(0, 0.8, 0);
      break;
    case 'glassShards': for (let q = 0; q < 9; q++) { const h = rng.range(2.2, 6.4) * (q ? 0.8 : 1.2); k.add(of(GLASS, q), new THREE.ConeGeometry(0.9 + h * 0.1, h, 5).translate(0, h / 2, 0).rotateZ(rng.signed() * 0.4).rotateY(q).translate(Math.cos(q * 2.4) * r * 0.24 * Math.sqrt(q), -0.3, Math.sin(q * 2.4) * r * 0.2 * Math.sqrt(q))); } k.glow(0, 1.4, 0, 4, 0x8a5aff, 0.4); break;
    case 'charTrunks':
      for (let q = 0; q < 5; q++) {
        const [x, z, h, l] = [(q - 2) * r * 0.42, rng.signed() * 1.8, rng.range(3.4, 7), rng.signed() * 0.2];
        k.add(of([0x241c1e, 0x322628], q), beam(x, -0.3, z, x + l * h, h, z, 0.5), beam(x + l * h * 0.6, h * 0.6, z, x + l * h * 0.6 + 1.2, h * 0.86, z + 0.4, 0.2), beam(x + l * h * 0.4, h * 0.42, z, x + l * h * 0.4 - 1, h * 0.66, z - 0.3, 0.18));
        if (q % 2) k.shine(LAVA, box(0.2, 0.5, 0.56, x + 0.06, 0.8, z)).glow(x, 0.9, z + 0.4, 2.2, LAVA, 0.6);
      }
      break;
    case 'lavaBomb': for (let q = 0; q < 4; q++) { const [x, z, s] = [Math.cos(q * 2.1) * r * (q ? 0.6 : 0), Math.sin(q * 2.1) * r * (q ? 0.5 : 0), q ? rng.range(0.8, 1.5) : 2.4]; k.add(of(BLACK, q), stone(rng, 1, s, s * 0.86, s, 0.12).translate(x, s * 0.5, z)); for (let e = 0; e < 4; e++) k.shine(e % 2 ? LAVA : HOT, beam(x + Math.cos(e * 1.7) * s * 0.9, s * 0.2, z + Math.sin(e * 1.7) * s * 0.9, x + Math.cos(e * 1.7 + 0.5) * s * 0.66, s * 1.06, z + Math.sin(e * 1.7 + 0.5) * s * 0.66, 0.2)); k.glow(x, s * 0.6, z, s * 2.4, LAVA, 0.6); } break;
    case 'sensorMast':
      for (let q = 0; q < 3; q++) k.add(0xb8b4b0, beam(Math.cos(q * 2.1) * 1.6, 0, Math.sin(q * 2.1) * 1.6, 0, 3, 0, 0.14));
      k.add(0xe8e4dc, cyl(0.12, 0.14, 6.4, 0, 3.2, 0, 6)).box(0xe0703a, 1.3, 1.5, 0.8, 0, 1.9, 0.6).shine(0x6affc0, box(0.7, 0.2, 0.1, 0, 2.2, 1.04)).add(0x3a4a6a, box(2, 0.1, 1.2).rotateX(0.6).translate(0, 4.4, 0.7));
      k.move('spinY', 0, 6.6, 0, 3, 0, [[beam(-0.9, 0, 0, 0.9, 0, 0, 0.1), 0x3a3a44], [cyl(0.24, 0.24, 0.3, 0.9, 0, 0, 7), 0xe0703a], [cyl(0.24, 0.24, 0.3, -0.9, 0, 0, 7), 0xe0703a]]);
      k.glow(0, 2.2, 1.2, 1.8, 0x6affc0, 0.6);
      break;
    case 'labCrates': for (let q = 0; q < 6; q++) k.box(of([0xe0703a, 0xd8dce0, 0x4a7a8a], q), 1.7, 1.2, 1.3, (q % 3 - 1) * 1.94, 0.6 + Math.floor(q / 3) * 1.22, (q % 2) * 0.24).box(0x3a3a44, 1.74, 0.12, 1.34, (q % 3 - 1) * 1.94, 0.6 + Math.floor(q / 3) * 1.22, (q % 2) * 0.24); for (let q = 0; q < 2; q++) k.add(0xe0b03a, cyl(0.6, 0.6, 1.6, 3.6 + q * 0.1, 0.8, q * 1.4 - 0.6, 9)); break;
    case 'labHut':
      k.box(0x5a5660, 7, 0.4, 5, 0, 0.2, 0).box(0xe4e0d8, 6, 3, 4, 0, 1.9, -0.2).box(0xe0703a, 6.1, 0.5, 4.1, 0, 3, -0.2).pane(0xffd890, 1.5, 1, -1.4, 2, 1.83, 0, true).pane(0x2a2a34, 1.2, 2.1, 1.4, 1.4, 1.83).add(0x7a8490, cyl(0.1, 0.12, 4.4, 2.6, 5, -1.4, 6), new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, 1.2).rotateX(1.1).translate(-1.6, 4.4, -0.4)).glow(-1.4, 2, 2.4, 2.6, 0xffd890, 0.6);
      k.sign('DANGER', 2.2, 0.55, 0, 3.05, 1.92);
      break;
    // ------------------------------------------------------------ savanna
    case 'termites': for (let q = 0; q < 5; q++) { const [x, z, h] = [Math.cos(q * 2.4) * r * 0.24 * q, Math.sin(q * 2.4) * r * 0.2 * q, (q ? rng.range(1.6, 3.6) : 5.4)]; for (let e = 0; e < 4; e++) k.add(of([0xb86a42, 0xa85a38, 0xc87a50], q + e), stone(rng, 0, h * 0.24 * (1 - e * 0.18), h * 0.24, h * 0.24 * (1 - e * 0.18), 0.12).translate(x + rng.signed() * 0.14 * h * 0.4, h * (0.14 + e * 0.24), z)); } break;
    case 'boulderPile': for (let q = 0; q < 8; q++) { const d = r * 0.24 * Math.sqrt(q); const s = 2 - q * 0.12; k.add(of([...PALE, ...RED], q), stone(rng, 1, s * 1.2, s * 0.9, s, 0.1).translate(Math.cos(q * 2.4) * d, q < 3 ? 2 - d * 0.6 : 0.6, Math.sin(q * 2.4) * d)); } break;
    case 'hutPair': for (const [x, z, s, q] of [[-2.8, -0.6, 1.05, 0], [3, 0.2, 0.9, 1]] as const) k.at(x, 0, z, 0, () => hut(k, s, q + rng.int(0, 5))); for (let q = 0; q < 3; q++) k.add(of([0xb0603a, 0xd08a50], q), stone(rng, 0, 0.42, 0.54, 0.42, 0.05).translate(-0.4 + q * 0.8, 0.4, 2.8)); break;
    case 'thornFence': for (let q = 0; q < 15; q++) k.add(of(WOOD, q), beam((q - 7) * r * 0.13, -0.2, rng.signed() * 0.2, (q - 7) * r * 0.13 + rng.signed() * 0.3, rng.range(1.3, 2.3), rng.signed() * 0.3, 0.16)); for (const y of [0.6, 1.2]) k.add(of(WOOD, 1), beam(-r * 0.94, y, 0, r * 0.94, y + 0.1, 0, 0.12)); break;
    case 'clayPots': for (let q = 0; q < 7; q++) { const s = rng.range(0.5, 0.95); k.add(of([0xb0603a, 0xd08a50, 0x8a4a30], q), stone(rng, 1, s, s * 1.1, s, 0.03).translate((q - 3) * 0.95, s * 0.9, (q % 2) * 0.9), cyl(s * 0.5, s * 0.42, s * 0.4, (q - 3) * 0.95, s * 2, (q % 2) * 0.9, 9)).add(0xf4e4c4, cyl(s * 1.01, s * 1.01, s * 0.16, (q - 3) * 0.95, s * 0.95, (q % 2) * 0.9, 9)); } break;
    case 'jeepStop': k.at(0, 0, 0, rng.signed() * 0.6, () => jeep(k)); break;
    case 'lookoutPost': lookout(k, 7.4); break;
    case 'grazers': { const zebra = rng.chance(0.5); for (let q = 0; q < 5; q++) k.at((q - 2) * r * 0.4, 0, rng.signed() * r * 0.36, rng.signed() * 0.7 + (q === 2 ? 3 : 0), () => grazer(k, rng.range(0.9, 1.15), q, zebra)); break; }
    case 'giraffePair': k.at(-2.2, 0, 0, 0.3, () => giraffe(k, 1.05, 0)); k.at(2.6, 0, -1, 2.7, () => giraffe(k, 0.86, 1)); break;
    case 'elephantPair': k.at(-2, 0, 0, 0.2, () => elephant(k, 1.05)); k.at(4, 0, 1, 0.4, () => elephant(k, 0.6)); break;
    case 'aloes': for (let q = 0; q < 5; q++) { const [x, z] = [(q - 2) * r * 0.42, rng.signed() * 1.4]; for (let e = 0; e < 7; e++) k.add(of([0x6a9a6a, 0x7aac74], e), new THREE.ConeGeometry(0.2, 1.7, 4).translate(0, 0.85, 0).rotateZ(-0.72).rotateY(e * 0.9).translate(x, 0.1, z)); k.add(0x8a7a4a, cyl(0.06, 0.08, 2, x, 1.2, z, 4)).add(0xf0603a, cone(0.26, 1.2, x, 2.6, z, 6)); } break;
    case 'marketStall': k.at(-2.4, 0, 0, 0.1, () => stall(k, rng.int(0, 9))); k.at(2.4, 0, 0.2, -0.1, () => stall(k, rng.int(0, 9))); break;
    case 'baobabOne': baobabGiant(k, rng.range(12, 15)); break;
    case 'rockFin': for (let q = 0; q < 5; q++) { const h = 6.6 - Math.abs(q - 1.6) * 1.7; k.add(of(RED, q), stone(rng, 0, 1.6, h, 1.4, 0.16).rotateZ(0.12).translate((q - 2) * 1.9, h * 0.5, rng.signed() * 0.7)).add(of(PALE, q), stone(rng, 0, 1.3, 0.6, 1.2, 0.1).translate((q - 2) * 1.9 - 0.4, h * 1.42, 0)); } break;
    case 'dryLogs': for (let q = 0; q < 4; q++) k.add(of([0xc8b498, 0xb8a084], q), beam(-r * 0.7 + q * 0.5, 0.3 + (q % 2) * 0.4, (q - 1.5) * 0.9, r * 0.6 - q * 0.3, 0.4 + (q % 2) * 0.5, (q - 1.5) * 1.1, 0.44)); k.add(0xc8b498, beam(r * 0.2, 0.5, 0, r * 0.5, 2.6, 0.4, 0.22), beam(r * 0.36, 1.6, 0.2, r * 0.7, 2.2, 0, 0.14)); break;
    default: return false;
  }
  return true;
}

export function hotOver(k: Kit, kind: string, half: number, feet: readonly [number, number]): boolean {
  const F = [[1, feet[0]], [-1, feet[1]]] as const;
  const rng = k.rng;
  switch (kind) {
    case 'basaltArch':
      for (const [s, y] of F) for (let q = 0; q < 7; q++) k.add(of(BLACK, q), cyl(1.25, 1.3, 17 - y + 2 - (q % 3) * 2.4, s * (half + 0.8 + (q % 3) * 2.2), (17 + y) / 2 - (q % 3) * 1.2, Math.floor(q / 3) * 2.2 - 2.2, 6));
      const n = Math.ceil((half * 2 + 2) / 1.85); for (let q = 0; q <= n; q++) { const f = q / n; const x = (f - 0.5) * (half * 2 + 2); const h = 3.4 + 2.2 * (2 * f - 1) ** 2 + (q % 2) * 0.9; for (const z of [-1.2, 1.2]) k.add(of(BLACK, q + (z > 0 ? 1 : 0)), cyl(1.1, 1.1, h, x, 17.4 - h / 2 + (q % 3) * 0.4, z, 6)); }
      for (let q = 0; q < 5; q++) k.shine(q % 2 ? LAVA : HOT, beam((q - 2) * half * 0.4, 17.6, 2.3, (q - 2) * half * 0.4 + rng.signed(), 14.8 - rng.float() * 1.4, 2.5, 0.3));
      k.glow(0, 15.4, 3, 7, LAVA, 0.6);
      break;
    case 'glassGate':
      for (const [s, y] of F) for (let q = 0; q < 5; q++) { const h = [21, 16, 12, 9, 6][q] ?? 8; k.add(of(GLASS, q), new THREE.ConeGeometry(2.6 - q * 0.3, h, 5).translate(0, h / 2 - 1.5, 0).rotateZ(s * (0.3 - q * 0.16)).translate(s * (half + 0.6 + q * 1.5), y, (q % 3 - 1) * 2.2)); }
      for (const [s] of F) k.shine(0x9a6aff, beam(s * half, 1, 2.6, s * (half - 3), 11, 2, 0.26)).glow(s * (half - 1), 5, 2.4, 6, 0x8a5aff, 0.5);
      break;
    case 'ribArch': {
      // Cooled lava that once dripped over the road
      for (let q = 0; q < 23; q++) {
        const a = Math.PI * (q / 22);
        const y = 14.6 * Math.sin(a) ** 0.5 + (Math.cos(a) > 0 ? feet[0] : feet[1]) * Math.abs(Math.cos(a)) ** 3;
        k.add(of(BLACK, q), stone(rng, 0, 3.4 + 1.6 * Math.abs(Math.cos(a)), 1.8, 3.2, 0.2).translate(Math.cos(a) * (half + 1.6), y, 0));
        if (q > 3 && q < 19) k.add(of(BLACK, q + 1), new THREE.ConeGeometry(0.7, rng.range(1.4, 3.6), 5).rotateX(Math.PI).translate(Math.cos(a) * (half + 1), y - 2.2, rng.signed() * 1.4));
      }
      for (const [s, y] of F) k.shine(LAVA, beam(s * (half + 0.4), y, 3, s * (half - 0.6), y + 6, 2.6, 0.5)).glow(s * half, y + 3, 3, 6, LAVA, 0.7);
      break;
    }
    case 'pipeGantry':
      for (const [s, y] of F) for (const z of [-1.6, 1.6]) k.add(0x7a8490, beam(s * half, y - 0.4, z, s * half, 14.4, z, 0.5));
      for (const [y, z, c, w] of [[14.4, -1, 0xe0703a, 1.1], [14.4, 1, 0xd8dce0, 0.9], [13.2, 0, 0x8a8c94, 0.6]] as const) k.add(c, beam(-half - 6, y, z, half + 6, y, z, w));
      for (let q = 0; q < 9; q++) k.add(0x7a8490, beam((q / 8 - 0.5) * half * 2, 13, -1.6, ((q + 1) / 8 - 0.5) * half * 2 * 0.98, 15.6, -1.6, 0.18));
      k.sign('DANGER', 6.4, 1.6, 0, 12.2, 1.5).shine(0xff4a3a, box(0.6, 0.6, 0.6, half - 2, 15.6, 0), box(0.6, 0.6, 0.6, 2 - half, 15.6, 0)).glow(0, 15, 1, 5, 0xffb46a, 0.4).puff(half + 5, 14.8, 0);
      break;
    case 'branchGate':
      // Village gate: poles, a thatched roof, painted shields and strings of cloth
      for (const [s, y] of F) {
        for (const x of [0, 2.6]) for (const z of [-1, 1]) k.add(of(WOOD, x), cyl(0.3, 0.4, 14 - y + 0.6, s * (half + x), (14 + y) / 2, z, 6));
        k.at(s * (half + 1.3), y, 0, 0, () => k.add(of(MUD, 0), cyl(2.3, 2.6, 4.6, 0, 2, 0, 9)).add(0xf4e4c4, cyl(2.42, 2.46, 0.5, 0, 3.2, 0, 9)).add(0x7a3a2a, cyl(2.44, 2.5, 0.3, 0, 2.4, 0, 9)));
        k.add(of(THATCH, 0), new THREE.ConeGeometry(4, 2.6, 4).rotateY(Math.PI / 4).translate(s * (half + 1.3), 15.4, 0));
      }
      for (const z of [-1, 1]) k.add(of(WOOD, 1), beam(-half - 1, 13.4, z, half + 1, 13.4, z, 0.4));
      for (let q = 0; q < 14; q++) k.add(of(THATCH, q), box((half * 2) / 14 + 0.2, 0.36, 3.4).rotateX(0.24).translate(((q + 0.5) / 14 - 0.5) * half * 2, 14.2 + (q % 2) * 0.14, 0.7), box((half * 2) / 14 + 0.2, 0.36, 3.4).rotateX(-0.24).translate(((q + 0.5) / 14 - 0.5) * half * 2, 14.2, -0.7));
      for (let q = 0; q < 9; q++) { const x = (q / 8 - 0.5) * half * 1.7; k.add(of([0xe8503a, 0xf0b040, 0x2f8a8a], q), stone(rng, 0, 0.7, 1.05, 0.14, 0.02).translate(x, 12.3, 1.2)).add(0xf4e4c4, box(0.14, 1.6, 0.1, x, 12.3, 1.38)); }
      break;
    case 'redArch':
      for (let q = 0; q < 21; q++) {
        const a = Math.PI * (q / 20);
        const c = Math.cos(a);
        const s = 2.6 + 2.2 * c * c;
        const y = 15.6 * Math.max(0, Math.sin(a)) ** 0.48 + (c > 0 ? feet[0] : feet[1]) * Math.abs(c) ** 3;
        k.add(of(RED, q + (q >> 2)), stone(rng, 0, s * 1.4, s * 0.94, s * 1.5, 0.15).translate(c * (half + 1.6), y + 0.6, rng.signed() * 0.5));
        if (q > 4 && q < 16) k.add(of(PALE, q), stone(rng, 0, s * 1.3, 0.7, s * 1.3, 0.08).translate(c * (half + 1.6), y + s * 0.95 + 0.6, 0));
      }
      break;
    case 'driftArch': {
      // Two dead giants the last flood left leaning against each other over the bed
      const P = [0xe0ccb0, 0xd0baa0, 0xc4ac90];
      for (const [s, y] of F) {
        const z = s * 1.3;
        const q = (f: number): readonly [number, number, number] => [s * (half + 1.6 - f * (half + 5)), y - 0.6 + (18.2 - y) * f ** 0.72, z * (1 - f)];
        for (let e = 0; e < 6; e++) k.add(of(P, e), beam(...q(e / 6), ...q((e + 1) / 6), 2.7 - e * 0.32));
        for (let e = 0; e < 7; e++) k.add(of(P, e), beam(s * (half + 1.4), y + 0.6, z, s * (half + 1.4) + Math.cos(e * 0.9) * 3.6, y + 0.8 + Math.sin(e * 0.9) * 3.2, z + s * 1.8, 0.62));
        for (const [f, l, up] of [[0.42, 4.6, 4.2], [0.58, 3.8, 3.4], [0.74, 3.4, 2.6], [0.3, 3.4, 4.4]] as const) { const a = q(f); k.add(of(P, up), beam(...a, a[0] + s * l * 0.5, a[1] + up, a[2] + s * l * 0.6, 0.56), beam(a[0] + s * l * 0.3, a[1] + up * 0.6, a[2] + s * l * 0.36, a[0] - s * l * 0.2, a[1] + up * 1.1, a[2] + s * l * 0.5, 0.3)); }
      }
      break;
    }
    case 'hangBridge': {
      // A plank bridge on ropes between two rock towers
      for (const [s, y] of F) for (let q = 0; q < 6; q++) { const h = (17.4 - y) / 6; k.add(of(RED, q), stone(rng, 0, 3.6 - q * 0.26, h * 0.74, 3.8 - q * 0.26, 0.14).translate(s * (half + 3), y + (q + 0.4) * h, rng.signed() * 0.4)); if (q === 5) k.add(of(PALE, 1), stone(rng, 0, 3, 0.7, 3, 0.1).translate(s * (half + 3), 17, 0)); }
      const n = Math.ceil((half * 2 + 3) / 1.05);
      const L = half * 2 + 3;
      const f = (v: number): number => 16.2 - 2.6 * (1 - ((2 * v) / n - 1) ** 2);
      for (let q = 0; q < n; q++) {
        const x = (q / n - 0.5) * L;
        if (q % 9 !== 5) k.add(of(WOOD, q), box(0.84, 0.16, 2.4).rotateZ((f(q + 1) - f(q)) * 0.8).translate(x + 0.5, f(q + 0.5), 0));
        for (const z of [-1.15, 1.15]) { k.add(0xc8a870, beam(x, f(q) + 1.5, z, x + L / n, f(q + 1) + 1.5, z, 0.12)); if (q % 2 === 0) k.add(0xc8a870, beam(x, f(q), z, x, f(q) + 1.5, z, 0.07)); }
        if (q % 3 === 1) k.add(of([0xe8503a, 0xf0b040, 0x2f8a8a], q), box(0.5, 0.8, 0.06, x, f(q) + 1.05, 1.2));
      }
      break;
    }
    case 'clothLine':
      for (const [s, y] of F) k.add(of(WOOD, 0), cyl(0.24, 0.4, 16 - y, s * half, (16 + y) / 2, 0, 6)).add(0xf0b040, stone(rng, 0, 0.7, 0.7, 0.7, 0.04).translate(s * half, 16.4, 0));
      for (const z of [-0.8, 0.8]) for (let q = 0; q < 16; q++) {
        const f = (v: number): number => 15.4 - (z > 0 ? 3.4 : 4.6) * (1 - ((2 * v) / 16 - 1) ** 2);
        const x = (q / 16 - 0.5) * half * 2;
        k.add(0x7a5a40, beam(x, f(q), z, x + half / 8, f(q + 1), z, 0.09)).add(of([0xe8503a, 0xf0b040, 0x2f8a8a, 0xf4e4c4, 0xd8508a], q + (z > 0 ? 2 : 0)), box(half / 9.6, 1.7, 0.08, x + half / 16, f(q + 0.5) - 0.94, z));
      }
      break;
    case 'treeRoof':
      // Two old acacias whose crowns meet over the road
      for (const [s, y] of F) {
        k.add(of(WOOD, 1), beam(s * (half + 2), y - 0.4, 0, s * (half + 0.6), 8, 0.4, 1.3), beam(s * (half + 0.6), 8, 0.4, s * half * 0.52, 14, 1, 0.8), beam(s * (half + 0.6), 8, 0.4, s * (half + 3.4), 14, -1.4, 0.7), beam(s * (half + 0.4), 9, 0.4, s * half * 0.8, 14, -3, 0.5));
        for (const [x, z, w, h] of [[half * 0.36, 0.6, 5.4, 15.4], [half * 0.86, -2, 6, 16.2], [half + 4, 0.8, 5, 15.4], [half * 0.66, 3.4, 4.4, 16.4]] as const) k.add(of([0x6a8a3a, 0x7a9a44, 0x5a7a34], x + w), stone(rng, 0, w, 1.15, w * 0.8, 0.14).translate(s * x, h, z));
      }
      break;
    default: return false;
  }
  return true;
}
