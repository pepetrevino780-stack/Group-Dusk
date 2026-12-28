// What stands on the horizon: layers of low-poly mountains, mesas, ice peaks or a city, paler with distance.
// Drawn on the sky behind everything, round the camera, so the world never ends in an empty line.
import * as THREE from 'three';
import { valueNoise2 } from '../core/noise';
import { Rng } from '../core/rng';
import type { Biome } from '../types';

export type Skyline = 'range' | 'mesas' | 'peaks' | 'city';

const vert = /* glsl */ `
attribute vec3 color; attribute float aFade; attribute float aLit;
uniform vec3 uSunDir;
varying vec3 vCol; varying float vFade; varying float vLit; varying float vY; varying vec3 vN;
void main() {
  vec3 p = position;
  // Lower round the sun: it is the light of every stage
  vec2 s = normalize(uSunDir.xz);
  float a = acos(clamp(dot(normalize(p.xz), s), -1.0, 1.0));
  if (p.y > 0.0) p.y *= 1.0 - 0.6 * exp(-a * a / 0.14);
  vCol = color; vFade = aFade; vLit = aLit; vY = p.y; vN = normal;
  vec4 q = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(p * 100.0, 1.0);
  gl_Position = q.xyww;
}`;
const frag = /* glsl */ `
uniform vec3 uFog; uniform vec3 uSunDir; uniform vec3 uSun; uniform vec3 uAmb; uniform float uHaze; uniform float uDark; uniform float uNight;
varying vec3 vCol; varying float vFade; varying float vLit; varying float vY; varying vec3 vN;
void main() {
  vec3 l = normalize(vec3(uSunDir.x, 0.42, uSunDir.z));
  float d = max(0.0, dot(normalize(vN), l));
  vec3 col = vCol * (uAmb + uSun * d) * uDark;
  // Paler with distance and toward the foot, where the haze lies
  float f = max(vFade, 1.0 - smoothstep(-0.012, 0.055, vY) * (1.0 - vFade));
  col = mix(col, uFog, f);
  col = mix(col, vCol, vLit * (0.45 + 0.55 * uNight) * (1.0 - vFade * 0.6));
  gl_FragColor = vec4(mix(col, uFog, clamp(uHaze * 1.22, 0.0, 1.0)), 1.0);
  #include <colorspace_fragment>
}`;

interface Look {
  low: number;
  high: number;
  cap: number;
  /** Tangent above which the cap colour starts. */
  capAt: number;
}

const LOOKS: Readonly<Record<Biome, Look>> = {
  forest: { low: 0x3f6a4a, high: 0x7a6a8a, cap: 0xf4ecff, capAt: 0.165 },
  desert: { low: 0xc06a48, high: 0xb0503c, cap: 0xe89a60, capAt: 9 },
  snow: { low: 0x7f8cc4, high: 0x8a90c8, cap: 0xf6f8ff, capAt: 0.05 },
  city: { low: 0x3a3a5a, high: 0x5a4a7a, cap: 0x9a8ab8, capAt: 9 },
  tunnel: { low: 0x2a2238, high: 0x3a3048, cap: 0x4a4058, capAt: 9 },
  coast: { low: 0x3f7a5a, high: 0x7a8a9a, cap: 0xd8e4ea, capAt: 0.2 },
  volcano: { low: 0x2c2028, high: 0x4a3238, cap: 0x7a4a3c, capAt: 0.17 },
  savanna: { low: 0xb08040, high: 0xa06a4a, cap: 0xe0b070, capAt: 9 },
};

class Mesher {
  readonly p: number[] = [];
  readonly c: number[] = [];
  readonly n: number[] = [];
  readonly f: number[] = [];
  readonly l: number[] = [];
  /** Direction of open water (radians): the land on the horizon sinks toward it. */
  sea: number | null = null;
  private readonly t = new THREE.Color();
  /** Points are (angle, height as a tangent, distance 0..1). */
  tri(a: readonly number[], b: readonly number[], c: readonly number[], color: THREE.Color, fade: number, lit = 0): void {
    const at = (q: readonly number[]): THREE.Vector3 => {
      let y = q[1] ?? 0;
      if (this.sea !== null && y > 0) {
        const d = Math.abs(Math.atan2(Math.sin((q[0] ?? 0) - this.sea), Math.cos((q[0] ?? 0) - this.sea)));
        y = y * Math.min(1, Math.max(0, (d - 1.05) / 0.5)) - 0.02 * Math.max(0, 1.3 - d);
      }
      return new THREE.Vector3(Math.cos(q[0] ?? 0) * (q[2] ?? 1), y, Math.sin(q[0] ?? 0) * (q[2] ?? 1));
    };
    const [A, B, C] = [at(a), at(b), at(c)];
    const nn = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
    // Facing the viewer in the middle
    if (nn.dot(A) > 0) nn.negate();
    for (const v of [A, B, C]) {
      // On the sky the distance only shapes the facets
      const k = Math.hypot(v.x, v.z) || 1;
      this.p.push(v.x / k, v.y, v.z / k);
      this.c.push(color.r, color.g, color.b);
      this.n.push(nn.x, nn.y, nn.z);
      this.f.push(fade);
      this.l.push(lit);
    }
  }
  shade(hex: number, k: number): THREE.Color {
    return this.t.setHex(hex).multiplyScalar(k);
  }
}

/** One ridge all the way round. */
function ridge(m: Mesher, rng: Rng, seed: number, n: number, lo: number, hi: number, fade: number, look: Look, trees: boolean): void {
  const h: number[] = [];
  const mid: Array<readonly [number, number, number]> = [];
  const step = (Math.PI * 2) / n;
  const wave = (k: number, f: number, s: number): number => 0.5 + 0.5 * valueNoise2(Math.cos(k * step) * f + 9, Math.sin(k * step) * f + 9, seed + s);
  for (let k = 0; k < n; k++) {
    const sharp = trees ? 0 : (k % 2 ? 0.72 : 1.06) - 0.2 * rng.float();
    const v = wave(k, 2.4, 1) * 0.6 + wave(k, 6, 2) * 0.4;
    h.push(lo + (hi - lo) * (trees ? v : v * v * 0.6 + v * 0.55 * sharp));
  }
  for (let k = 0; k < n; k++) {
    const a = h[k] ?? 0;
    const b = h[(k + 1) % n] ?? 0;
    mid.push([(k + 0.5 + rng.signed() * 0.2) * step, (Math.min(a, b) * 0.75 + (a + b) * 0.05) * (0.55 + rng.float() * 0.3), 0.86 + rng.float() * 0.06]);
  }
  const color = (y: number): THREE.Color => {
    const cap = y > look.capAt * (0.82 + 0.36 * rng.float());
    if (cap) return m.shade(look.cap, 0.94 + 0.08 * rng.float());
    const f = Math.min(1, Math.max(0, (y - lo * 0.5) / (hi - lo * 0.5)));
    return m.shade(look.low, 1).clone().lerp(new THREE.Color(look.high), f).multiplyScalar(0.88 + 0.24 * rng.float());
  };
  const foot = -0.16;
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const A = [k * step, h[k] ?? 0, 1 - 0.05 * rng.float()] as const;
    const B = [(k + 1) * step, h[j] ?? 0, 1 - 0.05 * rng.float()] as const;
    const M = mid[k] ?? A;
    const P = mid[(k + n - 1) % n] ?? A;
    const p0 = [k === 0 ? P[0] - Math.PI * 2 : P[0], P[1], P[2]] as const;
    m.tri(A, B, M, color(((A[1] + B[1]) / 2) * 0.86), fade);
    m.tri(A, M, p0, color((A[1] * 2 + M[1] + p0[1]) / 4), fade);
    const low = [k * step, foot, 0.7] as const;
    const low2 = [(k + 1) * step, foot, 0.7] as const;
    m.tri(p0, M, low, color(0), fade);
    m.tri(M, low2, low, color(0), fade);
    if (trees) {
      // Tree tops along the crest
      for (let q = 0; q < 5; q++) {
        const f = (q + 0.2 + rng.float() * 0.6) / 5;
        const y = A[1] + (B[1] - A[1]) * f;
        const a = (k + f) * step;
        const w = 0.0042 + rng.float() * 0.004;
        m.tri([a - w, y - 0.004, 0.98], [a, y + 0.009 + rng.float() * 0.011, 0.98], [a + w, y - 0.004, 0.98], m.shade(look.low, 0.62 + 0.16 * rng.float()), fade);
      }
    }
  }
}

/** Table mountains and buttes with banded walls. */
function mesas(m: Mesher, rng: Rng, count: number, lo: number, hi: number, fade: number): void {
  const bands = [0xa84a36, 0xd8784a, 0xb8563c, 0xe89a62];
  // The desert floor between them
  for (let k = 0; k < 24; k++) {
    const [a, b] = [(k / 24) * Math.PI * 2, ((k + 1) / 24) * Math.PI * 2];
    const y = lo * 0.24;
    m.tri([a, y, 1], [b, y, 1], [a, -0.16, 0.7], m.shade(0xc8764e, 1), fade);
    m.tri([b, y, 1], [b, -0.16, 0.7], [a, -0.16, 0.7], m.shade(0xc8764e, 0.95), fade);
  }
  for (let k = 0; k < count; k++) {
    const a = ((k + rng.float() * 0.8) / count) * Math.PI * 2;
    const tall = rng.float() ** 1.4;
    const h = lo + (hi - lo) * tall;
    const w = rng.chance(0.3) ? h * rng.range(0.3, 0.6) : h * rng.range(0.8, 1.9);
    const talus = h * rng.range(0.32, 0.5);
    const spread = h * 0.55;
    const parts = Math.max(2, Math.round(w / 0.035));
    // Walls that step in and out: a few clear facets, not a checkerboard
    const deep = Array.from({ length: parts + 1 }, () => 1 - rng.float() ** 2 * 0.05);
    // Shoulders: lower steps at one or both ends
    const low = [rng.chance(0.55) ? rng.range(0.45, 0.8) : 1, rng.chance(0.55) ? rng.range(0.45, 0.8) : 1];
    const cut = rng.range(0.16, 0.34);
    for (let q = 0; q < parts; q++) {
      const mid = (q + 0.5) / parts;
      const top = h * (mid < cut ? (low[0] ?? 1) : mid > 1 - cut ? (low[1] ?? 1) : 1) * (0.97 + 0.05 * rng.float());
      const at = (f: number): number => a - w + 2 * w * f;
      const [f0, f1] = [q / parts, (q + 1) / parts];
      const out = (f: number): number => (f - 0.5) * 2 * spread;
      const z0 = deep[q] ?? 1;
      const z1 = deep[q + 1] ?? 1;
      m.tri([at(f0) + out(f0), -0.01, 0.86], [at(f1) + out(f1), -0.01, 0.86], [at(f0), talus, z0], m.shade(0xc06a48, 0.9 + 0.2 * rng.float()), fade);
      m.tri([at(f1) + out(f1), -0.01, 0.86], [at(f1), talus, z1], [at(f0), talus, z0], m.shade(0xc06a48, 0.9 + 0.2 * rng.float()), fade);
      let y = talus;
      for (let b = 0; b < 4; b++) {
        const y1 = talus + ((Math.max(top, talus * 1.2) - talus) * (b + 1)) / 4;
        const c = m.shade(bands[b] ?? 0xa84a36, 0.97 + 0.06 * rng.float()).clone();
        const g = 1 - b * 0.012;
        const at2 = (f: number): number => a - w * g + 2 * w * g * f;
        m.tri([at2(f0), y, z0], [at2(f1), y, z1], [at2(f0), y1, z0], c, fade);
        m.tri([at2(f1), y, z1], [at2(f1), y1, z1], [at2(f0), y1, z0], c, fade);
        y = y1;
      }
    }
  }
}

function city(m: Mesher, rng: Rng, count: number, lo: number, hi: number, fade: number): void {
  const WALL = [0x4a4a7a, 0x5a4a72, 0x3f4a70, 0x6a5276];
  const LIGHT = [0xffd890, 0xffb460, 0x9ae4ff, 0xff8ad0];
  for (let k = 0; k < count; k++) {
    const a = ((k + rng.float()) / count) * Math.PI * 2;
    const down = 0.5 + 0.5 * Math.cos(a - 1.1);
    const h = lo + (hi - lo) * rng.float() ** 2 * (0.25 + 0.75 * down);
    const w = rng.range(0.011, 0.026);
    const c = m.shade(WALL[rng.int(0, 3)] ?? 0x4a4a7a, 0.85 + 0.3 * rng.float()).clone();
    m.tri([a - w, -0.02, 1], [a + w, -0.02, 1], [a - w, h, 1], c, fade);
    m.tri([a + w, -0.02, 1], [a + w, h, 1], [a - w, h, 1], c, fade);
    if (h > lo * 1.8 && rng.chance(0.4)) m.tri([a - w * 0.12, h, 1], [a + w * 0.12, h, 1], [a, h + 0.025, 1], c, fade);
    const cols = Math.max(2, Math.round(w / 0.0045));
    const rows = Math.max(2, Math.round(h / 0.0085));
    const tone = LIGHT[rng.chance(0.75) ? 0 : rng.int(1, 3)] ?? 0xffd890;
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      if (!rng.chance(0.42)) continue;
      const x = a - w + ((q + 0.25) / cols) * w * 2;
      const y = 0.004 + ((r + 0.3) / rows) * h * 0.94;
      const [dx, dy] = [(w / cols) * 0.95, (h / rows) * 0.42];
      const col = m.shade(tone, 0.75 + 0.35 * rng.float()).clone();
      m.tri([x, y, 1], [x + dx, y, 1], [x, y + dy, 1], col, fade, 1);
      m.tri([x + dx, y, 1], [x + dx, y + dy, 1], [x, y + dy, 1], col, fade, 1);
    }
  }
}

export class Backdrop {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor(sunDir: THREE.Vector3) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        uFog: { value: new THREE.Color() },
        uSunDir: { value: sunDir },
        uSun: { value: new THREE.Color(1, 0.7, 0.5) },
        uAmb: { value: new THREE.Color(0.4, 0.34, 0.5) },
        uHaze: { value: 0 },
        uDark: { value: 1 },
        uNight: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -0.9;
    this.mesh.visible = false;
    this.mesh.name = 'backdrop';
  }

  build(kind: Skyline, biome: Biome, seed: number, sea: number | null = null): void {
    const m = new Mesher();
    m.sea = sea;
    const rng = new Rng((seed ^ 0xbacd) >>> 0);
    const L = LOOKS[biome];
    // Farthest first: later ones cover it
    if (kind === 'mesas') {
      mesas(m, rng, 13, 0.07, 0.21, 0.6);
      mesas(m, rng, 11, 0.04, 0.15, 0.32);
    } else if (kind === 'peaks') {
      ridge(m, rng, seed + 1, 74, 0.1, 0.4, 0.55, L, false);
      ridge(m, rng, seed + 2, 92, 0.05, 0.24, 0.32, L, false);
      ridge(m, rng, seed + 3, 72, 0.02, 0.07, 0.45, { ...L, low: 0x4a6a86, high: 0x4a6a86, capAt: 9 }, true);
    } else {
      ridge(m, rng, seed + 1, 66, 0.07, 0.29, 0.6, L, false);
      ridge(m, rng, seed + 2, 84, 0.03, 0.15, 0.42, { ...L, capAt: 9, high: 0x5f7a5c }, false);
      if (kind === 'city') city(m, rng, 150, 0.03, 0.17, 0.3);
      ridge(m, rng, seed + 3, 72, 0.012, kind === 'city' ? 0.03 : 0.075, 0.34, { ...L, capAt: 9, high: 0x3f6a4a }, true);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(m.c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3));
    g.setAttribute('aFade', new THREE.Float32BufferAttribute(m.f, 1));
    g.setAttribute('aLit', new THREE.Float32BufferAttribute(m.l, 1));
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.mesh.visible = true;
  }

  light(sun: number, sunK: number, amb: number, ambK: number, dark: number, night: number): void {
    const u = this.mat.uniforms;
    (u['uSun']?.value as THREE.Color).setHex(sun).multiplyScalar(sunK);
    (u['uAmb']?.value as THREE.Color).setHex(amb).multiplyScalar(ambK);
    if (u['uDark']) u['uDark'].value = dark;
    if (u['uNight']) u['uNight'].value = night;
  }

  haze(fog: THREE.Color, k: number): void {
    const u = this.mat.uniforms;
    (u['uFog']?.value as THREE.Color).copy(fog);
    if (u['uHaze']) u['uHaze'].value = k;
    this.mesh.renderOrder = -0.9;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
