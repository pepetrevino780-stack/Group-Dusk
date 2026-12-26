// Low-poly bridges, tunnels, water, rocks, villages and corner arrows, drawn from features.ts. One merged
// mesh per material; owns every geometry, material and texture it makes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Biome } from '../types';
import type { Box } from './decoration';
import type { StagePhysics } from './stagePhysics';
import { sampleAtDist, zoneAt } from './stageGen';
import { terrainHeightAt } from './terrain';

const F = CONFIG.features;
type Painted = [THREE.BufferGeometry, number];

function paint(parts: Painted[], jitter = 0, rng?: Rng): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const c = new THREE.Color();
  const list = parts.map(([g, color]) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k);
    const count = n.getAttribute('position').count;
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 3) {
      // One shade per triangle: the low-poly facets show
      const k = jitter > 0 && rng ? 1 + (rng.float() - 0.5) * jitter : 1;
      c.setHex(color).multiplyScalar(k);
      for (let v = 0; v < 3; v++) a.set([c.r, c.g, c.b], (i + v) * 3);
    }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return n;
  });
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!out) throw new Error('features merge failed');
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number, pitch = 0): THREE.BufferGeometry => g.rotateZ(pitch).rotateY(yaw).translate(x, y, z);

const LOOK: Readonly<Record<Biome, { deck: number; deck2: number; rail: number; post: number; rock: number; top: number; inside: number; frame: number; water: number; deep: number }>> = {
  forest: { deck: 0x7a5236, deck2: 0x8a5f40, rail: 0xc8794a, post: 0x5a3a2a, rock: 0x6a6070, top: 0x3f5f3e, inside: 0x4a4256, frame: 0x8a8296, water: 0x4a86b8, deep: 0x27507e },
  desert: { deck: 0x8a5a3a, deck2: 0x9c6844, rail: 0xe0a05a, post: 0x6a4028, rock: 0xa0523a, top: 0xb8643f, inside: 0x6a3a34, frame: 0xc87a4e, water: 0x5aa0a8, deep: 0x2f6f7e },
  snow: { deck: 0x8a7c84, deck2: 0x9c90a0, rail: 0xe8604c, post: 0x4a3f48, rock: 0x6a6a8a, top: 0xeef0ff, inside: 0x4c5478, frame: 0x9aa4cc, water: 0x3a6ac8, deep: 0x1a2f78 },
};

/** Invented shops only. */
const SIGNS: ReadonlyArray<readonly [string, string]> = [
  ['NOODLES', '#2de2e6'], ['PIZZA', '#ff4a5a'], ['TYRES', '#ffd166'], ['DINER', '#ff8a3d'], ['ARCADE', '#ff5ad0'], ['BAKERY', '#ffe6a0'], ['OPEN', '#5affa0'], ['MOTEL', '#7ab8ff'], ['JAZZ', '#c88aff'], ['24H', '#ff5a5a'],
];

const waterVert = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vP; varying float vCos;
void main() {
  vP = position.xz;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vCos = normalize(cameraPosition - w.xyz).y;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const waterFrag = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform vec3 uSky; uniform float uAlpha; uniform float uFlow;
varying vec2 vP; varying float vCos;
float tri(vec2 p) { vec2 q = abs(fract(p) - 0.5); return q.x + q.y; }
void main() {
  // Flat facets that drift with the current: low-poly water
  vec2 p = vP * 0.16 + vec2(0.0, uTime * uFlow);
  float a = floor(tri(p + tri(p.yx * 0.7 + uTime * 0.05)) * 5.0) / 5.0;
  float glint = step(0.86, tri(vP * 0.33 + vec2(uTime * 0.12, uTime * uFlow * 1.7)));
  vec3 col = mix(uB, uA, a);
  col = mix(col, uSky, pow(1.0 - clamp(vCos, 0.0, 1.0), 2.0) * 0.5);
  col += glint * uSky * 0.22;
  gl_FragColor = vec4(col, uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class FeaturesVisual {
  readonly group = new THREE.Group();
  /** Points that shine in the dark (x, y, z, size, r, g, b): lamps, signs, tunnel lights. */
  readonly glows: number[] = [];
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };
  private readonly waterMats: THREE.ShaderMaterial[] = [];

  constructor(parent: THREE.Object3D, st: StagePhysics) {
    this.group.name = 'features';
    const biome = st.data.params.def.biome;
    const rng = new Rng((st.data.params.def.seed ^ 0xb21d) >>> 0);
    const f = st.features;
    this.rocks([...st.rocks, ...f.boulders], biome, rng);
    this.bridges(st, biome, rng);
    this.tunnels(st, biome, rng);
    this.water(st, biome);
    this.village(st, rng);
    this.chevrons(st);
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
      const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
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
      parts.push([place(g.scale(b.hx, b.hy, b.hz), b.x, b.y, b.z, b.yaw), LOOK[biome].rock]);
      if (biome === 'snow') parts.push([place(new THREE.IcosahedronGeometry(1, 0).scale(b.hx * 0.86, b.hy * 0.3, b.hz * 0.86), b.x, b.y + b.hy * 0.95, b.z, b.yaw + 0.4), 0xf2f5ff]);
    }
    this.mesh(parts, 0.34, rng);
  }

  private bridges(st: StagePhysics, biome: Biome, rng: Rng): void {
    const d = st.data;
    const c = LOOK[biome];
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
  private tunnels(st: StagePhysics, biome: Biome, rng: Rng): void {
    const d = st.data;
    const c = LOOK[biome];
    const inside: number[] = [];
    const insideCol: number[] = [];
    const shell: Painted[] = [];
    const lamps: Painted[] = [];
    const T = F.tunnel;
    const base = new THREE.Color(c.inside);
    const lit = new THREE.Color(0xffc47a);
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
    const c = LOOK[biome];
    for (const w of st.features.waters) {
      const wade = w.zone.kind === 'wade';
      const mat = this.keep(
        new THREE.ShaderMaterial({
          vertexShader: waterVert,
          fragmentShader: waterFrag,
          transparent: wade,
          fog: true,
          uniforms: {
            ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
            uTime: this.time,
            uA: { value: new THREE.Color(c.water) },
            uB: { value: new THREE.Color(c.deep) },
            uSky: { value: new THREE.Color(CONFIG.sky[biome].horizon) },
            uAlpha: { value: wade ? 0.74 : 1 },
            uFlow: { value: wade ? 0.2 : 0.14 },
          },
        }),
      );
      this.waterMats.push(mat);
      const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w.along, w.across).rotateX(-Math.PI / 2)), mat);
      m.position.set(w.x, w.y, w.z);
      m.rotation.y = w.yaw;
      m.renderOrder = wade ? 2 : 0;
      m.name = `water_${w.zone.kind}`;
      this.group.add(m);
    }
  }

  private village(st: StagePhysics, rng: Rng): void {
    const { houses, lamps } = st.features;
    if (houses.length === 0 && lamps.length === 0) return;
    const WALLS = [0xb8805a, 0x8a5a6a, 0xc8a070, 0x5a6a8a, 0xa86a50, 0x7a8a7a];
    const ROOFS = [0x4a2f4a, 0x6a3030, 0x3a3f5a, 0x5a4030];
    const solid: Painted[] = [];
    const lights: Painted[] = [];
    const bySign = new Map<number, Array<{ x: number; y: number; z: number; yaw: number }>>();
    for (const h of houses) {
      const wall = WALLS[Math.floor(h.tint * WALLS.length)] ?? 0xb8805a;
      solid.push([place(box(h.hx * 2, h.hy * 2, h.hz * 2), h.x, h.y, h.z, h.yaw), wall]);
      const top = h.y + h.hy;
      const roof = new THREE.CylinderGeometry(0.01, 1, h.roof, 4, 1).rotateY(Math.PI / 4).scale(h.hx * 1.55, 1, h.hz * 1.55).translate(0, h.roof / 2, 0);
      solid.push([place(roof, h.x, top, h.z, h.yaw), ROOFS[Math.floor(h.tint * 97) % ROOFS.length] ?? 0x4a2f4a]);
      solid.push([place(box(0.6, 1.5, 0.6, h.hx * 0.45, 0.9, h.hz * 0.3), h.x, top, h.z, h.yaw), 0x5a4048]);
      // Toward the road: local z is the road's right, so the front is on the other side
      const front = -h.side * (h.hz + 0.03);
      for (let fl = 0; fl < h.floors; fl++) {
        const cols = Math.max(2, Math.floor((h.hx * 2) / 2.3));
        for (let q = 0; q < cols; q++) {
          const lx = ((q + 0.5) / cols - 0.5) * h.hx * 1.8;
          const ly = -h.hy + 1.75 + fl * F.village.floorM;
          const on = rng.chance(0.72);
          const g = place(box(1.05, 1.15, 0.08, lx, ly, front), h.x, h.y, h.z, h.yaw);
          if (on) lights.push([g, rng.chance(0.3) ? 0xffa850 : 0xffd890]);
          else solid.push([g, 0x2a2540]);
        }
      }
      if (h.sign >= 0) {
        // Neon stands out from the wall, across the road's line, so drivers see it coming
        const out = -h.side * (h.hz + 0.95);
        const c = Math.cos(h.yaw);
        const s = Math.sin(h.yaw);
        const lx = -h.hx * 0.6;
        const p = { x: h.x + lx * c + out * s, y: h.y + h.hy * 0.35 + 0.6, z: h.z - lx * s + out * c, yaw: h.yaw - Math.PI / 2 };
        const k = h.sign % SIGNS.length;
        const list = bySign.get(k) ?? [];
        list.push(p);
        bySign.set(k, list);
        const col = new THREE.Color(SIGNS[k]?.[1] ?? '#ffffff');
        this.glows.push(p.x, p.y, p.z, 4.2, col.r * 0.55, col.g * 0.55, col.b * 0.55);
      }
    }
    for (const l of lamps) {
      const c = Math.cos(l.yaw);
      const s = -Math.sin(l.yaw);
      solid.push([place(new THREE.CylinderGeometry(0.07, 0.11, 5.4, 5).translate(0, 2.7, 0), l.x, l.y, l.z, l.yaw), 0x2a2440]);
      solid.push([place(box(1.7, 0.1, 0.1, 0.8, 5.35, 0), l.x, l.y, l.z, l.yaw), 0x2a2440]);
      lights.push([place(box(0.6, 0.1, 0.3, 1.5, 5.26, 0), l.x, l.y, l.z, l.yaw), 0xffe0a0]);
      this.glows.push(l.x + c * 1.5, l.y + 5.2, l.z + s * 1.5, 4.6, 1, 0.68, 0.32);
    }
    this.mesh(solid, 0.1, rng);
    this.basic(lights);
    for (const [k, list] of bySign) {
      const [word, color] = SIGNS[k] ?? ['OPEN', '#5affa0'];
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 256;
      const g = cv.getContext('2d');
      if (!g) return;
      g.fillStyle = '#120c24';
      g.fillRect(0, 0, 64, 256);
      g.strokeStyle = color;
      g.lineWidth = 5;
      g.strokeRect(5, 5, 54, 246);
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const size = Math.min(44, 226 / word.length);
      g.font = `${size}px 'Russo One', system-ui, sans-serif`;
      [...word].forEach((ch, i) => g.fillText(ch, 32, 128 + (i - (word.length - 1) / 2) * size * 1.04));
      const tex = this.keep(new THREE.CanvasTexture(cv));
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = this.keep(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
      const geo = this.keep(new THREE.PlaneGeometry(0.95, 3.6));
      for (const p of list) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(p.x, p.y, p.z);
        m.rotation.y = p.yaw;
        this.group.add(m);
      }
    }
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

  setSky(color: number): void {
    for (const m of this.waterMats) (m.uniforms['uSky']?.value as THREE.Color).setHex(color);
  }

  update(dt: number): void {
    this.time.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
