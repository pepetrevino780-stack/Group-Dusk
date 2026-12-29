// Draws the blocks of a town (towers.ts): one box, drawn many times. Windows, floors, bright edges and door fronts are
// worked out in the shader from the size of each box, so a whole skyline costs a few draw calls.
import * as THREE from 'three';
import type { Tower } from './towers';

const BIN = 260;
const ROOFS = [0x9a4a3c, 0x7a3e3a, 0xa85a44, 0x8a4438, 0xb0644a];

export class TowersVisual {
  readonly group = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };

  constructor(parent: THREE.Object3D, list: readonly Tower[], night: number, shadows: boolean) {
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
    const time = this.time;
    mat.onBeforeCompile = (s) => {
      s.uniforms['uTime'] = time;
      s.uniforms['uNight'] = { value: night };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec3 aN; varying vec3 vP; varying vec3 vD; varying vec3 vF; varying vec4 vT; varying vec3 vNe;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vD = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vP = (position + vec3(0.5, 0.0, 0.5)) * vD; vF = normal; vT = aT; vNe = aN;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uTime; uniform float uNight; varying vec3 vP; varying vec3 vD; varying vec3 vF; varying vec4 vT; varying vec3 vNe;
          float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          vec3 gGlow;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          gGlow = vec3(0.0);
          { // vT: style, seed, height of the foot under the street, row
          float st = floor(vT.x + 0.5);
          if (abs(vF.y) < 0.5 && st != 4.0) {
            bool side = abs(vF.x) > 0.5;
            float u = side ? vP.z : vP.x; float W = side ? vD.z : vD.x;
            float v = vP.y - vT.z;
            float fw = st == 0.0 ? 2.1 : st == 3.0 ? 5.2 : st == 5.0 ? 2.5 : 2.7;
            float fh = st == 3.0 ? 4.6 : st == 5.0 ? 3.0 : 3.4;
            float n = max(1.0, floor((W - 0.8) / fw)); float pw = (W - 0.8) / n;
            vec2 q = vec2((u - 0.4) / pw, v / fh);
            vec2 id = floor(q); vec2 f = fract(q);
            // Rounded: a value that wobbles from pixel to pixel would give noise instead of windows
            float seed = floor(vT.y * 997.0 + 0.5) * 0.173 + (side ? 17.0 : 3.0) + floor(vF.x + 0.5) * 5.0 + floor(vF.z + 0.5) * 11.0;
            float r = h2(id + seed);
            vec2 m = st == 0.0 ? vec2(0.06, 0.1) : st == 3.0 ? vec2(0.2, 0.52) : st == 5.0 ? vec2(0.27, 0.24) : vec2(0.2, 0.22);
            float top = st == 3.0 ? 0.86 : 1.0 - m.y * 0.7;
            float aa = clamp(length(fwidth(q)) * 1.4, 0.0, 1.0);
            float win = smoothstep(m.x - aa * 0.5, m.x + aa * 0.5, f.x) * smoothstep(1.0 - m.x + aa * 0.5, 1.0 - m.x - aa * 0.5, f.x) * smoothstep(m.y - aa * 0.5, m.y + aa * 0.5, f.y) * smoothstep(top + aa * 0.5, top - aa * 0.5, f.y);
            win *= step(0.4, u) * step(u, W - 0.4) * step(0.0, v) * step(v, vD.y - vT.z - 0.9);
            // Far away the grid melts into an even shimmer
            float blur = smoothstep(0.22, 0.62, aa) * step(0.0, v);
            win = mix(win, 0.42, blur);
            // Slabs between the floors, corner posts
            diffuseColor.rgb *= 1.0 - 0.16 * step(f.y, 0.07) * step(0.0, v);
            if (st == 5.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.3, 0.26), (1.0 - win) * step(0.84, f.x + 0.0) * 0.35);
            float share = st == 0.0 ? 0.36 : st == 3.0 ? 0.3 : st == 5.0 ? 0.5 : 0.42;
            float lit = step(1.0 - share - 0.28 * uNight, r);
            lit = mix(lit, share + 0.28 * uNight, blur);
            vec3 warm = mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.88, 0.62), h2(id * 1.7 + seed));
            if (st == 0.0) warm = mix(warm, vec3(0.62, 0.86, 1.0), step(0.55, vT.y));
            vec3 glass = st == 0.0 ? mix(vec3(0.1, 0.16, 0.26), vec3(0.2, 0.34, 0.46), f.y * 0.5 + 0.5 * h2(id + 3.0)) : vec3(0.09, 0.09, 0.16);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
            gGlow += warm * win * lit * (0.34 + 0.62 * uNight);
            // Shop fronts on the street
            if (vT.w < 0.5 && v > 0.0 && v < fh && st != 3.0) {
              float shop = smoothstep(0.05, 0.08, f.x) * smoothstep(0.95, 0.92, f.x) * step(0.1, f.y) * step(f.y, 0.74);
              vec3 sc = mix(vec3(1.0, 0.8, 0.5), vNe, step(0.6, h2(vec2(floor(id.x / 2.0), seed))));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.1, 0.16), step(0.74, f.y) * 0.7);
              gGlow += sc * (shop * (0.42 + 0.4 * uNight) + step(0.8, f.y) * step(f.y, 0.92) * 0.55);
            }
            if (st == 2.0) {
              // Tubes along the corners and every few floors
              float e = min(u, W - u); float tube = smoothstep(0.34, 0.2, e) * step(0.0, v);
              float ring = step(5.0 + floor(vT.y * 4.0), mod(id.y, 8.0 + floor(vT.y * 5.0))) * smoothstep(0.12, 0.06, abs(f.y - 0.04));
              float run = 0.75 + 0.25 * sin(uTime * 2.2 + v * 0.25 + vT.y * 20.0);
              gGlow += vNe * (tube * 1.5 * run + ring * 0.9);
            }
            // Edge of the roof
            diffuseColor.rgb *= 1.0 + 0.3 * step(vD.y - vT.z - 0.5, v);
          }
          diffuseColor.rgb *= 0.92 + 0.16 * vT.y;
          }`)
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
        a.set([b.style, b.seed, b.foot, b.row], i * 4);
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
