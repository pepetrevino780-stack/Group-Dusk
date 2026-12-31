// Snowy firs of the real look. Near: a trunk with drooping branches, every branch a card with painted twigs, needles and
// snow. Far: a picture of the same tree, taken once at the start, that turns to the camera and still catches the light.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import type { PlantKind } from '../stage/flora';
import { DULL, SHADE_HEAD, SHADE_LIGHTS, type RealUniforms } from './snow';

interface Fir {
  h: number;
  r: number;
  /** Bare trunk below (share of the height). */
  clear: number;
  rings: number;
  each: number;
}

/** Taller and denser than the low-poly ones; the trunks stand in the same places. */
export const FIRS: Readonly<Partial<Record<PlantKind, Fir>>> = {
  snowPine: { h: 10.6, r: 2.35, clear: 0.09, rings: 15, each: 6 },
  snowPineTall: { h: 14.5, r: 2.4, clear: 0.12, rings: 18, each: 6 },
  snowPineYoung: { h: 4.8, r: 1.45, clear: 0.03, rings: 10, each: 6 },
  snowPineWide: { h: 9, r: 2.9, clear: 0.05, rings: 13, each: 7 },
};
const KINDS = Object.keys(FIRS) as PlantKind[];

/** Red: snow, green: how light the needles are; alpha: something is there. Across: 0..1 with the twig in the middle; along: trunk to tip. */
function branchPicture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const rand = mulberry32(77);
  g.lineCap = 'round';
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, snow: number, green: number): void => {
    g.strokeStyle = `rgb(${Math.round(snow * 255)},${Math.round(green * 255)},0)`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const twigs: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const y = H * (0.02 + 0.93 * t);
    for (const side of [-1, 1]) {
      const long = W * 0.47 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.8)) ** 0.8 * (0.72 + 0.34 * rand());
      const a = 0.62 + 0.3 * rand();
      twigs.push([W / 2, y, W / 2 + side * long * Math.sin(a + 0.35), y + long * Math.cos(a + 0.35) * 0.95]);
    }
  }
  twigs.push([W / 2, H * 0.6, W / 2, H * 0.985]);
  const needles = (x0: number, y0: number, x1: number, y1: number, n: number, len: number): void => {
    const d = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [ux, uy] = [(x1 - x0) / d, (y1 - y0) / d];
    for (let k = 0; k < n; k++) {
      const t = 0.04 + (k / n) * 0.98;
      const [x, y] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
      const s = k % 2 ? 1 : -1;
      const l = len * (1.1 - 0.55 * t) * (0.7 + 0.5 * rand());
      const f = 0.45 + 0.5 * rand();
      line(x, y, x + (-uy * s * 0.86 + ux * f) * l, y + (ux * s * 0.86 + uy * f) * l, 2.1, 0, 0.25 + 0.75 * rand() * (0.4 + 0.6 * t));
    }
  };
  for (const [x0, y0, x1, y1] of twigs) needles(x0, y0, x1, y1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2.1), 17);
  line(W / 2, 0, W / 2, H * 0.9, 9, 0, 0.12);
  // Snow lies in clumps along the twigs, thickest on the main one
  for (const [x0, y0, x1, y1] of twigs) {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 7);
    for (let k = 1; k < n; k++) {
      if (rand() < 0.4) continue;
      const t = k / n;
      const [x, y] = [x0 + (x1 - x0) * t + (rand() - 0.5) * 7, y0 + (y1 - y0) * t + (rand() - 0.5) * 7];
      const l = 5 + 9 * rand();
      line(x, y, x + ((x1 - x0) / n / 7) * l * 0.6, y + ((y1 - y0) / n / 7) * l * 0.6, 3 + 8 * rand() * (1 - t * 0.6), 0.75 + 0.25 * rand(), 0.8);
    }
  }
  for (let k = 0; k < 40; k++) {
    const y = H * (0.08 + 0.84 * rand());
    line(W / 2 + (rand() - 0.5) * 14, y, W / 2 + (rand() - 0.5) * 14, y + 6 + 16 * rand(), 6 + 9 * rand(), 0.9 + 0.1 * rand(), 0.9);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.premultiplyAlpha = true;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

/** aFir: x = shade (0 inside .. 1 outside), y = 1 on branches, 0 on the trunk. */
export function firGeometry(f: Fir, seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const fir: number[] = [];
  const idx: number[] = [];
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, shade: number, part: number): number => {
    pos.push(x, y, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    nor.push(nx / l, ny / l, nz / l);
    uv.push(u, v);
    fir.push(shade, part);
    return pos.length / 3 - 1;
  };
  // Trunk
  const r0 = 0.02 * f.h + 0.03;
  const n = 6;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const b = ((k + 1) / n) * Math.PI * 2;
    const q = [[a, -0.3, r0], [b, -0.3, r0], [a, f.h * 0.97, 0.02], [b, f.h * 0.97, 0.02]].map(([w = 0, y = 0, r = 0]) => add(Math.cos(w) * r, y, Math.sin(w) * r, Math.cos(w), 0, Math.sin(w), 0.5, 0.04, 0.5, 0)) as [number, number, number, number];
    idx.push(q[0], q[2], q[1], q[1], q[2], q[3]);
  }
  for (let j = 0; j < f.rings; j++) {
    const t = j / (f.rings - 1);
    const y0 = f.h * (f.clear + (0.965 - f.clear) * t ** 0.86);
    const count = Math.max(4, Math.round(f.each * (1 - 0.25 * t)));
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5 * (j % 2)) / count) * Math.PI * 2 + (rand() - 0.5) * 0.55;
      // Longest a little above the foot, ragged outline
      const len = f.r * Math.min(1, 0.62 + t * 3) * (1 - t) ** 0.72 * (0.78 + 0.4 * rand()) + 0.22;
      const y = y0 + (rand() - 0.5) * f.h * 0.03;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const w = len * (0.42 + 0.1 * rand()) + 0.08;
      const droop = (0.22 + 0.32 * (1 - t)) * (0.7 + 0.6 * rand());
      const rows: Array<[number, number, number]> = []; // left, middle, right
      for (let s = 0; s <= 2; s++) {
        const v = s / 2;
        const out = len * (v * (1 - 0.1 * droop * v));
        const up = y + len * (0.16 * v - droop * 1.35 * v * v);
        const wide = w * (0.75 + 0.25 * Math.sin(Math.PI * v));
        const sag = wide * 0.55;
        const shade = 0.22 + 0.78 * v ** 0.8;
        const p = [-1, 0, 1].map((q) => {
          const x = cx * out - cz * q * wide;
          const z = cz * out + cx * q * wide;
          // Light falls on a tree as on one big rounded shape
          return add(x, up - (q ? sag : 0), z, cx * 0.8 - cz * q * 0.35, 0.62, cz * 0.8 + cx * q * 0.35, 0.5 + q * 0.5, v, shade, 1);
        }) as [number, number, number];
        rows.push(p);
      }
      for (let s = 0; s < 2; s++) {
        const [A, B] = [rows[s], rows[s + 1]];
        if (!A || !B) continue;
        for (const q of [0, 1] as const) idx.push(A[q], A[q + 1] as number, B[q], A[q + 1] as number, B[q + 1] as number, B[q]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFir', new THREE.Float32BufferAttribute(fir, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const FIR_COLOR = /* glsl */ `
vec3 firColor(float snow, float green, float bark) {
  vec3 needle = mix(vec3(0.012, 0.024, 0.017), vec3(0.075, 0.105, 0.062), green);
  needle = mix(needle, vec3(0.1, 0.07, 0.055), bark);
  return mix(needle, vec3(0.88, 0.92, 0.98), snow);
}`;

/** Light through needles and snow when the sun stands behind the tree. */
const THROUGH = /* glsl */ `
#include <lights_fragment_end>
{
  vec3 V = normalize(cameraPosition - vRW);
  float against = pow(clamp(dot(-V, uSunW), 0.0, 1.0), 3.0);
  reflectedLight.directDiffuse += uSunC * against * vFirEdge * (vec3(0.1, 0.085, 0.03) + 0.2 * diffuseColor.rgb) * (0.35 + 0.65 * rSun) * 0.55;
  reflectedLight.indirectDiffuse *= 0.35 + 0.65 * vFirEdge;
}`;

export interface FloraU {
  uEye: { value: THREE.Vector3 };
  uTime: { value: number };
  uWind: { value: number };
}

export class RealWoods {
  readonly near: ReadonlyMap<PlantKind, THREE.BufferGeometry>;
  readonly quad: THREE.BufferGeometry;
  private readonly branch: THREE.CanvasTexture;
  private readonly atlas: THREE.WebGLRenderTarget;
  private readonly u: RealUniforms;

  constructor(renderer: THREE.WebGLRenderer, u: RealUniforms) {
    this.u = u;
    this.branch = branchPicture();
    this.near = new Map(KINDS.map((k, i) => [k, firGeometry(FIRS[k] as Fir, 900 + i * 17)]));
    this.quad = new THREE.BufferGeometry();
    this.quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    this.quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    this.quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.quad.computeBoundingSphere();
    this.atlas = this.take(renderer);
  }

  /** One photo per kind, side by side: snow, needles, which way it faces. */
  private take(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(1024, 512, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    rt.texture.anisotropy = 4;
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { tMap: { value: this.branch } },
      vertexShader: 'attribute vec2 aFir; varying vec2 vUv2; varying vec2 vFir; varying vec3 vN; void main() { vUv2 = uv; vFir = aFir; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `uniform sampler2D tMap; varying vec2 vUv2; varying vec2 vFir; varying vec3 vN;
      void main() { vec4 t = texture2D(tMap, vUv2); if (t.a < 0.42) discard; t.rg /= t.a;
        float snow = t.r * vFir.y * (gl_FrontFacing ? 1.0 : 0.25);
        gl_FragColor = vec4(snow, t.g * (0.3 + 0.7 * vFir.x) * vFir.y, vN.x * 0.5 + 0.5, 1.0); }`,
    });
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(this.quad, mat);
    scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 40);
    cam.position.z = 20;
    const old = renderer.getRenderTarget();
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const auto = renderer.autoClear;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.autoClear = false;
    KINDS.forEach((k, i) => {
      const f = FIRS[k] as Fir;
      mesh.geometry = this.near.get(k) ?? this.quad;
      mesh.scale.set(1 / (f.r * 1.3), 1 / (f.h * 1.02), 1 / (f.r * 1.3));
      rt.viewport.set(i * 256, 0, 256, 512);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    });
    rt.viewport.set(0, 0, 1024, 512);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    renderer.autoClear = auto;
    mat.dispose();
    return rt;
  }

  which(k: PlantKind): number {
    return KINDS.indexOf(k);
  }

  /** Size of the far picture of a kind: half width, height. */
  farSize(k: PlantKind): readonly [number, number] {
    const f = FIRS[k] as Fir;
    return [f.r * 1.3, f.h * 1.02];
  }

  /** Belongs to whoever asked for it. */
  nearMaterial(flora: FloraU, reach: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ map: this.branch, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    m.alphaToCoverage = true;
    m.userData['real'] = 'fir';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, flora);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aFir; varying vec2 vFir; varying float vFirEdge; varying vec3 vRW; uniform vec3 uEye; uniform float uTime; uniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        transformed *= 1.0 - step(${reach.toFixed(1)}, distance(root.xz, uEye.xz));
        float bend = 0.0011 * uWind * transformed.y * transformed.y;
        float gust = uTime * 1.3 + dot(root.xz, vec2(0.071, 0.053));
        transformed.x += bend * (sin(gust) + 0.4 * sin(gust * 2.7 + transformed.x)) + aFir.y * 0.02 * sin(gust * 3.1 + position.z * 2.0) * uWind;
        transformed.z += bend * 0.7 * cos(gust * 0.8);
        vFir = aFir; vFirEdge = aFir.x;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vFir; varying float vFirEdge; varying vec3 vRW;\n${SHADE_HEAD}\n${FIR_COLOR}`)
        .replace('#include <map_fragment>', `
        vec4 tw = texture2D(map, vMapUv);
        vec2 dx = dFdx(vMapUv) * 384.0, dy = dFdy(vMapUv) * 384.0;
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        tw.rg /= max(tw.a, 0.02);
        diffuseColor.a = tw.a * (1.0 + 0.28 * lod);
        float clump = smoothstep(0.38, 0.62, texture2D(uNoise, vRW.xz * 0.21 + vRW.y * 0.17).g);
        float snow = tw.r * vFir.y * (gl_FrontFacing ? 0.35 + 0.65 * clump : 0.12);
        diffuseColor.rgb = firColor(snow, tw.g * (0.35 + 0.65 * vFir.x), 1.0 - vFir.y);`)
        // Both sides of a card are lit as the outside of the tree
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
        .replace('#include <lights_fragment_begin>', SHADE_LIGHTS)
        .replace('#include <lights_fragment_maps>', DULL)
        .replace('#include <lights_fragment_end>', THROUGH);
    };
    m.customProgramCacheKey = () => `real-fir-${reach}`;
    return m;
  }

  /** Shadows of all firs: the same pictures, standing across the light. Two triangles a tree, and only in the shadow pass. */
  shadows(list: ReadonlyArray<{ kind: PlantKind; x: number; y: number; z: number; scale: number }>, sun: THREE.Vector3): { group: THREE.Group; own: Array<{ dispose(): void }> } {
    const group = new THREE.Group();
    group.name = 'fir_shadows';
    const own: Array<{ dispose(): void }> = [];
    const m = new THREE.MeshBasicMaterial({ map: this.atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false });
    own.push(m);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(sun.x, sun.z));
    const at = new THREE.Matrix4();
    for (const k of KINDS) {
      const some = list.filter((e) => e.kind === k);
      if (!some.length) continue;
      const g = this.quad.clone();
      const u = this.which(k) * 0.25;
      g.setAttribute('uv', new THREE.Float32BufferAttribute([u + 0.001, 0, u + 0.249, 0, u + 0.249, 1, u + 0.001, 1], 2));
      const im = new THREE.InstancedMesh(g, m, some.length);
      const [hw, h] = this.farSize(k);
      some.forEach((e, i) => im.setMatrixAt(i, at.compose(new THREE.Vector3(e.x, e.y, e.z), q, new THREE.Vector3(hw * e.scale, h * e.scale, 1))));
      im.castShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      im.onBeforeShadow = () => void (im.count = some.length);
      im.onAfterShadow = () => void (im.count = 0);
      own.push(g, im);
      group.add(im);
    }
    return { group, own };
  }

  /** `from`: metres from the camera where the pictures take over. One material for all kinds (attribute aWhich = `which`). */
  farMaterial(flora: FloraU, from: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ alphaTest: 0.4, roughness: 0.9, metalness: 0 });
    m.alphaToCoverage = true;
    m.userData['real'] = 'fir';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, flora, { tFir: { value: this.atlas.texture } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aWhich; varying float vWhich; varying vec2 vFirUv; varying float vFirEdge; varying vec3 vRW; varying vec3 vRight; uniform vec3 uEye;')
        .replace('#include <beginnormal_vertex>', `
        vec3 root = instanceMatrix[3].xyz;
        vec2 to = normalize(cameraPosition.xz - root.xz + vec2(0.0001, 0.0));
        vRight = vec3(to.y, 0.0, -to.x);
        vec3 objectNormal = vec3(to.x, 0.0, to.y);`)
        .replace('#include <begin_vertex>', `
        vec3 transformed = (vRight * position.x + vec3(0.0, position.y, 0.0)) * step(${from.toFixed(1)}, distance(root.xz, uEye.xz));
        // Every other tree is the picture turned round
        vFirUv = vec2(position.x * (fract(root.x * 0.37) < 0.5 ? 0.5 : -0.5) + 0.5, position.y); vFirEdge = 0.85; vWhich = aWhich;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vFirUv; varying float vFirEdge; varying vec3 vRW; varying vec3 vRight; uniform sampler2D tFir; varying float vWhich;\n${SHADE_HEAD}\n${FIR_COLOR}`)
        .replace('#include <map_fragment>', `
        vec4 tw = texture2D(tFir, vec2((floor(vWhich + 0.5) + clamp(vFirUv.x, 0.004, 0.996)) * 0.25, vFirUv.y));
        vec2 dx = dFdx(vFirUv) * vec2(256.0, 512.0), dy = dFdy(vFirUv) * vec2(256.0, 512.0);
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        tw.rgb /= max(tw.a, 0.02);
        diffuseColor.a = tw.a * (1.0 + 0.3 * lod);
        diffuseColor.rgb = firColor(tw.r * 0.8, tw.g, 0.0) * (0.55 + 0.45 * smoothstep(0.0, 0.5, vFirUv.y));`)
        .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0;
        float nx = clamp(tw.b * 2.0 - 1.0, -1.0, 1.0) * (dFdx(vFirUv.x) < 0.0 ? -1.0 : 1.0);
        vec3 outward = normalize(vRight * nx + normalize(cross(vRight, vec3(0.0, 1.0, 0.0))) * -sqrt(max(0.05, 1.0 - nx * nx)) * 0.8 + vec3(0.0, 0.62, 0.0));
        vec3 normal = normalize((viewMatrix * vec4(outward, 0.0)).xyz);
        vec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_fragment_begin>', SHADE_LIGHTS)
        .replace('#include <lights_fragment_maps>', DULL)
        .replace('#include <lights_fragment_end>', THROUGH);
    };
    m.customProgramCacheKey = () => `real-fir-far-${from}`;
    return m;
  }

  dispose(): void {
    for (const g of this.near.values()) g.dispose();
    this.quad.dispose();
    this.branch.dispose();
    this.atlas.depthTexture?.dispose();
    this.atlas.dispose();
  }
}
