// Shaders outlive the map they were made for: the next one uses mostly the same, and building them again is what takes
// longest on many computers.
import type * as THREE from 'three';

/** More than all maps together need; a limit in case that ever changes. */
const MOST = 260;
const kept = new WeakSet<object>();
let count = 0;

/** Call once the shaders of a map are ready. */
export function keepPrograms(r: THREE.WebGLRenderer): void {
  for (const p of r.info.programs ?? []) {
    if (kept.has(p) || count >= MOST) continue;
    kept.add(p);
    count++;
    p.usedTimes++; // (three.js deletes a shader when nobody uses it any more)
  }
}
