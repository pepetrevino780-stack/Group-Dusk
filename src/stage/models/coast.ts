// Landmarks by the sea. Local +Z faces the road; what stands in the water has y = 0 at its surface.
import * as THREE from 'three';
import { house, windowAt } from '../buildings';
import type { Kit } from '../kit';
import type { GroundAt } from '../marks';
import { beam, box, cone, cyl, stone } from '../shapes';

const WOOD = [0xa8815c, 0x96704c, 0xb8936c];
const ROCK = [0xb8a488, 0xa08c74, 0xccb89a];
const GREEN = [0x6aa84a, 0x88c05a, 0x5a9444];
export const of = (l: readonly number[], q: number): number => l[((Math.round(q) % l.length) + l.length) % l.length] ?? 0xffffff;
const HULL = [0xd8483a, 0x2f7ab0, 0xf0ece0, 0x3a9a86, 0xf0b040, 0x4a5a9a];

/** White tower with red bands on a head of rock; its light turns. */
export function lighthouse(k: Kit, h: number): void {
  for (let q = 0; q < 12; q++) {
    const a = q * 0.52;
    const s = k.rng.range(3, 5.4);
    k.add(of(ROCK, q), stone(k.rng, 0, s, s * 1.1, s, 0.2).translate(Math.cos(a) * 9, -1 + (q % 3) * 0.6, Math.sin(a) * 8));
  }
  k.add(of(ROCK, 1), cyl(9.4, 11.5, 5, 0, 0.4, 0, 11)).add(of(GREEN, 0), cyl(9, 9.5, 0.5, 0, 3.1, 0, 11));
  const n = 7;
  const y0 = 3.2;
  for (let q = 0; q < n; q++) {
    const r = (v: number): number => 3.4 - (1.35 * v) / n;
    k.add(q % 2 ? 0xe0483a : 0xf8f4ec, new THREE.CylinderGeometry(r(q + 1), r(q), h / n, 14).translate(0, y0 + ((q + 0.5) * h) / n, 0));
    if (q % 2 === 0) k.pane(0xffe0a0, 0.8, 1.3, 0, y0 + ((q + 0.5) * h) / n, r(q + 0.5) + 0.04, 0, true);
  }
  const t = y0 + h;
  k.add(0x3a4458, cyl(3.1, 3.1, 0.5, 0, t + 0.2, 0, 14)).add(0xfff0c0, cyl(1.5, 1.5, 0.1, 0, t + 0.5, 0, 10)).shine(0xfff4d0, cyl(1.5, 1.5, 2.4, 0, t + 1.7, 0, 10)).add(0xe0483a, cone(2.4, 2, 0, t + 3.9, 0, 12)).add(0x3a4458, cyl(0.08, 0.08, 2, 0, t + 5.6, 0, 5));
  for (let q = 0; q < 12; q++) k.box(0x3a4458, 0.1, 1.2, 0.1, Math.cos(q * 0.524) * 2.9, t + 1, Math.sin(q * 0.524) * 2.9);
  k.add(0x3a4458, new THREE.TorusGeometry(2.9, 0.08, 4, 18).rotateX(Math.PI / 2).translate(0, t + 1.6, 0));
  k.glow(0, t + 1.7, 0, 9, 0xfff0c0, 1);
  // Two beams that sweep round
  const beamOf = (yaw: number): THREE.BufferGeometry => new THREE.CylinderGeometry(4.6, 0.7, 60, 8, 1, true).rotateZ(-Math.PI / 2).translate(31, 0, 0).rotateY(yaw);
  k.move('spinY', 0, t + 1.7, 0, 0.7, 0, [[beamOf(0), 0xfff0c0], [beamOf(Math.PI), 0xfff0c0]], { shine: true });
  k.at(6.4, 3.2, 1.6, -0.5, () => house(k, { w: 6, d: 5, floors: 1, wall: 0xf8f4ec, trim: 0x3a7ab0, roof: 0xd8604a, shape: 'gable', chimney: true, shutters: 0x3a7ab0, sink: 0, lit: 1 }));
}

export function boat(k: Kit, l: number, c: number, o: { sail?: number; cabin?: boolean } = {}): void {
  const w = l * 0.34;
  const p = [[-0.5, 0.42], [-0.42, 0.5], [0.12, 0.5], [0.5, 0]] as const;
  const pos: number[] = [];
  const V = (q: number, s: number, y: number): readonly [number, number, number] => [(p[q]?.[0] ?? 0) * l * (y ? 1 : 0.88), y ? l * 0.14 + (q === 3 ? l * 0.05 : 0) : -l * 0.05, (p[q]?.[1] ?? 0) * w * s * (y ? 1 : 0.7)];
  for (const s of [-1, 1]) for (let q = 0; q < 3; q++) {
    const [a, b, d, e] = [V(q, s, 0), V(q + 1, s, 0), V(q, s, 1), V(q + 1, s, 1)];
    if (s > 0) pos.push(...a, ...b, ...e, ...a, ...e, ...d);
    else pos.push(...b, ...a, ...e, ...e, ...a, ...d);
  }
  const [a, b, d, e] = [V(0, -1, 0), V(0, 1, 0), V(0, -1, 1), V(0, 1, 1)];
  pos.push(...a, ...b, ...e, ...a, ...e, ...d);
  k.add(c, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)));
  k.add(of(WOOD, 2), new THREE.CircleGeometry(0.5, 7).scale(l * 0.88, w * 0.9, 1).rotateX(-Math.PI / 2).translate(-l * 0.05, l * 0.115, 0)).box(0xf8f4ec, l * 0.9, l * 0.025, w * 1.04, -l * 0.08, l * 0.145, 0);
  if (o.cabin) k.box(0xf8f4ec, l * 0.26, l * 0.22, w * 0.62, -l * 0.14, l * 0.25, 0).box(c, l * 0.3, l * 0.03, w * 0.7, -l * 0.14, l * 0.37, 0).pane(0x3a5a7a, l * 0.2, l * 0.09, -l * 0.14, l * 0.28, w * 0.315).pane(0x3a5a7a, l * 0.2, l * 0.09, -l * 0.14, l * 0.28, -w * 0.315, Math.PI).add(of(WOOD, 1), cyl(0.05 * (l / 6), 0.07 * (l / 6), l * 0.5, l * 0.08, l * 0.4, 0, 5));
  if (o.sail !== undefined) {
    k.add(of(WOOD, 0), cyl(l * 0.012, l * 0.018, l * 1.15, l * 0.06, l * 0.68, 0, 5));
    const S = (pts: readonly number[]): THREE.BufferGeometry => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const main = [l * 0.04, l * 0.26, 0, -l * 0.44, l * 0.28, l * 0.05, l * 0.04, l * 1.2, 0];
    const jib = [l * 0.46, l * 0.2, 0, l * 0.1, l * 0.24, l * 0.05, l * 0.08, l * 1.08, 0];
    for (const q of [main, jib]) k.add(q === main ? o.sail : 0xfcf8f0, S(q), S([q[0] ?? 0, q[1] ?? 0, q[2] ?? 0, q[6] ?? 0, q[7] ?? 0, q[8] ?? 0, q[3] ?? 0, q[4] ?? 0, q[5] ?? 0]));
  }
}

/** Boats at anchor, rocking. */
export function moored(k: Kit, x: number, z: number, yaw: number, l: number, c: number, o: { sail?: number; cabin?: boolean } = {}): void {
  k.at(x, 0.1, z, yaw, () => boat(k, l, c, o));
}

export function pier(k: Kit, len: number, w: number, y = 1.7): void {
  for (let q = 0; q < len / 0.9; q++) if (q % 13 !== 8) k.box(of(WOOD, q), w, 0.16, 0.8, 0, y, -q * 0.9);
  for (let q = 0; q <= len / 4.4; q++) for (const s of [-1, 1]) k.add(of(WOOD, 1), cyl(0.18, 0.22, y + 7, s * (w / 2 - 0.1), y / 2 - 2.6, -q * 4.4, 6));
  for (const s of [-1, 1]) for (let q = 0; q < len / 4.4; q++) k.box(of(WOOD, 2), 0.12, 0.12, 4.4, s * (w / 2 - 0.1), y + 0.95, -q * 4.4 - 2.2);
}

/** Painted houses on the quay, piers with boats, nets drying. */
export function fishTown(k: Kit, r: number, gy: GroundAt): void {
  const C = [0xe8584a, 0xf0b84a, 0x4a9ac0, 0xf4ece0, 0x5ab08a, 0xf08a5a, 0x7a6ab8];
  for (let q = 0; q < 9; q++) {
    const a = -1.25 + (q * 2.5) / 8;
    const [x, z] = [Math.sin(a) * r * 0.82, -Math.cos(a) * r * 0.34 + (q % 2) * 2.4];
    k.at(x, Math.max(0, gy(x, z)), z, -a * 0.35, () => house(k, { w: 6.4, d: 6.4, floors: 1 + (q % 3 ? 1 : 0), wall: of(C, q), trim: 0xfcf8f0, roof: of([0x8a4a44, 0x5a6480, 0xa8584a], q), shape: q % 4 === 1 ? 'cross' : 'gable', chimney: q % 2 === 0, shutters: 0xfcf8f0, sink: 4, lit: 0.8, ...(q % 4 === 2 ? { shop: 'FISH' as const, awning: 0x2f7ab0 } : {}) }));
  }
  // Quay on both ends, piers out over the water, away from the road
  for (const s of [-1, 1]) k.box(0xb8b0a8, 5, 3.4, r * 0.9, s * r * 0.98, -1.2, -r * 0.1);
  for (const [x, z, l, yaw] of [[-r * 0.98, r * 0.12, 20, 1.75], [-r * 0.98, -r * 0.34, 16, 1.2], [r * 0.98, r * 0.12, 22, -1.75], [r * 0.98, -r * 0.34, 16, -1.2]] as const) k.at(x, -0.9, z, yaw, () => {
    pier(k, l, 2.2);
    k.at(0, -0.7, 0, 0, () => {
      moored(k, 2.8, -l * 0.6, 1.57, 6.4, of(HULL, Math.round(l + z)), { cabin: true });
      moored(k, -2.8, -l * 0.84, 1.5, 5.4, of(HULL, Math.round(l)), l > 18 ? { sail: 0xfcf8f0 } : {});
    });
  });
  for (const x of [-0.24, 0.32]) k.at(x * r, 0.6, r * 0.2, 0, () => {
    for (const s of [-1, 1]) k.box(of(WOOD, 0), 0.14, 2.8, 0.14, s * 1.8, 1.4, 0);
    for (let q = 0; q < 7; q++) k.add(0x6a8a8a, beam((q - 3) * 0.5, 2.7, 0, (q - 3) * 0.6, 0.4, 0.2, 0.05), beam(-1.8, 0.6 + q * 0.3, 0.05, 1.8, 0.6 + q * 0.3, 0.05, 0.04));
  });
}

/** Huts on stilts over the shallows, joined by walkways. */
export function stiltHuts(k: Kit, r: number): void {
  const at: ReadonlyArray<readonly [number, number, number]> = [[-0.6, -0.1, 0.4], [-0.3, -0.45, 0.2], [0.05, -0.2, 0], [0.38, -0.5, -0.2], [0.68, -0.12, -0.4], [0.1, 0.3, 0]];
  at.forEach(([x, z, yaw], q) => k.at(x * r, 2.4, z * r, yaw, () => {
    for (const a of [-1, 0, 1]) for (const b of [-1, 1]) k.add(of(WOOD, 1), cyl(0.2, 0.24, 9, a * 2.8, -4, b * 2.4, 6));
    k.box(of(WOOD, 2), 7.6, 0.3, 7, 0, 0.4, 0).box(of([0xe0c090, 0xd0a878], q), 5, 2.8, 4.2, 0, 1.9, -0.6).pane(0x4a3428, 1.3, 2, 0, 1.5, 1.53).add(0xc8a45c, new THREE.ConeGeometry(4.9, 3.2, 4).rotateY(Math.PI / 4).scale(1.1, 1, 1).translate(0, 4.8, -0.6)).add(0xb08c48, new THREE.ConeGeometry(3.4, 2, 4).rotateY(Math.PI / 4).translate(0, 5.9, -0.6));
    for (const s of [-1, 1]) windowAt(k, 0.9, 1, s * 1.6, 2, 1.52, 0, 0xf4e8d0, 1);
    for (let e = 0; e < 5; e++) k.box(of(WOOD, 0), 0.12, 1, 0.12, (e - 2) * 1.8, 1, 3.4);
    k.box(of(WOOD, 0), 7.4, 0.12, 0.12, 0, 1.5, 3.4).glow(0, 2.6, 2.4, 3.4, 0xffc070, 0.7).shine(0xffd890, box(0.3, 0.4, 0.3, 1.1, 2.6, 1.8));
  }));
  for (let q = 0; q + 1 < at.length; q++) {
    const [a, b] = [at[q] ?? [0, 0, 0], at[q + 1] ?? [0, 0, 0]];
    const n = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * r / 1);
    for (let e = 0; e < n; e++) k.add(of(WOOD, e), box(1.7, 0.16, 0.86).rotateY(Math.atan2((b[0] - a[0]) * r, (b[1] - a[1]) * r)).translate((a[0] + ((b[0] - a[0]) * e) / n) * r, 2.7, (a[1] + ((b[1] - a[1]) * e) / n) * r));
  }
  moored(k, -r * 0.1, r * 0.1, 0.4, 5, 0xf0b040);
  moored(k, r * 0.5, r * 0.2, 2.2, 6, 0x3a9a86, { sail: 0xf08a5a });
}

/** Big hotel with balconies, pool, parasols and palms. */
export function resort(k: Kit, r: number): void {
  for (const [x, w, n, c] of [[-0.34, 0.62, 7, 0xfcf4e8], [0.42, 0.5, 5, 0xffe4cc]] as const) k.at(x * r, 0, -r * 0.34, 0, () => {
    const W = w * r;
    k.box(c, W, n * 3.2, 9, 0, n * 1.6, 0).box(0x3ab0b8, W + 0.6, 0.7, 9.6, 0, n * 3.2, 0);
    for (let f = 0; f < n; f++) {
      k.box(0xffffff, W + 0.6, 0.22, 2.4, 0, f * 3.2 + 0.1, 5.2);
      k.box(f % 2 ? 0x3ab0b8 : 0xff9a7a, W + 0.6, 0.8, 0.14, 0, f * 3.2 + 0.7, 6.3);
      const m = Math.round(W / 3.4);
      for (let q = 0; q < m; q++) k.pane(k.rng.chance(0.6) ? 0xffe0a0 : 0x5a8aa0, 2.2, 2.1, ((q + 0.5) / m - 0.5) * W, f * 3.2 + 1.5, 4.55, 0, k.rng.chance(0.6));
    }
  });
  k.sign('RESORT', 11, 2.75, -r * 0.34, 25.4, -r * 0.34 + 4.6);
  k.add(0xf4ecdc, new THREE.CircleGeometry(1, 22).scale(r * 0.62, r * 0.32, 1).rotateX(-Math.PI / 2).translate(0, 0.14, r * 0.26)).shine(0x5ae0ea, new THREE.CircleGeometry(1, 20).scale(r * 0.4, r * 0.18, 1).rotateX(-Math.PI / 2).translate(-r * 0.06, 0.2, r * 0.26)).glow(0, 1, r * 0.26, 9, 0x4ae0e8, 0.4);
  for (let q = 0; q < 9; q++) {
    const a = q * 0.7;
    parasol(k, Math.cos(a) * r * 0.54, r * 0.26 + Math.sin(a) * r * 0.27, of([0xff6a5a, 0xffc04a, 0x3ab0b8, 0xff9ac0], q));
  }
}

export function parasol(k: Kit, x: number, z: number, c: number): void {
  k.add(0xf4ecdc, cyl(0.07, 0.07, 2.8, x, 1.4, z, 5));
  for (let q = 0; q < 8; q++) k.add(q % 2 ? 0xfcf8f0 : c, new THREE.ConeGeometry(1.8, 0.8, 1, 1, true, (q / 8) * Math.PI * 2, Math.PI / 4).translate(x, 2.9, z));
  k.box(q2(x) ? 0xfcf8f0 : c, 0.8, 0.12, 2, x + 1.4, 0.45, z + 0.4).add(q2(x) ? 0xfcf8f0 : c, box(0.8, 0.12, 0.9).rotateX(-0.8).translate(x + 1.4, 0.75, z - 0.75));
}
const q2 = (x: number): boolean => Math.round(Math.abs(x) * 3) % 2 === 0;

/** Arch of rock in the surf with stacks beside it. */
export function seaArch(k: Kit, w: number, h: number): void {
  for (let q = 0; q < 13; q++) {
    const a = Math.PI * (q / 12);
    const s = 2.8 + 2.6 * Math.abs(Math.cos(a));
    k.add(of(ROCK, q), stone(k.rng, 0, s * 1.2, s * 1.15, s * 1.5, 0.16).translate(Math.cos(a) * w * 0.5, Math.sin(a) ** 0.7 * h - 2, k.rng.signed()));
    if (q > 2 && q < 10) k.add(of(GREEN, q), stone(k.rng, 0, s * 1.1, 0.7, s * 1.3, 0.1).translate(Math.cos(a) * w * 0.5, Math.sin(a) ** 0.7 * h - 1.6 + s, 0));
  }
  for (const [x, z, hh, rr] of [[w * 0.95, -4, h * 0.95, 3.6], [-w * 0.86, 5, h * 0.62, 3], [w * 1.2, 6, h * 0.5, 2.4]] as const) for (let q = 0; q < 4; q++) k.add(of(ROCK, q), stone(k.rng, 0, rr * (1.3 - q * 0.16), hh * 0.2, rr * (1.3 - q * 0.16), 0.16).translate(x, -1 + ((q + 0.4) * hh) / 4, z)), q === 3 && k.add(of(GREEN, q), stone(k.rng, 0, rr, 0.8, rr, 0.1).translate(x, hh * 0.98, z));
  for (let q = 0; q < 10; q++) k.add(0xf4fcff, new THREE.CircleGeometry(k.rng.range(1, 2.4), 7).rotateX(-Math.PI / 2).translate(Math.cos(q) * w * 0.62, 0.16, Math.sin(q * 1.7) * 7));
}

/** An old ship on the rocks, broken in two. */
export function wreck(k: Kit, l: number): void {
  const H = [0x6a4a3c, 0x7a5644, 0x5a4034];
  for (const [x, roll, n] of [[-l * 0.22, 0.34, 6], [l * 0.3, -0.42, 4]] as const) k.at(x, -0.6, x > 0 ? 3 : 0, x > 0 ? 0.3 : 0, () => {
    for (let q = 0; q < n; q++) {
      const X = (q - n / 2) * l * 0.09;
      const taper = x > 0 ? 1 - (q / n) * 0.7 : 0.8 + 0.2 * Math.sin(q);
      for (const s of [-1, 1]) for (let e = 0; e < 5; e++) {
        const p = (v: number): readonly [number, number] => [Math.sin((v / 5) * 1.5) * 4.2 * s * taper, 6.4 * (1 - Math.cos((v / 5) * 1.5))];
        const [a, b] = [p(e), p(e + 1)];
        const rot = (y: number, z: number): readonly [number, number] => [y * Math.cos(roll) - z * Math.sin(roll), y * Math.sin(roll) + z * Math.cos(roll)];
        const [A, B] = [rot(a[1], a[0]), rot(b[1], b[0])];
        k.add(of(H, q + e), beam(X, A[0], A[1], X, B[0], B[1], 0.5));
        if ((q * 3 + e) % 4 && q + 1 < n) k.add(of(H, q + e + 1), beam(X, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, X + l * 0.09, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0.8));
      }
    }
  });
  k.add(H[1] ?? 0, beam(-l * 0.2, 2, 0, -l * 0.1, 15, -4, 0.5), beam(-l * 0.18, 9, -3.6, -l * 0.02, 10.4, -1, 0.26), beam(l * 0.52, 5, 2, l * 0.74, 9, 1, 0.45));
  k.add(0xd8ccb0, new THREE.PlaneGeometry(4, 4.4, 1, 1).rotateY(0.6).rotateZ(0.1).translate(-l * 0.09, 11.4, -2.8), new THREE.PlaneGeometry(4, 4.4, 1, 1).rotateY(0.6 + Math.PI).rotateZ(0.1).translate(-l * 0.09, 11.4, -2.8));
  for (let q = 0; q < 8; q++) k.add(of(ROCK, q), stone(k.rng, 0, k.rng.range(1.4, 3), k.rng.range(1, 2.4), k.rng.range(1.4, 3), 0.2).translate((q / 7 - 0.5) * l * 1.1, -0.4, 4 + k.rng.signed() * 3));
}

/** Stalls, a stage and strings of lamps on the sand; surfboards in the ground. */
export function beachClub(k: Kit, r: number): void {
  k.box(of(WOOD, 2), r * 1.1, 0.5, r * 0.6, 0, 0.4, -r * 0.1);
  k.at(0, 0.6, -r * 0.2, 0, () => {
    k.box(0xf0d8a8, 9, 1.3, 1, 0, 0.7, 2).box(of(WOOD, 0), 9.6, 0.2, 1.6, 0, 1.4, 2);
    for (const x of [-4.4, 4.4]) for (const z of [-2, 2.4]) k.add(of(WOOD, 1), cyl(0.14, 0.18, 4, x, 2, z, 6));
    k.add(0xc8a45c, new THREE.ConeGeometry(7, 3, 4).rotateY(Math.PI / 4).scale(1.05, 1, 0.7).translate(0, 5.4, 0)).add(0xb08c48, new THREE.ConeGeometry(5, 2, 4).rotateY(Math.PI / 4).scale(1.05, 1, 0.7).translate(0, 6.6, 0));
    k.sign('BEACH CLUB', 6.4, 1.6, 0, 4.4, 2.7).glow(0, 2.6, 2, 6, 0xffc070, 0.7);
    for (let q = 0; q < 7; q++) k.add(of([0xe0483a, 0x5ab08a, 0xf0b84a, 0x4a9ac0], q), cyl(0.12, 0.16, 0.6, (q - 3) * 0.7, 2.4, -0.8, 6));
  });
  for (let q = 0; q < 7; q++) k.add(of([0xff6a5a, 0x3ab0b8, 0xffc04a, 0xf4f0e8], q), new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10).scale(1, 1, 3).rotateX(Math.PI / 2 - 0.1).translate(-r * 0.62 + q * 0.95, 1.3, r * 0.12));
  for (let q = 0; q < 6; q++) parasol(k, (q - 2.5) * r * 0.28, r * 0.4 + (q % 2) * 2, of([0xff6a5a, 0xffc04a, 0x3ab0b8], q));
  for (let q = 0; q < 16; q++) k.shine(of([0xffd890, 0xff9a7a, 0x9ae8ff], q), box(0.3, 0.3, 0.3, (q / 15 - 0.5) * r * 1.5, 4.6 - Math.sin((q / 15) * Math.PI * 3) ** 2 * 1.2, r * 0.22));
  for (const x of [-0.75, -0.25, 0.25, 0.75]) k.add(of(WOOD, 0), cyl(0.1, 0.12, 5, x * r, 2.3, r * 0.22, 5));
  k.glow(0, 4, r * 0.22, 8, 0xffc890, 0.4);
}

/** Long bridge out to an island with a little fort. */
export function seaFort(k: Kit, r: number, up = 0): void {
  if (up > 1) {
    // On a stack of rock as high as the cliff
    for (let q = 0; q < Math.ceil(up / 3.4) + 1; q++) for (let e = 0; e < 5; e++) {
      const w = r * (0.42 - 0.02 * q);
      k.add(of(ROCK, q * 2 + e), stone(k.rng, 0, w * 0.8, 2.8, w * 0.8, 0.16).translate(Math.cos(e * 1.257 + q * 0.5) * w * 0.62, -2 + q * 3.4, Math.sin(e * 1.257 + q * 0.5) * w * 0.62));
    }
    k.at(0, up, 0, 0, () => seaFort(k, r));
    return;
  }
  for (let q = 0; q < 9; q++) k.add(of(ROCK, q), stone(k.rng, 0, 5, 4, 5, 0.2).translate(Math.cos(q * 0.7) * r * 0.6, -0.6, Math.sin(q * 0.7) * r * 0.55));
  const S = [0xd8c4a0, 0xc4ae8a, 0xe4d2b0];
  k.add(S[1] ?? 0, cyl(r * 0.56, r * 0.62, 7, 0, 3, 0, 8)).add(of(GREEN, 1), cyl(r * 0.5, r * 0.5, 0.4, 0, 6.6, 0, 8));
  for (let q = 0; q < 8; q++) {
    const a = (q + 0.5) * 0.785;
    if (q % 2) k.add(S[0] ?? 0, cyl(2.6, 3, 11, Math.cos(a) * r * 0.54, 5, Math.sin(a) * r * 0.54, 8)).add(0xd8604a, cone(3.2, 3, Math.cos(a) * r * 0.54, 12, Math.sin(a) * r * 0.54, 8));
    for (let e = 0; e < 4; e++) k.add(S[2] ?? 0, box(1.4, 1.2, 1).rotateY(-a - 1.57).translate(Math.cos(a + (e - 1.5) * 0.16) * r * 0.55, 7.2, Math.sin(a + (e - 1.5) * 0.16) * r * 0.55));
  }
  k.box(S[0] ?? 0, 7, 12, 6, 0, 11, -r * 0.08).add(0xd8604a, new THREE.ConeGeometry(5.4, 4, 4).rotateY(Math.PI / 4).translate(0, 19, -r * 0.08)).pane(0xffe0a0, 1.6, 2.4, 0, 12, -r * 0.08 + 3.03, 0, true).pane(0x4a3428, 3, 4, 0, 2, r * 0.6).flag(0, 25, -r * 0.08, 3, 0xe0483a, 5);
  k.glow(0, 12, 4, 5, 0xffd090, 0.6);
}

export { WOOD, ROCK, GREEN, HULL };
