// Parts only some cars carry: their own rear wings, lamp pods, hood vents and the armour and bed gear of the
// rally-raid pickup. Same units and axes as carModel.ts; nothing here is needed by the physics.
import * as THREE from 'three';
import { deckY, hoodY, sideZ, topY, type P3, type Soup } from './bodyShape';
import type { CabinInfo } from './carCabin';
import type { Face } from './carFaces';
import { getCarDef, wheelRoom } from './carDefs';
import type { Parts } from './parts';
import type { CarId } from '../types';

type Pt2 = readonly [number, number];

/** Flat plate standing along the car at z, `d` thick: painted faces, dark edge. */
function plate(face: Soup, edge: Soup, pts: readonly Pt2[], z: number, d: number): void {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length] ?? p;
    for (const s of [-1, 1]) face.tri([cx, cy, z + (s * d) / 2], [p[0], p[1], z + (s * d) / 2], [q[0], q[1], z + (s * d) / 2], [0, 0, s]);
    edge.quad([p[0], p[1], z - d / 2], [q[0], q[1], z - d / 2], [q[0], q[1], z + d / 2], [p[0], p[1], z + d / 2], [(p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cy, 0]);
  });
}

/** Wing blade across the car. `bow`: the middle stands this much higher than the ends. */
function blade(s: Soup, x: number, y: number, z: number, chord: number, tilt: number, bow = 0): void {
  const top: readonly Pt2[] = [[0.5, 0], [0.44, 0.045], [0.25, 0.085], [0, 0.09], [-0.3, 0.05], [-0.5, 0]];
  const under: readonly Pt2[] = [[0.5, 0], [0.42, -0.035], [0.1, -0.03], [-0.25, -0.012], [-0.5, 0]];
  const [c, n] = [Math.cos(tilt), Math.sin(tilt)];
  const at = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
  const row = (l: readonly Pt2[], f: number): P3[] => l.map(([u, v]): P3 => [x + (u * c - v * n) * chord, y + bow * (1 - f * f) + (u * n + v * c) * chord, f * z]);
  s.loft(at.map((f) => row(top, f)), () => [0, 1, 0]).loft(at.map((f) => row(under, f)), () => [0, -1, 0]);
  for (const f of [-1, 1]) for (let i = 1; i + 1 < top.length; i++) {
    const [a, b, d] = [row(top, f)[0], row(top, f)[i], row(top, f)[i + 1]];
    if (a && b && d) s.tri(a, b, d, [0, 0, f]);
  }
}

export type OwnWing = 'tower' | 'swan' | 'hoop';

/** The rear wing a car came with, where it has one of its own. */
export function buildOwnWing(kind: OwnWing, carId: CarId, Q: Parts, roof: number): void {
  const { hx, hz } = getCarDef(carId).cfg.dims;
  const xr = -hx;
  const deck = (x: number): number => deckY(carId, x);
  if (kind === 'tower') {
    // Two walls straight up from the tail, a broad blade on top and a lip between them
    const z = hz * 0.94;
    const y = roof + 0.02;
    const y0 = deck(xr + 0.3) - 0.03;
    for (const s of [-1, 1]) {
      plate(Q.in('body'), Q.in('trim'), [[xr + 0.62, y0], [xr + 0.02, y0], [xr - 0.1, y + 0.1], [xr + 0.36, y + 0.1]], s * z, 0.03);
      plate(Q.in('secondary'), Q.in('secondary'), [[xr + 0.33, y - 0.06], [xr - 0.03, y - 0.06], [xr - 0.07, y + 0.07], [xr + 0.3, y + 0.07]], s * (z + 0.018), 0.008);
    }
    blade(Q.in('body'), xr + 0.12, y, z, 0.42, -0.2);
    Q.in('trim').box(0.014, 0.034, z * 2, xr - 0.085, y + 0.05, 0);
    blade(Q.in('secondary'), xr + 0.13, y0 + 0.13, z, 0.26, -0.3);
    for (const s of [-1, 1]) Q.in('trim').bar([xr + 0.5, y0 + 0.02, s * z * 0.5], [xr + 0.2, y - 0.01, s * z * 0.5], 0.022, 0.022);
    return;
  }
  if (kind === 'swan') {
    // Tall and slim: two struts that reach over the blade, big end plates
    const z = hz * 1.0;
    const y = roof + 0.1;
    const x = xr + 0.1;
    blade(Q.in('body'), x, y, z, 0.34, -0.17, 0.02);
    Q.in('secondary').box(0.012, 0.03, z * 1.96, x - 0.17, y + 0.045, 0);
    for (const s of [-1, 1]) {
      plate(Q.in('secondary'), Q.in('trim'), [[x + 0.2, y - 0.12], [x - 0.12, y - 0.16], [x - 0.24, y + 0.12], [x + 0.12, y + 0.09]], s * z, 0.018);
      const sz = s * hz * 0.56;
      const foot = topY(carId, xr + 0.34, sz) - 0.01;
      plate(Q.in('trim'), Q.in('trim'), [[xr + 0.48, foot], [xr + 0.28, foot], [x + 0.05, y - 0.05], [x + 0.02, y + 0.02], [x + 0.14, y + 0.05], [x + 0.2, y - 0.02]], sz, 0.022);
      Q.in('body').box(0.26, 0.022, 0.07, xr + 0.38, foot + 0.008, sz);
    }
    return;
  }
  // hoop: fins that run back from the shoulders of the cabin and are joined over the tail
  const z = hz * 0.93;
  const y = deck(xr + 0.2) + 0.27;
  for (const s of [-1, 1]) {
    plate(Q.in('body'), Q.in('trim'), [[-0.5, deck(-0.5) - 0.02], [-0.95, deck(-0.95) - 0.03], [xr + 0.06, deck(xr + 0.1) - 0.03], [xr - 0.04, y + 0.045], [xr + 0.3, y + 0.05], [-0.98, deck(-0.98) + 0.17]], s * z, 0.035);
    plate(Q.in('secondary'), Q.in('secondary'), [[xr + 0.36, deck(xr + 0.36) + 0.05], [xr + 0.1, deck(xr + 0.1) + 0.05], [xr + 0.02, y - 0.03], [xr + 0.27, y - 0.02]], s * (z + 0.02), 0.008);
  }
  blade(Q.in('body'), xr + 0.12, y, z, 0.36, -0.14, 0.035);
  Q.in('secondary').box(0.014, 0.036, z * 1.9, xr - 0.062, y + 0.045, 0);
}

/** Round lamp with a black shell (carModel.ts passes its own). */
export type Lamp = (P: Parts, at: P3, r: number) => void;
export type PodKind = 'panel' | 'nacelle';

/** Four auxiliary lamps built into the car. H is the hood group, ox/oy its pivot. */
export function buildPod(kind: PodKind, carId: CarId, H: Parts, ox: number, oy: number, nose: number, lamp: Lamp): void {
  const hood = (x: number, z: number): number => hoodY(carId, x, z) - oy;
  if (kind === 'panel') {
    // A row in front of the grille, on a black bar with brackets
    const y = hood(nose - 0.02, 0) - 0.19;
    for (let k = 0; k < 4; k++) {
      const z = (k - 1.5) * 0.262;
      const x = nose - ox + 0.19 - Math.abs(z) * 0.05;
      lamp(H, [x, y, z], 0.12);
      H.in('secondary').geo(new THREE.TorusGeometry(0.121, 0.011, 6, 24).rotateY(Math.PI / 2).translate(x - 0.012, y, z));
      H.in('trim').bar([nose - ox - 0.02, y, z], [x - 0.05, y, z], 0.05, 0.05);
    }
    H.in('trim').box(0.03, 0.05, 1.06, nose - ox + 0.09, y - 0.09, 0);
    return;
  }
  // nacelle: a painted housing on the hood, lamps let into its face
  const low = carId === 'spectra';
  const r = low ? 0.088 : 0.09;
  const gap = low ? 0.205 : 0.215;
  const w = gap * 2 + 0.02;
  const x1 = nose - (low ? 0.2 : 0.06);
  const len = low ? 0.46 : 0.6;
  const face = (f: number): number => x1 - 0.1 * f * f; // bowed, the ends sit further back
  const base = (f: number): number => hood(face(f) - 0.02, f * w);
  const tall = r * 2 - 0.01; // the lamps sit a little into the hood
  const fs = [-1, -0.92, -0.6, -0.2, 0.2, 0.6, 0.92, 1];
  const up = (f: number): number => (Math.abs(f) === 1 ? 0.55 : 1);
  H.in('body').loft(fs.map((f): P3[] => {
    const z = f * w;
    const x = face(f);
    const y0 = base(f);
    return [[x - len - ox, hood(x - len, z) - 0.004, z], [x - len * 0.62 - ox, hood(x - len * 0.62, z) + tall * 0.42 * up(f), z], [x - len * 0.25 - ox, y0 + tall * 0.86 * up(f), z], [x - ox, y0 + tall * up(f), z], [x + 0.03 - ox, y0 + tall * 0.95 * up(f), z]];
  }), () => [0, 1, 0]);
  for (const s of [-1, 1]) H.in('body').quad([face(s) - len - ox, hood(face(s) - len, s * w), s * w], [face(s) - ox, base(s) - 0.02, s * w], [face(s) + 0.03 - ox, base(s) + tall * 0.52, s * w], [face(s) - len * 0.6 - ox, hood(face(s) - len * 0.6, s * w) + tall * 0.22, s * w], [0, 0, s]);
  H.in('trim').loft(fs.map((f): P3[] => [[face(f) + 0.024 - ox, base(f) - 0.03, f * w], [face(f) + 0.024 - ox, base(f) + tall * 0.95 * up(f), f * w]]), () => [1, 0, 0]);
  H.in('secondary').loft(fs.map((f): P3[] => [[face(f) + 0.034 - ox, base(f) - 0.035, f * w], [face(f) + 0.034 - ox, base(f) - 0.005, f * w]]), () => [1, 0, 0]);
  for (let k = 0; k < 4; k++) {
    const z = (k - 1.5) * gap;
    const f = z / w;
    lamp(H, [face(f) + 0.035 - ox, base(f) + tall * 0.47, z], r);
  }
}

/** Hood vents: a black panel with angled slats either side of the middle, a small one ahead of them. */
export function buildGills(carId: CarId, H: Parts, ox: number, oy: number, len: number): void {
  const y = (x: number, z: number): number => hoodY(carId, x + ox, z) - oy;
  for (const s of [-1, 1]) {
    const z0 = 0.15;
    const z1 = 0.47;
    const [x0, x1] = [len * 0.2, len * 0.55];
    const at = (x: number, z: number, d: number): P3 => [x, y(x, z) + d, s * z];
    H.in('trim').loft([0, 0.5, 1].map((k) => [0, 0.5, 1].map((q) => at(x0 + (x1 - x0) * k, z0 + (z1 - z0) * q, 0.005))), () => [0, 1, 0]);
    for (let k = 0; k < 5; k++) {
      const x = x0 + ((x1 - x0) * (k + 0.5)) / 5;
      const m = (z0 + z1) / 2;
      H.in('body').box(0.046, 0.007, z1 - z0 - 0.02, x, y(x, m) + 0.02, s * m, 0.34);
    }
    for (const x of [x0 - 0.008, x1 + 0.008]) H.in('body').bar(at(x, z0, 0.006), at(x, z1, 0.006), 0.012, 0.014);
  }
  const x = len * 0.72;
  H.in('trim').box(0.09, 0.006, 0.42, x, y(x, 0) + 0.006, 0);
  for (const o of [-0.024, 0.004, 0.032]) H.in('body').box(0.014, 0.008, 0.4, x + o, y(x, 0) + 0.012, 0, 0.3);
}

/** Lamps on the roof edge, in one housing. */
export function buildRoofPod(Q: Parts, cab: CabinInfo, lamp: Lamp): void {
  const w = cab.zRoof * 1.02;
  const p = cab.roofAt(cab.rf - 0.1, 0);
  const x = p[0] + 0.02;
  const y = p[1] - 0.01;
  const h = 0.225;
  const side = (z: number): P3[] => [[x - 0.42, y + 0.005, z], [x - 0.28, y + h * 0.62, z], [x - 0.06, y + h, z], [x + 0.03, y + h * 0.94, z], [x + 0.03, y, z]];
  Q.in('body').loft([side(-w), side(-w * 0.5), side(0), side(w * 0.5), side(w)].map((l) => l.slice(0, 4)), () => [0, 1, 0]);
  for (const s of [-1, 1]) {
    const l = side(s * w);
    for (let i = 1; i + 1 < l.length; i++) Q.in('body').tri(l[0] ?? [0, 0, 0], l[i] ?? [0, 0, 0], l[i + 1] ?? [0, 0, 0], [0, 0, s]);
  }
  Q.in('trim').box(0.012, h - 0.02, w * 1.94, x + 0.03, y + h / 2 - 0.005, 0);
  for (let k = 0; k < 4; k++) lamp(Q, [x + 0.045, y + h * 0.5, (k - 1.5) * w * 0.485], 0.1);
}

/** The pickup's armour: rock rails, bolted door guards, skid plate, bed cage with spares, fuel and sand ladders. */
export function buildArmour(carId: CarId, P: Parts, Q: Parts, cab: CabinInfo, yb: number, bedFrom: number): void {
  const { hx, hz } = getCarDef(carId).cfg.dims;
  const w = wheelRoom(carId);
  const half = w.x - w.R - 0.07;
  const z = (x: number, y: number): number => sideZ(carId, x, y);
  for (const s of [-1, 1]) {
    // Rails: two tubes with stays, a tread on top
    const out = hz + 0.13;
    for (const [y, o] of [[yb - 0.05, out], [yb + 0.035, out - 0.05]] as const) P.in('trim').geo(new THREE.CylinderGeometry(0.03, 0.03, half * 2, 10).rotateZ(Math.PI / 2).translate(0, y, s * o));
    for (const x of [-0.7, -0.24, 0.24, 0.7]) P.in('trim').bar([x * half, yb + 0.02, s * (hz - 0.05)], [x * half, yb - 0.05, s * out], 0.032, 0.032);
    P.in('rim').box(half * 1.5, 0.012, 0.07, 0, yb + 0.068, s * (out - 0.055));
    // Guards on the lower doors, with bolt heads
    const y0 = yb + 0.1;
    const y1 = yb + 0.3;
    const xs = [-half + 0.02, -half * 0.5, 0, half * 0.5, half - 0.02];
    P.in('trim').loft(xs.map((x): P3[] => [y0, (y0 + y1) / 2, y1].map((y): P3 => [x, y, s * (z(x, y) + 0.03)])), () => [0, 0, s]);
    P.in('trim').loft(xs.map((x): P3[] => [[x, y1, s * (z(x, y1) + 0.03)], [x, y1 + 0.015, s * (z(x, y1) + 0.004)]]), () => [0, 1, s]);
    for (const x of xs) for (const y of [y0 + 0.03, y1 - 0.03]) P.in('rim').geo(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 6).rotateX(Math.PI / 2).translate(x * 0.96, y, s * (z(x, y) + 0.034)));
  }
  // Skid plates under the nose and the tail
  P.in('chrome').quad([hx + 0.05, yb + 0.07, -0.5], [hx + 0.05, yb + 0.07, 0.5], [hx - 0.62, yb - 0.1, 0.44], [hx - 0.62, yb - 0.1, -0.44], [0.4, -1, 0]).quad([hx + 0.05, yb + 0.075, -0.5], [hx + 0.05, yb + 0.075, 0.5], [hx - 0.62, yb - 0.09, 0.44], [hx - 0.62, yb - 0.09, -0.44], [1, 0.6, 0]);
  for (const s of [-1, 1]) P.in('trim').bar([hx - 0.02, yb + 0.05, s * 0.3], [hx - 0.6, yb - 0.11, s * 0.27], 0.02, 0.05);
  // Bed: two wheels standing in it, cans, ladders on the cage
  const deck = deckY(carId, -1.3);
  const floor = deck - 0.2;
  const tyre = (x: number, tilt: number): void => {
    Q.in('tyre').geo(new THREE.CylinderGeometry(0.4, 0.4, 0.27, 22).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(tilt).translate(x, floor + 0.36, 0));
    Q.in('rim').geo(new THREE.CylinderGeometry(0.21, 0.24, 0.28, 16).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(tilt).translate(x, floor + 0.36, 0));
    Q.in('trim').geo(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(tilt).translate(x, floor + 0.36, 0));
  };
  tyre(bedFrom - 0.4, 0.22);
  tyre(bedFrom - 0.74, 0.22);
  for (const s of [-1, 1]) {
    Q.in('secondary').box(0.17, 0.36, 0.13, -hx + 0.27, floor + 0.17, s * 0.5);
    Q.in('trim').box(0.1, 0.03, 0.05, -hx + 0.27, floor + 0.365, s * 0.5);
    Q.in('trim').box(0.175, 0.04, 0.135, -hx + 0.27, floor + 0.22, s * 0.5);
  }
  // Snorkel up the right-hand screen pillar
  const foot = cab.screen(1, 0);
  const top = cab.screen(1, 1);
  Q.in('trim').bar([foot[0] + 0.16, foot[1] - 0.04, foot[2] + 0.01], [foot[0] + 0.02, foot[1] + 0.06, foot[2] + 0.05], 0.07, 0.06);
  Q.in('trim').bar([foot[0] + 0.02, foot[1] + 0.05, foot[2] + 0.05], [top[0] + 0.03, top[1] - 0.02, top[2] + 0.08], 0.055, 0.055);
  Q.in('trim').box(0.12, 0.1, 0.085, top[0] + 0.05, top[1] + 0.03, top[2] + 0.08);
}

/** Vertical slots in the front wings, behind the wheels. */
export function buildWingSlots(carId: CarId, P: Parts, x0: number): void {
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const x = x0 - k * 0.05;
    const at = (y: number, d: number): P3 => [x - (y + 0.05) * 0.35, y, s * (sideZ(carId, x, y) + d)];
    P.in('trim').bar(at(-0.13, 0.016), at(0.1, 0.016), 0.024, 0.02);
  }
}

/** Bumpers of the four newer cars; false = not one of theirs. */
export function buildNewBumper(carId: CarId, dir: number, B: Parts, W: Face): boolean {
  const front = dir > 0;
  const c = W.corner;
  const mesh = (y0: number, y1: number, s0: number, s1: number, off: number, bars: number): void => {
    W.pair(B.in('trim'), s0, s1, [y0, y0], [y1, y1], off);
    for (let k = 0; k < bars; k++) {
      const y = y0 + ((y1 - y0) * (k + 0.5)) / bars;
      W.pair(B.in('rim'), s0 + 0.01, s1 - 0.01, [y - 0.0025, y - 0.0025], [y + 0.0025, y + 0.0025], off + 0.006);
    }
  };
  switch (carId) {
    case 'sturm':
      if (front) {
        // A box that stands well out: one deep mouth, square ducts, a chin with bolts
        W.sweep(B.in('body'), [[-0.085, 0], [-0.095, 0.07], [-0.12, 0.1], [-0.33, 0.115], [-0.43, 0.13], [-0.455, 0.125], [-0.458, 0]]);
        W.sweep(B.in('trim'), [[-0.45, 0.13], [-0.456, 0.18], [-0.475, 0.18], [-0.478, 0.05]]);
        mesh(-0.4, -0.2, 0, 0.36, 0.122, 4);
        mesh(-0.4, -0.2, c - 0.4, c - 0.08, 0.122, 0);
        for (const k of [0, 1, 2]) W.pair(B.in('body'), c - 0.39, c - 0.09, [-0.365 + k * 0.06, -0.365 + k * 0.06], [-0.35 + k * 0.06, -0.35 + k * 0.06], 0.135);
        W.pair(B.in('secondary'), 0, c + 0.12, [-0.175, -0.175], [-0.145, -0.145], 0.118);
        for (const s of [-1, 1]) for (let k = 0; k < 8; k++) {
          const p = W.at(0.06 + k * 0.11, -0.428, 0.134, s);
          B.in('rim').geo(new THREE.SphereGeometry(0.009, 6, 4).translate(p[0], p[1], p[2]));
        }
      } else {
        W.sweep(B.in('body'), [[-0.05, 0], [-0.06, 0.05], [-0.16, 0.075], [-0.33, 0.075], [-0.42, 0.05], [-0.44, 0]]);
        W.sweep(B.in('secondary'), [[-0.128, 0.074], [-0.13, 0.082], [-0.155, 0.082], [-0.157, 0.074]]);
        mesh(-0.42, -0.24, 0, c - 0.12, 0.078, 5);
      }
      return true;
    case 'tempest':
      if (front) {
        // The cooler shows through the mouth; round covers over the lamps in the corners
        W.sweep(B.in('body'), [[-0.075, 0], [-0.085, 0.03], [-0.16, 0.055], [-0.3, 0.075], [-0.42, 0.085], [-0.455, 0.08], [-0.46, 0]]);
        W.pair(B.in('trim'), 0, c - 0.24, [-0.415, -0.415], [-0.2, -0.17], 0.076);
        for (let k = 0; k < 7; k++) W.pair(B.in('chrome'), 0, c - 0.29, [-0.392 + k * 0.026, -0.392 + k * 0.026], [-0.382 + k * 0.026, -0.382 + k * 0.026], 0.081);
        for (const k of [0.2, 0.4]) W.pair(B.in('trim'), k, k + 0.012, [-0.41, -0.41], [-0.2, -0.19], 0.086);
        W.pair(B.in('trim'), c - 0.2, c + 0.04, [-0.39, -0.37], [-0.225, -0.235], 0.1);
        for (const s of [-1, 1]) {
          const p = W.at(c - 0.09, -0.305, 0.108, s);
          B.in('secondary').geo(new THREE.CylinderGeometry(0.066, 0.066, 0.02, 20).rotateZ(Math.PI / 2).translate(...p));
        }
        W.sweep(B.in('trim'), [[-0.452, 0.085], [-0.458, 0.13], [-0.475, 0.13], [-0.477, 0.02]]);
      } else {
        W.sweep(B.in('body'), [[-0.06, 0], [-0.07, 0.035], [-0.17, 0.06], [-0.32, 0.066], [-0.42, 0.055], [-0.455, 0.01]]);
        W.pair(B.in('trim'), 0, c - 0.2, [-0.455, -0.455], [-0.33, -0.35], 0.07);
        W.pair(B.in('taillight'), c - 0.16, c + 0.02, [-0.27, -0.27], [-0.235, -0.235], 0.068);
        W.sweep(B.in('secondary'), [[-0.3, 0.066], [-0.302, 0.072], [-0.322, 0.072], [-0.324, 0.066]]);
        for (let k = -2; k <= 2; k++) B.in('trim').box(0.2, 0.1, 0.018, W.at(0, 0, -0.06, 1)[0], -0.42, k * 0.17);
      }
      return true;
    case 'spectra':
      if (front) {
        // A blade that runs out under the nose, two slots, small round lamps behind them
        W.sweep(B.in('body'), [[-0.15, 0], [-0.16, 0.025], [-0.22, 0.05], [-0.245, 0.048], [-0.25, 0.02]]);
        W.sweep(B.in('trim'), [[-0.24, 0.0], [-0.26, 0.022], [-0.36, 0.03], [-0.43, 0.06], [-0.445, 0]]);
        W.sweep(B.in('body'), [[-0.395, 0.03], [-0.4, 0.085], [-0.43, 0.11], [-0.44, 0.1], [-0.445, 0]]);
        for (const s of [-1, 1]) for (const q of [c - 0.14, c - 0.3]) {
          const p = W.at(q, -0.315, 0.034, s);
          B.in('headlight').geo(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 14).rotateZ(Math.PI / 2).translate(...p));
        }
        W.sweep(B.in('secondary'), [[-0.436, 0.11], [-0.442, 0.15], [-0.458, 0.15], [-0.462, 0.02]]);
      } else {
        W.sweep(B.in('body'), [[-0.12, 0], [-0.13, 0.03], [-0.22, 0.05], [-0.25, 0.04], [-0.26, 0]]);
        mesh(-0.43, -0.26, 0, c - 0.06, 0.014, 5);
        W.sweep(B.in('trim'), [[-0.41, 0.02], [-0.42, 0.06], [-0.45, 0.06], [-0.46, 0]]);
      }
      return true;
    case 'titan':
      if (front) {
        // Steel, cut away at the corners so the tyres reach a slope first
        const cut = (s: number): number => 0.17 * Math.max(0, Math.min(1, (s - c + 0.36) / 0.34)); // the lower edge climbs
        for (const s of [-1, 1]) {
          W.panel(B.in('trim'), s, 0, c - 0.36, [-0.33, -0.33], [-0.02, -0.02], 0.13);
          W.panel(B.in('trim'), s, c - 0.36, c + 0.16, [-0.33 + cut(c - 0.36), -0.33 + cut(c + 0.16)], [-0.02, -0.05], 0.13);
          W.panel(B.in('rim'), s, 0, 0.2, [-0.24, -0.24], [-0.13, -0.13], 0.136); // winch
          W.panel(B.in('trim'), s, 0, 0.17, [-0.215, -0.215], [-0.155, -0.155], 0.142);
          const p = W.at(c - 0.26, -0.14, 0.14, s);
          B.in('chrome').geo(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 18).rotateZ(Math.PI / 2).translate(...p));
          B.in('headlight').geo(new THREE.CylinderGeometry(0.04, 0.04, 0.026, 16).rotateZ(Math.PI / 2).translate(...p));
          const h = W.at(0.32, -0.26, 0.16, s);
          B.in('secondary').geo(new THREE.TorusGeometry(0.045, 0.015, 6, 14).rotateX(Math.PI / 2).translate(...h));
        }
      } else {
        for (const s of [-1, 1]) {
          W.panel(B.in('trim'), s, 0, c + 0.1, [-0.3, -0.24], [-0.09, -0.09], 0.1);
          W.panel(B.in('rim'), s, 0, c - 0.08, [-0.092, -0.092], [-0.08, -0.08], 0.108);
          const h = W.at(0.36, -0.27, 0.13, s);
          B.in('secondary').geo(new THREE.TorusGeometry(0.045, 0.015, 6, 14).rotateX(Math.PI / 2).translate(...h));
          W.panel(B.in('taillight'), s, c - 0.2, c - 0.08, [-0.22, -0.22], [-0.17, -0.17], 0.106);
        }
      }
      return true;
    default:
      return false;
  }
}
