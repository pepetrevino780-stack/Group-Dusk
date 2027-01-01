// The racing line painted on the road ahead: chevrons along the best path, green = full gas,
// yellow = ease off, red = brake (compared with the car's speed right now). Visual only.
import * as THREE from 'three';
import { filmed } from '../render/film';
import { CONFIG } from '../config';
import type { StageData } from './stageGen';

const L = CONFIG.raceLine;

const vert = /* glsl */ `
attribute float aS; attribute float aV; attribute float aU;
varying float vS; varying float vV; varying float vU;
#include <fog_pars_vertex>
void main() {
  vS = aS; vV = aV; vU = aU;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const frag = /* glsl */ `
uniform float uS; uniform float uSpeed; uniform float uLen; uniform float uTime; uniform vec3 uGo; uniform vec3 uEase; uniform vec3 uStop;
varying float vS; varying float vV; varying float vU;
void main() {
  float d = vS - uS;
  if (uLen > 0.0) d = mod(d + 20.0, uLen) - 20.0; // circuits
  if (d < ${L.fromM.toFixed(1)} || d > ${L.toM.toFixed(1)}) discard;
  // Chevrons pointing down the road
  float c = fract((vS - abs(vU) * 0.9) / ${L.chevronM.toFixed(2)} - uTime * 0.6);
  if (c > 0.55) discard;
  // Speed the car could still have here after braking gently from now
  float reach = sqrt(max(0.0, uSpeed * uSpeed - 2.0 * ${L.decel.toFixed(1)} * max(0.0, d)));
  float over = reach - vV;
  vec3 col = over > 2.5 ? uStop : over > -1.0 ? uEase : uGo;
  float a = smoothstep(${L.fromM.toFixed(1)}, ${(L.fromM + 5).toFixed(1)}, d) * (1.0 - smoothstep(${(L.toM * 0.55).toFixed(1)}, ${L.toM.toFixed(1)}, d));
  gl_FragColor = vec4(col, a * ${L.alpha.toFixed(2)} * (1.0 - smoothstep(0.75, 1.0, abs(vU))));
}`;

export interface LineSource {
  /** Offset from the centre line (m, + = right) and target speed (m/s) per stage sample. */
  offset: Float32Array;
  speed: Float32Array;
}

export class RaceLine {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;

  constructor(parent: THREE.Object3D, d: StageData, src: LineSource) {
    const n = d.count;
    const pos = new Float32Array(n * 6);
    const s = new Float32Array(n * 2);
    const v = new Float32Array(n * 2);
    const u = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      for (const side of [0, 1]) {
        const off = (src.offset[i] ?? 0) + (side ? 1 : -1) * L.halfWidthM;
        const j = i * 2 + side;
        for (let a = 0; a < 3; a++) pos[j * 3 + a] = (d.pos[k + a] ?? 0) + (d.right[k + a] ?? 0) * off + (d.up[k + a] ?? 0) * L.liftM;
        s[j] = d.dist[i] ?? 0;
        v[j] = src.speed[i] ?? 0;
        u[j] = side ? 1 : -1;
      }
      const m = (i + 1) % n;
      if (m === 0) continue;
      idx.push(i * 2, i * 2 + 1, m * 2, m * 2, i * 2 + 1, m * 2 + 1);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.geo.setAttribute('aV', new THREE.BufferAttribute(v, 1));
    this.geo.setAttribute('aU', new THREE.BufferAttribute(u, 1));
    this.geo.setIndex(idx);
    this.mat = filmed(new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -30,
      polygonOffsetUnits: -60,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uS: { value: 0 }, uSpeed: { value: 0 }, uLen: { value: d.closed ? d.lengthM : 0 }, uTime: { value: 0 }, uGo: { value: new THREE.Color(L.go) }, uEase: { value: new THREE.Color(L.ease) }, uStop: { value: new THREE.Color(L.stop) } },
      ]),
    }));
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  update(dt: number, s: number, speed: number): void {
    const u = this.mat.uniforms;
    if (u['uS']) u['uS'].value = s;
    if (u['uSpeed']) u['uSpeed'].value = Math.max(0, speed);
    if (u['uTime']) u['uTime'].value = ((u['uTime'].value as number) + dt) % 1000;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
