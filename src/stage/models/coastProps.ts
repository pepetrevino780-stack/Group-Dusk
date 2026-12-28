// Beside and over the roads by the sea (wayside.ts). Every maker returns false when the kind is not its own.
import * as THREE from 'three';
import { house } from '../buildings';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';
import { GREEN, HULL, ROCK, WOOD, boat, of, parasol } from './coast';

function palm(k: Kit, x: number, z: number, h: number, lean: number, y = 0): void {
  let p = [x, y - 0.4] as [number, number];
  for (let q = 0; q < 5; q++) {
    const n: [number, number] = [x + lean * ((q + 1) / 5) ** 2 * h, y + ((q + 1) * h) / 5];
    k.add(q % 2 ? 0xb0906a : 0xa08058, beam(p[0], p[1], z, n[0], n[1], z, 0.62 - q * 0.05));
    p = n;
  }
  for (let q = 0; q < 9; q++) for (const [d, l, c] of [[0.24, 2.2, 0x5ab858], [-0.55, 2.2, 0x3f9a4a]] as const) k.add(c, box(l, 0.1, 0.72).translate(l / 2 + (d < 0 ? 2 : 0), 0, 0).rotateZ(d < 0 ? d : d).translate(0, d < 0 ? 1.4 : 0, 0).rotateY(q * 0.7).translate(p[0], p[1] + 0.1, z));
  for (let q = 0; q < 3; q++) k.add(0x7a4a2c, stone(k.rng, 0, 0.3, 0.32, 0.3, 0.06).translate(p[0] + Math.cos(q * 2.1) * 0.5, p[1] - 0.4, z + Math.sin(q * 2.1) * 0.5));
}

export function coastProp(k: Kit, kind: string, r: number, _gy: GroundAt): boolean {
  const rng = k.rng;
  switch (kind) {
    case 'palmTrio': for (let q = 0; q < 3; q++) palm(k, (q - 1) * r * 0.62, (q % 2) * 1.6 - 0.8, rng.range(6.5, 9.5), rng.signed() * 0.32); k.add(of(GREEN, 1), stone(rng, 0, 1.2, 0.8, 1, 0.2).translate(1, 0.3, 1.4)); break;
    case 'parasols': for (let q = 0; q < 3; q++) parasol(k, (q - 1) * r * 0.66, (q % 2) * 1.4, of([0xff6a5a, 0xffc04a, 0x3ab0b8, 0xff9ac0], rng.int(0, 9))); k.add(0xff6a5a, stone(rng, 1, 0.5, 0.5, 0.5, 0.01).translate(1.2, 0.5, 2.6)); break;
    case 'boatShore': k.at(0, 0.5, 0, rng.signed() * 0.6, () => boat(k, 6.4, of(HULL, rng.int(0, 9)), rng.chance(0.5) ? { cabin: true } : {})); for (const x of [-1.6, 1.4]) k.box(of(WOOD, 1), 0.4, 0.5, 2.6, x, 0.2, 0); k.add(0xd8d0b8, new THREE.TorusGeometry(0.6, 0.16, 5, 9).rotateX(Math.PI / 2).translate(3, 0.2, 1.8)); break;
    case 'surfRack':
      for (const x of [-2.4, 2.4]) k.box(of(WOOD, 0), 0.2, 2.2, 0.2, x, 1.1, 0);
      k.box(of(WOOD, 0), 5.2, 0.18, 0.2, 0, 1.7, 0);
      for (let q = 0; q < 6; q++) k.add(of([0xff6a5a, 0x3ab0b8, 0xffc04a, 0xf4f0e8, 0x7a6ab8], q), new THREE.CylinderGeometry(0.34, 0.34, 0.12, 10).scale(1, 1, 3.4).rotateX(Math.PI / 2 - 0.16).translate((q - 2.5) * 0.82, 1.2, 0.24));
      break;
    case 'beachHut': {
      const c = of([0xe8584a, 0x4a9ac0, 0xf0b84a, 0x5ab08a, 0xf08aa8], rng.int(0, 9));
      for (let q = 0; q < 3; q++) k.at((q - 1) * 3.8, 0, 0, 0, () => {
        const C = of([c, 0xfcf8f0, 0x4ab0c0], q);
        k.box(C, 3, 2.8, 3, 0, 1.7, 0).box(of(WOOD, 0), 3.2, 0.4, 3.6, 0, 0.2, 0.2).pane(q % 2 ? c : 0xfcf8f0, 1.2, 2.1, 0, 1.5, 1.53);
        for (let e = 0; e < 5; e++) k.pane(e % 2 ? 0xfcf8f0 : C, 0.58, 2.7, (e - 2) * 0.58, 1.7, 1.51);
        k.add(q % 2 ? c : 0x5a7a9a, box(2.1, 0.16, 3.4).rotateZ(0.62).translate(-0.84, 3.6, 0), box(2.1, 0.16, 3.4).rotateZ(-0.62).translate(0.84, 3.6, 0)).add(C, new THREE.CylinderGeometry(1.5, 1.5, 3, 3).scale(1, 1, 0.8).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 0.72, 1).translate(0, 3.4, 0));
      });
      break;
    }
    case 'netRack':
      for (const s of [-1, 1]) k.add(of(WOOD, 0), beam(s * 2.6, 0, -0.8, s * 2.2, 3, 0, 0.18), beam(s * 2.6, 0, 0.8, s * 2.2, 3, 0, 0.18));
      k.add(of(WOOD, 0), beam(-2.8, 2.9, 0, 2.8, 2.9, 0, 0.16));
      for (let q = 0; q < 9; q++) k.add(0x5a8a90, beam((q - 4) * 0.56, 2.8, 0, (q - 4) * 0.62, 0.4, 0.3, 0.05));
      for (let q = 0; q < 6; q++) k.add(0x5a8a90, beam(-2.4, 0.6 + q * 0.4, 0.1, 2.4, 0.6 + q * 0.4, 0.1, 0.05)).add(of([0xff6a4a, 0xf4f0e8], q), stone(rng, 0, 0.24, 0.24, 0.24, 0.02).translate((q - 2.5) * 0.9, 0.36, 0.4));
      break;
    case 'crabPots': for (let q = 0; q < 6; q++) k.add(of([0xb08a5a, 0x8a6a48], q), new THREE.CylinderGeometry(0.6, 0.6, 1.3, 9, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate((q % 3 - 1) * 1.5, 0.1 + Math.floor(q / 3) * 0.6, Math.floor(q / 3) * -0.6)).box(of([0xb08a5a, 0x8a6a48], q + 1), 1.3, 0.1, 1.2, (q % 3 - 1) * 1.5, 0.1 + Math.floor(q / 3) * 0.6, Math.floor(q / 3) * -0.6); k.add(0xff6a4a, stone(rng, 0, 0.4, 0.4, 0.4, 0.02).translate(2.4, 0.4, 1)); break;
    case 'whiteHouse': house(k, { w: 8.4, d: 7.4, floors: rng.int(1, 2), wall: of([0xfcf4e8, 0xffe4cc, 0xf8d8b0, 0xd8f0f0], rng.int(0, 9)), trim: 0xffffff, roof: of([0xe0704a, 0x4a90b0, 0xd85a4a], rng.int(0, 9)), shape: rng.pick(['hip', 'gable', 'flat'] as const), shutters: of([0x3a8ab0, 0x3a9a8a, 0xe0704a], rng.int(0, 9)), balcony: true, sink: 2.4, lit: 0.8 }); break;
    case 'iceCream':
      k.box(0xffd0dc, 4.4, 2.2, 2.4, 0, 1.6, 0).box(0xfcf8f0, 4.5, 0.4, 2.5, 0, 0.9, 0).pane(0xfff0c8, 2.6, 1.1, 0.2, 2, 1.23, 0, true);
      for (const x of [-1.4, 1.4]) for (const z of [-1.1, 1.1]) k.add(0x2a2838, cyl(0.42, 0.42, 0.3, 0, 0, 0, 9).rotateX(Math.PI / 2).translate(x, 0.42, z));
      for (let q = 0; q < 7; q++) k.add(q % 2 ? 0xfcf8f0 : 0xff7a9a, box(0.66, 0.1, 1.4).rotateX(0.3).translate((q - 3) * 0.64, 2.9, 1.7));
      k.add(0xe0a860, cone(0.5, 1.4, 0, 0, 0, 7).rotateX(Math.PI).translate(-1.2, 3.4, 0)).add(0xff9ac0, stone(rng, 1, 0.62, 0.6, 0.62, 0.02).translate(-1.2, 4.4, 0)).sign('ICE CREAM', 3, 0.75, 0.6, 3.3, 1.1);
      break;
    case 'seaRocks': for (let q = 0; q < 6; q++) k.add(of(ROCK, q), stone(rng, 0, rng.range(1.4, 3) * (q ? 0.7 : 1.2), rng.range(1.2, 3), rng.range(1.4, 2.6), 0.22).translate(Math.cos(q * 2.4) * r * (q ? 0.5 : 0), 0.7, Math.sin(q * 2.4) * r * (q ? 0.4 : 0))); k.add(of(GREEN, 0), stone(rng, 0, 1.6, 0.5, 1.4, 0.16).translate(0, 3.2, 0)); break;
    case 'lifeguard':
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(0xf4ecdc, beam(a * 1.6, 0, b * 1.4, a * 1.1, 3.4, b * 1, 0.2));
      k.box(0xff6a4a, 3, 2.2, 2.6, 0, 4.6, 0).box(0xfcf8f0, 3.6, 0.2, 3.4, 0, 3.4, 0.3).box(0xfcf8f0, 3.8, 0.24, 3.6, 0, 5.9, 0.2).pane(0x5a90a8, 2, 1, 0, 4.9, 1.33).add(0xf4ecdc, beam(1.6, 0, 3.4, 1.2, 3.4, 1.8, 0.16), beam(0.6, 0, 3.4, 0.4, 3.4, 1.8, 0.16)).flag(1.4, 8, 0, 1.2, 0xffc04a, 2);
      break;
    case 'anchorBit': k.add(0x4a5468, beam(0, 0.2, 0, 0, 4, 0, 0.4), beam(-1.3, 3.3, 0, 1.3, 3.3, 0, 0.32), beam(0, 0.3, 0, 1.7, 1.4, 0, 0.4), beam(0, 0.3, 0, -1.7, 1.4, 0, 0.4)).add(0x4a5468, new THREE.TorusGeometry(0.4, 0.12, 5, 9).translate(0, 4.4, 0)).add(of(ROCK, 0), stone(rng, 0, 1.8, 0.6, 1.5, 0.2)); break;
    case 'buoys': for (let q = 0; q < 4; q++) k.add(of([0xff6a4a, 0xf4f0e8, 0xffc04a], q), cyl(0.3, 0.7, 1.4, (q - 1.5) * 1.5, 0.7, (q % 2) * 0.8, 8), stone(rng, 0, 0.36, 0.36, 0.36, 0.02).translate((q - 1.5) * 1.5, 1.7, (q % 2) * 0.8)); break;
    case 'hedgeFlowers': for (let q = 0; q < 7; q++) { const [x, z] = [(q - 3) * r * 0.27, rng.signed() * 0.6]; k.add(of(GREEN, q), stone(rng, 0, 1.3, 1, 1.1, 0.18).translate(x, 0.7, z)); for (let e = 0; e < 5; e++) k.add(of([0xff5a9a, 0xffb04a, 0xf4f0ff, 0xe04a8a], q + e), stone(rng, 0, 0.2, 0.18, 0.2, 0.1).translate(x + rng.signed(), 1.2 + rng.float() * 0.6, z + rng.signed() * 0.8)); } break;
    case 'watchTower': k.add(0xd8c4a0, cyl(2.2, 2.8, 9, 0, 4.2, 0, 9), cyl(2.7, 2.3, 1, 0, 9, 0, 9)); for (let q = 0; q < 8; q++) k.add(0xe4d2b0, box(0.9, 1, 0.6).rotateY(-q * 0.785).translate(Math.cos(q * 0.785) * 2.4, 10, Math.sin(q * 0.785) * 2.4)); k.pane(0xffd890, 0.7, 1.3, 0, 6, 2.5, 0, true).pane(0x4a3428, 1.2, 2.2, 0, 1.1, 2.75); break;
    default: return false;
  }
  return true;
}

export function coastOver(k: Kit, kind: string, half: number, feet: readonly [number, number]): boolean {
  const F = [[1, feet[0]], [-1, feet[1]]] as const;
  const rng = k.rng;
  switch (kind) {
    case 'cliffArch':
      // One flat back of grown rock on two thick, uneven legs
      for (let q = 0; q < 17; q++) {
        const a = Math.PI * (q / 16);
        const c = Math.cos(a);
        const s = (2.9 + 2.3 * Math.abs(c) ** 2) * rng.range(0.86, 1.24);
        const y = 15.6 * Math.max(0, Math.sin(a)) ** 0.42 + (c > 0 ? feet[0] : feet[1]) * Math.abs(c) ** 3;
        k.add(of(ROCK, q * 3 + (q >> 1)), stone(rng, 0, s * 1.5, s * rng.range(0.85, 1.1), s * 1.45, 0.2).translate(c * (half + 2), y + 0.4, rng.signed() * 1.2));
      }
      for (const [s, y] of F) for (let q = 0; q < 3; q++) k.add(of(ROCK, q + 1), stone(rng, 0, rng.range(3, 5), rng.range(2.4, 4.6), rng.range(3, 5), 0.22).translate(s * (half + 5 + q * 2.6), y + 0.8, (q - 1) * 4));
      for (let q = 0; q < 7; q++) k.add(of(GREEN, q), stone(rng, 0, rng.range(3.4, 5.4), 0.9, rng.range(3, 4.4), 0.16).translate((q / 6 - 0.5) * half * 1.7, 18.6 - 2.2 * (q / 3 - 1) ** 2, rng.signed()));
      for (let q = 0; q < 6; q++) k.add(of(GREEN, q + 1), cone(0.22, rng.range(1.4, 3.4), (rng.float() - 0.5) * half * 1.3, 13.4, 3.4 + rng.float(), 4).rotateX(0));
      break;
    case 'palmGate':
      for (const [s, y] of F) for (const z of [-3, 2]) palm(k, s * (half + 1), z, 15, -s * 0.36, y);
      break;
    case 'sailRope':
      // Pennants and sails on ropes between two masts
      for (const [s, y] of F) k.add(of(WOOD, 1), cyl(0.3, 0.5, 17 - y, s * half, (17 + y) / 2, 0, 7)).add(0xff6a5a, cone(0.6, 1.2, s * half, 17.4, 0, 6));
      for (let q = 0; q < 18; q++) {
        const f = (v: number): number => 16.4 - 4 * (1 - ((2 * v) / 18 - 1) ** 2);
        const x = (q / 18 - 0.5) * half * 2;
        k.add(0xd8ccb0, beam(x, f(q), 0, x + (half * 2) / 18, f(q + 1), 0, 0.1));
        const c = of([0xff6a5a, 0xffc04a, 0x3ab0b8, 0xf4f0e8], q);
        for (const back of [0, Math.PI]) k.add(c, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.8, 0, 0, 0, -2, 0, 0.8, 0, 0], 3)).rotateY(back).translate(x + 0.8, f(q + 0.5), 0));
      }
      break;
    case 'coastViaduct': {
      const S0 = [0xe4d2b0, 0xd8c4a0, 0xf0e0c0];
      const H = 13.4;
      for (const [s, y] of F) for (const x of [half, half + 14]) k.box(of(S0, 0), 3, H - y + 3, 5, s * x, (H + y) / 2 - 1.4, 0).box(of(S0, 1), 3.8, 0.8, 5.8, s * x, H - 2.6, 0);
      const n = 17;
      for (let q = 0; q < n; q++) {
        const a = Math.PI * ((q + 0.5) / n);
        const [tx, ty] = [-Math.sin(a) * (half - 1.4), Math.cos(a) * 3];
        k.add(of(S0, q), box((Math.hypot(tx, ty) * Math.PI) / n + 0.4, 1.3, 5).rotateZ(Math.atan2(ty, tx)).translate(Math.cos(a) * (half - 1.4), H - 3 + Math.sin(a) * 3, 0));
      }
      for (const [s] of F) for (let q = 0; q < 7; q++) {
        const a = Math.PI * ((q + 0.5) / 7);
        k.add(of(S0, q), box(2.6, 1.3, 5).rotateZ(a - Math.PI / 2).translate(s * (half + 7) + Math.cos(a) * 5.6, H - 3.4 + Math.sin(a) * 3, 0));
      }
      k.box(of(S0, 2), (half + 20) * 2, 1, 5.6, 0, H + 0.6, 0);
      for (const z of [-2.7, 2.7]) k.box(of(S0, 0), (half + 20) * 2, 1, 0.4, 0, H + 1.5, z);
      const cars: Array<[THREE.BufferGeometry, number]> = [];
      for (let q = 0; q < 3; q++) cars.push([box(7.4, 3, 2.6, (q - 1) * 7.9, 2, 0), of([0xe8584a, 0xfcf4e8, 0x3a8ab0], q)], [box(6.6, 1, 2.66, (q - 1) * 7.9, 2.5, 0), 0x2a3a5a], [box(7.6, 0.3, 2.9, (q - 1) * 7.9, 3.6, 0), 0xfcf8f0]);
      k.move('cable', -half - 20, H + 1.1, 0, 10, 0, cars, { way: new THREE.Vector3((half + 20) * 2, 0, 0), at: rng.float() });
      break;
    }
    case 'dockCrane':
      for (const [s, y] of F) for (const z of [-2.6, 2.6]) k.add(0x3a8ab0, beam(s * half, y, z * 1.3, s * half, 14, z * 0.7, 0.7));
      for (const z of [-1.8, 1.8]) k.box(0x3a8ab0, half * 2 + 10, 1.2, 0.6, 0, 14.4, z);
      k.move('cable', -half * 0.6, 14, 0, 1.4, 0, [[box(3, 1.4, 3, 0, 1, 0), 0xfcf4e8], [box(0.1, 2.4, 0.1, 0, -1, 0), 0x2a3448], [box(3.4, 1.6, 2, 0, -2.8, 0), 0xe8584a]], { way: new THREE.Vector3(half * 1.2, 0, 0) });
      break;
    default: return false;
  }
  return true;
}
