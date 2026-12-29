// Low-poly bridges, tunnels, water, rocks, villages and corner arrows, drawn from features.ts. One merged
// mesh per material; owns every geometry, material and texture it makes.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Biome } from '../types';
import type { Box } from './decoration';
import { Kit } from './kit';
import { villageHouse } from './marks';
import { KitVisual } from './sceneryVisual';
import { box, paint, place, type Painted } from './shapes';
import type { TubeLook } from './scenery';
import type { StagePhysics } from './stagePhysics';
import { sampleAtDist, zoneAt } from './stageGen';
import { terrainHeightAt } from './terrain';
import { lightWater, waterMaterial, waterSheet } from './waterVisual';

const F = CONFIG.features;
const LOOK: Readonly<Record<Biome, TubeLook>> = {
  forest: { deck: 0x7a5236, deck2: 0x8a5f40, rail: 0xc8794a, post: 0x5a3a2a, rock: 0x6a6070, top: 0x3f5f3e, inside: 0x4a4256, frame: 0x8a8296 },
  desert: { deck: 0x8a5a3a, deck2: 0x9c6844, rail: 0xe0a05a, post: 0x6a4028, rock: 0xa0523a, top: 0xb8643f, inside: 0x6a3a34, frame: 0xc87a4e },
  snow: { deck: 0x8a7c84, deck2: 0x9c90a0, rail: 0xe8604c, post: 0x4a3f48, rock: 0x6a6a8a, top: 0xeef0ff, inside: 0x4c5478, frame: 0x9aa4cc },
  city: { deck: 0x6a6878, deck2: 0x7a7888, rail: 0xc8ccd8, post: 0x4a4858, rock: 0x7a7686, top: 0x8a8696, inside: 0x5a586a, frame: 0xe0a040 },
  tunnel: { deck: 0x6a4a38, deck2: 0x7a5640, rail: 0xa87a50, post: 0x4a3428, rock: 0x4a4052, top: 0x5a4e62, inside: 0x3c3446, frame: 0x7a5a40 },
  coast: { deck: 0xb89a78, deck2: 0xc8aa86, rail: 0xf4ecdc, post: 0x8a6e58, rock: 0xb8a288, top: 0x6a9a4a, inside: 0x8a7a70, frame: 0xf0e4d0 },
  volcano: { deck: 0x4a4048, deck2: 0x584c54, rail: 0xd86a3a, post: 0x2e262c, rock: 0x322a32, top: 0x4a3e44, inside: 0x3a2a2e, frame: 0x6a5a60 },
  savanna: { deck: 0x9a6a40, deck2: 0xa8784a, rail: 0xd8a05a, post: 0x6a4428, rock: 0xb05a38, top: 0xc88a50, inside: 0x7a4430, frame: 0xc89058 },
};

export class FeaturesVisual {
  readonly group = new THREE.Group();
  /** Points that shine in the dark (x, y, z, size, r, g, b): lamps, signs, tunnel lights. */
  readonly glows: number[] = [];
  /** The strong ones beside the road: they shine on it when it is wet. */
  get roadLights(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.own7; i += 7) if ((this.glows[i + 3] ?? 0) * Math.max(this.glows[i + 4] ?? 0, this.glows[i + 5] ?? 0, this.glows[i + 6] ?? 0) > 2.2) out.push(...this.glows.slice(i, i + 7));
    return out;
  }
  /** How much of the list is this class's own; landmarks further out add theirs behind it. */
  private own7 = 0;
  private readonly look: TubeLook;
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };
  private readonly kits: KitVisual[] = [];
  private readonly waterMats: THREE.ShaderMaterial[] = [];

  constructor(parent: THREE.Object3D, st: StagePhysics, shadows: boolean) {
    this.group.name = 'features';
    const biome = st.data.params.def.biome;
    this.look = { ...LOOK[biome], ...st.scenery.scene.tube };
    const rng = new Rng((st.data.params.def.seed ^ 0xb21d) >>> 0);
    const f = st.features;
    this.rocks([...st.rocks, ...f.boulders], biome, rng);
    this.bridges(st, rng);
    this.tunnels(st, rng);
    this.water(st, biome);
    this.village(st, rng, shadows);
    this.chevrons(st);
    this.own7 = this.glows.length;
    parent.add(this.group);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  private mesh(parts: Painted[], jitter: number, rng: Rng, o: THREE.MeshStandardMaterialParameters = {}): THREE.Mesh | null {
    const g = paint(parts, jitter, rng);
    if (!g) return null;
    this.keep(g);
    const m = new THREE.Mesh(g, this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0, ...o })));
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  private basic(parts: Painted[], opacity = 1): THREE.Mesh | null {
    const g = paint(parts);
    if (!g) return null;
    this.keep(g);
    const m = new THREE.Mesh(g, this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: opacity < 1, opacity })));
    this.group.add(m);
    return m;
  }

  /** Chunky boulders instead of boxes, a little bigger than what stops the car. */
  private rocks(list: readonly Box[], biome: Biome, rng: Rng): void {
    if (list.length === 0) return;
    const parts: Painted[] = [];
    for (const b of list) {
      const g = new THREE.IcosahedronGeometry(1, 1);
      const p = g.getAttribute('position');
      const push = new Map<string, number>();
      for (let i = 0; i < p.count; i++) {
        const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
        let k = push.get(key);
        if (k === undefined) push.set(key, (k = 1.12 + (rng.float() - 0.5) * 0.34));
        // Squarer than a ball, so the solid box inside does not poke out
        const q = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.72;
        p.setXYZ(i, q(p.getX(i)) * k, q(p.getY(i)) * k, q(p.getZ(i)) * k);
      }
      parts.push([place(g.scale(b.hx, b.hy, b.hz), b.x, b.y, b.z, b.yaw), this.look.rock]);
      if (biome === 'snow') parts.push([place(new THREE.IcosahedronGeometry(1, 0).scale(b.hx * 0.86, b.hy * 0.3, b.hz * 0.86), b.x, b.y + b.hy * 0.95, b.z, b.yaw + 0.4), 0xf2f5ff]);
    }
    this.mesh(parts, 0.34, rng);
  }

  private bridges(st: StagePhysics, rng: Rng): void {
    const d = st.data;
    const c = this.look;
    const parts: Painted[] = [];
    const inBridge = (b: Box): boolean => b.hz < 0.2;
    for (const b of st.features.rails.filter(inBridge)) {
      const top = b.y + b.hy;
      for (const y of [top - 0.08, top - 0.5]) parts.push([place(box(b.hx * 2.04, 0.13, 0.09), b.x, y, b.z, b.yaw, b.pitch), c.rail]);
      parts.push([place(box(0.16, 1.25, 0.16), b.x, top - 0.5, b.z, b.yaw), c.post]);
    }
    for (const z of d.zones) {
      if (z.kind !== 'bridge') continue;
      const step = 1.1;
      for (let s = z.from; s < z.to; s += step) {
        const i = sampleAtDist(d, s);
        const k = i * 3;
        const yaw = Math.atan2(-(d.tan[k + 2] ?? 0), d.tan[k] ?? 1);
        const [x, y, zz] = [d.pos[k] ?? 0, d.pos[k + 1] ?? 0, d.pos[k + 2] ?? 0];
        const pitch = Math.asin(Math.max(-1, Math.min(1, d.tan[k + 1] ?? 0)));
        const w = (d.width[i] ?? 10) + 0.7;
        // Planks on the deck, beams under it, legs down to the river bed
        const plank = place(box(step * 0.93, 0.05, w), x, y + 0.02, zz, yaw, pitch);
        parts.push([plank, rng.chance(0.3) ? c.deck2 : c.deck]);
        if (Math.floor(s / step) % 6 === 0) {
          parts.push([place(box(0.45, 0.5, w + 0.5), x, y - 0.42, zz, yaw), c.post]);
          for (const side of [-1, 1]) {
            const lx = x + (d.right[k] ?? 0) * side * (w / 2 - 0.4);
            const lz = zz + (d.right[k + 2] ?? 0) * side * (w / 2 - 0.4);
            const bed = terrainHeightAt(st.terrain, lx, lz) - 0.6;
            const h = y - 0.3 - bed;
            if (h > 1) {
              parts.push([place(box(0.4, h, 0.4), lx, bed + h / 2, lz, yaw), c.post]);
              if (h > 3) parts.push([place(box(0.16, h * 1.02, 0.16).rotateX(side * 0.32), lx, bed + h / 2, lz, yaw), c.post]);
            }
          }
        }
      }
      for (const side of [-1, 1]) {
        for (let s = z.from; s < z.to; s += 3) {
          const i = sampleAtDist(d, s + 1.5);
          const k = i * 3;
          const w = (d.width[i] ?? 10) / 2 + 0.25;
          parts.push([place(box(3.1, 0.42, 0.24), (d.pos[k] ?? 0) + (d.right[k] ?? 0) * side * w, (d.pos[k + 1] ?? 0) - 0.18, (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * side * w, Math.atan2(-(d.tan[k + 2] ?? 0), d.tan[k] ?? 1), Math.atan(d.grade[i] ?? 0)), c.post]);
        }
      }
    }
    this.mesh(parts, 0.2, rng);
  }

  /** A rock (or snow shed) over the road: inside walls with baked lamp light, a rough hill outside. */
  private tunnels(st: StagePhysics, rng: Rng): void {
    const d = st.data;
    const c = this.look;
    const inside: number[] = [];
    const insideCol: number[] = [];
    const shell: Painted[] = [];
    const lamps: Painted[] = [];
    const T = F.tunnel;
    const base = new THREE.Color(c.inside);
    const lit = new THREE.Color(c.lamp ?? 0xffc47a);
    const tmp = new THREE.Color();
    for (const z of d.zones) {
      if (z.kind !== 'tunnel') continue;
      const n = Math.max(3, Math.round((z.to - z.from) / 3.5));
      const arch: THREE.Vector3[][] = [];
      const hill: THREE.Vector3[][] = [];
      const lampAt: number[] = [];
      for (let s = z.from + T.lampEveryM / 2; s < z.to; s += T.lampEveryM) lampAt.push(s);
      for (let r = 0; r <= n; r++) {
        const s = z.from + ((z.to - z.from) * r) / n;
        const i = sampleAtDist(d, s);
        const k = i * 3;
        const l = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
        const rx = (d.right[k] ?? 0) / l;
        const rz = (d.right[k + 2] ?? 1) / l;
        const a = (d.width[i] ?? 12) / 2 + T.wallM;
        const H = T.highM;
        const at = (lat: number, up: number): THREE.Vector3 => new THREE.Vector3((d.pos[k] ?? 0) + rx * lat, (d.pos[k + 1] ?? 0) + up, (d.pos[k + 2] ?? 0) + rz * lat);
        const rough = (): number => (rng.float() - 0.5) * 0.35;
        arch.push([at(-a, -1.2), at(-a - rough() * 0.5, H * 0.5), at(-a * 0.74, H * 0.8 + rough()), at(-a * 0.32, H + rough()), at(a * 0.32, H + rough()), at(a * 0.74, H * 0.8 + rough()), at(a + rough() * 0.5, H * 0.5), at(a, -1.2)]);
        // The hill is lower at its ends
        const e = Math.min(1, Math.min(r, n - r) / 2.2);
        const g = (lo: number, hi: number): number => lo + (hi - lo) * (0.35 + 0.65 * e) + rough() * 3;
        const M = T.moundM;
        hill.push([at(-a - M, -3), at(-a - M * 0.62 + rough() * 3, g(2, 4.5)), at(-a - M * 0.24, g(H * 0.85, H + 2.2)), at(-a * 0.4, g(H + 0.9, H + 4.2)), at(a * 0.4, g(H + 0.9, H + 4)), at(a + M * 0.24, g(H * 0.85, H + 2)), at(a + M * 0.62 + rough() * 3, g(2, 4.2)), at(a + M, -3)]);
        void i;
      }
      const near = (s: number): number => {
        let best = 0;
        for (const q of lampAt) best = Math.max(best, Math.max(0, 1 - Math.abs(s - q) / 8));
        // Daylight comes in at both ends
        return Math.max(best * 0.85, Math.max(0, 1 - Math.min(s - z.from, z.to - s) / 9) * 0.5);
      };
      const quad = (list: number[], a: THREE.Vector3, b: THREE.Vector3, q: THREE.Vector3, e: THREE.Vector3): void => {
        for (const v of [a, b, q, b, e, q]) list.push(v.x, v.y, v.z);
      };
      const hillPos: number[] = [];
      for (let r = 0; r < n; r++) {
        const s = z.from + ((z.to - z.from) * (r + 0.5)) / n;
        for (let k = 0; k < 7; k++) {
          const A = arch[r] as THREE.Vector3[];
          const B = arch[r + 1] as THREE.Vector3[];
          quad(inside, A[k] as THREE.Vector3, A[k + 1] as THREE.Vector3, B[k] as THREE.Vector3, B[k + 1] as THREE.Vector3);
          const g = near(s) * (k === 0 || k === 6 ? 0.6 : 0.9);
          for (let t = 0; t < 2; t++) {
            tmp.copy(base).multiplyScalar(0.42 + 0.2 * rng.float()).lerp(lit, g * 0.3);
            for (let v = 0; v < 3; v++) insideCol.push(tmp.r, tmp.g, tmp.b);
          }
          const P = hill[r] as THREE.Vector3[];
          const Q = hill[r + 1] as THREE.Vector3[];
          quad(hillPos, P[k] as THREE.Vector3, Q[k] as THREE.Vector3, P[k + 1] as THREE.Vector3, Q[k + 1] as THREE.Vector3);
        }
      }
      const frame: number[] = [];
      for (const [r, flip] of [[0, false], [n, true]] as const) {
        const A = arch[r] as THREE.Vector3[];
        const H = hill[r] as THREE.Vector3[];
        for (let k = 0; k < 7; k++) {
          if (flip) quad(frame, A[k] as THREE.Vector3, A[k + 1] as THREE.Vector3, H[k] as THREE.Vector3, H[k + 1] as THREE.Vector3);
          else quad(frame, A[k] as THREE.Vector3, H[k] as THREE.Vector3, A[k + 1] as THREE.Vector3, H[k + 1] as THREE.Vector3);
        }
      }
      const geo = (p: number[]): THREE.BufferGeometry => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      shell.push([geo(hillPos), c.top], [geo(frame), c.rock]);
      // A ring of pale stones round each mouth
      for (const r of [0, n]) {
        const A = arch[r] as THREE.Vector3[];
        for (let k = 0; k < 7; k++) {
          const p = A[k] as THREE.Vector3;
          const q = A[k + 1] as THREE.Vector3;
          const m = p.clone().add(q).multiplyScalar(0.5);
          const len = p.distanceTo(q);
          const g = box(0.8, len * 1.04, 0.6);
          const dir = q.clone().sub(p).normalize();
          const i = sampleAtDist(d, r === 0 ? z.from : z.to) * 3;
          const t = new THREE.Vector3(d.tan[i] ?? 1, 0, d.tan[i + 2] ?? 0).normalize();
          const side = new THREE.Vector3().crossVectors(t, dir).normalize();
          g.applyMatrix4(new THREE.Matrix4().makeBasis(t, dir, side));
          shell.push([g.translate(m.x, m.y, m.z), c.frame]);
        }
      }
      for (const s of lampAt) {
        const i = sampleAtDist(d, s);
        const k = i * 3;
        const y = (d.pos[k + 1] ?? 0) + T.highM - 0.35;
        lamps.push([place(box(1.7, 0.14, 0.5), d.pos[k] ?? 0, y, d.pos[k + 2] ?? 0, Math.atan2(-(d.tan[k + 2] ?? 0), d.tan[k] ?? 1)), 0xffe2a8]);
        this.glows.push(d.pos[k] ?? 0, y - 0.1, d.pos[k + 2] ?? 0, 3.4, 1, 0.72, 0.38);
      }
    }
    // The low walls that lead into it
    for (const b of st.features.walls) if (b.hy < 1) shell.push([place(box(b.hx * 2.02, b.hy * 2, b.hz * 2), b.x, b.y, b.z, b.yaw, b.pitch), c.frame]);
    // Two-sided and lit from low down: it would stripe itself with its own shadow
    const hills = this.mesh(shell, 0.26, rng, { side: THREE.DoubleSide });
    if (hills) hills.receiveShadow = false;
    this.basic(lamps);
    if (inside.length) {
      const g = this.keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(inside, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(insideCol, 3));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
      m.name = 'tunnel_inside';
      this.group.add(m);
    }
  }

  private water(st: StagePhysics, biome: Biome): void {
    for (const w of st.features.waters) {
      const wade = w.zone.kind === 'wade';
      const mat = this.keep(waterMaterial(biome, this.time, wade ? 0.74 : 1, wade ? 0.2 : 0.16, biome === 'snow' && !wade ? 0.62 : 0, st.scenery.scene.fluid));
      this.waterMats.push(mat);
      const m = new THREE.Mesh(this.keep(waterSheet(w.along, w.across)), mat);
      m.position.set(w.x, w.y, w.z);
      m.rotation.y = w.yaw;
      m.renderOrder = wade ? 2 : 0;
      m.name = `water_${w.zone.kind}`;
      this.group.add(m);
    }
  }

  /** Front row of a village. The walls stand exactly where the solid boxes are; everything else sticks out above them. */
  private village(st: StagePhysics, rng: Rng, shadows: boolean): void {
    const { houses, lamps } = st.features;
    if (houses.length === 0 && lamps.length === 0) return;
    const biome = st.data.params.def.biome;
    const k = new Kit(rng);
    k.snow = biome === 'snow';
    houses.forEach((h, n) => {
      const word = h.sign >= 0 ? (['JAZZ', 'HOTEL', 'OPEN', 'PIZZA', '24H', 'CAFE'] as const)[h.sign % 6] : undefined;
      k.at(h.x, h.y - h.hy, h.z, h.yaw + (h.side > 0 ? Math.PI : 0), () => villageHouse(k, st.scenery.scene.houses ?? biome, h.hx * 2, h.hz * 2, h.floors, n + Math.floor(h.tint * 3), h.tint > 0.36, word, 0.6));
    });
    const solid: Painted[] = [];
    const lights: Painted[] = [];
    for (const l of lamps) {
      const c = Math.cos(l.yaw);
      const s = -Math.sin(l.yaw);
      solid.push([place(new THREE.CylinderGeometry(0.07, 0.11, 5.4, 5).translate(0, 2.7, 0), l.x, l.y, l.z, l.yaw), 0x2a2440]);
      solid.push([place(box(1.7, 0.1, 0.1, 0.8, 5.35, 0), l.x, l.y, l.z, l.yaw), 0x2a2440]);
      lights.push([place(box(0.6, 0.1, 0.3, 1.5, 5.26, 0), l.x, l.y, l.z, l.yaw), 0xffe0a0]);
      this.glows.push(l.x + c * 1.5, l.y + 5.2, l.z + s * 1.5, 4.6, 1, 0.68, 0.32);
    }
    k.solid.push(...solid);
    k.light.push(...lights);
    const v = new KitVisual('village', shadows);
    v.put(k, biome, 'village');
    v.finish();
    this.glows.push(...v.glows);
    this.kits.push(v);
    this.group.add(v.group);
  }

  /** Bright arrows on the outside of every bend that needs the brakes. */
  private chevrons(st: StagePhysics): void {
    const d = st.data;
    const C = F.chevrons;
    if (!d.params.course) return;
    const spots: Array<{ x: number; y: number; z: number; yaw: number; dir: number }> = [];
    for (const n of d.notes) {
      if (n.dir === 'S' || n.severity > C.maxSeverity) continue;
      const out = n.dir === 'L' ? 1 : -1;
      let i = sampleAtDist(d, n.distanceM);
      let travelled = 0;
      let next = 6;
      const sign = n.dir === 'L' ? 1 : -1;
      while ((d.curvature[i] ?? 0) * sign > CONFIG.pace.cornerCurv && travelled < 170) {
        if (travelled >= next) {
          next += C.everyM;
          const k = i * 3;
          const l = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
          const nx = ((d.right[k] ?? 0) / l) * out;
          const nz = ((d.right[k + 2] ?? 1) / l) * out;
          const off = (d.width[i] ?? 12) / 2 + C.edgeM;
          const x = (d.pos[k] ?? 0) + nx * off;
          const z = (d.pos[k + 2] ?? 0) + nz * off;
          const s = d.dist[i] ?? 0;
          const zone = zoneAt(d, s, 3);
          const blocked = d.params.barriers.some((b) => b.kind === 'rock' && s > b.from - 3 && s < b.to + 3 && (b.side === 'R' ? 1 : -1) === out);
          if ((!zone || zone.kind === 'village' || zone.kind === 'dust') && !blocked) {
            // Turned a little toward the cars coming in
            const face = Math.atan2(-nx, -nz) + out * 0.5;
            spots.push({ x, y: terrainHeightAt(st.terrain, x, z), z, yaw: face, dir: n.dir === 'L' ? -1 : 1 });
          }
        }
        i = d.closed ? (i + 1) % d.count : i + 1;
        if (i >= d.count) break;
        travelled += CONFIG.stage.sampleM;
      }
    }
    if (spots.length === 0) return;
    const geo = this.keep(new THREE.PlaneGeometry(C.lenM, C.heightM).translate(0, C.liftM + C.heightM / 2, 0));
    const legs = this.keep(paint([[box(0.09, C.liftM + 0.2, 0.09, -C.lenM * 0.36, C.liftM / 2, -0.06), 0x2a2140], [box(0.09, C.liftM + 0.2, 0.09, C.lenM * 0.36, C.liftM / 2, -0.06), 0x2a2140], [box(C.lenM, C.heightM, 0.05, 0, C.liftM + C.heightM / 2, -0.035), 0x2a2140]]) as THREE.BufferGeometry);
    const legMat = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    for (const dir of [-1, 1]) {
      const list = spots.filter((s) => s.dir === dir);
      if (list.length === 0) continue;
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 64;
      const g = cv.getContext('2d');
      if (!g) return;
      g.fillStyle = '#ffd23a';
      g.fillRect(0, 0, 128, 64);
      g.fillStyle = '#1a1230';
      for (const x of [14, 50, 86]) {
        g.beginPath();
        const X = (v: number): number => (dir > 0 ? v : 128 - v);
        g.moveTo(X(x), 6);
        g.lineTo(X(x + 14), 6);
        g.lineTo(X(x + 32), 32);
        g.lineTo(X(x + 14), 58);
        g.lineTo(X(x), 58);
        g.lineTo(X(x + 18), 32);
        g.fill();
      }
      const tex = this.keep(new THREE.CanvasTexture(cv));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const face = this.keep(new THREE.InstancedMesh(geo, this.keep(new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.62, roughness: 0.7 })), list.length));
      const back = this.keep(new THREE.InstancedMesh(legs, legMat, list.length));
      list.forEach((s, i) => {
        m4.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), one);
        face.setMatrixAt(i, m4);
        back.setMatrixAt(i, m4);
      });
      for (const im of [face, back]) {
        im.computeBoundingSphere();
        im.name = 'chevrons';
        this.group.add(im);
      }
    }
  }

  setSky(sky: THREE.Color, light: THREE.Color): void {
    for (const m of this.waterMats) lightWater(m, sky, light);
  }

  update(dt: number): void {
    this.time.value += dt;
    for (const k of this.kits) k.update(dt);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const k of this.kits) k.dispose();
    for (const o of this.own) o.dispose();
  }
}
