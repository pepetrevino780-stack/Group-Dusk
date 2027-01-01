// What cakes on a car, land by land: snow, mud, dust or ash. Thickest low down, behind the wheels and on the tail, torn at the
// edge, more of it with every metre driven. A patch on the car's own materials; the paint underneath stays what it was.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { FILM } from '../render/film';

const C = CONFIG.real.caked;
const _m = new THREE.Matrix4();

const HOW: Readonly<Record<string, number>> = { body: 1, secondary: 1, trim: 1, tyre: 0.75, rim: 0.7, spring: 0.8, chrome: 0.75, glass: 0.34, lens: 0.3, taillight: 0.42, indicator: 0.42, headlight: 0.3, caliper: 0.6 };

export class Caked {
  private readonly root: THREE.Object3D;
  private readonly inv = { value: new THREE.Matrix4() };
  private readonly amount = { value: 0 };
  private readonly color: { value: THREE.Color };
  private readonly most: number;
  private readonly last = new THREE.Vector3(NaN, 0, 0);
  private rolled = 0;
  /** Half length and half height of the body. */
  private readonly half: { hx: number; hy: number };

  /** `materials`: by the names of car/carModel.ts; whatever else the car wears (numbers, stripes) counts as paint. */
  constructor(root: THREE.Object3D, materials: Readonly<Record<string, THREE.Material>>, half: { hx: number; hy: number }, what: readonly [number, number], env: THREE.Texture | null = null, light = 1) {
    this.color = { value: new THREE.Color(what[0]) };
    this.most = what[1];
    this.amount.value = this.most * C.start;
    this.root = root;
    this.half = half;
    const names = new Map(Object.entries(materials).map(([name, m]) => [m, name]));
    const done = new Set<THREE.Material>();
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
        if (!(m instanceof THREE.MeshStandardMaterial) || done.has(m)) continue;
        done.add(m);
        if (env && m.envMap) {
          m.envMap = env;
          m.envMapIntensity *= light;
        } // the evening of this map
        this.patch(m, HOW[names.get(m) ?? 'body'] ?? 0.8);
      }
    });
  }

  /** Taken out of the scene for good. */
  get gone(): boolean {
    return this.root.parent === null;
  }

  private patch(m: THREE.MeshStandardMaterial, share: number): void {
    const own = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    // (as numbers, not as text in the shader: all cars share the same few shaders)
    const at = { value: new THREE.Vector3(this.half.hx, this.half.hy, share) };
    m.onBeforeCompile = (s, r) => {
      own.call(m, s, r);
      s.uniforms['uCarInv'] = this.inv;
      s.uniforms['uCaked'] = this.amount;
      s.uniforms['uCakeC'] = this.color;
      s.uniforms['uCakeAt'] = at;
      s.uniforms['uFilmNoise'] = FILM.uFilmNoise;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uCarInv; varying vec3 vCar; varying vec3 vCarN;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvCar = (uCarInv * modelMatrix * vec4(transformed, 1.0)).xyz; vCarN = mat3(uCarInv) * mat3(modelMatrix) * objectNormal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uCaked; uniform vec3 uCakeC; uniform vec3 uCakeAt; uniform sampler2D uFilmNoise; varying vec3 vCar; varying vec3 vCarN; float caked = 0.0;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 cn = normalize(vCarN);
          vec3 w = abs(cn); w /= w.x + w.y + w.z;
          vec3 q = vCar * 0.62;
          vec4 n1 = texture2D(uFilmNoise, q.zy) * w.x + texture2D(uFilmNoise, q.xz) * w.y + texture2D(uFilmNoise, q.xy) * w.z;
          vec3 q2 = q * 2.9;
          float n2 = texture2D(uFilmNoise, q2.zy).g * w.x + texture2D(uFilmNoise, q2.xz).g * w.y + texture2D(uFilmNoise, q2.xy).g * w.z;
          float n = n1.r * 0.62 + n2 * 0.38;
          float low = 1.0 - smoothstep(-uCakeAt.y * 1.05, uCakeAt.y * 1.05, vCar.y);
          float tail = smoothstep(0.35, 0.9, -cn.x) * smoothstep(-uCakeAt.x * 0.2, -uCakeAt.x * 0.95, vCar.x);
          float cover = (low * (0.78 + 0.5 * tail) + 0.24 * tail + 0.22 * smoothstep(0.75, 1.0, cn.y)) * uCaked * uCakeAt.z;
          caked = smoothstep(0.0, 0.1, cover - n * 0.72 + 0.02);
          // Thick enough to catch the light at its edge
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float h = caked * (0.008 + 0.012 * n2);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
          diffuseColor.rgb = mix(diffuseColor.rgb, uCakeC * (0.7 + 0.45 * n2), caked);
          roughnessFactor = mix(roughnessFactor, 0.9, caked);
          metalnessFactor *= 1.0 - caked;
        }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - 0.8 * caked;')
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= 1.0 - caked;
        #endif`);
    };
    m.customProgramCacheKey = () => `${key}|caked`;
    m.needsUpdate = true;
  }

  /** Once per picture, after the car has been moved. */
  update(): void {
    this.root.updateWorldMatrix(true, false);
    this.inv.value.copy(this.root.matrixWorld).invert();
    const p = _m.copy(this.root.matrixWorld).elements;
    const d = Math.hypot((p[12] ?? 0) - this.last.x, (p[14] ?? 0) - this.last.z);
    if (d < 8) this.rolled += d; // (not when it is put somewhere else)
    this.last.set(p[12] ?? 0, 0, p[14] ?? 0);
    this.amount.value = Math.max(this.amount.value, this.most * (C.start + (1 - C.start) * Math.min(1, this.rolled / C.fullAfterM)));
  }
}
