// Draws the roof of a cave (cave.ts) and what hangs there. The roof has one side only: seen from above it is not
// there, so the opening shots can look in.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { StagePhysics } from './stagePhysics';
import type { Hang } from './cave';
import { Kit } from './kit';
import { KitVisual } from './sceneryVisual';
import { beam, box, cone, cyl, stone } from './shapes';

const CELL = 7;
const CHUNK = 18;

export class CaveVisual {
  readonly group = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly kits: KitVisual | null = null;
  readonly glows: number[] = [];

  constructor(parent: THREE.Object3D, st: StagePhysics) {
    this.group.name = 'cave';
    const c = st.scenery.cave;
    const o = st.scenery.scene.cave;
    if (c && o) {
      this.roof(st);
      const v = new KitVisual('hangs', false);
      const bins = new Map<number, Kit>();
      c.hangs.forEach((h, i) => {
        const key = Math.floor(i / 7);
        let k = bins.get(key);
        if (!k) bins.set(key, (k = new Kit(new Rng(key * 7919 + 13))));
        const kit = k;
        kit.at(h.x, h.y, h.z, h.yaw, () => hang(kit, h, o.tone));
      });
      for (const [key, k] of bins) v.put(k, st.data.params.def.biome, `hang_${key}`);
      v.finish();
      this.glows.push(...v.glows);
      this.kits = v;
      this.group.add(v.group);
    }
    parent.add(this.group);
  }

  private roof(st: StagePhysics): void {
    const c = st.scenery.cave;
    const o = st.scenery.scene.cave;
    if (!c || !o) return;
    const t = st.terrain;
    const nx = Math.ceil((t.ncols * t.cell) / CELL);
    const nz = Math.ceil((t.nrows * t.cell) / CELL);
    const h = new Float32Array((nx + 1) * (nz + 1));
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) h[i * (nz + 1) + k] = c.roof.at(t.minX + i * CELL, t.minZ + k * CELL);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
    this.own.push(mat);
    const [a, b, col] = [new THREE.Color(o.tone[0]), new THREE.Color(o.tone[1]), new THREE.Color()];
    const rng = new Rng((st.data.params.def.seed ^ 0xcafe) >>> 0);
    for (let i0 = 0; i0 < nx; i0 += CHUNK) for (let k0 = 0; k0 < nz; k0 += CHUNK) {
      const pos: number[] = [];
      const cs: number[] = [];
      for (let i = i0; i < Math.min(nx, i0 + CHUNK); i++) for (let k = k0; k < Math.min(nz, k0 + CHUNK); k++) {
        const P = [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].map(([u, v]) => [t.minX + (u ?? 0) * CELL, h[(u ?? 0) * (nz + 1) + (v ?? 0)] ?? Number.NaN, t.minZ + (v ?? 0) * CELL] as const);
        // Facing down
        for (const tri of (i + k) % 2 ? [[0, 1, 2], [1, 3, 2]] : [[0, 1, 3], [0, 3, 2]]) {
          const V = tri.map((q) => P[q]);
          if (V.some((p) => !p || !Number.isFinite(p[1]))) continue;
          col.copy(a).lerp(b, rng.float() * 0.8);
          for (const p of V) {
            pos.push(p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0);
            cs.push(col.r, col.g, col.b);
          }
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      this.own.push(g);
      const m = new THREE.Mesh(g, mat);
      m.name = 'cave_roof';
      this.group.add(m);
    }
  }

  update(dt: number): void {
    this.kits?.update(dt);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.kits?.dispose();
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
