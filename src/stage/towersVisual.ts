// Draws the blocks of a town (towers.ts): one box, drawn many times. Floors, windows, the rooms behind them, shop fronts and
// walls are worked out in the shader from the size of each box, so a whole skyline costs a few draw calls.
import * as THREE from 'three';
import type { Tower } from './towers';

const FACADE_HEAD = /* glsl */ `
uniform float uTime; uniform float uNight; uniform float uPlain; varying vec3 vP; varying vec3 vD; varying vec3 vF; varying vec4 vT; varying vec3 vNe;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float band(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
vec3 gGlow = vec3(0.0); // light from inside
float gGlass = 0.0; // how much of this point is a pane that mirrors the sky
`;

/** vT: style, seed, height of the foot under the street, row. */
const FACADE = /* glsl */ `
{
  // (from whole numbers again: a seed that wobbles from pixel to pixel would give noise instead of windows)
  float st = floor(vT.x + 0.5), sn0 = floor(vT.y * 512.0), sd = sn0 / 512.0;
  bool side = abs(vF.x) > 0.5;
  float u = side ? vP.z : vP.x, W = side ? vD.z : vD.x;
  float v = vP.y - vT.z, H = vD.y - vT.z;
  float wu = fwidth(u) * 0.6, wv = fwidth(v) * 0.6;
  #ifdef FINE
    wu *= exp2(uFine); wv *= exp2(uFine);
  #endif
  wu = max(1e-4, wu); wv = max(1e-4, wv);
  vec3 wall = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, 0.72) * (0.86 + 0.24 * sd);
  if (abs(vF.y) < 0.5 && st != 4.0) {
    float seed = sn0 * 0.173 + (side ? 17.0 : 3.0) + floor(vF.x + 0.5) * 5.0 + floor(vF.z + 0.5) * 11.0;
    bool shops = vT.w < 0.5 && st < 2.5;
    float base = shops ? 4.3 : 0.0;
    float fw = st == 0.0 ? 1.5 : st == 1.0 ? 2.6 + 0.8 * sd : st == 2.0 ? 3.1 : st == 3.0 ? 5.2 : 2.5;
    float fh = st == 0.0 ? 3.7 : st == 3.0 ? 4.8 : st == 5.0 ? 3.0 : 3.25;
    float n = max(1.0, floor((W - 0.9) / fw)), pw = (W - 0.9) / n;
    vec2 q = vec2((u - 0.45) / pw, (v - base) / fh), id = floor(q), m = fract(q) * vec2(pw, fh);
    vec4 R = st == 0.0 ? vec4(0.04, pw - 0.04, 0.95, fh - 0.06) : st == 1.0 ? vec4(pw * 0.5 - 0.72, pw * 0.5 + 0.72, 0.85, 2.65) : st == 2.0 ? vec4(0.4, pw - 0.4, 0.5, 2.8) : st == 3.0 ? vec4(0.4, pw - 0.4, 2.7, 3.9) : vec4(pw * 0.5 - 0.5, pw * 0.5 + 0.5, 0.8, 2.25);
    float on = step(0.45, u) * step(u, W - 0.45) * step(base, v) * step(v, H - 1.0);
    vec2 size = vec2(R.y - R.x, R.w - R.z);
    float far = smoothstep(0.16, 0.55, max(wu / size.x, wv / size.y));
    float win = mix(band(m.x, R.x, R.y, wu) * band(m.y, R.z, R.w, wv), size.x * size.y / (pw * fh), far) * on;
    float up = clamp((m.y - R.z) / size.y, 0.0, 1.0), ac = clamp((m.x - R.x) / size.x, 0.0, 1.0);
    // The wall: floors, piers, sills, streaks of rain
    vec3 c = wall;
    float near = 1.0 - far;
    if (st == 0.0) {
      c = mix(c * 0.5, vec3(0.05, 0.065, 0.085), 0.6) * (0.9 + 0.2 * h2(id + seed));
      c = mix(c, wall * 1.15, near * (1.0 - band(m.x, 0.05, pw - 0.05, wu)) * step(0.35, sd));
      c = mix(c, wall * 1.3, near * band(m.y, 0.0, 0.16, wv) * step(sd, 0.6));
    } else {
      c *= 1.0 - 0.12 * near * (1.0 - band(m.y, 0.1, fh, wv));
      c *= 0.94 + 0.12 * h2(vec2(floor(v / 0.3), seed)) * near;
      c *= mix(1.0, 1.32, near * band(m.y, R.z - 0.16, R.z, wv) * band(m.x, R.x - 0.1, R.y + 0.1, wu));
      c *= mix(1.0, 0.62, near * band(m.y, R.w, R.w + 0.09, wv) * band(m.x, R.x, R.y, wu));
      float streak = h2(vec2(floor(u * 2.6), seed + 2.0));
      c *= 1.0 - 0.2 * near * step(0.6, streak) * smoothstep(R.z, 0.0, m.y) * st * 0.5;
      if (st == 5.0) {
        // Shutters
        float shut = band(m.x, R.x - 0.46, R.x - 0.06, wu) + band(m.x, R.y + 0.06, R.y + 0.46, wu);
        c = mix(c, mix(vec3(0.1, 0.17, 0.15), vec3(0.24, 0.11, 0.08), step(0.5, sd)) * (0.8 + 0.3 * step(0.5, fract(v * 9.0))), near * shut * band(m.y, R.z, R.w, wv) * on);
      }
      if (st == 3.0) c *= 0.93 + 0.1 * step(0.5, fract(u * 2.2)) * near;
    }
    // Dirt at the foot, a light edge at the top
    c *= 0.78 + 0.22 * smoothstep(0.0, 5.0, v);
    c *= 1.0 + 0.3 * band(v, H - 0.5, H + 1.0, wv);
    // Rooms: several windows share one lamp, some floors work late, some houses sleep
    float span = st == 0.0 ? 4.0 : st == 1.0 ? 2.0 : 1.0;
    vec2 room = vec2(floor(id.x / span), id.y);
    float r1 = h2(room + seed), r2 = h2(id * 1.3 + seed + 3.0), k = h2(room * 1.7 + seed + 7.0);
    float share = (0.06 + 0.4 * uNight) * (0.45 + 0.95 * h2(vec2(sd * 9.0, 4.0))) * (st == 3.0 ? 0.6 : 1.0);
    float late = st < 1.5 ? step(0.88, h2(vec2(id.y, seed + 1.0))) * step(0.15, r2) : 0.0;
    float lit = max(step(1.0 - share, r1), late);
    float bright = (0.2 + 0.8 * r2 * r2) * mix(0.55, 1.15, up);
    bright *= 1.0 - 0.6 * step(0.64, k) * step(ac, 0.2 + 0.5 * r2) * near; // a curtain
    lit = mix(lit, share + 0.06, far * 0.75);
    bright = mix(bright, 0.5, far * 0.75);
    vec3 lamp = k < (st == 0.0 ? 0.25 : 0.55) ? vec3(1.0, 0.6, 0.26) : k < 0.84 ? vec3(1.0, 0.82, 0.58) : vec3(0.72, 0.88, 1.0);
    float frame = near * (1.0 - band(m.x, R.x + 0.06, R.y - 0.06, wu) * band(m.y, R.z + 0.06, R.w - 0.06, wv));
    if (st == 1.0 || st == 5.0) frame = max(frame, near * band(m.x, pw * 0.5 - 0.035, pw * 0.5 + 0.035, wu));
    if (st == 0.0) frame = 0.0;
    vec3 pane = mix(vec3(0.022, 0.028, 0.036), vec3(0.1, 0.16, 0.25) * (0.7 + 0.6 * h2(id + 3.0)), uPlain);
    c = mix(c, mix(pane, wall * 0.5 + 0.04, frame), win);
    gGlow += lamp * (win * lit * bright * (1.0 - 0.8 * frame) * (0.34 + 0.95 * uNight));
    gGlass = win * (1.0 - 0.7 * lit) * (1.0 - frame);
    // Shops along the street
    if (shops && v > 0.0 && v < base) {
      float sn = max(1.0, floor(W / 5.4)), sw = W / sn, sx = mod(u, sw), si = floor(u / sw);
      float s1 = h2(vec2(si, seed + 5.0)), s2 = h2(vec2(si, seed + 8.0));
      float open = step(0.24, s1);
      float glass = band(sx, 0.3, sw - 0.3, wu) * band(v, 0.45, 2.95, wv) * (1.0 - band(sx, sw * 0.62, sw * 0.62 + 0.09, wu));
      float goods = 0.45 + 0.55 * h2(floor(vec2(sx * 1.7, v * 1.9)) + s1 * 50.0);
      vec3 shop = mix(vec3(1.0, 0.72, 0.4), vec3(0.8, 0.92, 1.0), step(0.7, s2));
      c = mix(wall * 0.5, vec3(0.05), glass);
      c = mix(c, vec3(0.16, 0.16, 0.17) * (0.7 + 0.5 * step(0.5, fract(v * 5.0))), glass * (1.0 - open));
      gGlow += shop * glass * open * mix(goods, 0.7, smoothstep(0.1, 0.5, wu)) * (0.32 + 0.6 * uNight);
      gGlass = glass * 0.5;
      // The board over the window, with something written on it
      vec3 board = s2 < 0.2 ? vec3(0.9, 0.9, 0.86) : s2 < 0.4 ? vec3(0.8, 0.07, 0.05) : s2 < 0.55 ? vec3(0.95, 0.62, 0.08) : s2 < 0.7 ? vec3(0.05, 0.34, 0.16) : s2 < 0.85 ? vec3(0.05, 0.16, 0.5) : vNe;
      float sign = band(sx, 0.2, sw - 0.2, wu) * band(v, 3.15, 3.95, wv);
      float ink = band(sx, sw * 0.24, sw * 0.76, wu) * band(v, 3.32, 3.78, wv) * step(0.3, h2(vec2(floor(sx * 4.2), s1 * 90.0))) * step(0.25, fract(sx * 4.2)) * smoothstep(0.2, 0.08, wu);
      board = mix(board, s2 < 0.2 || (s2 > 0.4 && s2 < 0.55) ? vec3(0.04) : vec3(0.95, 0.93, 0.88), ink);
      c = mix(c, board * 0.6, sign);
      gGlow += board * sign * (0.1 + 0.62 * uNight) * step(0.12, s1);
      c *= 1.0 - 0.5 * band(v, 2.98, 3.14, wv);
    }
    if (st == 2.0 && sd > 0.45) {
      // A thin tube up one corner and along the roof
      float tube = band(u, 0.1, 0.22, wu) * step(base, v) + band(v, H - 0.34, H - 0.2, wv);
      gGlow += vNe * min(1.0, tube) * (0.5 + 0.8 * uNight) * (0.85 + 0.15 * sin(uTime * 1.3 + sd * 30.0));
    }
    // Crowns of the tallest, lit from below; the lamps of the street on the lowest floors
    if (st == 0.0 && H > 52.0 && sd > 0.42) gGlow += mix(vec3(1.0, 0.72, 0.42), vec3(0.45, 0.7, 1.0), step(0.7, sd)) * smoothstep(H - 11.0, H, v) * 0.3 * uNight;
    if (vT.w < 1.5) gGlow += c * vec3(1.0, 0.7, 0.42) * exp(-max(0.0, v) / 6.0) * 0.55 * uNight;
    diffuseColor.rgb = c;
  } else diffuseColor.rgb = wall * (st == 4.0 ? 1.0 : 0.62);
}`;

const BIN = 260;
const ROOFS = [0x9a4a3c, 0x7a3e3a, 0xa85a44, 0x8a4438, 0xb0644a];

export class TowersVisual {
  readonly group = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };

  private readonly soft: boolean;

  /** `soft`: the realistic look, where panes mirror the sky. */
  constructor(parent: THREE.Object3D, list: readonly Tower[], night: number, shadows: boolean, soft = false) {
    this.soft = soft;
    this.group.name = 'towers';
    if (list.length) this.build(list, night, shadows);
    parent.add(this.group);
  }

  /** Pitched roofs of the old houses. */
  private roofs(list: readonly Tower[], shadows: boolean): void {
    const old = list.filter((b) => b.style === 5);
    if (!old.length) return;
    // A prism: ridge along x, eaves a little over the walls
    const p = [-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0, 0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0];
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true });
    const im = new THREE.InstancedMesh(g, mat, old.length);
    const [m, q, up, c] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Color()];
    old.forEach((b, i) => {
      // Gable to the street or eaves to the street
      const turn = b.seed > 0.5;
      const [w, d] = turn ? [b.d, b.w] : [b.w, b.d];
      im.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y + b.h - 0.1, b.z), q.setFromAxisAngle(up, b.yaw + (turn ? Math.PI / 2 : 0)), new THREE.Vector3(w + 0.9, 2.2 + d * 0.3, d + 1.3)));
      im.setColorAt(i, c.setHex(ROOFS[Math.floor(b.seed * 97) % ROOFS.length] ?? 0x9a4a3c));
    });
    im.computeBoundingSphere();
    im.castShadow = shadows;
    im.name = 'tower_roofs';
    this.own.push(g, mat, im);
    this.group.add(im);
  }

  private build(list: readonly Tower[], night: number, shadows: boolean): void {
    this.roofs(list, shadows);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.04 });
    this.own.push(mat);
    mat.userData['surface'] = 'facade';
    const time = this.time;
    mat.onBeforeCompile = (s) => {
      s.uniforms['uTime'] = time;
      s.uniforms['uNight'] = { value: night };
      s.uniforms['uPlain'] = { value: this.soft ? 0 : 1 };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec3 aN; varying vec3 vP; varying vec3 vD; varying vec3 vF; varying vec4 vT; varying vec3 vNe;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vD = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vP = (position + vec3(0.5, 0.0, 0.5)) * vD; vF = normal; vT = aT; vNe = aN;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FACADE_HEAD}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${FACADE}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gGlow;');
    };
    mat.customProgramCacheKey = () => 'towers';
    const bins = new Map<string, Tower[]>();
    for (const b of list) {
      const key = `${Math.floor(b.x / BIN)}:${Math.floor(b.z / BIN)}`;
      const l = bins.get(key);
      if (l) l.push(b);
      else bins.set(key, [b]);
    }
    const [p, q, s, m, up, c] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Vector3(0, 1, 0), new THREE.Color()];
    for (const [key, l] of bins) {
      // Stands on its foot; no underside
      const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      const ix = [...(g.index?.array ?? [])];
      g.setIndex(ix.filter((_, i) => !(i >= 18 && i < 24)));
      const im = new THREE.InstancedMesh(g, mat, l.length);
      const a = new Float32Array(l.length * 4);
      const n = new Float32Array(l.length * 3);
      l.forEach((b, i) => {
        im.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q.setFromAxisAngle(up, b.yaw), s.set(b.w, b.h, b.d)));
        im.setColorAt(i, c.setHex(b.color));
        a.set([b.style, (Math.floor(b.seed * 512) + 0.5) / 512, b.foot, b.row], i * 4);
        c.setHex(b.neon);
        n.set([c.r, c.g, c.b], i * 3);
      });
      g.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 4));
      g.setAttribute('aN', new THREE.InstancedBufferAttribute(n, 3));
      im.computeBoundingSphere();
      im.castShadow = shadows;
      im.receiveShadow = false;
      im.name = `towers_${key}`;
      this.own.push(g, im);
      this.group.add(im);
    }
  }

  update(dt: number): void {
    this.time.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
