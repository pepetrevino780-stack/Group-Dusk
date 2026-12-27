// Low-poly buildings with real proportions: plinths, corner posts, framed windows, eaves, awnings, balconies.
// Origin: middle of the footprint on the ground, front toward +Z.
import * as THREE from 'three';
import type { Kit, Word } from './kit';
import { beam, box, cone, cyl, gable, gableEnds, stone } from './shapes';

const LIT = [0xffd890, 0xffc870, 0xffa850, 0xffe6b0];
const DARK = 0x2a2744;
export const FLOOR = 3.1;

export interface HouseLook {
  w: number;
  d: number;
  floors: number;
  wall: number;
  trim: number;
  roof: number;
  shape: 'gable' | 'cross' | 'hip' | 'flat' | 'mansard';
  /** Roof height. */
  rise?: number;
  /** Extra height below the ground floor, where the land falls away. */
  sink?: number;
  shutters?: number;
  door?: number;
  chimney?: boolean;
  porch?: boolean;
  balcony?: boolean;
  shop?: Word;
  awning?: number;
  /** Timber frame drawn on the upper walls. */
  timber?: number;
  lit?: number;
  /** Vertical neon sign. */
  neon?: Word;
}

/** One framed window on a wall that faces `yaw`. */
export function windowAt(k: Kit, w: number, h: number, x: number, y: number, z: number, yaw: number, trim: number, lit: number, shutters?: number): void {
  const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
  const on = k.rng.chance(lit);
  k.pane(trim, w + 0.26, h + 0.26, x + nx * 0.03, y, z + nz * 0.03, yaw);
  k.pane(on ? (LIT[k.rng.int(0, 3)] ?? 0xffd890) : DARK, w, h, x + nx * 0.055, y, z + nz * 0.055, yaw, on);
  k.pane(trim, 0.07, h, x + nx * 0.07, y, z + nz * 0.07, yaw);
  if (shutters !== undefined) for (const s of [-1, 1]) k.pane(shutters, w * 0.4, h + 0.1, x + nz * s * w * 0.76 + nx * 0.05, y, z - nx * s * w * 0.76 + nz * 0.05, yaw);
}

/** White on top of a roof, a little short of its edge. */
function snowRoof(k: Kit, w: number, d: number, h: number, y: number, over: number): void {
  k.add(0xf0f4ff, ...gable(w, d, h, y + 0.17, over - 0.08, 0.22));
}

export function house(k: Kit, o: HouseLook): void {
  const { w, d } = o;
  const h = o.floors * FLOOR;
  const sink = o.sink ?? 0.8;
  const lit = o.lit ?? 0.66;
  const rise = o.rise ?? Math.min(w, d) * 0.36;
  const over = 0.5;
  k.box(o.wall, w, h + sink, d, 0, (h - sink) / 2, 0);
  k.box(0x5a5268, w + 0.2, 0.5 + sink, d + 0.2, 0, (0.5 - sink) / 2 + 0.02, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(o.trim, 0.22, h, 0.22, sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06));
  for (let f = 1; f < o.floors; f++) k.box(o.trim, w + 0.14, 0.16, d + 0.14, 0, f * FLOOR, 0);
  // Roof
  if (o.shape === 'gable') {
    k.add(o.roof, ...gable(w, d, rise, h, over)).add(o.wall, gableEnds(w, d, rise, h));
    k.box(o.trim, w + over * 2 + 0.1, 0.16, 0.3, 0, h + rise + 0.1, 0);
    if (k.snow) snowRoof(k, w, d, rise, h, over);
    for (const s of [-1, 1]) if (rise > 1.6) windowAt(k, 0.8, 0.8, s * (w / 2), h + rise * 0.36, 0, (s * Math.PI) / 2, o.trim, lit);
  } else if (o.shape === 'cross') {
    // Gable toward the road
    k.at(0, 0, 0, Math.PI / 2, () => {
      k.add(o.roof, ...gable(d, w, rise, h, over)).add(o.wall, gableEnds(d, w, rise, h));
      if (k.snow) snowRoof(k, d, w, rise, h, over);
    });
    k.box(o.trim, 0.3, 0.16, d + over * 2, 0, h + rise + 0.1, 0);
    if (rise > 1.6) windowAt(k, 0.95, 0.95, 0, h + rise * 0.36, d / 2, 0, o.trim, lit);
  } else if (o.shape === 'hip' || o.shape === 'mansard') {
    const low = o.shape === 'mansard';
    const top = low ? 0.68 : 0.12;
    const g = new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2, rise, 4, 1).rotateY(Math.PI / 4).scale(w + over * 2, 1, d + over * 2).translate(0, h + rise / 2, 0);
    k.add(o.roof, g).box(o.trim, w + over * 2, 0.16, d + over * 2, 0, h, 0);
    if (low) k.box(o.trim, (w + 1) * 0.7, 0.2, (d + 1) * 0.7, 0, h + rise, 0);
    if (k.snow) k.add(0xf0f4ff, new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2 * 0.9, rise * 0.86, 4, 1).rotateY(Math.PI / 4).scale(w + over * 2, 1, d + over * 2).translate(0, h + rise * 0.57 + 0.24, 0));
    if (low) for (let q = 0; q < Math.floor(w / 3); q++) dormer(k, ((q + 0.5) / Math.floor(w / 3) - 0.5) * w * 0.86, h + 0.3, d / 2 + 0.1, o, lit);
  } else {
    k.box(o.trim, w + 0.36, 0.34, d + 0.36, 0, h + 0.1, 0).box(o.wall, w + 0.1, 0.75, 0.24, 0, h + 0.55, d / 2).box(o.wall, w + 0.1, 0.75, 0.24, 0, h + 0.55, -d / 2).box(o.wall, 0.24, 0.75, d, w / 2, h + 0.55, 0).box(o.wall, 0.24, 0.75, d, -w / 2, h + 0.55, 0);
    k.box(o.trim, w + 0.24, 0.12, 0.42, 0, h + 0.95, d / 2);
    if (k.snow) k.box(0xf0f4ff, w - 0.3, 0.3, d - 0.3, 0, h + 0.35, 0);
    k.box(0x8a8498, 1.3, 0.9, 1.1, w * 0.24, h + 0.7, -d * 0.2);
  }
  // Windows and door
  const cols = Math.max(2, Math.floor(w / 2.35));
  const doorCol = o.shop ? -1 : Math.floor(cols / 2);
  for (let f = 0; f < o.floors; f++) {
    if (f === 0 && o.shop) continue;
    for (let q = 0; q < cols; q++) {
      const x = ((q + 0.5) / cols - 0.5) * w * 0.94;
      const y = f * FLOOR + 1.75;
      if (f === 0 && q === doorCol) {
        k.pane(o.trim, 1.35, 2.35, x, 1.2, d / 2 + 0.03).pane(o.door ?? 0x5a3040, 1.05, 2.15, x, 1.1, d / 2 + 0.06);
        k.pane(0xffd890, 0.5, 0.42, x, 1.72, d / 2 + 0.075, 0, true);
        k.box(o.trim, 1.7, 0.12, 0.7, x, 2.52, d / 2 + 0.3).box(0x7a7488, 1.7, 0.24, 0.6, x, 0.12, d / 2 + 0.3);
        continue;
      }
      windowAt(k, 0.95, 1.25, x, y, d / 2, 0, o.trim, lit, o.shutters);
      if (k.rng.chance(0.5)) windowAt(k, 0.95, 1.25, x, y, -d / 2, Math.PI, o.trim, lit);
    }
    const side = Math.max(1, Math.floor(d / 3.4));
    for (let q = 0; q < side; q++) for (const s of [-1, 1]) windowAt(k, 0.9, 1.2, (s * w) / 2, f * FLOOR + 1.75, ((q + 0.5) / side - 0.5) * d * 0.9, (s * Math.PI) / 2, o.trim, lit);
  }
  if (o.timber !== undefined) for (let f = Math.min(1, o.floors - 1); f < o.floors; f++) {
    for (let q = 0; q <= cols; q++) k.box(o.timber, 0.14, FLOOR, 0.06, (q / cols - 0.5) * w * 0.98, (f + 0.5) * FLOOR, d / 2 + 0.03);
    for (const s of [-1, 1]) k.add(o.timber, beam(s * w * 0.49, f * FLOOR + 0.1, d / 2 + 0.04, s * (w * 0.49 - w / cols + 0.2), (f + 1) * FLOOR - 0.1, d / 2 + 0.04, 0.12));
  }
  if (o.shop) shopFront(k, o, o.shop);
  if (o.balcony) for (let f = 1; f < o.floors; f++) {
    const y = f * FLOOR + 0.1;
    k.box(o.trim, w * 0.78, 0.14, 1.1, 0, y, d / 2 + 0.55).box(0x3a3450, w * 0.78, 0.07, 0.07, 0, y + 0.95, d / 2 + 1.05);
    const n = Math.round(w * 0.78 / 0.7);
    for (let q = 0; q <= n; q++) k.box(0x3a3450, 0.05, 0.9, 0.05, (q / n - 0.5) * w * 0.77, y + 0.5, d / 2 + 1.05);
    for (let q = 0; q < 3; q++) k.add([0xff7ab0, 0xffd84a, 0xff5a4a][q] ?? 0xff7ab0, box(0.7, 0.3, 0.26, (q - 1) * w * 0.24, y + 0.98, d / 2 + 1.12));
  }
  if (o.porch) {
    const pw = w * 0.86;
    k.box(0x8a6244, pw, 0.3, 2.1, 0, 0.12, d / 2 + 1.05).add(o.roof, box(pw + 0.5, 0.14, 2.5).rotateX(0.2).translate(0, 2.75, d / 2 + 1.1));
    if (k.snow) k.add(0xf0f4ff, box(pw + 0.3, 0.2, 2.3).rotateX(0.2).translate(0, 2.92, d / 2 + 1.1));
    for (const q of [-1, -0.34, 0.34, 1]) k.box(o.trim, 0.17, 2.6, 0.17, q * (pw / 2 - 0.15), 1.35, d / 2 + 2);
    k.box(o.trim, pw * 0.32, 0.1, 0.1, -pw * 0.33, 1.05, d / 2 + 2).box(o.trim, pw * 0.32, 0.1, 0.1, pw * 0.33, 1.05, d / 2 + 2);
  }
  if (o.chimney) {
    const cx = w * 0.27;
    const cy = h + rise * (o.shape === 'flat' ? 0.5 : 0.75);
    k.box(0x7a4a48, 0.85, 2, 0.85, cx, cy + 0.3, -d * 0.16).box(0x5a3a40, 1.05, 0.22, 1.05, cx, cy + 1.36, -d * 0.16);
    if (k.rng.chance(0.55)) k.puff(cx, cy + 1.6, -d * 0.16);
  }
  if (o.neon) k.sign(o.neon, 0.95, 3.7, -w / 2 + 0.7, h * 0.5 + 1, d / 2 + 0.75, Math.PI / 2, true).box(0x2a2440, 0.08, 0.08, 0.7, -w / 2 + 0.7, h * 0.5 + 2.6, d / 2 + 0.35);
}

function dormer(k: Kit, x: number, y: number, z: number, o: HouseLook, lit: number): void {
  k.box(o.wall, 1.3, 1.5, 1.3, x, y + 0.75, z - 0.55);
  k.at(x, y + 1.5, z - 0.55, Math.PI / 2, () => k.add(o.roof, ...gable(1.4, 1.3, 0.6, 0, 0.18, 0.1)));
  windowAt(k, 0.72, 0.95, x, y + 0.85, z + 0.1, 0, o.trim, lit);
}

function shopFront(k: Kit, o: HouseLook, word: Word): void {
  const { w, d } = o;
  const z = d / 2;
  k.pane(o.trim, w * 0.93, 2.5, 0, 1.4, z + 0.03);
  const doorX = w * 0.3 * (k.rng.chance(0.5) ? 1 : -1);
  const glass = k.rng.pick([0xffdc9a, 0xffc878, 0xffe8c0, 0xc8f0ff]);
  k.pane(glass, w * 0.52, 1.8, -Math.sign(doorX) * w * 0.15, 1.45, z + 0.06, 0, true).pane(glass, 0.95, 2.2, doorX, 1.2, z + 0.06, 0, true);
  for (let q = 0; q < 3; q++) k.pane(o.trim, 0.08, 1.8, -Math.sign(doorX) * w * 0.15 + (q - 1) * w * 0.17, 1.45, z + 0.08);
  // Something in the window
  for (let q = 0; q < 4; q++) k.pane([0x8a3050, 0x3a5a8a, 0x5a7a3a, 0xa86a2a][q] ?? 0x8a3050, 0.45, 0.35 + 0.35 * k.rng.float(), -Math.sign(doorX) * w * 0.15 + (q - 1.5) * w * 0.12, 0.85, z + 0.075);
  // Striped awning
  const a = o.awning ?? 0xd8483a;
  const n = Math.max(6, Math.round(w / 0.8));
  for (let q = 0; q < n; q++) k.add(q % 2 ? 0xf4ecdc : a, box((w * 0.94) / n, 0.08, 1.35).rotateX(0.42).translate(((q + 0.5) / n - 0.5) * w * 0.94, 2.72, z + 0.6));
  k.sign(word, Math.min(w * 0.7, 5), Math.min(w * 0.7, 5) / 4, 0, 3.38, z + 0.14);
  k.glow(0, 1.7, z + 0.8, 3.2, 0xffb868, 0.45);
}

/** Tall block with a grid of windows, balconies and something on its roof. */
export function block(k: Kit, w: number, d: number, floors: number, wall: number, trim: number, word?: Word): void {
  house(k, { w, d, floors, wall, trim, roof: trim, shape: 'flat', shop: k.rng.pick(['MARKET', 'CAFE', 'BOOKS', 'MUSIC', 'FLOWERS'] as const), awning: k.rng.pick([0xd8483a, 0x2f8a7a, 0x3a5aa8, 0xe0a030]), balcony: true, lit: 0.6 });
  const h = floors * FLOOR;
  if (word) {
    for (const s of [-1, 1]) k.box(0x2a2440, 0.14, 1.6, 0.14, s * w * 0.3, h + 1.5, d * 0.3);
    k.sign(word, w * 0.86, w * 0.215, 0, h + 2.5, d * 0.3 + 0.1);
  } else {
    // Water tank on legs
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.box(0x4a3a40, 0.14, 1.6, 0.14, -w * 0.2 + x * 0.7, h + 0.9, z * 0.7);
    k.add(0x8a5a40, cyl(1.15, 1.15, 1.9, -w * 0.2, h + 2.6, 0, 8)).add(0x5a4048, cone(1.35, 0.8, -w * 0.2, h + 3.9, 0, 8));
  }
}

/** Long hall with a saw-tooth or barrel roof and big doors. */
export function warehouse(k: Kit, w: number, d: number, wall: number, trim: number, word?: Word): void {
  const h = 5.2;
  k.box(wall, w, h + 1, d, 0, h / 2 - 0.5, 0).box(trim, w + 0.2, 0.7, d + 0.2, 0, 0.2, 0);
  const n = Math.max(2, Math.round(w / 5));
  for (let q = 0; q < n; q++) {
    const x = ((q + 0.5) / n - 0.5) * w;
    const s = w / n;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-s / 2, 0, d / 2, s / 2, 0, d / 2, s / 2, 2, d / 2, s / 2, 0, -d / 2, -s / 2, 0, -d / 2, s / 2, 2, -d / 2, -s / 2, 0, d / 2, s / 2, 2, d / 2, s / 2, 2, -d / 2, -s / 2, 0, d / 2, s / 2, 2, -d / 2, -s / 2, 0, -d / 2], 3));
    k.add(k.snow ? 0xe8eeff : 0x6a7088, g.translate(x, h, 0));
    k.pane(0xffd8a0, d * 0.86, 1.2, x + s / 2 + 0.02, h + 1, 0, Math.PI / 2, k.rng.chance(0.7));
  }
  for (let q = 0; q < Math.floor(w * 1.2); q++) k.box(trim, 0.08, h - 0.4, 0.06, (q / Math.floor(w * 1.2) - 0.49) * w, h / 2, d / 2 + 0.02);
  for (const s of [-1, 1]) {
    k.pane(0x3a3a58, w * 0.3, 3.7, s * w * 0.24, 1.85, d / 2 + 0.07);
    for (let q = 0; q < 5; q++) k.pane(0x55557a, w * 0.3, 0.08, s * w * 0.24, 0.6 + q * 0.7, d / 2 + 0.09);
  }
  windowAt(k, 2, 1, 0, 3.9, d / 2 + 0.05, 0, trim, 1);
  if (word) k.sign(word, 4.6, 1.15, 0, h - 0.1, d / 2 + 0.25);
  k.glow(0, 4, d / 2 + 1, 3.5, 0xffc080, 0.5);
}

/** Workshop with roller doors, one open. */
export function garage(k: Kit, w: number, d: number, wall: number, word: Word): void {
  const h = 4;
  k.box(wall, w, h + 1, d, 0, h / 2 - 0.5, 0).box(0x3a3450, w + 0.5, 0.4, d + 0.5, 0, h + 0.2, 0).box(wall, w * 0.6, 1.3, 0.25, 0, h + 0.9, d / 2);
  if (k.snow) k.box(0xf0f4ff, w + 0.3, 0.26, d + 0.3, 0, h + 0.5, 0);
  const n = Math.max(2, Math.round(w / 4));
  for (let q = 0; q < n; q++) {
    const x = ((q + 0.5) / n - 0.5) * w * 0.94;
    const open = q === n - 1;
    k.pane(0xf0e8e0, (w / n) * 0.84, 3.1, x, 1.55, d / 2 + 0.03);
    k.pane(open ? 0xffd090 : 0x6a7898, (w / n) * 0.76, 2.9, x, 1.45, d / 2 + 0.06, 0, open);
    if (!open) for (let b = 1; b < 6; b++) k.pane(0x55627e, (w / n) * 0.76, 0.06, x, b * 0.48, d / 2 + 0.08);
  }
  k.sign(word, Math.min(5.4, w * 0.55), Math.min(5.4, w * 0.55) / 4, 0, h + 0.95, d / 2 + 0.2);
  for (let q = 0; q < 5; q++) k.add(0x2a2638, new THREE.TorusGeometry(0.33, 0.14, 4, 8).rotateX(Math.PI / 2).translate(-w / 2 - 0.7, 0.14 + q * 0.27, d / 2 - 0.6));
  k.add(0xc84a3a, cyl(0.32, 0.32, 0.95, -w / 2 - 0.7, 0.47, d / 2 - 1.7, 8)).add(0x3a78b8, cyl(0.32, 0.32, 0.95, -w / 2 - 1.3, 0.47, d / 2 - 1.3, 8));
  k.glow(w * 0.3, 1.8, d / 2 + 0.8, 3, 0xffb868, 0.6);
}

export function townHall(k: Kit): void {
  house(k, { w: 13, d: 9, floors: 2, wall: 0xc8a888, trim: 0xf0e4d4, roof: 0x4a5a7a, shape: 'hip', rise: 3, shutters: 0x5a6a8a, lit: 0.85 });
  // Clock tower
  k.box(0xc8a888, 3.8, 13, 3.8, 0, 6.5, 3.4).box(0xf0e4d4, 4.2, 0.4, 4.2, 0, 9, 3.4).box(0xf0e4d4, 4.2, 0.4, 4.2, 0, 13, 3.4);
  k.add(0x4a5a7a, cone(3.2, 4.4, 0, 15.3, 3.4, 4).translate(0, 0, -3.4).rotateY(Math.PI / 4).translate(0, 0, 3.4));
  if (k.snow) k.add(0xf0f4ff, cone(2.7, 3.6, 0, 15.95, 0, 4).rotateY(Math.PI / 4).translate(0, 0, 3.4));
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) {
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (r: number, off: number, c: number, lit: boolean): void => {
      const g = new THREE.CircleGeometry(r, 14).rotateY(yaw).translate(nx * (1.9 + off), 11, 3.4 + nz * (1.9 + off));
      if (lit) k.shine(c, g);
      else k.add(c, g);
    };
    at(1.35, 0.03, 0x3a3450, false);
    at(1.15, 0.06, 0xfff0c8, true);
    k.add(0x2a2440, box(0.12, 0.85, 0.05, 0, 0.36, 0).rotateY(yaw).translate(nx * 2, 11, 3.4 + nz * 2), box(0.6, 0.12, 0.05, 0.26, 0, 0).rotateY(yaw).translate(nx * 2, 11, 3.4 + nz * 2));
  }
  k.glow(0, 11, 5.8, 5, 0xffe0a0, 0.6);
  k.pane(0xf0e4d4, 2, 3, 0, 1.5, 5.34).pane(0x5a3040, 1.5, 2.6, 0, 1.3, 5.37);
  k.sign('TOWN HALL', 3.6, 0.9, 0, 3.6, 5.45).flag(0, 21, 3.4, 2, 0xffd166, 4);
  for (const s of [-1, 1]) for (let q = 0; q < 3; q++) k.add(0xf0e4d4, cyl(0.24, 0.28, 3, s * (3 + q * 1.5), 1.5, 5.3, 8));
  for (const s of [-1, 1]) k.box(0xf0e4d4, 4, 0.35, 1.4, s * 4.4, 3.1, 5);
}

export function church(k: Kit, wall = 0xeee4dc, roof = 0x5a4a6a): void {
  const [w, d, h] = [6.4, 11, 4.6];
  k.box(wall, w, h + 1, d, 0, h / 2 - 0.5, 0).box(0x7a7488, w + 0.3, 0.7, d + 0.3, 0, 0, 0);
  k.at(0, 0, 0, Math.PI / 2, () => {
    k.add(roof, ...gable(d, w, 4, h, 0.4)).add(wall, gableEnds(d, w, 4, h));
    if (k.snow) snowRoof(k, d, w, 4, h, 0.4);
  });
  for (const s of [-1, 1]) for (let q = 0; q < 4; q++) {
    const z = (q - 1.5) * 2.4;
    k.pane(0x8a8498, 1.05, 2.5, s * (w / 2 + 0.03), 2.5, z, (s * Math.PI) / 2).pane([0xffd890, 0xff9ac0, 0x9ad8ff, 0xffc060][q] ?? 0xffd890, 0.75, 2.2, s * (w / 2 + 0.06), 2.5, z, (s * Math.PI) / 2, true);
    k.box(wall, 0.6, 3.6, 0.5, s * (w / 2 + 0.2), 1.8, z + 1.2);
  }
  // Tower at the front
  k.box(wall, 3, 9.5, 3, 0, 4.75, d / 2 + 0.9).box(0xd8ccd0, 3.3, 0.3, 3.3, 0, 6.6, d / 2 + 0.9).box(0xd8ccd0, 3.3, 0.35, 3.3, 0, 9.5, d / 2 + 0.9);
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) k.pane(0x3a3450, 1.1, 1.7, Math.sin(yaw) * 1.53, 8.1, d / 2 + 0.9 + Math.cos(yaw) * 1.53, yaw);
  k.add(roof, cone(2.35, 6.6, 0, 12.9, 0, 4).rotateY(Math.PI / 4).translate(0, 0, d / 2 + 0.9));
  if (k.snow) k.add(0xf0f4ff, cone(1.75, 5, 0, 13.9, 0, 4).rotateY(Math.PI / 4).translate(0, 0, d / 2 + 0.9));
  k.box(0xffd890, 0.1, 1.1, 0.1, 0, 16.6, d / 2 + 0.9).box(0xffd890, 0.6, 0.1, 0.1, 0, 16.8, d / 2 + 0.9);
  k.pane(0x5a3040, 1.4, 2.5, 0, 1.25, d / 2 + 2.43).shine(0xffd890, new THREE.CircleGeometry(0.62, 10).translate(0, 4.6, d / 2 + 2.44));
  k.glow(0, 4.6, d / 2 + 3, 2.6, 0xffc878, 0.55);
}

/** Log cabin with crossed corners, a porch and a stone chimney. */
export function cabin(k: Kit, w: number, d: number, log: number, roof: number, floors = 1): void {
  const h = floors * 2.7 + 0.2;
  const n = Math.round(h / 0.42);
  for (let q = 0; q < n; q++) {
    const y = 0.25 + q * 0.42;
    const c = q % 2 ? log : new THREE.Color(log).multiplyScalar(0.86).getHex();
    for (const s of [-1, 1]) k.add(c, new THREE.CylinderGeometry(0.23, 0.23, w + 0.9, 5).rotateZ(Math.PI / 2).translate(0, y, (s * d) / 2), new THREE.CylinderGeometry(0.23, 0.23, d + 0.9, 5).rotateX(Math.PI / 2).translate((s * w) / 2, y + 0.21, 0));
  }
  k.box(log, w - 0.1, h, d - 0.1, 0, h / 2, 0).box(0x6a6478, w + 0.5, 1.1, d + 0.5, 0, -0.4, 0);
  const rise = Math.min(w, d) * 0.5;
  k.at(0, 0, 0, Math.PI / 2, () => {
    k.add(roof, ...gable(d + 1.2, w, rise, h, 0.75, 0.2)).add(log, gableEnds(d, w, rise, h));
    if (k.snow) snowRoof(k, d + 1.2, w, rise, h, 0.75);
  });
  const trim = 0xe8c890;
  for (const s of [-1, 1]) windowAt(k, 1.1, 1.1, s * w * 0.29, 1.6, d / 2 + 0.22, 0, trim, 1, 0x8a3a34);
  k.pane(trim, 1.25, 2.2, 0, 1.15, d / 2 + 0.25).pane(0x7a3a2c, 1, 2, 0, 1.05, d / 2 + 0.28);
  if (rise > 1.8) windowAt(k, 1, 1, 0, h + rise * 0.3, d / 2 + 0.05, 0, trim, 0.9);
  if (floors > 1) for (const x of [-0.29, 0, 0.29]) windowAt(k, 1.05, 1.1, x * w, 4.4, d / 2 + 0.22, 0, trim, 0.85);
  for (const s of [-1, 1]) windowAt(k, 1.1, 1.1, s * (w / 2 + 0.2), 1.6, 0, (s * Math.PI) / 2, trim, 0.8);
  // Porch
  k.box(0x9a6a44, w * 0.95, 0.25, 2.2, 0, 0.1, d / 2 + 1.3);
  for (const s of [-1, 1]) k.box(0x8a5a3a, 0.2, 2.7, 0.2, s * w * 0.42, 1.4, d / 2 + 2.2).box(0x8a5a3a, w * 0.24, 0.1, 0.1, s * w * 0.3, 0.95, d / 2 + 2.2);
  k.add(roof, box(w * 1.02, 0.15, 2.6).rotateX(0.24).translate(0, 2.75, d / 2 + 1.25));
  if (k.snow) k.add(0xf0f4ff, box(w * 0.98, 0.2, 2.4).rotateX(0.24).translate(0, 2.92, d / 2 + 1.25));
  // Chimney of field stones
  const cx = w / 2 + 0.55;
  const top = h + rise + 0.7;
  k.box(0x837a88, 1.2, top + 0.6, 1.3, cx, top / 2 - 0.3, -d * 0.12).box(0x5c5668, 1.45, 0.25, 1.55, cx, top, -d * 0.12);
  k.puff(cx, top + 0.4, -d * 0.12).glow(0, 1.9, d / 2 + 1.6, 3, 0xffa858, 0.55);
}

/** Steep-roofed lodge with a glass front. */
export function lodge(k: Kit): void {
  const [w, d, H] = [15, 11, 11.5];
  k.box(0x6a4634, w, 3.4, d, 0, 1.4, 0).box(0x7a7488, w + 0.6, 1.6, d + 0.6, 0, -0.3, 0);
  k.at(0, 0, 0, Math.PI / 2, () => {
    k.add(0x8a3a34, ...gable(d + 2.4, w + 1.4, H - 2.6, 2.6, 0.7, 0.3)).add(0x7a5038, gableEnds(d - 0.2, w + 1.4, H - 2.6, 2.6));
    if (k.snow) snowRoof(k, d + 2.4, w + 1.4, H - 2.6, 2.6, 0.7);
  });
  // Glass front: narrower with every row
  for (let r = 0; r < 5; r++) {
    const y = 1.5 + r * 1.75;
    const half = Math.max(0.6, (w / 2) * (1 - Math.max(0, y + 0.9 - 2.6) / (H - 2.6)) - 0.7);
    const n = Math.max(1, Math.round((half * 2) / 1.5));
    for (let q = 0; q < n; q++) k.pane(LIT[k.rng.int(0, 3)] ?? 0xffd890, (half * 2) / n - 0.16, 1.5, ((q + 0.5) / n - 0.5) * half * 2, y, d / 2 + 0.06, 0, true);
    k.box(0xe0b478, half * 2 + 0.3, 0.16, 0.2, 0, y - 0.86, d / 2 + 0.1);
  }
  for (const s of [-1, 1]) k.add(0xe0b478, beam((s * (w + 1.4)) / 2, 2.6, d / 2 + 1.2, 0, H, d / 2 + 1.2, 0.34));
  k.box(0x9a6a44, w + 2, 0.35, 4, 0, 1, d / 2 + 2).box(0xe0b478, w + 2, 0.12, 0.12, 0, 2.1, d / 2 + 3.9);
  for (let q = 0; q <= 8; q++) k.box(0xe0b478, 0.13, 1.1, 0.13, (q / 8 - 0.5) * (w + 1.8), 1.6, d / 2 + 3.9);
  for (let q = 0; q <= 4; q++) k.box(0x6a4634, 0.3, 1.8, 0.3, (q / 4 - 0.5) * (w + 1), 0.1, d / 2 + 3.6);
  k.box(0x837a88, 1.8, H + 2, 1.8, w * 0.2, H / 2 + 0.4, -d * 0.2).puff(w * 0.2, H + 1.8, -d * 0.2);
  k.sign('LODGE', 5, 1.25, 0, 2.55, d / 2 + 4.05);
  k.glow(0, 4, d / 2 + 1.5, 9, 0xffb058, 0.55);
  // Lights along the eaves
  for (let q = 0; q <= 10; q++) for (const s of [-1, 1]) {
    const f = q / 10;
    k.shine([0xff5a5a, 0xffd84a, 0x5affa0, 0x5ab8ff][q % 4] ?? 0xffd84a, box(0.18, 0.18, 0.18, (s * (w + 1.4) * (1 - f)) / 2, 2.6 + (H - 2.6) * f - 0.2, d / 2 + 1.45));
  }
}

export function adobe(k: Kit, w: number, d: number, floors: number, wall = 0xd89868): void {
  let [ww, dd] = [w, d];
  for (let f = 0; f < floors; f++) {
    const y = f * 2.9;
    k.at(k.rng.signed() * (w - ww) * 0.4, 0, (-(d - dd)) * 0.4, 0, () => {
      k.box(new THREE.Color(wall).multiplyScalar(0.94 + 0.12 * k.rng.float()).getHex(), ww, 2.9 + (f ? 0 : 1), dd, 0, y + 1.45 - (f ? 0 : 0.5), 0).box(0xb8764e, ww + 0.2, 0.3, dd + 0.2, 0, y + 2.95, 0);
      const n = Math.max(1, Math.floor(ww / 2.8));
      for (let q = 0; q < n; q++) windowAt(k, 0.7, 0.9, ((q + 0.5) / n - 0.5) * ww * 0.9, y + 1.7, dd / 2, 0, 0xa85a3c, 0.7);
      for (let q = 0; q < Math.floor(ww / 0.9); q++) k.box(0x6a4230, 0.16, 0.16, 0.6, ((q + 0.5) / Math.floor(ww / 0.9) - 0.5) * ww, y + 2.55, dd / 2 + 0.2);
      if (f === 0) k.pane(0x5a3040, 1, 2, -ww * 0.3, 1, dd / 2 + 0.05);
    });
    ww *= 0.72;
    dd *= 0.74;
  }
  if (floors > 1) {
    const x = w * 0.3;
    for (const s of [-0.28, 0.28]) k.add(0x8a5a3a, beam(x + s, 0, d / 2 + 1, x + s, 3.6, d / 2 + 0.1, 0.09));
    for (let q = 0; q < 6; q++) k.box(0x8a5a3a, 0.6, 0.07, 0.07, x, 0.4 + q * 0.52, d / 2 + 0.9 - q * 0.13);
  }
}

/** Wooden false-front of an old western street. */
export function western(k: Kit, w: number, d: number, wall: number, word?: Word): void {
  const h = 4.4;
  k.box(wall, w, h, d, 0, h / 2 - 0.2, 0);
  k.at(0, 0, 0, Math.PI / 2, () => k.add(0x6a4236, ...gable(d, w, 1.7, h - 0.2, 0.2)).add(wall, gableEnds(d, w, 1.7, h - 0.2)));
  k.box(wall, w + 0.4, h + 2.6, 0.24, 0, (h + 2.6) / 2, d / 2 + 0.1).box(0x7a4a34, w + 0.8, 0.25, 0.5, 0, h + 2.6, d / 2 + 0.1);
  for (let q = 1; q < Math.round(w / 0.7); q++) k.box(0x7a4a34, 0.05, h + 2.4, 0.03, (q / Math.round(w / 0.7) - 0.5) * w, (h + 2.4) / 2, d / 2 + 0.24);
  k.box(0x8a5c40, w + 0.6, 0.25, 2.2, 0, 0.12, d / 2 + 1.2).add(0x7a4a34, box(w + 0.8, 0.12, 2.5).rotateX(0.16).translate(0, 3.1, d / 2 + 1.3));
  for (const s of [-1, -0.33, 0.33, 1]) k.box(0x9a6a48, 0.16, 3, 0.16, s * w * 0.47, 1.5, d / 2 + 2.2);
  for (const s of [-1, 1]) windowAt(k, 1.2, 1.4, s * w * 0.3, 1.8, d / 2 + 0.24, 0, 0xe0b080, 0.6);
  k.pane(0x4a2a28, 1.2, 2.2, 0, 1.2, d / 2 + 0.26);
  if (word) k.sign(word, w * 0.7, (w * 0.7) / 4, 0, h + 1.2, d / 2 + 0.34);
}

export function waterTower(k: Kit, h: number, tank: number, word?: Word): void {
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.add(0x4a4460, beam(x * 2.1, -0.5, z * 2.1, x * 1.35, h, z * 1.35, 0.24));
  for (const y of [h * 0.35, h * 0.7]) for (const s of [-1, 1]) k.box(0x4a4460, 3.6, 0.12, 0.12, 0, y, s * 1.75).box(0x4a4460, 0.12, 0.12, 3.6, s * 1.75, y, 0);
  for (const s of [-1, 1]) k.add(0x4a4460, beam(-1.9, h * 0.35, s * 1.8, 1.6, h * 0.7, s * 1.6, 0.09), beam(1.9, h * 0.35, s * 1.8, -1.6, h * 0.7, s * 1.6, 0.09));
  k.add(tank, cyl(2.5, 2.5, 3.4, 0, h + 1.7, 0, 10)).add(0x3a3450, cyl(2.6, 2.6, 0.2, 0, h + 0.7, 0, 10), cyl(2.6, 2.6, 0.2, 0, h + 2.7, 0, 10), cyl(3, 3, 0.2, 0, h, 0, 10));
  k.add(k.snow ? 0xf0f4ff : 0x8a3f38, cone(2.9, 1.8, 0, h + 4.3, 0, 10));
  if (word) k.sign(word, 3.4, 0.85, 0, h + 1.7, 2.56);
  k.glow(0, h + 5.4, 0, 2.2, 0xff3a3a, 0.8).shine(0xff5a4a, box(0.25, 0.3, 0.25, 0, h + 5.3, 0));
}

export function barn(k: Kit, w = 9, d = 13): void {
  const h = 4.6;
  const red = 0xb0403a;
  k.box(red, w, h + 1, d, 0, h / 2 - 0.5, 0);
  // Gambrel roof
  k.at(0, 0, 0, Math.PI / 2, () => {
    k.add(0x5a4a64, ...gable(d, w * 0.62, 1.5, h + 2.6, 0.3, 0.2));
    for (const s of [-1, 1]) k.add(0x5a4a64, box(d + 0.6, 0.2, 3.3).rotateX(s * 1.03).translate(0, h + 1.3, s * w * 0.41));
    if (k.snow) k.add(0xf0f4ff, ...gable(d, w * 0.6, 1.5, h + 2.85, 0.2, 0.2));
  });
  const P = [[-w / 2, h], [w / 2, h], [w * 0.31, h + 2.7], [0, h + 4.1], [-w * 0.31, h + 2.7]] as const;
  for (const z of [d / 2, -d / 2]) {
    const g: number[] = [];
    for (let q = 1; q < 4; q++) for (const v of z > 0 ? [P[0], P[q], P[q + 1]] : [P[0], P[q + 1], P[q]]) g.push(v?.[0] ?? 0, v?.[1] ?? 0, z);
    k.add(red, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)));
  }
  const W = 0xf0e8e0;
  k.pane(0x7a2c30, 3.6, 3.6, 0, 1.8, d / 2 + 0.03).box(W, 3.9, 0.2, 0.08, 0, 3.6, d / 2 + 0.06);
  for (const s of [-1, 1]) k.box(W, 0.18, 3.6, 0.08, s * 1.85, 1.8, d / 2 + 0.06).add(W, beam(s * 1.75, 0.1, d / 2 + 0.08, 0, 3.5, d / 2 + 0.08, 0.14)).box(W, 0.2, h, 0.2, (s * w) / 2, h / 2, d / 2);
  k.box(W, 0.14, 3.6, 0.08, 0, 1.8, d / 2 + 0.07);
  windowAt(k, 1.2, 1.2, 0, h + 1.7, d / 2 + 0.02, 0, W, 1);
}

export function silo(k: Kit, r: number, h: number): void {
  k.add(0xa8a4b4, cyl(r, r, h, 0, h / 2, 0, 12)).add(0x8a4a48, new THREE.SphereGeometry(r * 1.04, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, h, 0));
  for (let q = 1; q < 5; q++) k.add(0x7a7488, cyl(r * 1.03, r * 1.03, 0.14, 0, (h * q) / 5, 0, 12));
  k.box(0x5a5468, 0.5, h, 0.2, 0, h / 2, r);
}

/** Farm wind pump; its wheel turns. */
export function windpump(k: Kit, h: number): void {
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.add(0x8a8498, beam(x * 1.3, -0.4, z * 1.3, x * 0.2, h, z * 0.2, 0.13));
  for (let q = 1; q < 4; q++) {
    const s = 1.3 - (1.1 * q) / 4;
    for (const e of [-1, 1]) k.box(0x8a8498, s * 2, 0.08, 0.08, 0, (h * q) / 4, e * s).box(0x8a8498, 0.08, 0.08, s * 2, e * s, (h * q) / 4, 0);
  }
  k.box(0x5a5468, 0.4, 0.4, 1.4, 0, h + 0.1, 0.1).add(0xd8483a, box(0.08, 1.2, 1.5, 0, h + 0.2, -1.7)).box(0x5a5468, 0.1, 0.1, 1.4, 0, h + 0.1, -0.9);
  const wheel: Array<[THREE.BufferGeometry, number]> = [[cyl(0.26, 0.26, 0.3, 0, 0, 0, 8).rotateX(Math.PI / 2), 0x5a5468]];
  for (let q = 0; q < 12; q++) wheel.push([box(0.42, 1.25, 0.05, 0, 1.25, 0).rotateY(0.45).rotateZ((q / 12) * Math.PI * 2), q % 2 ? 0xe8e4ee : 0xc8c0d0]);
  k.move('spinZ', 0, h + 0.1, 0.95, 1.1, 0, wheel);
}

export function gasStation(k: Kit): void {
  // Canopy over two pumps, office behind
  k.box(0x8a8498, 18, 0.12, 13, 0, 0.08, 4);
  for (const s of [-1, 1]) {
    k.box(0xf0e8e0, 0.4, 4.4, 0.4, s * 4.2, 2.2, 5.5);
    k.box(0xd8483a, 0.95, 1.7, 0.7, s * 2, 0.95, 5.5).pane(0xfff0c8, 0.6, 0.45, s * 2, 1.4, 5.87, 0, true).box(0x3a3450, 1.6, 0.2, 1.5, s * 2, 0.14, 5.5);
  }
  k.box(0xf0e8e0, 11.5, 0.5, 6.6, 0, 4.6, 5.5).box(0xd8483a, 11.7, 0.26, 6.8, 0, 4.62, 5.5).shine(0xfff4d8, box(9.6, 0.05, 4.8, 0, 4.33, 5.5));
  k.glow(-3, 4, 5.5, 5, 0xffe0a8, 0.8).glow(3, 4, 5.5, 5, 0xffe0a8, 0.8);
  house(k, { w: 9, d: 5, floors: 1, wall: 0xe0a878, trim: 0xf0e8e0, roof: 0x8a3f38, shape: 'flat', shop: 'STORE', awning: 0xd8483a });
  // Price pole
  k.box(0xf0e8e0, 0.35, 8, 0.35, 8, 4, 8.5).sign('GAS', 3.4, 0.85, 8, 8, 8.7, 0).sign('24H', 2.4, 0.6, 8, 7, 8.7, 0);
  k.at(-8.4, 0, 0.5, 0.2, () => silo(k, 1.3, 3));
}

export function tent(k: Kit, w: number, d: number, h: number, color: number, lit = true): void {
  k.at(0, 0, 0, Math.PI / 2, () => k.add(color, ...gable(d, w, h, 0, 0.05, 0.08)).add(new THREE.Color(color).multiplyScalar(0.82).getHex(), gableEnds(d, w, h, 0)));
  if (lit) k.shine(0xffc070, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-w * 0.22, 0.05, d / 2 + 0.03, w * 0.22, 0.05, d / 2 + 0.03, 0, h * 0.66, d / 2 + 0.03], 3))).glow(0, h * 0.4, d / 2 + 0.6, 1.8, 0xffa050, 0.6);
}

/** Party tent: legs, a pointed roof, striped edge. */
export function marquee(k: Kit, w: number, d: number, a: number, b: number): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0xe8e4ee, 0.1, 2.5, 0.1, (x * w) / 2, 1.25, (z * d) / 2);
  k.add(a, new THREE.CylinderGeometry(0.04, Math.SQRT1_2, 1.5, 4, 1).rotateY(Math.PI / 4).scale(w * 1.06, 1, d * 1.06).translate(0, 3.25, 0));
  const n = Math.round(w / 0.55);
  for (let q = 0; q < n; q++) for (const s of [-1, 1]) k.box(q % 2 ? a : b, w / n, 0.42, 0.05, ((q + 0.5) / n - 0.5) * w, 2.35, (s * d) / 2);
}

export function campfire(k: Kit): void {
  for (let q = 0; q < 7; q++) k.add(0x6a6478, stone(k.rng, 0, 0.24, 0.2, 0.24).translate(Math.cos(q * 0.9) * 0.75, 0.1, Math.sin(q * 0.9) * 0.75));
  for (let q = 0; q < 3; q++) k.add(0x5a3a2a, beam(Math.cos(q * 2.1) * 0.6, 0.05, Math.sin(q * 2.1) * 0.6, 0, 0.7, 0, 0.13));
  k.shine(0xff8a2a, cone(0.4, 1.1, 0, 0.6, 0, 5)).shine(0xffe07a, cone(0.22, 0.7, 0.04, 0.5, 0.06, 5)).glow(0, 0.8, 0, 5.5, 0xff8a3a, 0.9).puff(0, 1.4, 0);
}

export function fence(k: Kit, pts: ReadonlyArray<readonly [number, number]>, color: number, y: (x: number, z: number) => number = () => 0): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i] ?? [0, 0], pts[i + 1] ?? [0, 0]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(l / 2.4));
    for (let q = 0; q < n; q++) {
      const at = (f: number): readonly [number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const [p, r] = [at(q / n), at((q + 1) / n)];
      const [ya, yb] = [y(p[0], p[1]), y(r[0], r[1])];
      k.box(color, 0.14, 1.5, 0.14, p[0], ya + 0.55, p[1]);
      for (const up of [0.5, 0.98]) k.add(color, beam(p[0], ya + up, p[1], r[0], yb + up, r[1], 0.09));
    }
  }
}

export function logPile(k: Kit, n: number, len: number): void {
  for (let r = 0; r < n; r++) for (let q = 0; q < n - r; q++) {
    const [x, y] = [(q - (n - r - 1) / 2) * 0.76, 0.36 + r * 0.66];
    k.add(k.rng.chance(0.5) ? 0x7a5038 : 0x6a4430, cyl(0.38, 0.38, len, 0, 0, 0, 7).rotateX(Math.PI / 2).translate(x, y, 0));
    for (const s of [-1, 1]) k.add(0xe0b880, new THREE.CircleGeometry(0.33, 7).rotateY(s > 0 ? 0 : Math.PI).translate(x, y, s * (len / 2 + 0.01)));
  }
}

/** A plain parked car or van. */
export function parked(k: Kit, color: number, van = false): void {
  const l = van ? 5 : 4.2;
  k.box(color, l, 0.75, 1.8, 0, 0.72, 0);
  if (van) k.box(color, l * 0.72, 1.15, 1.75, -l * 0.12, 1.6, 0).box(0x2a2744, l * 0.18, 0.7, 1.78, l * 0.17, 1.65, 0);
  else k.box(color, l * 0.5, 0.62, 1.6, -0.15, 1.38, 0).box(0x2a2744, l * 0.52, 0.42, 1.5, -0.15, 1.38, 0).box(0x2a2744, l * 0.4, 0.4, 1.64, -0.15, 1.38, 0);
  if (k.snow) k.box(0xf0f4ff, l * (van ? 0.7 : 0.46), 0.16, 1.55, van ? -l * 0.12 : -0.15, van ? 2.24 : 1.76, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(0x1c1a26, cyl(0.34, 0.34, 0.24, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(x * l * 0.31, 0.34, z * 0.82));
  k.shine(0xff4a4a, box(0.05, 0.16, 1.5, -l / 2 - 0.01, 0.85, 0));
}
