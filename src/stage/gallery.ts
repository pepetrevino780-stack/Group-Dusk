// What people built into a gallery (cave.ts): frames that hold the roof up, lanterns on them, mine rails along the wall, and the
// places where the roof has fallen in and daylight comes down. All of it past the track limit or high over the road.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import { vault, type CaveSpec } from './cave';
import { Kit } from './kit';
import { oreCart } from './models/frontier';
import { beam, box, cone, cyl } from './shapes';
import type { StagePhysics } from './stagePhysics';
import { sampleAtDist, zoneAt } from './stageGen';
import { terrainHeightAt } from './terrain';

const WOOD = [0x6e4e36, 0x5c4030, 0x7c5a40];
type Point = [number, number, number];
const IRON = 0x2a2a30;
const at = (l: readonly number[], q: number): number => l[((q % l.length) + l.length) % l.length] ?? 0x6e4e36;
/** Where frames and rails stand, metres beyond the edge of the road. */
const FOOT = CONFIG.boundary.resetM + 1.9;
const RAIL = CONFIG.boundary.resetM + 1.9;

/** The road's frame at metre s: a point `lat` to the right of its middle and `up` above it. */
function frame(st: StagePhysics, s: number): { put(lat: number, up: number): [number, number, number]; half: number; yaw: number; i: number } {
  const d = st.data;
  const i = sampleAtDist(d, d.closed ? ((s % d.lengthM) + d.lengthM) % d.lengthM : Math.max(0, Math.min(d.lengthM, s)));
  const k = i * 3;
  const l = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
  const [rx, rz] = [(d.right[k] ?? 0) / l, (d.right[k + 2] ?? 1) / l];
  return { i, half: (d.width[i] ?? 14) / 2, yaw: Math.atan2(d.tan[k] ?? 1, d.tan[k + 2] ?? 0), put: (lat, up) => [(d.pos[k] ?? 0) + rx * lat, (d.pos[k + 1] ?? 0) + up, (d.pos[k + 2] ?? 0) + rz * lat] };
}

export function buildFrames(st: StagePhysics, o: CaveSpec, kitOf: (x: number, z: number) => Kit): void {
  const sets = o.sets;
  if (!sets) return;
  const d = st.data;
  const rng = new Rng((d.params.def.seed ^ 0x5e75) >>> 0);
  const overs = st.scenery.overs;
  let last: { s: number; pts: Array<[number, number, number]> } | null = null;
  for (let s = 12, n = 0; s < d.lengthM - 8; s += sets.every, n++) {
    const f = frame(st, s);
    const [cx, , cz] = f.put(0, 0);
    if (zoneAt(d, s, 9) || overs.some((v) => Math.hypot(v.x - cx, v.z - cz) < 11)) {
      last = null;
      continue;
    }
    const k = kitOf(cx, cz);
    const h = f.half;
    const roof = (e: number, under: number): number => vault(o, e) - under;
    if (sets.kind === 'timber') {
      const lean = rng.signed() * 0.15;
      const left = [f.put(-(h + FOOT), -0.5), f.put(-(h + FOOT - 0.9), Math.min(6.2, roof(FOOT, 1.2))), f.put(-(h + 9.4), roof(9.4, 0.9) + lean), f.put(-h * 0.45, roof(0, 0.75))] as const;
      const right = [f.put(h + FOOT, -0.5), f.put(h + FOOT - 0.9, Math.min(6.2, roof(FOOT, 1.2))), f.put(h + 9.4, roof(9.4, 0.9) - lean), f.put(h * 0.45, roof(0, 0.75))] as const;
      const ends: Array<[number, number, number]> = [];
      for (const [q, side] of [left, right].entries()) {
        const [a, b, c, e] = side;
        // The post stands on the floor as it is
        a[1] = terrainHeightAt(st.terrain, a[0], a[2]) - 0.4;
        k.add(at(WOOD, n + q), beam(...a, ...b, 0.62)).add(at(WOOD, n + q + 1), beam(...b, ...c, 0.56), beam(...c, ...e, 0.56));
        // Knee, iron straps, a wedge
        const m = [b[0] * 0.62 + c[0] * 0.38, b[1] * 0.62 + c[1] * 0.38, b[2] * 0.62 + c[2] * 0.38] as const;
        k.add(at(WOOD, n + 2), beam(a[0] * 0.28 + b[0] * 0.72, a[1] * 0.28 + b[1] * 0.72, a[2] * 0.28 + b[2] * 0.72, m[0], m[1], m[2], 0.3));
        k.add(IRON, box(0.74, 0.2, 0.74, ...b), box(0.68, 0.18, 0.68, ...c));
        ends.push(b, c);
      }
      k.add(at(WOOD, n + 1), beam(...left[3], ...right[3], 0.56));
      // Boards from frame to frame
      if (last && s - last.s < sets.every * 1.5) for (const [q, e] of ends.entries()) {
        const p = last.pts[q];
        if (p && Math.hypot(p[0] - e[0], p[2] - e[2]) > 3) k.add(at(WOOD, q + n), beam(p[0], p[1] + 0.42, p[2], e[0], e[1] + 0.42, e[2], 0.22));
      }
      last = { s, pts: ends };
      // A lantern on every frame, now left, now right
      const q = n % 2 ? right : left;
      const sign = n % 2 ? 1 : -1;
      const [lx, ly, lz] = f.put(sign * (h + FOOT - 2.1), Math.min(6.2, roof(FOOT, 1.2)) - 0.1);
      k.add(IRON, beam(q[1][0], q[1][1] - 0.35, q[1][2], lx, ly - 0.35, lz, 0.1), box(0.04, 0.7, 0.04, lx, ly - 0.7, lz));
      k.at(lx, ly - 1.4, lz, f.yaw, () => lantern(k, sets.lamp));
      if (rng.chance(0.3)) {
        // Something hangs from the beam: a chain, a hook
        const [x, y, z] = f.put(-sign * (h + 4 + rng.float() * 4), roof(9, 1.2));
        const len = rng.range(1.6, 3.4);
        for (let e = 0; e < len / 0.34; e++) k.box(IRON, e % 2 ? 0.2 : 0.07, 0.34, e % 2 ? 0.07 : 0.2, x, y - e * 0.34, z);
      }
      continue;
    }
    // An arch that follows the vault
    const [thick, wide, out, cols, parts] = sets.kind === 'brick' ? [0.8, 1.7, 0.15, [0x6e4438, 0x7a4c3e, 0x624034], 14] as const : sets.kind === 'steel' ? [0.5, 0.5, 0.25, [0x565a5e, 0x4c5054], 11] as const : [0.5, 0.9, 0.2, [0xd4dae2, 0xc8d0da], 14] as const;
    const pts: Point[] = [];
    const reach = h + FOOT;
    for (let q = 0; q <= parts; q++) {
      const a = Math.PI * (q / parts);
      const lat = -Math.cos(a) * reach;
      pts.push(f.put(lat, Math.max(q === 0 || q === parts ? -0.6 : 0.4, Math.min(vault(o, Math.abs(lat) - h), Math.sin(a) ** 0.42 * o.high) - out - thick * 0.4)));
    }
    for (let q = 0; q < parts; q++) {
      const a: Point = pts[q] ?? [0, 0, 0];
      const b: Point = pts[q + 1] ?? [0, 0, 0];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + 0.16;
      const g = new THREE.BoxGeometry(wide, len, thick);
      const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const along = new THREE.Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
      const m = new THREE.Matrix4().makeBasis(along, dir, new THREE.Vector3().crossVectors(along, dir)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      k.add(at(cols, q), g.applyMatrix4(m));
    }
    if (sets.kind === 'brick') for (const sign of [-1, 1]) if (n % 2 === (sign > 0 ? 1 : 0)) {
      const [lx, ly, lz] = f.put(sign * (h + FOOT - 1.7), 5.4);
      k.at(lx, ly, lz, f.yaw, () => lantern(k, sets.lamp));
    }
    if (sets.kind === 'steel' && n % 2 === 0) for (const sign of [-1, 1]) {
      const [lx, ly, lz] = f.put(sign * (h + FOOT - 1.2), 6.4);
      k.at(lx, ly, lz, f.yaw, () => void k.box(IRON, 0.5, 0.3, 1.5).shine(sets.lamp, box(0.36, 0.1, 1.3, 0, -0.18, 0)).glow(0, -0.6, 0, 5.4, sets.lamp, 1.5));
    }
  }
}

function lantern(k: Kit, c: number): void {
  k.add(IRON, cone(0.34, 0.26, 0, 0.42, 0, 6), cyl(0.24, 0.24, 0.08, 0, -0.3, 0, 6)).shine(c, cyl(0.17, 0.2, 0.5, 0, 0, 0, 6)).glow(0, 0, 0, 5.6, c, 1.5);
  for (const a of [0, 1.57, 3.14, 4.71]) k.box(IRON, 0.04, 0.62, 0.04, Math.cos(a) * 0.23, 0.02, Math.sin(a) * 0.23);
}

/** Crystals out of the walls, big ones low down and small ones above, each cluster in one colour. */
export function buildGems(st: StagePhysics, o: CaveSpec, kitOf: (x: number, z: number) => Kit): void {
  const g = o.gems;
  if (!g) return;
  const d = st.data;
  const rng = new Rng((d.params.def.seed ^ 0x6e35) >>> 0);
  const stands = st.events.groups;
  let tone = 0;
  for (let s = 16; s < d.lengthM - 12; s += g.every * rng.range(0.6, 1.5)) for (const side of [-1, 1]) {
    if (!rng.chance(0.68) || zoneAt(d, s, 8)) continue;
    const f = frame(st, s);
    // Outward until the wall is near
    let [x, y, z] = [0, 0, 0];
    let found = false;
    for (let e = FOOT; e < o.reach + 4; e += 1.1) {
      [x, y, z] = f.put(side * (f.half + e), 0);
      const roof = st.scenery.cave?.roof.at(x, z) ?? Number.NaN;
      if (!Number.isFinite(roof)) break;
      if (roof - terrainHeightAt(st.terrain, x, z) < 7.5) {
        found = true;
        break;
      }
    }
    if (!found || stands.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 3) || st.scenery.props.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1)) continue;
    if (rng.chance(0.6)) tone = rng.int(0, g.tones.length - 1);
    const c = g.tones[tone] ?? 0xffa040;
    const pale = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.55).getHex();
    const k = kitOf(x, z);
    y = terrainHeightAt(st.terrain, x, z);
    const face = Math.atan2(-(f.put(side, 0)[0] - f.put(0, 0)[0]), -(f.put(side, 0)[2] - f.put(0, 0)[2]));
    k.at(x, y - 0.3, z, face, () => {
      const n = rng.int(4, 7);
      for (let q = 0; q < n; q++) {
        const h = rng.range(1.1, q ? 3 : 4.6);
        const w = h * rng.range(0.13, 0.19);
        const [lean, to] = [rng.range(0.12, 0.7), rng.signed() * 0.9];
        const shaft = (top: boolean): THREE.BufferGeometry => (top ? new THREE.ConeGeometry(w, w * 1.7, 6).translate(0, h + w * 0.85, 0) : new THREE.CylinderGeometry(w, w * 0.78, h, 6, 1, true).translate(0, h / 2, 0)).rotateX(lean).rotateY(to).translate((q - n / 2) * 0.55 + rng.signed() * 0.1, 0, q % 2 ? 0.4 : 0);
        const keep = rng.float();
        k.shine(q % 3 === 2 ? new THREE.Color(c).multiplyScalar(0.55).getHex() : new THREE.Color(c).multiplyScalar(0.8 + 0.2 * keep).getHex(), shaft(false)).shine(pale, shaft(true));
      }
      const glow = new THREE.Color(c);
      k.glow(0, 1.8, 1.2, 5.4, glow.getHex(), 1.5);
    });
  }
}

/** Mine rails along one wall, piece by piece, with a cart here and there. */
export function buildTracks(st: StagePhysics, o: CaveSpec, kitOf: (x: number, z: number) => Kit): void {
  if (!o.track) return;
  const d = st.data;
  const rng = new Rng((d.params.def.seed ^ 0x7a11) >>> 0);
  const stands = st.events.groups;
  for (let from = 20; from < d.lengthM - 40;) {
    const len = rng.range(50, 130);
    if (rng.chance(o.track)) {
      const side = rng.chance(0.5) ? 1 : -1;
      let prev: Array<[number, number, number]> | null = null;
      const cart = from + len * rng.range(0.3, 0.8);
      let done = false;
      for (let s = from; s < Math.min(d.lengthM - 10, from + len); s += 2.4) {
        const f = frame(st, s);
        const mid = f.put(side * (f.half + RAIL), 0);
        const near = st.scenery.props.some((p) => Math.hypot(p.x - mid[0], p.z - mid[2]) < p.r + 1.2) || stands.some((g) => Math.hypot(g.x - mid[0], g.z - mid[2]) < g.r + 3) || st.scenery.overs.some((v) => Math.hypot(v.x - mid[0], v.z - mid[2]) < v.half + 4 && Math.hypot(v.x - mid[0], v.z - mid[2]) > v.half - 4);
        const e = st.terrain.edge;
        if (zoneAt(d, s, 6) || near || !e.length || !clearOf(st, mid[0], mid[2])) {
          prev = null;
          continue;
        }
        const k = kitOf(mid[0], mid[2]);
        const y = terrainHeightAt(st.terrain, mid[0], mid[2]) - (d.pos[f.i * 3 + 1] ?? 0);
        const pair = [f.put(side * (f.half + RAIL - 0.5), y + 0.2), f.put(side * (f.half + RAIL + 0.5), y + 0.2)];
        if (prev) {
          for (const q of [0, 1]) k.add(0x8a7264, beam(...(prev[q] ?? [0, 0, 0]), ...(pair[q] ?? [0, 0, 0]), 0.1));
          for (const u of [0.15, 0.65]) k.at(mid[0] * u + ((prev[0]?.[0] ?? 0) + (prev[1]?.[0] ?? 0)) * 0.5 * (1 - u), (d.pos[f.i * 3 + 1] ?? 0) + y + 0.08, mid[2] * u + ((prev[0]?.[2] ?? 0) + (prev[1]?.[2] ?? 0)) * 0.5 * (1 - u), f.yaw, () => void k.box(at(WOOD, Math.round(s)), 1.7, 0.14, 0.26));
          if (!done && s > cart) {
            done = true;
            k.at(mid[0], (d.pos[f.i * 3 + 1] ?? 0) + y + 0.24, mid[2], f.yaw + Math.PI / 2, () => oreCart(k, rng.chance(0.6)), 0.8);
          }
        }
        prev = pair;
      }
    }
    from += len + rng.range(10, 50);
  }
}

function clearOf(st: StagePhysics, x: number, z: number): boolean {
  const y = terrainHeightAt(st.terrain, x, z);
  const roof = st.scenery.cave?.roof.at(x, z) ?? Number.NaN;
  return Number.isFinite(roof) && roof - y > 2.4;
}

export interface Hole {
  x: number;
  y: number;
  z: number;
  r: number;
  floor: number;
}

/** Where daylight falls in: beside the line cars take, where nothing else is overhead. */
export function placeHoles(st: StagePhysics, o: CaveSpec): Hole[] {
  const out: Hole[] = [];
  const d = st.data;
  const rng = new Rng((d.params.def.seed ^ 0x401e) >>> 0);
  const n = o.holes ?? 0;
  for (let q = 0; q < n; q++) for (let e = 0; e < 16; e++) {
    const s = ((q + 0.55) / n) * d.lengthM + (e % 2 ? -1 : 1) * e * 6;
    if (s < 70 || s > d.lengthM - 60 || zoneAt(d, s, 16)) continue;
    const f = frame(st, s);
    const [x, , z] = f.put((rng.chance(0.5) ? 1 : -1) * (f.half + rng.range(1, 6)), 0);
    if (st.scenery.overs.some((v) => Math.hypot(v.x - x, v.z - z) < v.half * 0.9) || out.some((h) => Math.hypot(h.x - x, h.z - z) < 90)) continue;
    const y = st.scenery.cave?.roof.at(x, z) ?? Number.NaN;
    if (!Number.isFinite(y)) continue;
    out.push({ x, y, z, r: rng.range(4.6, 6.4), floor: terrainHeightAt(st.terrain, x, z) });
    break;
  }
  return out;
}
