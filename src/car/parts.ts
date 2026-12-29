// One triangle soup per material, turned into a few merged meshes per node. Paint gets soft
// contact shading baked into its vertex colours (darker low down, under edges and by the wheels).
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId } from '../types';
import type { WheelRoom } from './carDefs';
import { Soup, warpX, type P3 } from './bodyShape';
import type { CarMaterials } from './carModel';

const M = CONFIG.carModel;
const SHADOW_MATS: ReadonlySet<keyof CarMaterials> = new Set(['body', 'secondary', 'trim', 'glass', 'tyre']);

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, name?: string, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

/** Baked shading of the paint at a chassis point. */
export function paintShade(x: number, y: number, w: Pick<WheelRoom, 'x' | 'y' | 'R'>): number {
  const low = Math.max(0, Math.min(1, (y - M.bodyBottom + 0.03) / 0.34));
  const dx = Math.abs(x) - w.x;
  const near = Math.max(0, 1 - Math.max(0, Math.hypot(dx, y - w.y) - w.R) / 0.09);
  return (M.shadeLow + (1 - M.shadeLow) * Math.sqrt(low)) * (1 - 0.22 * near * near);
}

export class Parts {
  private readonly soups = new Map<keyof CarMaterials, Soup>();

  in(m: keyof CarMaterials): Soup {
    let s = this.soups.get(m);
    if (!s) this.soups.set(m, (s = new Soup()));
    return s;
  }

  /** Push everything along with the lean of the nose and tail (off = where the node sits). */
  warp(carId: CarId, off: P3 = [0, 0, 0]): this {
    for (const s of this.soups.values()) s.map((x, y, z) => [warpX(carId, x + off[0], y + off[1], z + off[2]) - off[0], y, z]);
    return this;
  }

  shift(x: number, y: number, z: number): this {
    for (const s of this.soups.values()) s.map((a, b, c) => [a + x, b + y, c + z]);
    return this;
  }

  addTo(o: THREE.Object3D, mats: CarMaterials, room: Pick<WheelRoom, 'x' | 'y' | 'R'> = { x: 1.3, y: M.archY, R: CONFIG.wheels.arch }, off: P3 = [0, 0, 0]): void {
    for (const [k, s] of this.soups) {
      if (s.empty) continue;
      const paint = k === 'body' || k === 'secondary';
      o.add(mesh(s.build(true, paint ? (x, y) => paintShade(x + off[0], y + off[1], room) : undefined), mats[k], undefined, SHADOW_MATS.has(k)));
    }
  }
}
