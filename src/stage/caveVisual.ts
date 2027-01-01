// Draws the roof of a cave (cave.ts) and what hangs there. The roof has one side only: seen from above it is not
// there, so the opening shots can look in. Frames, rails and daylight: gallery.ts.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { StagePhysics } from './stagePhysics';
import type { Hang } from './cave';
import { buildFrames, buildGems, buildTracks, placeHoles, type Hole } from './gallery';
import { Kit } from './kit';
import { KitVisual } from './sceneryVisual';
import { makeRoadHit } from './roadIndex';
import { beam, box, cone, cyl, stone } from './shapes';
import { hIndex } from './terrain';

const CELL = 3.6;
const CHUNK = 34;
/** What daylight looks like from down here. */
const DAY = 0xcfe4f2;

export class CaveVisual {
  readonly group = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly kits: KitVisual[] = [];
  private readonly time = { value: 0 };
  readonly glows: number[] = [];
  /** Light without a lamp: what falls in through the roof. */
  readonly daylight: number[] = [];

  constructor(parent: THREE.Object3D, st: StagePhysics, shadows = false) {
    this.group.name = 'cave';
    const c = st.scenery.cave;
    const o = st.scenery.scene.cave;
    if (c && o) {
      const holes = placeHoles(st, o);
      this.roof(st, holes);
      this.shafts(holes);
      const biome = st.data.params.def.biome;
      const tray = (name: string, shade: boolean, size: number, fill: (of: (x: number, z: number) => Kit) => void): void => {
        const v = new KitVisual(name, shade);
        const bins = new Map<string, Kit>();
        fill((x, z) => {
          const key = `${Math.floor(x / size)}:${Math.floor(z / size)}`;
          let k = bins.get(key);
          if (!k) bins.set(key, (k = new Kit(new Rng((bins.size + 1) * 7919 + 13))));
          return k;
        });
        for (const [key, k] of bins) v.put(k, biome, `${name}_${key}`);
        v.finish();
        this.glows.push(...v.glows);
        this.kits.push(v);
        this.group.add(v.group);
      };
      tray('hang', false, 130, (of) => {
        for (const h of c.hangs) {
          if (holes.some((q) => Math.hypot(q.x - h.x, q.z - h.z) < q.r + 2)) continue;
          const k = of(h.x, h.z);
          k.at(h.x, h.y, h.z, h.yaw, () => hang(k, h, o.tone));
        }
      });
      tray('frames', shadows, 110, (of) => buildFrames(st, o, of));
      tray('gems', false, 110, (of) => buildGems(st, o, of));
      tray('tracks', false, 110, (of) => buildTracks(st, o, of));
    }
    parent.add(this.group);
  }

  private roof(st: StagePhysics, holes: readonly Hole[]): void {
    const c = st.scenery.cave;
    const o = st.scenery.scene.cave;
    if (!c || !o) return;
    const t = st.terrain;
    const nx = Math.ceil((t.ncols * t.cell) / CELL);
    const nz = Math.ceil((t.nrows * t.cell) / CELL);
    const w = nz + 1;
    const h = new Float32Array((nx + 1) * w).fill(Number.NaN);
    // Along the road and round the vault, in metres: for stones and joints (real/surface.ts)
    const line = new Float32Array((nx + 1) * w * 2);
    const hit = makeRoadHit();
    const lined = o.lining !== undefined && o.lining !== 'rock';
    const far = o.reach + 62;
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
      const [x, z] = [t.minX + i * CELL, t.minZ + k * CELL];
      const e = t.edge[hIndex(t, Math.min(t.nrows, Math.round((z - t.minZ) / t.cell)), Math.min(t.ncols, Math.round((x - t.minX) / t.cell)))] ?? 0;
      if (e > far) continue;
      const y = c.roof.at(x, z);
      h[i * w + k] = y;
      if (!lined || !Number.isFinite(y) || !st.index.nearest(x, z, far + 20, hit)) continue;
      const q = hit.i * 3;
      const side = (x - (st.data.pos[q] ?? 0)) * (st.data.right[q] ?? 0) + (z - (st.data.pos[q + 2] ?? 0)) * (st.data.right[q + 2] ?? 1) < 0 ? -1 : 1;
      line[(i * w + k) * 2] = hit.s;
      line[(i * w + k) * 2 + 1] = side * (hit.dist + Math.max(0, (st.data.pos[q + 1] ?? 0) + o.high - y) * 0.85);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
    if (lined) mat.userData['surface'] = 'lining';
    this.own.push(mat);
    const [a, b, col] = [new THREE.Color(o.tone[0]), new THREE.Color(o.tone[1]), new THREE.Color()];
    const rng = new Rng((st.data.params.def.seed ^ 0xcafe) >>> 0);
    for (let i0 = 0; i0 < nx; i0 += CHUNK) for (let k0 = 0; k0 < nz; k0 += CHUNK) {
      const pos: number[] = [];
      const cs: number[] = [];
      const ls: number[] = [];
      for (let i = i0; i < Math.min(nx, i0 + CHUNK); i++) for (let k = k0; k < Math.min(nz, k0 + CHUNK); k++) {
        const P = [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].map(([u = 0, v = 0]) => [t.minX + u * CELL, h[u * w + v] ?? Number.NaN, t.minZ + v * CELL, u * w + v] as const);
        // Facing down
        for (const tri of (i + k) % 2 ? [[0, 1, 2], [1, 3, 2]] : [[0, 1, 3], [0, 3, 2]]) {
          const V = tri.map((q) => P[q]);
          if (V.some((p) => !p || !Number.isFinite(p[1]))) continue;
          const [mx, mz] = [V.reduce((s, p) => s + (p?.[0] ?? 0), 0) / 3, V.reduce((s, p) => s + (p?.[2] ?? 0), 0) / 3];
          if (holes.some((q) => Math.hypot(q.x - mx, q.z - mz) < q.r)) continue;
          col.copy(a).lerp(b, rng.float() * 0.8);
          const first = V[0]?.[3] ?? 0;
          // (not across the seam where the road ends and begins)
          const torn = V.some((p) => Math.abs((line[(p?.[3] ?? 0) * 2] ?? 0) - (line[first * 2] ?? 0)) > 24 || Math.abs((line[(p?.[3] ?? 0) * 2 + 1] ?? 0) - (line[first * 2 + 1] ?? 0)) > 24);
          for (const p of V) {
            pos.push(p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0);
            cs.push(col.r, col.g, col.b);
            const q = torn ? first : (p?.[3] ?? 0);
            if (lined) ls.push(line[q * 2] ?? 0, line[q * 2 + 1] ?? 0);
          }
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
      if (lined) g.setAttribute('aLine', new THREE.Float32BufferAttribute(ls, 2));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      this.own.push(g);
      const m = new THREE.Mesh(g, mat);
      m.name = 'cave_roof';
      this.group.add(m);
    }
  }

  /** Daylight through the holes in the roof, and a patch of sky above each. */
  private shafts(holes: readonly Hole[]): void {
    if (!holes.length) return;
    const sky = new THREE.MeshBasicMaterial({ color: new THREE.Color(DAY).multiplyScalar(1.7), vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false });
    sky.userData['real'] = 'lamp';
    const ray = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time, uC: { value: new THREE.Color(DAY) } },
      vertexShader: 'varying float vUp; varying vec3 vW; varying vec3 vN; varying vec3 vE; void main() { vUp = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vE = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uTime; uniform vec3 uC; varying float vUp; varying vec3 vW; varying vec3 vN; varying vec3 vE; void main() { float rim = abs(dot(normalize(vN), normalize(vE))); float s = 0.75 + 0.25 * sin(atan(vN.z, vN.x) * 9.0 + sin(vW.y * 0.3 - uTime * 0.5)); float a = rim * (0.1 + 0.34 * vUp * vUp) * s * smoothstep(0.0, 0.12, vUp); gl_FragColor = vec4(uC * a, a); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.own.push(sky, ray);
    for (const h of holes) {
      // A chimney in the rock, brighter and brighter toward the sky
      const up = new THREE.CylinderGeometry(h.r * 0.9, h.r + 1.6, 9, 14, 3, false).translate(h.x, h.y + 5.3, h.z);
      const p = up.getAttribute('position');
      const shade = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const v = Math.min(1, Math.max(0.05, (p.getY(i) - h.y - 0.8) / 8)) ** 1.4 * (0.8 + 0.2 * Math.sin(i * 2.7));
        shade.set([v * 0.94, v * 0.97, v], i * 3);
      }
      up.setAttribute('color', new THREE.BufferAttribute(shade, 3));
      // (open below)
      up.setIndex([...(up.index?.array ?? [])].slice(0, 14 * 3 * 6 + 14 * 3));
      const len = h.y + 5 - h.floor;
      const cone = new THREE.CylinderGeometry(h.r * 0.94, h.r * 1.25, len, 20, 1, true).translate(h.x, h.floor + len / 2, h.z);
      for (const [g, m, name] of [[up, sky, 'hole_sky'], [cone, ray, 'daylight']] as const) {
        const mesh = new THREE.Mesh(g, m);
        mesh.name = name;
        if (m === ray) mesh.renderOrder = 6;
        this.own.push(g);
        this.group.add(mesh);
      }
      const c = new THREE.Color(DAY);
      this.daylight.push(h.x, h.floor + 5, h.z, 4.2, c.r * 3.4, c.g * 3.4, c.b * 3.4);
    }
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

/** Origin: the roof. Everything points down. */
function hang(k: Kit, h: Hang, tone: readonly [number, number]): void {
  const rng = k.rng;
  const l = Math.min(h.room, 3 + h.size * 9);
  switch (h.kind) {
    case 'stalactites':
      for (let q = 0; q < 6; q++) {
        const a = q * 2.4;
        const r = q ? 1 + q * 0.5 : 0;
        const len = l * (q ? rng.range(0.3, 0.7) : 1);
        k.add(q % 2 ? tone[0] : tone[1], new THREE.ConeGeometry(0.28 + len * 0.13, len + 2, 6).rotateX(Math.PI).translate(Math.cos(a) * r, -len / 2 + 1, Math.sin(a) * r));
      }
      break;
    case 'crystals': {
      const c = rng.pick([0x4ac8ff, 0xe06aff, 0x7affd8]);
      for (let q = 0; q < 5; q++) {
        const len = l * (q ? 0.55 : 0.8);
        k.shine(q % 2 ? 0xe8fbff : c, new THREE.ConeGeometry(0.34 + len * 0.1, len, 5).rotateX(Math.PI).rotateZ(rng.signed() * 0.5).translate((q - 2) * 0.9, -len / 2 + 0.6, rng.signed()));
      }
      k.glow(0, -l * 0.5, 0, 6.5, c, 0.6);
      break;
    }
    case 'glowDrops':
      for (let q = 0; q < 14; q++) {
        const [x, z, len] = [rng.signed() * 5, rng.signed() * 5, rng.range(0.6, 3.4)];
        k.add(0x3a5a6a, box(0.04, len, 0.04, x, -len / 2, z)).shine(q % 3 ? 0x5affea : 0x9ab8ff, box(0.2, 0.3, 0.2, x, -len, z));
      }
      k.glow(0, -2, 0, 6, 0x4ae0e0, 0.4);
      break;
    case 'mineLamp': {
      const len = Math.max(0.6, h.room);
      k.box(0x2a2430, 0.08, len, 0.08, 0, -len / 2, 0).add(0x3a3040, cone(0.9, 0.6, 0, -len - 0.1, 0, 8)).shine(0xffd890, stone(rng, 0, 0.36, 0.36, 0.36, 0.02).translate(0, -len - 0.5, 0)).glow(0, -len - 0.5, 0, 5.4, 0xffb858, 0.95);
      break;
    }
    case 'tubeLight': {
      const len = Math.max(0.4, Math.min(3, h.room));
      for (const x of [-2.6, 2.6]) k.box(0x4a4a5a, 0.08, len, 0.08, x, -len / 2, 0).box(0x4a4a5a, 0.5, 0.3, 5, x, -len, 0).shine(0xf0fcff, box(0.34, 0.1, 4.6, x, -len - 0.2, 0));
      k.glow(0, -len - 0.4, 0, 6, 0xd0f0ff, 0.6);
      break;
    }
    case 'chains':
      for (let q = 0; q < 3; q++) for (let e = 0; e < l; e++) k.box(0x4a4450, e % 2 ? 0.3 : 0.12, 0.8, e % 2 ? 0.12 : 0.3, (q - 1) * 1.6, -e * 0.86 * (q === 1 ? 1 : 0.7), 0);
      k.add(0x6a5a50, beam(-1.6, -l * 0.5, 0, 1.6, -l * 0.5, 0, 0.3));
      break;
    case 'roots': for (let q = 0; q < 7; q++) k.add(q % 2 ? 0x6a5040 : 0x5a4434, beam(rng.signed() * 2, 0.6, rng.signed() * 2, rng.signed() * 3, -l * rng.range(0.4, 1), rng.signed() * 3, 0.24)); break;
    case 'pipes':
      for (let q = 0; q < 3; q++) k.add([0xb06a3a, 0x6a8a7a, 0x9a9aac][q] ?? 0, cyl(0.4, 0.4, 14, 0, 0, 0, 7).rotateX(Math.PI / 2).translate((q - 1) * 1.3, -1.6, 0));
      k.box(0x4a4450, 4.6, 0.2, 0.3, 0, -1, 0).box(0x4a4450, 0.2, 2, 0.2, -2.2, -0.2, 0).box(0x4a4450, 0.2, 2, 0.2, 2.2, -0.2, 0);
      if (h.size > 0.6) k.puff(1.3, -2.4, 2);
      break;
    case 'iceTeeth': for (let q = 0; q < 9; q++) k.add(q % 2 ? 0xb8e0fa : 0xd4efff, new THREE.ConeGeometry(0.4, l * rng.range(0.4, 0.9), 5).rotateX(Math.PI).translate((q - 4) * 0.9, -l * 0.25, rng.signed())); break;
  }
}
