// Landmarks underground: giant crystals, a mine hoist, an old platform with its train, a bunker door, a laboratory.
// Local +Z faces the road.
import * as THREE from 'three';
import type { Kit } from '../kit';
import { beam, box, cone, cyl, stone } from '../shapes';
import { frustum } from './ancient';
import { locomotive, oreCart, railCar, rails, wheel } from './frontier';

const WOOD = [0x7a5038, 0x6a4430, 0x8a5f42];
const STEEL = 0x6a7088;
const DARK = 0x24222e;
const ROCK = [0x5a4c62, 0x4a4054, 0x6e5e76];
export const of = (l: readonly number[], q: number): number => l[((q % l.length) + l.length) % l.length] ?? 0xffffff;

/** A crystal: six sides, a pointed top, lit from inside. */
export function crystal(k: Kit, x: number, y: number, z: number, h: number, r: number, lean: number, dir: number, c: number, tip: number): void {
  const at = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ(lean).rotateY(dir).translate(x, y, z);
  k.shine(c, at(new THREE.CylinderGeometry(r * 0.82, r, h * 0.74, 6, 1, true).translate(0, h * 0.37, 0))).shine(tip, at(new THREE.ConeGeometry(r * 0.82, h * 0.26, 6).translate(0, h * 0.87, 0)));
  // Dark facets between the bright ones give it edges
  for (let q = 0; q < 3; q++) k.add(c, at(box(r * 0.5, h * 0.7, 0.1).translate(0, h * 0.36, r * 0.9).rotateY(q * 2.09 + 0.5)));
}

export function crystalGiant(k: Kit, r: number, blue: boolean): void {
  const [a, b, c] = blue ? [0x2a8af0, 0x4ad0ff, 0xd8faff] : [0x9a3af0, 0xf06aff, 0xffe0ff];
  for (let q = 0; q < 9; q++) {
    const s = q === 0 ? 1 : k.rng.range(0.3, 0.72);
    const d = q === 0 ? 0 : r * (0.16 + 0.07 * q);
    const w = q * 2.4;
    crystal(k, Math.cos(w) * d, -1, Math.sin(w) * d * 0.8, r * 1.55 * s, r * 0.15 * (0.5 + s * 0.6), q ? 0.2 + 0.05 * q : 0.06, -w, q % 2 ? a : b, c);
  }
  for (let q = 0; q < 12; q++) k.add(of(ROCK, q), stone(k.rng, 0, r * 0.16, r * 0.09, r * 0.14, 0.24).translate(Math.cos(q * 0.52) * r * 0.75, 0.2, Math.sin(q * 0.52) * r * 0.62));
  k.glow(0, r * 0.7, r * 0.3, r * 0.75, b, 0.75).glow(r * 0.3, r * 0.3, r * 0.5, r * 0.4, c, 0.4).glow(-r * 0.4, r * 0.3, r * 0.4, r * 0.4, b, 0.4);
}

export function mushroomTall(k: Kit, x: number, z: number, h: number, c: number, under: number): void {
  k.add(0xb8a8d8, cyl(h * 0.05, h * 0.085, h, x, h / 2, z, 8)).add(c, new THREE.CylinderGeometry(h * 0.16, h * 0.44, h * 0.2, 10).translate(x, h * 1.02, z), new THREE.ConeGeometry(h * 0.16, h * 0.07, 10).translate(x, h * 1.155, z));
  k.shine(under, new THREE.CylinderGeometry(h * 0.44, h * 0.3, h * 0.05, 10).translate(x, h * 0.9, z));
  for (let q = 0; q < 6; q++) k.shine(0xeaffff, box(h * 0.05, h * 0.025, h * 0.05).translate(x + Math.cos(q * 1.05) * h * 0.27, h * 1.08, z + Math.sin(q * 1.05) * h * 0.27));
  k.glow(x, h * 0.84, z, h * 0.6, under, 0.6);
}

/** Shaft with a cage, winding engine, ore heaps, a string of carts. */
export function hoist(k: Kit, r: number): void {
  const h = 21;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.add(WOOD[0] ?? 0, beam(x * 3.8, -1, z * 3.4, x * 1.9, h, z * 1.8, 0.7));
  for (let q = 1; q < 6; q++) {
    const y = q * 3.7;
    const s = 3.8 - (1.9 * y) / h;
    for (const e of [-1, 1]) k.box(WOOD[2] ?? 0, s * 2 + 0.6, 0.45, 0.45, 0, y, e * s * 0.92).box(WOOD[2] ?? 0, 0.45, 0.45, s * 1.84 + 0.6, e * s, y, 0).add(WOOD[1] ?? 0, beam(-s, y - 3.4, e * s * 0.92, s, y, e * s * 0.92, 0.26));
  }
  k.box(DARK, 4, 0.2, 4, 0, 0.1, 0);
  for (const z of [-0.8, 0.8]) k.move('spinZ', 0, h + 1.4, z, 0.9, 0, [[new THREE.TorusGeometry(1.7, 0.16, 4, 16), DARK], [box(3.2, 0.16, 0.14), DARK], [box(0.16, 3.2, 0.14), DARK]]);
  k.move('bob', 0, 7, 0, 0.35, 5, [[box(2.6, 3, 2.6), 0xb06a3a], [box(2.7, 0.2, 2.7, 0, 1.6, 0), DARK], [box(0.1, 14, 0.1, 0, 8.6, 0), DARK]]);
  k.at(r * 0.56, 0, -2, 0, () => {
    k.box(0x7a5a4a, 8, 5, 6, 0, 2.3, 0).box(0x4a3a40, 8.8, 0.5, 6.8, 0, 5, 0);
    for (let q = 0; q < 3; q++) k.pane(0xffc870, 1.4, 1.6, (q - 1) * 2.4, 2.6, 3.03, 0, true);
    k.glow(0, 2.6, 4, 4, 0xffb050, 0.6).add(DARK, beam(-4, 4.4, 0, -r * 0.56, h + 1.4, 0, 0.12));
  });
  for (let q = 0; q < 4; q++) k.add(of([0x6a5a62, 0xe0b040, 0x5a4c54], q), cone(3.4 - q * 0.3, 2.8, -r * 0.55 + (q % 2) * 3.4, 1.2, -r * 0.2 + q * 2.2, 8));
  k.at(0, 0, r * 0.5, 0, () => {
    rails(k, r * 1.6, 0);
    for (let q = 0; q < 4; q++) k.at(-r * 0.5 + q * 3.7, 0.24, 0, 0, () => oreCart(k, q % 2 === 0));
  });
  for (const x of [-4.4, 4.4]) k.shine(0xffe0a0, box(0.5, 0.5, 0.5, x, 7, 3.4)).glow(x, 7, 3.8, 6, 0xffc060, 0.9);
}

/** Metro: a tiled platform with columns, lit signs and a train standing at it. */
export function platform(k: Kit, r: number, tone: number): void {
  const L = r * 1.8;
  k.box(0x8a8898, L, 1.6, 5.6, 0, 0.6, -2.4).box(0xf0c040, L, 0.1, 0.5, 0, 1.45, 0.2).box(0xd8dce4, L, 7.4, 0.6, 0, 4.4, -5.4).box(tone, L, 0.9, 0.7, 0, 4.6, -5.3).box(tone, L, 0.3, 0.7, 0, 2.2, -5.3).box(0x6a6878, L, 0.6, 8, 0, 8.2, -2.4);
  for (let q = 0; q < 7; q++) {
    const x = (q / 6 - 0.5) * L * 0.92;
    k.add(tone, cyl(0.46, 0.46, 6.6, x, 4.7, -0.8, 10)).box(0xe8ecf4, 1.6, 0.4, 1.6, x, 7.8, -0.8).shine(0xf4fcff, box(3.4, 0.16, 0.5, x + L * 0.075, 7.8, -2.6));
    if (q % 2) k.sign('METRO', 4, 1, x + L * 0.075, 6, -4.9);
  }
  k.glow(0, 7, -1, 9, 0xd8f4ff, 0.6).glow(-L * 0.3, 7, -1, 7, 0xd8f4ff, 0.5).glow(L * 0.3, 7, -1, 7, 0xd8f4ff, 0.5);
  k.at(0, 0, 3, 0, () => {
    rails(k, L, 0);
    for (let q = 0; q < 3; q++) k.at((q - 1) * L * 0.29, 0.3, 0, 0, () => metroCar(k, L * 0.28, tone, q === 2));
  });
}

export function metroCar(k: Kit, l: number, tone: number, head: boolean): void {
  k.box(0xe4e8f0, l, 3.4, 2.9, 0, 2.5, 0).box(tone, l + 0.04, 0.8, 2.94, 0, 1.4, 0).box(0x5a5e74, l * 0.96, 0.4, 2.5, 0, 4.3, 0).box(DARK, l * 0.9, 0.9, 2.2, 0, 0.5, 0);
  const n = Math.round(l / 2.6);
  for (let q = 0; q < n; q++) for (const s of [-1, 1]) k.pane(q % 3 === 1 ? 0x9ab0c8 : 0xfff0c8, q % 3 === 1 ? 1.4 : 1.7, q % 3 === 1 ? 2.6 : 1.2, ((q + 0.5) / n - 0.5) * l * 0.96, q % 3 === 1 ? 2.3 : 2.9, s * 1.48, s > 0 ? 0 : Math.PI, q % 3 !== 1);
  if (head) k.pane(0x2a3a5a, 2.2, 1.4, l / 2 + 0.03, 3, 0, Math.PI / 2).shine(0xfff0c0, box(0.1, 0.4, 0.5, l / 2 + 0.02, 1.4, -0.9), box(0.1, 0.4, 0.5, l / 2 + 0.02, 1.4, 0.9)).glow(l / 2 + 0.6, 1.5, 0, 4, 0xffe0a0, 0.8);
}

/** A railway nobody uses any more: brick arches, a leaning engine, a broken signal. */
export function deadStation(k: Kit, r: number): void {
  const B = [0x8a4e40, 0x7a4438, 0x9a5a48];
  for (let q = 0; q < 5; q++) {
    const x = (q - 2) * r * 0.4;
    k.box(of(B, q), 2.4, 13, 4, x, 5.5, -r * 0.3).box(0xa89a90, 3, 0.8, 4.6, x, 9.4, -r * 0.3);
    if (q < 4) for (let e = 0; e < 7; e++) {
      const a = Math.PI * ((e + 0.5) / 7);
      if (q === 2 && e > 4) continue;
      k.add(of(B, q + e), box(2.6, 1.3, 3.8).rotateZ(a - Math.PI / 2).translate(x + r * 0.2 + Math.cos(a) * r * 0.15, 9.6 + Math.sin(a) * r * 0.13, -r * 0.3));
    }
  }
  k.box(B[1] ?? 0, r * 1.9, 2, 4.2, 0, 14.6, -r * 0.3);
  rails(k, r * 1.9, 4);
  k.at(3, 0.1, 4, 0.04, () => {
    k.at(0, 0, 0, 0, () => locomotive(k));
  });
  k.at(-9, -0.2, 4.6, -0.12, () => railCar(k, 0x6a4a3a));
  k.at(-19, 0.2, 3.4, 0.3, () => railCar(k, 0x5a5a4a, true));
  for (let q = 0; q < 10; q++) k.add(of(B, q), stone(k.rng, 0, k.rng.range(0.6, 1.5), k.rng.range(0.4, 1), k.rng.range(0.6, 1.4), 0.2).translate(k.rng.signed() * r * 0.8, 0.2, k.rng.range(-r * 0.2, r * 0.5)));
  for (const x of [-r * 0.6, r * 0.6]) k.box(DARK, 0.24, 6, 0.24, x, 3, 7).shine(0xff5a4a, box(0.5, 0.5, 0.4, x, 6, 7.1)).glow(x, 6, 7.4, 4, 0xff4a3a, 0.8);
  wheel(k, r * 0.3, 0.9, 9, 0.9, 0x6a4430);
}

/** A round steel door half open, light behind it, lamps, sandbags, a truck. */
export function blastDoor(k: Kit, r: number): void {
  const C = 0x8a8c94;
  for (const s of [-1, 1]) k.add(C, frustum(r * 0.75, 17, 9, 0.82, s * r * 0.62, -1, -r * 0.24)).box(0x6a6c76, r * 0.6, 0.8, 7, s * r * 0.58, 12, -r * 0.2);
  k.add(C, frustum(r * 1.1, 7, 9, 0.9, 0, 11.4, -r * 0.24)).pane(0xffd8a0, 9.6, 10, 0, 5, -r * 0.24 + 1.2, 0, true).box(0x4a4c58, 12, 12, 1.6, 0, 5.6, -r * 0.24 + 0.2);
  k.shine(0xffe0b0, new THREE.CircleGeometry(4.9, 18).translate(0, 5.2, -r * 0.24 + 1.1)).glow(0, 5, -r * 0.24 + 4, 13, 0xffc070, 0.7);
  k.add(0x5a5e6c, new THREE.TorusGeometry(5.3, 0.6, 5, 20).translate(0, 5.2, -r * 0.24 + 1.1));
  // The door itself, swung aside
  k.at(6.6, 5.2, -r * 0.24 + 4.4, -1.05, () => {
    k.add(0x6e727f, new THREE.CylinderGeometry(4.9, 4.9, 1.5, 18).rotateX(Math.PI / 2)).add(0x565a68, new THREE.TorusGeometry(3.4, 0.3, 4, 18).translate(0, 0, 0.8)).add(0xd0a030, new THREE.CylinderGeometry(0.9, 0.9, 0.5, 10).rotateX(Math.PI / 2).translate(0, 0, 0.9));
    for (let q = 0; q < 8; q++) k.add(0x4a4e5a, box(0.5, 1.6, 0.5).translate(0, 4.2, 0.6).rotateZ(q * 0.785));
  });
  for (let q = 0; q < 14; q++) k.box(q % 2 ? 0x24222e : 0xe0b030, 1, 0.12, 0.5, (q - 6.5) * 1.05, 0.12, 2);
  k.sign('BUNKER 09', 9, 2.25, 0, 14.6, -r * 0.24 + 4.7);
  for (const s of [-1, 1]) {
    k.shine(0xff3a2a, box(0.7, 0.7, 0.5, s * 7.4, 11.4, -r * 0.24 + 4.6)).glow(s * 7.4, 11.4, -r * 0.24 + 5, 6, 0xff3a2a, 0.9);
    for (let q = 0; q < 7; q++) k.add(of([0xa89a78, 0x98895e], q), stone(k.rng, 0, 1, 0.4, 0.6, 0.12, 0.8).translate(s * (9 + (q % 4) * 1.5), 0.3 + Math.floor(q / 4) * 0.7, 5));
  }
  k.at(r * 0.6, 0, r * 0.36, -0.3, () => {
    k.box(0x5a6a4a, 6.6, 1.5, 2.6, 0, 1.6, 0).box(0x5a6a4a, 1.8, 1.4, 2.5, 2.2, 3, 0).box(0x4a5a40, 4, 1.6, 2.6, -1.2, 3, 0).pane(0x9ab0b8, 2, 0.9, 3.13, 3, 0, Math.PI / 2);
    for (const x of [-2.2, -0.4, 2.2]) for (const z of [-1.2, 1.2]) k.add(0x1c1a26, cyl(0.6, 0.6, 0.4, 0, 0, 0, 9).rotateX(Math.PI / 2).translate(x, 0.6, z));
  });
}

/** Halls of dripstone: columns from floor to roof and terraces of pools. */
export function dripstone(k: Kit, r: number): void {
  const T = [0xb89a88, 0xa08478, 0xd0b4a0, 0x8a7068];
  for (let q = 0; q < 6; q++) {
    const a = q * 2.4;
    const d = q ? r * 0.18 * Math.sqrt(q) * 1.6 : 0;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d * 0.7 - r * 0.2];
    const h = q ? k.rng.range(14, 26) : 34;
    const w = q ? k.rng.range(1.4, 2.4) : 4;
    let y = -1;
    for (let e = 0; e < 7; e++) {
      const hh = (h + 1) / 7;
      const f = (v: number): number => w * (0.45 + 1.1 * Math.abs(v / 7 - 0.52) ** 1.1);
      k.add(of(T, q + e), new THREE.CylinderGeometry(f(e + 1) * (e % 2 ? 1.12 : 0.94), f(e) * (e % 2 ? 0.94 : 1.12), hh, 9).translate(x, y + hh / 2, z));
      y += hh;
    }
  }
  for (let q = 0; q < 9; q++) {
    const a = 0.2 + q * 0.34;
    const [x, z, y, w] = [Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.5, 0.5 + (q % 3) * 0.5, 2.4 + (q % 2)];
    k.add(of(T, q + 2), cyl(w, w * 0.8, 1 + y, x, y / 2, z, 9)).shine(0x5ae0f0, new THREE.CircleGeometry(w * 0.84, 9).rotateX(-Math.PI / 2).translate(x, y + 0.53, z));
  }
  k.glow(0, 2, r * 0.4, 9, 0x4ad0e0, 0.6).glow(0, 14, 2, 8, 0xffd0a0, 0.3);
}

/** Three great pipes let their water go into a basin. */
export function outfall(k: Kit, r: number): void {
  const B = [0x7a5a50, 0x6a4c44, 0x8a6a5c];
  k.box(B[0] ?? 0, r * 1.7, 17, 6, 0, 7, -r * 0.4);
  for (let q = 0; q < 9; q++) k.box(B[1] ?? 0, r * 1.72, 0.2, 6.1, 0, q * 1.9 + 0.4, -r * 0.4);
  for (const [x, y, w] of [[-0.5, 8.4, 2.7], [0, 9.6, 3.5], [0.5, 8.4, 2.7]] as const) {
    const X = x * r;
    k.add(0x9a9aa8, new THREE.CylinderGeometry(w, w, 4.4, 14, 1, true).rotateX(Math.PI / 2).translate(X, y, -r * 0.4 + 4)).add(0x5a5a68, new THREE.TorusGeometry(w, 0.4, 5, 14).translate(X, y, -r * 0.4 + 6.2)).add(0x141018, new THREE.CircleGeometry(w * 0.98, 14).translate(X, y, -r * 0.4 + 3.2));
    for (let q = 0; q < 4; q++) k.box(0x4a4450, 0.24, w * 1.9, 0.2, X + (q - 1.5) * w * 0.44, y, -r * 0.4 + 5.4);
    k.fall(X, y - w * 0.3, -r * 0.4 + 5.8, w * 1.5, y - 0.4, 3.4, false);
  }
  k.add(0x8a8a98, new THREE.TorusGeometry(r * 0.62, 1, 4, 22).rotateX(-Math.PI / 2).scale(1, 0.6, 0.6).translate(0, 0.2, r * 0.18));
  k.shine(0x6ac84a, new THREE.CircleGeometry(r * 0.6, 22).rotateX(-Math.PI / 2).scale(1, 1, 0.6).translate(0, 0.3, r * 0.18)).glow(0, 2, r * 0.2, 12, 0x6ae04a, 0.5);
  k.box(0x5a5a68, r * 1.7, 0.2, 1.6, 0, 13.4, -r * 0.4 + 4).box(0x5a5a68, r * 1.7, 0.12, 0.12, 0, 14.6, -r * 0.4 + 4.7);
  for (const x of [-0.75, -0.25, 0.25, 0.75]) k.shine(0xffe0a0, box(0.6, 0.6, 0.4, x * r, 14.6, -r * 0.4 + 3.2)).glow(x * r, 14.4, -r * 0.4 + 4, 5, 0xffc070, 0.8);
}

/** A pillar of rock that rises out of the dark, crystals in its side. */
export function abyssPillar(k: Kit, r: number): void {
  let y = -46;
  for (let q = 0; q < 12; q++) {
    const h = 9;
    const w = r * (0.42 + 0.22 * Math.abs(q - 5.4) / 5.4) * (q % 2 ? 1.06 : 0.94);
    k.add(of(ROCK, q), new THREE.CylinderGeometry(w * 0.96, w, h, 9).rotateY(q * 0.4).translate(k.rng.signed() * 0.8, y + h / 2, k.rng.signed() * 0.8));
    y += h;
  }
  for (let q = 0; q < 14; q++) {
    const a = q * 2.4;
    const yy = -26 + q * 5.4;
    crystal(k, Math.cos(a) * r * 0.42, yy, Math.sin(a) * r * 0.42, 5 + (q % 4) * 1.7, 0.8, 0.9, -a, q % 3 ? 0x2ab8f0 : 0xb04af0, 0xe0faff);
    if (q % 2) k.glow(Math.cos(a) * r * 0.6, yy + 2, Math.sin(a) * r * 0.6, 7, q % 3 ? 0x3ac8ff : 0xb05aff, 0.6);
  }
}

/** White halls, a glass dome with plants in it, tanks of bright liquid. */
export function labDome(k: Kit, r: number): void {
  k.add(0xd8e0ec, cyl(r * 0.6, r * 0.64, 2.4, 0, 1, -r * 0.1, 20)).shine(0x5ae0ff, cyl(r * 0.61, r * 0.61, 0.24, 0, 2.3, -r * 0.1, 20));
  // Ribs of the dome; the plants inside glow green
  for (let q = 0; q < 10; q++) {
    const a = (q / 10) * Math.PI * 2;
    for (let e = 0; e < 5; e++) {
      const p = (v: number): readonly [number, number, number] => [Math.cos(a) * Math.cos((v / 5) * 1.57) * r * 0.56, 2.4 + Math.sin((v / 5) * 1.57) * r * 0.56, -r * 0.1 + Math.sin(a) * Math.cos((v / 5) * 1.57) * r * 0.56];
      const [A, B] = [p(e), p(e + 1)];
      k.add(0xf4f8ff, beam(A[0], A[1], A[2], B[0], B[1], B[2], 0.34));
    }
  }
  for (const v of [0.34, 0.66]) k.add(0xf4f8ff, new THREE.TorusGeometry(Math.cos(v * 1.57) * r * 0.56, 0.18, 4, 20).rotateX(Math.PI / 2).translate(0, 2.4 + Math.sin(v * 1.57) * r * 0.56, -r * 0.1));
  for (let q = 0; q < 13; q++) k.add(of([0x4aa84a, 0x6ac85a, 0x3a8a4a], q), stone(k.rng, 0, 2, 1.6 + (q % 4) * 0.9, 2, 0.2).translate(Math.cos(q * 2.4) * r * 0.36 * Math.sqrt(q / 13), 3.4 + (q % 4), -r * 0.1 + Math.sin(q * 2.4) * r * 0.36 * Math.sqrt(q / 13)));
  k.glow(0, 8, 0, r * 0.7, 0x8affa0, 0.5);
  for (const s of [-1, 1]) for (let q = 0; q < 3; q++) {
    const [x, z] = [s * r * (0.72 + q * 0.0), -r * 0.4 + q * r * 0.34];
    const c = [0x4affc0, 0x5ab8ff, 0xff7ad0][q] ?? 0x4affc0;
    k.add(0xc0c8d8, cyl(2, 2.2, 1, x, 0.4, z, 12), cyl(2.1, 1.9, 0.9, x, 9.4, z, 12)).shine(c, cyl(1.6, 1.6, 8, x, 5, z, 12));
    for (let e = 0; e < 4; e++) k.box(0x8a94a8, 0.2, 8.4, 0.2, x + Math.cos(e * 1.57 + 0.78) * 1.8, 5, z + Math.sin(e * 1.57 + 0.78) * 1.8);
    k.glow(x, 5, z + 1.5, 8, c, 0.6);
  }
  k.sign('LAB', 5, 1.25, 0, 4.4, r * 0.52).box(0xd8e0ec, 7, 5, 4, 0, 2.4, r * 0.44).pane(0x9af0ff, 3.4, 3.4, 0, 1.8, r * 0.44 + 2.03, 0, true);
}

/** Ring that hums: coils, a bright core, cables. */
export function reactor(k: Kit, r: number): void {
  k.add(0x5a6278, cyl(r * 0.5, r * 0.56, 1.6, 0, 0.6, 0, 18));
  const R = r * 0.46;
  const y = R + 3.4;
  k.add(0xb0bacc, new THREE.TorusGeometry(R, r * 0.09, 8, 24).translate(0, y, 0));
  for (let q = 0; q < 12; q++) k.add(q % 2 ? 0xe08a3a : 0x6a7288, new THREE.TorusGeometry(r * 0.115, r * 0.03, 5, 10).rotateY(Math.PI / 2).translate(R, 0, 0).rotateZ((q / 12) * Math.PI * 2).translate(0, y, 0));
  k.shine(0xe8ffff, stone(k.rng, 1, r * 0.17, r * 0.17, r * 0.17, 0.02).translate(0, y, 0)).glow(0, y, 1, r * 1.1, 0x5ae8ff, 0.9);
  k.move('spinY', 0, y, 0, 1.4, 0, [[new THREE.TorusGeometry(r * 0.26, 0.24, 4, 18), 0xd8f8ff], [new THREE.TorusGeometry(r * 0.3, 0.2, 4, 18).rotateX(1), 0x9ae0ff]]);
  for (const s of [-1, 1]) {
    k.add(STEEL, beam(s * r * 0.5, 0, 0, s * R * 0.98, y, 0, 1.4)).box(0xd8e0ec, 5, 4, 4, s * r * 0.76, 2, r * 0.3);
    for (let q = 0; q < 3; q++) k.pane(q % 2 ? 0x5affc0 : 0x5ab8ff, 1.1, 0.8, s * r * 0.76 + (q - 1) * 1.4, 2.6, r * 0.3 + 2.03, 0, true);
    for (let q = 0; q < 4; q++) k.add(DARK, beam(s * r * 0.76, 3.4, r * 0.3 - q * 0.6, s * r * 0.5, 1.6, -q * 0.7, 0.3));
  }
}

export { STEEL, DARK, WOOD, ROCK };
