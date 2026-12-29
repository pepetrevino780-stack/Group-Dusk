// Cups and bottles: a few flat solids each.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();

/** One coloured piece. */
function piece(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g;
  if (f !== g) g.dispose();
  f.deleteAttribute('uv');
  const n = f.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  _c.setHex(color);
  for (let i = 0; i < n; i++) c.set([_c.r, _c.g, _c.b], i * 3);
  f.setAttribute('color', new THREE.BufferAttribute(c, 3));
  f.computeVertexNormals();
  return f;
}

/** A tapered prism between two rings (rx, rz at y0 and y1). */
function taper(sides: number, y0: number, rx0: number, rz0: number, y1: number, rx1: number, rz1: number, x = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, sides, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0;
    p.setXYZ(i, x + p.getX(i) * (top ? rx1 : rx0), top ? y1 : y0, z + p.getZ(i) * (top ? rz1 : rz0));
  }
  return g;
}
const mergeAll = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(list, false) as THREE.BufferGeometry | null;
  for (const x of list) x.dispose();
  if (!g) throw new Error('figure: merge failed');
  return g;
};

/** A cup on a small base; metal: 0 gold, 1 silver, 2 bronze. */
export function cupGeometry(metal: 0 | 1 | 2): THREE.BufferGeometry {
  const [a, b] = ([[0xffcf4a, 0xe89a1e], [0xe6ecf6, 0xa8b4cc], [0xe0935a, 0xa85a30]] as const)[metal];
  const h = metal === 0 ? 1 : 0.8;
  const g = mergeAll([
    piece(taper(8, 0, 0.055, 0.055, 0.05, 0.05, 0.05), 0x2a2140),
    piece(taper(8, 0.05, 0.034, 0.034, 0.13, 0.016, 0.016), b),
    piece(taper(8, 0.13, 0.03, 0.03, 0.22, 0.085, 0.085), a),
    piece(taper(8, 0.22, 0.085, 0.085, 0.33, 0.1, 0.1), a),
    piece(taper(8, 0.33, 0.108, 0.108, 0.35, 0.108, 0.108), b),
    piece(new THREE.TorusGeometry(0.05, 0.011, 4, 7, Math.PI).rotateZ(-Math.PI / 2).translate(0.09, 0.265, 0), b),
    piece(new THREE.TorusGeometry(0.05, 0.011, 4, 7, Math.PI).rotateZ(Math.PI / 2).translate(-0.09, 0.265, 0), b),
  ]);
  return g.scale(h, h, h);
}

export function bottleGeometry(): THREE.BufferGeometry {
  return mergeAll([
    piece(taper(8, 0, 0.052, 0.052, 0.2, 0.052, 0.052), 0x2de2e6),
    piece(taper(8, 0.2, 0.052, 0.052, 0.27, 0.02, 0.02), 0x2de2e6),
    piece(taper(8, 0.27, 0.02, 0.02, 0.36, 0.018, 0.018), 0xffd166),
    piece(taper(8, 0.06, 0.054, 0.054, 0.15, 0.054, 0.054), 0xfff4e0),
  ]);
}
