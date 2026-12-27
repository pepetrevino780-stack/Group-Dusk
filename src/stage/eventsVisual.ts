// Draws events.ts: one mesh per stretch of road, the crowd in one instanced mesh that jumps in the shader.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { Biome } from '../types';
import { garage, marquee, parked } from './buildings';
import type { Events, EventProp, Row } from './events';
import { Kit } from './kit';
import { KitVisual } from './sceneryVisual';
import { beam, box, cyl } from './shapes';

const BRIGHT = [0xd8483a, 0x2f9a94, 0xffc040, 0x3a6ad0, 0xf0e8f0, 0xe8783a, 0x8a4ac0];
const shirt = (rng: Rng): number => rng.pick([0xd8483a, 0x2f9a94, 0xffc040, 0x3a6ad0, 0xf0e8f0, 0xe8783a, 0x8a4ac0, 0x5a8a4a, 0x2a2c4a, 0xff8ab0]);

/** x, y, z, heading, size, colour, phase. */
type Crowd = number[];

function stand(k: Kit, crowd: Crowd, p: EventProp, roof: boolean): void {
  const l = p.size;
  const rowsN = 5;
  const c = BRIGHT[Math.floor(p.tint * BRIGHT.length)] ?? 0xd8483a;
  for (let r = 0; r < rowsN; r++) {
    const [y, z] = [0.75 + r * 0.55, 1.9 - r * 0.95];
    k.box(0x8a86a0, l, 0.12, 0.9, 0, y - 0.3, z).box(r % 2 ? c : 0xf0ecf4, l, 0.1, 0.36, 0, y, z - 0.18);
    for (let q = 0; q < Math.floor(l / 0.72); q++) {
      if (!k.rng.chance(0.78)) continue;
      const x = (q + 0.5) * 0.72 - l / 2 + k.rng.signed() * 0.08;
      const [cs, sn] = [Math.cos(p.yaw), Math.sin(p.yaw)];
      crowd.push(p.x + x * cs + (z - 0.1) * sn, p.y + y - 0.28, p.z - x * sn + (z - 0.1) * cs, p.yaw, k.rng.range(0.9, 1.08), shirt(k.rng), k.rng.float());
    }
  }
  const n = Math.max(2, Math.round(l / 3));
  for (let q = 0; q <= n; q++) {
    const x = (q / n - 0.5) * l;
    k.box(0x5a5674, 0.12, 1.6, 0.12, x, -0.3, 2.3).box(0x5a5674, 0.12, 4.8, 0.12, x, 0.6, -2.4).add(0x5a5674, beam(x, 0.2, 2.3, x, 2.9, -2.4, 0.1));
    if (roof) k.box(0x5a5674, 0.1, 3.1, 0.1, x, 4.4, -2.4).add(0x5a5674, beam(x, 5.9, -2.4, x, 5.5, 1.4, 0.09));
  }
  k.box(c, l + 0.2, 0.9, 0.06, 0, 0.55, 2.42);
  if (roof) {
    const m = Math.round(l / 1.5);
    for (let q = 0; q < m; q++) k.add(q % 2 ? 0xf4f0f6 : c, box(l / m, 0.08, 4.5).rotateX(0.1).translate(((q + 0.5) / m - 0.5) * l, 5.75, -0.6));
  }
  k.box(0x3a3654, l + 0.3, 3.4, 0.08, 0, 1.4, -2.5);
}

function gantry(k: Kit, p: EventProp): void {
  // A truss from beyond one limit to beyond the other, well above every car
  const [w, h] = [p.size, 8.4];
  const c = p.tint > 0.5 ? 0xffc040 : 0x2f9a94;
  for (const s of [-1, 1]) {
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) k.box(0x8a86a0, 0.14, h + 3, 0.14, (s * w) / 2 + x, (h + 1.4) / 2 - 1.5 + 0.8, z);
    for (let q = 0; q < 6; q++) k.add(0x6a6684, beam((s * w) / 2 - 0.5, q * 1.5, 0.5, (s * w) / 2 + 0.5, q * 1.5 + 1.5, 0.5, 0.07), beam((s * w) / 2 + 0.5, q * 1.5, -0.5, (s * w) / 2 - 0.5, q * 1.5 + 1.5, -0.5, 0.07));
    k.flag((s * w) / 2, h + 4.4, 0, 2, c, 3);
  }
  for (const [y, z] of [[h, -0.5], [h, 0.5], [h + 1, -0.5], [h + 1, 0.5]] as const) k.box(0x8a86a0, w + 1, 0.13, 0.13, 0, y, z);
  const n = Math.round(w / 1.6);
  for (let q = 0; q < n; q++) {
    const x = (q / n - 0.5) * w;
    for (const z of [-0.5, 0.5]) k.add(0x6a6684, beam(x, h + (q % 2), z, x + w / n, h + 1 - (q % 2), z, 0.07));
  }
  for (let q = 0; q < 9; q++) {
    const x = ((q + 0.5) / 9 - 0.5) * w * 0.9;
    k.box(0x2a2744, 0.5, 0.4, 0.4, x, h - 0.3, 0.45).shine(q % 2 ? 0xfff0d0 : 0xffd890, box(0.4, 0.05, 0.3, x, h - 0.52, 0.5)).glow(x, h - 0.5, 0.6, 2.4, 0xffe0b0, 0.6);
  }
  // Cloths over the outer parts, clear of the road
  for (const s of [-1, 1]) for (let q = 0; q < 3; q++) k.box([c, 0xf4f0f6, 0xd8483a][q] ?? c, 1.5, 3.1, 0.06, s * (w / 2 - 2.4 - q * 1.7), h - 1.6, 0.55);
}

function person(): THREE.BufferGeometry {
  // Arms up, feet at 0; body white (tinted), head and legs baked
  const parts: Array<[THREE.BufferGeometry, number]> = [
    [box(0.4, 0.62, 0.26, 0, 1.02, 0), 0xffffff],
    [box(0.15, 0.72, 0.2, -0.1, 0.36, 0), 0x3a3648],
    [box(0.15, 0.72, 0.2, 0.1, 0.36, 0), 0x3a3648],
    [box(0.24, 0.27, 0.24, 0, 1.5, 0), 0xe0a080],
    [box(0.26, 0.1, 0.26, 0, 1.66, 0), 0x4a3040],
    [box(0.11, 0.55, 0.11, -0.3, 1.5, 0).rotateZ(0), 0xffffff],
    [box(0.11, 0.55, 0.11, 0.3, 1.5, 0), 0xffffff],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const [g, hex] of parts) {
    const n = g.toNonIndexed();
    const p = n.getAttribute('position');
    c.setHex(hex);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
    n.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function row(k: Kit, r: Row): void {
  const P = r.pts;
  for (let i = 0; i < P.length; i++) {
    const a = P[i] ?? [0, 0, 0];
    const b = P[i + 1];
    if (r.kind === 'wood') {
      k.box(0x8a5e42, 0.16, 1.7, 0.16, a[0], a[1] + 0.5, a[2]);
      if (b) for (const y of [0.55, 1.05]) k.add(y > 1 ? 0xa87a54 : 0x9a6a48, beam(a[0], a[1] + y, a[2], b[0], b[1] + y, b[2], 0.1));
      if (k.snow) k.box(0xf0f4ff, 0.24, 0.12, 0.24, a[0], a[1] + 1.4, a[2]);
    } else if (r.kind === 'rail') {
      k.box(0x6a6884, 0.13, 1.6, 0.13, a[0], a[1] + 0.2, a[2]);
      if (b) k.add(0xd4d2e0, beam(a[0], a[1] + 0.78, a[2], b[0], b[1] + 0.78, b[2], 0.16)).add(0xb4b2c8, beam(a[0], a[1] + 0.56, a[2], b[0], b[1] + 0.56, b[2], 0.12));
      k.shine(i % 2 ? 0xff5a4a : 0xf8f0e0, box(0.16, 0.16, 0.16, a[0], a[1] + 1.05, a[2]));
    } else if (r.kind === 'net') {
      k.box(0x5a5674, 0.1, 1.9, 0.1, a[0], a[1] + 0.6, a[2]);
      if (b) {
        const g = new THREE.BufferGeometry();
        const v = (p: readonly number[], y: number): number[] => [p[0] ?? 0, (p[1] ?? 0) + y, p[2] ?? 0];
        const [A, B, C, D] = [v(a, 0.25), v(b, 0.25), v(b, 1.4), v(a, 1.4)];
        g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...D, ...A, ...C, ...B, ...A, ...D, ...C], 3));
        k.add(i % 2 ? 0xff7a2a : 0xe8641c, g);
      }
    } else {
      // Telegraph pole and its wires, hanging a little
      const h = 8.2;
      const n = b ?? P[i - 1] ?? a;
      const l = Math.hypot(n[0] - a[0], n[2] - a[2]) || 1;
      const [nx, nz] = [-(n[2] - a[2]) / l, (n[0] - a[0]) / l];
      k.add(0x6a4a3c, cyl(0.12, 0.18, h + 1, a[0], a[1] + h / 2 - 0.5, a[2], 6)).add(0x5a3e34, beam(a[0] - nx * 1.1, a[1] + h - 0.6, a[2] - nz * 1.1, a[0] + nx * 1.1, a[1] + h - 0.6, a[2] + nz * 1.1, 0.13));
      const q = P[i + 2] ?? b;
      const nl = b && q && q !== b ? Math.hypot(q[0] - b[0], q[2] - b[2]) || 1 : l;
      const [mx, mz] = b && q && q !== b ? [-(q[2] - b[2]) / nl, (q[0] - b[0]) / nl] : [nx, nz];
      for (const s of [-1, 1]) {
        k.box(0xd8e8f0, 0.12, 0.2, 0.12, a[0] + nx * s, a[1] + h - 0.44, a[2] + nz * s);
        if (!b) continue;
        let p = [a[0] + nx * s, a[1] + h - 0.35, a[2] + nz * s] as const;
        for (let f = 1; f <= 4; f++) {
          const u = f / 4;
          const e = [a[0] + nx * s + (b[0] + mx * s - a[0] - nx * s) * u, a[1] + (b[1] - a[1]) * u + h - 0.35 - 1.1 * Math.sin(Math.PI * u), a[2] + nz * s + (b[2] + mz * s - a[2] - nz * s) * u] as const;
          k.add(0x2a2438, beam(p[0], p[1], p[2], e[0], e[1], e[2], 0.035));
          p = e;
        }
      }
    }
  }
}

export class EventsVisual {
  private readonly kits: KitVisual;
  private readonly crowd: THREE.InstancedMesh | null = null;
  private readonly time = { value: 0 };
  get glows(): number[] {
    return this.kits.glows;
  }

  constructor(parent: THREE.Object3D, ev: Events, biome: Biome, seed: number, shadows: boolean, rich: boolean) {
    this.kits = new KitVisual('events', shadows);
    const chunks = new Map<string, Kit>();
    const of = (x: number, z: number): Kit => {
      const key = `${Math.floor(x / 170)}:${Math.floor(z / 170)}`;
      let k = chunks.get(key);
      if (!k) {
        chunks.set(key, (k = new Kit(new Rng((seed ^ (chunks.size * 7919 + 13)) >>> 0))));
        k.snow = biome === 'snow';
      }
      return k;
    };
    const crowd: Crowd = [];
    for (const p of ev.props) {
      const k = of(p.x, p.z);
      const c = BRIGHT[Math.floor(p.tint * BRIGHT.length)] ?? 0xd8483a;
      k.at(p.x, p.y, p.z, p.yaw, () => {
        switch (p.kind) {
          case 'stand': stand(k, crowd, p, p.size > 9); break;
          case 'gantry': gantry(k, p); break;
          case 'tent': marquee(k, 4, 4, c, 0xf4f0f6); k.box(0x9a6a48, 2.6, 0.9, 0.7, 0, 0.45, 1).glow(0, 2, 0, 2.4, 0xffc070, 0.5).shine(0xffe0a0, box(0.3, 0.3, 0.3, 0, 2.3, 0)); break;
          case 'van': p.tint > 0.8 ? garage(k, 7, 5, 0x8a86a0, 'TYRES') : parked(k, c, p.tint > 0.35); break;
          case 'toilets': for (let q = 0; q < 3; q++) k.box(0x2f7ab0, 1.1, 2.2, 1.1, (q - 1) * 1.25, 1.1, 0).box(0xf0f4f8, 1.2, 0.2, 1.2, (q - 1) * 1.25, 2.25, 0); break;
          case 'screen':
            for (const s of [-1, 1]) k.box(0x5a5674, 0.3, 7, 0.3, s * 3, 3, 0);
            k.box(0x1a1830, 7.4, 4.2, 0.3, 0, 5, 0.1).shine(0x7a2f8a, box(7, 1.3, 0.05, 0, 6.2, 0.28)).shine(0xff8a4a, box(7, 1.2, 0.05, 0, 4.95, 0.28)).shine(0x3a2a4a, box(7, 1.3, 0.05, 0, 3.7, 0.28)).shine(0xffe0a0, cyl(0.8, 0.8, 0.05, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(1.6, 4.9, 0.32));
            k.shine(0x241c34, box(1.6, 0.4, 0.06, -1.2, 4.2, 0.32), box(0.9, 0.35, 0.06, -1.3, 4.5, 0.32)).glow(0, 5, 1.4, 8, 0xff8a6a, 0.35);
            break;
          case 'banner': k.box(c, p.size, 0.95, 0.06, 0, 0.75, 0).box(0xf4f0f6, p.size * 0.6, 0.16, 0.08, 0, 0.85, 0).box(0xf4f0f6, p.size * 0.34, 0.12, 0.08, 0, 0.6, 0); for (const s of [-1, 0, 1]) k.box(0x5a5674, 0.09, 1.5, 0.09, (s * p.size) / 2, 0.5, -0.08); break;
          case 'feather': {
            // Curved beach flag
            const w = k.rng.signed() * 0.3;
            k.box(0xd8d4e4, 0.06, 4.4, 0.06, 0, 2, 0);
            for (let q = 0; q < 5; q++) k.add(q % 4 === 3 ? 0xf4f0f6 : c, box(0.85 - (q === 4 ? 0.35 : 0) - (q === 0 ? 0.25 : 0), 0.62, 0.04, 0.44 - (q === 4 ? 0.16 : 0), 0, 0).rotateY(w + q * 0.05).translate(0, 1.4 + q * 0.62, 0));
            break;
          }
          case 'fans':
            for (let q = 0; q < p.size; q++) crowd.push(p.x + k.rng.signed() * 2.2, 0, p.z + k.rng.signed() * 1.1, p.yaw + k.rng.signed() * 0.4, k.rng.range(0.9, 1.1), shirt(k.rng), k.rng.float() * 0.5 + 0.5);
            // On the ground: the height of the group's middle does (they stand on flat bits)
            for (let q = crowd.length - p.size * 7; q < crowd.length; q += 7) crowd[q + 1] = p.y;
            break;
        }
      });
    }
    for (const r of ev.rows) {
      // Long rows are cut up so each piece lies in one chunk
      for (let i = 0; i + 1 < r.pts.length; i += 12) {
        const part = r.pts.slice(i, i + 13);
        row(of(part[0]?.[0] ?? 0, part[0]?.[2] ?? 0), { kind: r.kind, pts: part });
      }
    }
    for (const [key, k] of chunks) this.kits.put(k, biome, `events_${key}`);
    this.kits.finish();
    parent.add(this.kits.group);
    const n = Math.floor((crowd.length / 7) * (rich ? 1 : 0.5));
    if (n) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
      const time = this.time;
      mat.onBeforeCompile = (s) => {
        s.uniforms['uTime'] = time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = fract(instanceMatrix[3].x * 3.17 + instanceMatrix[3].z * 1.73);
          float jump = max(0.0, sin(uTime * (5.0 + 2.0 * ph) + ph * 40.0)) * step(0.45, ph);
          transformed.y += 0.22 * jump;
          if (position.y > 1.24 && abs(position.x) > 0.2) { transformed.x += sign(position.x) * 0.12 * sin(uTime * 6.0 + ph * 20.0); transformed.y -= 0.5 * step(ph, 0.4); }`);
      };
      mat.customProgramCacheKey = () => 'crowd';
      const im = new THREE.InstancedMesh(person(), mat, n);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const v = crowd.slice(i * 7 * (rich ? 1 : 2), i * 7 * (rich ? 1 : 2) + 7);
        const z = v[4] ?? 1;
        im.setMatrixAt(i, m4.compose(new THREE.Vector3(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0), q.setFromAxisAngle(up, v[3] ?? 0), new THREE.Vector3(z, z, z)));
        im.setColorAt(i, c.setHex(v[5] ?? 0xffffff));
      }
      im.computeBoundingSphere();
      im.name = 'crowd';
      this.kits.group.add(im);
      this.crowd = im;
    }
  }

  update(dt: number): void {
    this.time.value += dt;
    this.kits.update(dt);
  }

  dispose(): void {
    if (this.crowd) {
      this.crowd.geometry.dispose();
      (this.crowd.material as THREE.Material).dispose();
      this.crowd.dispose();
    }
    this.kits.dispose();
  }
}
