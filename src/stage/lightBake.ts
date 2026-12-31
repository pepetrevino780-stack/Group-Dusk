// Pools of light: lamps, crystals and fires brighten the ground, the road and the rock round them. Worked out once,
// when the stage is built, into the colours of the corners: no real lights, no cost while driving.
import * as THREE from 'three';

const CELL = 24;

/** @param glows x, y, z, size, r, g, b per light. `names`: beginnings of the names of the meshes that receive it. `apart`: the light goes into an
 *  attribute of its own (aLamp) instead of the colours, for the realistic look: there it adds to the light and not to the paint. */
export function bakeLight(group: THREE.Object3D, glows: readonly number[], names: readonly string[], gain: number, apart = false): void {
  if (!glows.length) return;
  const grid = new Map<string, number[]>();
  for (let i = 0; i < glows.length; i += 7) {
    const reach = Math.min(CELL, (glows[i + 3] ?? 1) * 4);
    const [x, z] = [glows[i] ?? 0, glows[i + 2] ?? 0];
    for (let a = Math.floor((x - reach) / CELL); a <= Math.floor((x + reach) / CELL); a++) for (let b = Math.floor((z - reach) / CELL); b <= Math.floor((z + reach) / CELL); b++) {
      const key = `${a}:${b}`;
      const l = grid.get(key);
      if (l) l.push(i);
      else grid.set(key, [i]);
    }
  }
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !names.some((n) => o.name.startsWith(n))) return;
    const g = o.geometry as THREE.BufferGeometry;
    const p = g.getAttribute('position');
    const c = apart ? new THREE.BufferAttribute(new Float32Array(p.count * 3), 3) : (g.getAttribute('color') as THREE.BufferAttribute | undefined);
    if (!c) return;
    const col = c.array as Float32Array;
    let any = false;
    for (let v = 0; v < p.count; v++) {
      const [x, y, z] = [p.getX(v), p.getY(v), p.getZ(v)];
      const list = grid.get(`${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`);
      if (!list) continue;
      for (const i of list) {
        const R = Math.min(CELL, (glows[i + 3] ?? 1) * 4);
        const d = Math.hypot(x - (glows[i] ?? 0), (y - (glows[i + 1] ?? 0)) * 0.8, z - (glows[i + 2] ?? 0));
        if (d >= R) continue;
        const k = (1 - d / R) ** 2 * gain;
        for (let q = 0; q < 3; q++) col[v * 3 + q] = (col[v * 3 + q] ?? 0) + (glows[i + 4 + q] ?? 0) * k;
        any = true;
      }
    }
    if (any) {
      c.needsUpdate = true;
      if (apart) g.setAttribute('aLamp', c);
    }
  });
}
