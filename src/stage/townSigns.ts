// Signs on the houses of a town (towers.ts): upright ones that hang out over the pavement, boards on walls and roofs, and the
// red lamps on top of the tallest. All words are invented or plain. One picture with everything on it, a few draw calls.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { Tower } from './towers';

const BIN = 260;
const SIZE = 1024;
/** Upright signs: word, board, letters. */
const TALL: ReadonlyArray<readonly [string, string, string]> = [
  ['RAMEN', '#c8281e', '#fff6e4'], ['HOTEL', '#f4efe2', '#b0261c'], ['KARAOKE', '#1c1430', '#ff5ad0'], ['BOOKS', '#1f5a3a', '#f6f0dc'], ['CAFE', '#3a2418', '#ffd08a'], ['SUSHI', '#f6f2e6', '#1a1a1e'],
  ['ARCADE', '#1a1238', '#4ae0ff'], ['BAR', '#101014', '#ff6a3a'], ['NOODLE', '#f2b81e', '#201408'], ['CINEMA', '#8a1420', '#ffe6b0'], ['24H', '#1446a8', '#ffffff'], ['BANK', '#e8ecf0', '#123c7a'],
  ['JAZZ', '#14182c', '#ffc44a'], ['PIZZA', '#e8e2d2', '#c0301c'], ['MUSIC', '#22102c', '#ff8ab8'], ['BAKERY', '#f0dcb8', '#6a3414'], ['FISH', '#0e5a78', '#f0faff'], ['CLUB', '#0e0c16', '#b46aff'],
  ['TAXI', '#f4c020', '#141414'], ['METRO', '#164a9a', '#ffffff'], ['BARBER', '#f0f0ee', '#a82020'], ['RADIO', '#26282e', '#7affb0'], ['FLOWERS', '#f0e6ea', '#a83a6a'], ['MARKET', '#1e7a44', '#fffbe8'],
  ['DUSK', '#2b1055', '#2de2e6'], ['GRILL', '#1e1612', '#ff7a2a'], ['TEA', '#dce8c8', '#2c5a28'], ['TOYS', '#f0f4f8', '#e0483a'], ['DANCE', '#141022', '#ffe04a'], ['SPA', '#e6f0ee', '#1c6a68'], ['LOFT', '#2a2c30', '#f0e8d8'], ['GYM', '#101216', '#a8ff3a'],
];
/** Wide boards on walls. */
const WIDE: ReadonlyArray<readonly [string, string, string]> = [
  ['OKTRA', '#c8344a', '#fff4e0'], ['NOVALUBE', '#1f3a6b', '#ffd166'], ['KITE TYRES', '#ffb04a', '#15101f'], ['GROUP DUSK', '#2b1055', '#2de2e6'], ['NIGHT MARKET', '#a82418', '#fff0cc'], ['STATION', '#123c7a', '#ffffff'], ['GRAND HOTEL', '#f2ecdc', '#5a1a1a'], ['PARKING', '#1450a8', '#ffffff'],
  ['THE ARCADE', '#170f30', '#ff5ad0'], ['CITY BANK', '#e6eaee', '#1a3a6a'], ['OPEN LATE', '#0f1014', '#ffb43a'], ['RAMEN BAR', '#f0b428', '#1e1206'], ['CINEMA', '#6a0f1c', '#ffe6b0'], ['RADIO 88', '#20242a', '#6affc0'], ['MUSIC HALL', '#1c1030', '#ffd04a'], ['FISH MARKET', '#0e5872', '#eefaff'],
];

interface Cell { u0: number; v0: number; u1: number; v1: number }
const tallCell = (i: number): Cell => cell((i % 16) * 64, Math.floor(i / 16) * 256, 64, 256);
const wideCell = (i: number): Cell => cell((i % 4) * 256, 512 + Math.floor(i / 4) * 64, 256, 64);
const boardCell = (i: number): Cell => cell((i % 4) * 256, 768 + Math.floor(i / 4) * 128, 256, 128);
function cell(x: number, y: number, w: number, h: number): Cell {
  return { u0: (x + 1) / SIZE, v0: 1 - (y + h - 1) / SIZE, u1: (x + w - 1) / SIZE, v1: 1 - (y + 1) / SIZE };
}

function atlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  TALL.forEach(([w, bg, ink], i) => {
    const [x, y] = [(i % 16) * 64, Math.floor(i / 16) * 256];
    g.fillStyle = bg;
    g.fillRect(x, y, 64, 256);
    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.strokeRect(x + 5, y + 5, 54, 246);
    g.fillStyle = ink;
    const step = Math.min(52, 228 / w.length);
    g.font = `${Math.min(46, step * 1.02)}px 'Russo One', system-ui, sans-serif`;
    [...w].forEach((c, q) => g.fillText(c, x + 32, y + 129 + (q - (w.length - 1) / 2) * step, 44));
  });
  WIDE.forEach(([w, bg, ink], i) => {
    const [x, y] = [(i % 4) * 256, 512 + Math.floor(i / 4) * 64];
    g.fillStyle = bg;
    g.fillRect(x, y, 256, 64);
    g.fillStyle = ink;
    g.font = `38px 'Russo One', system-ui, sans-serif`;
    g.fillText(w, x + 128, y + 34, 232);
    g.fillRect(x, y + 57, 256, 3);
  });
  // Big pictures for roofs: nobody's advert, only colours and a name
  for (let i = 0; i < 8; i++) {
    const [x, y] = [(i % 4) * 256, 768 + Math.floor(i / 4) * 128];
    const [a, b, c] = ([['#ff9a4a', '#7a2a6a', '#ffe2a8'], ['#1a3a7a', '#4ad0e8', '#f4fbff'], ['#f0ece0', '#d8482a', '#1a1a20'], ['#0e2a20', '#5ad08a', '#f4ffe8'], ['#2a1050', '#ff5aa0', '#ffe060'], ['#f4c428', '#e0641e', '#20140a'], ['#101622', '#7a8ad8', '#ffffff'], ['#a81c2a', '#ff8a5a', '#fff4e0']] as const)[i] ?? ['#000', '#fff', '#fff'];
    const s = g.createLinearGradient(x, y, x + 180, y + 128);
    s.addColorStop(0, a);
    s.addColorStop(1, b);
    g.fillStyle = s;
    g.fillRect(x, y, 256, 128);
    g.fillStyle = c;
    g.save();
    g.beginPath();
    g.rect(x, y, 256, 128);
    g.clip();
    g.globalAlpha = 0.9;
    if (i % 4 === 0) {
      g.beginPath();
      g.arc(x + 190, y + 62, 30, 0, 7);
      g.fill();
    } else if (i % 4 === 1) for (let q = 0; q < 6; q++) g.fillRect(x + 150 + q * 16, y + 100 - q * 14, 9, 40 + q * 14);
    else if (i % 4 === 2) {
      g.beginPath();
      g.moveTo(x + 130, y + 128);
      g.lineTo(x + 190, y + 34);
      g.lineTo(x + 250, y + 128);
      g.fill();
    } else for (let q = 0; q < 4; q++) {
      g.beginPath();
      g.arc(x + 196, y + 64, 12 + q * 15, 0, 7);
      g.lineWidth = 5;
      g.strokeStyle = c;
      g.stroke();
    }
    g.globalAlpha = 1;
    g.textAlign = 'left';
    g.font = `30px 'Russo One', system-ui, sans-serif`;
    g.fillText((['OKTRA', 'NOVALUBE', 'KITE', 'DUSK FM', 'GROUP DUSK', 'KITE TYRES', 'RADIO 88', 'OKTRA'] as const)[i] ?? '', x + 14, y + 98, 150);
    g.textAlign = 'center';
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const hexOf = (s: string): THREE.Color => new THREE.Color(s);

export class TownSigns {
  readonly group = new THREE.Group();
  /** Their light on the pavement. */
  readonly glows: number[] = [];
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };

  constructor(parent: THREE.Object3D, towers: readonly Tower[], share: number, night: number) {
    this.group.name = 'town_signs';
    parent.add(this.group);
    if (share > 0) this.build(towers, share, night);
    this.beacons(towers, night);
  }

  private build(towers: readonly Tower[], share: number, night: number): void {
    const bins = new Map<string, { pos: number[]; uv: number[]; frame: number[] }>();
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    /** A panel in the house's own frame: middle, two half edges; `back`: words on both sides. */
    const panel = (b: { pos: number[]; uv: number[]; frame: number[] }, c: Cell, at: THREE.Vector3, hx: THREE.Vector3, hy: THREE.Vector3, thick: number, back: boolean): void => {
      const n = new THREE.Vector3().crossVectors(hx, hy).normalize().multiplyScalar(thick / 2);
      const corner = (sx: number, sy: number, sn: number): number[] => v.copy(at).addScaledVector(hx, sx).addScaledVector(hy, sy).addScaledVector(n, sn).applyMatrix4(m).toArray();
      for (const s of back ? [1, -1] : [1]) {
        const [A, B, C, D] = [corner(-s, -1, s), corner(s, -1, s), corner(s, 1, s), corner(-s, 1, s)];
        b.pos.push(...A, ...B, ...C, ...A, ...C, ...D);
        b.uv.push(c.u0, c.v0, c.u1, c.v0, c.u1, c.v1, c.u0, c.v0, c.u1, c.v1, c.u0, c.v1);
      }
      // Its edges
      for (const [sx, sy, tx, ty] of [[-1, -1, -1, 1], [1, 1, 1, -1], [-1, 1, 1, 1], [1, -1, -1, -1]] as const) {
        const [A, B, C, D] = [corner(sx, sy, 1), corner(tx, ty, 1), corner(tx, ty, -1), corner(sx, sy, -1)];
        b.frame.push(...A, ...B, ...C, ...A, ...C, ...D);
      }
      if (!back) b.frame.push(...corner(1, -1, -1), ...corner(-1, -1, -1), ...corner(-1, 1, -1), ...corner(1, -1, -1), ...corner(-1, 1, -1), ...corner(1, 1, -1));
    };
    const [X, Y, Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    for (const t of towers) {
      if (t.row !== 0 || t.style > 2 || t.foot === 0) continue;
      const rng = new Rng(Math.floor(t.seed * 1e6) + 7);
      const key = `${Math.floor(t.x / BIN)}:${Math.floor(t.z / BIN)}`;
      let b = bins.get(key);
      if (!b) bins.set(key, (b = { pos: [], uv: [], frame: [] }));
      m.makeRotationY(t.yaw).setPosition(t.x, t.y + t.foot, t.z);
      const [hw, hd, H] = [t.w / 2, t.d / 2, t.h - t.foot];
      if (rng.chance(share)) for (const s of rng.chance(0.55) ? [-1, 1] : [rng.chance(0.5) ? 1 : -1]) {
        // Upright, over the pavement; sometimes a second one above
        let y = rng.range(4.9, 6.2);
        for (let q = rng.chance(0.4) ? 2 : 1; q > 0; q--) {
          const h = Math.min(H - y - 0.8, rng.range(3.4, 7));
          if (h < 2.6) break;
          const w = h * 0.25;
          const i = rng.int(0, TALL.length - 1);
          const at = new THREE.Vector3(s * (hw - rng.range(0.5, 1.6)), y + h / 2, hd + 0.35 + w / 2);
          panel(b, tallCell(i), at, Z.clone().multiplyScalar(-w / 2), Y.clone().multiplyScalar(h / 2), 0.26, true);
          if (night > 0.3) {
            const c = hexOf(TALL[i]?.[1] ?? '#fff').lerp(hexOf(TALL[i]?.[2] ?? '#fff'), 0.45);
            const p = v.copy(at).applyMatrix4(m);
            this.glows.push(p.x, p.y, p.z, 3.4 + h * 0.3, c.r * 1.7, c.g * 1.7, c.b * 1.7);
          }
          y += h + 0.5;
        }
      }
      if (rng.chance(share * 0.42) && H > 9) {
        // Flat on the wall
        const w = Math.min(t.w * 0.72, rng.range(6, 11));
        const y = rng.range(5.4, Math.min(H - 2.4, 10));
        panel(b, wideCell(rng.int(0, WIDE.length - 1)), new THREE.Vector3(rng.signed() * (hw - w / 2) * 0.5, y, hd + 0.2), X.clone().multiplyScalar(w / 2), Y.clone().multiplyScalar(w / 8), 0.24, false);
      }
      if (rng.chance(share * 0.26) && H < 30) {
        // On the roof
        const w = Math.min(t.w * 0.8, 11);
        panel(b, boardCell(rng.int(0, 7)), new THREE.Vector3(0, H + 1.2 + w / 4, hd - 0.9), X.clone().multiplyScalar(w / 2), Y.clone().multiplyScalar(w / 4), 0.3, false);
        for (const s of [-0.35, 0.35]) panel(b, tallCell(0), new THREE.Vector3(s * w, H + 0.6, hd - 1.1), X.clone().multiplyScalar(0.1), Y.clone().multiplyScalar(0.8), 0.2, false);
      }
    }
    const map = atlas();
    const face = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    face.color.setScalar(0.62 + 0.62 * night);
    const frame = new THREE.MeshStandardMaterial({ color: 0x23242a, roughness: 0.8, flatShading: true });
    this.own.push(map, face, frame);
    for (const b of bins.values()) {
      if (!b.pos.length) continue;
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const e = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(b.frame, 3));
      e.computeVertexNormals();
      for (const [geo, mat, name] of [[g, face, 'sign_faces'], [e, frame, 'sign_frames']] as const) {
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = name;
        this.own.push(geo);
        this.group.add(mesh);
      }
    }
  }

  /** Red lamps on everything high: they come and go. */
  private beacons(towers: readonly Tower[], night: number): void {
    const pos: number[] = [];
    for (const t of towers) {
      const top = t.y + t.h;
      if (t.style === 4 && t.w === 0.5) pos.push(t.x, top, t.z);
      else if (t.h > 30 && t.style < 3 && t.row !== 9) for (const s of [-1, 1]) pos.push(t.x + (Math.cos(t.yaw) * s * t.w) / 2, top + 0.4, t.z - (Math.sin(t.yaw) * s * t.w) / 2);
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time, uK: { value: 0.35 + 1.9 * night } },
      vertexShader: 'uniform float uTime; varying float vK; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; float ph = fract(position.x * 0.37 + position.z * 0.11); vK = 0.35 + 0.65 * smoothstep(0.1, 0.9, sin(uTime * 1.9 + ph * 6.28)); gl_PointSize = clamp(projectionMatrix[1][1] * 430.0 / -p.z, 2.0, 9.0); }',
      fragmentShader: 'uniform float uK; varying float vK; void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d); gl_FragColor = vec4(vec3(1.0, 0.07, 0.03) * uK * vK, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(g, m);
    points.name = 'beacons';
    this.own.push(g, m);
    this.group.add(points);
  }

  update(dt: number): void {
    this.time.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
