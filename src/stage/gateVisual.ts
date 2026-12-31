// Checkpoints as see-through light gates: nothing solid, drive straight through. The next one
// glows and its arrows move, later ones are faint, a passed one flashes green and fades away.
import * as THREE from 'three';
import { filmed } from '../render/film';
import { CONFIG } from '../config';
import type { StageData } from './stageGen';

const G = CONFIG.gates.ghost;

const vert = /* glsl */ `
varying vec2 vM; varying float vDepth;
uniform vec2 uSize;
#include <fog_pars_vertex>
void main() {
  vM = vec2(position.x, position.y) * uSize; // metres: x from the middle, y from the ground
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const frag = /* glsl */ `
uniform vec2 uSize; uniform vec3 uColor; uniform float uAmt; uniform float uTime; uniform float uCheck; uniform float uFlash;
varying vec2 vM; varying float vDepth;
void main() {
  float hx = uSize.x * 0.5;
  // Distance to the frame (sides and top), with cut corners
  float dx = hx - abs(vM.x);
  float dy = uSize.y - vM.y;
  float d = min(min(dx, dy), (dx + dy - 1.1) * 0.7071);
  if (d < 0.0) discard;
  float line = smoothstep(0.17, 0.08, abs(d - 0.12));
  float glow = exp(-d * 2.2) * 0.55;
  float fill = 0.055 + 0.05 * (vM.y / uSize.y);
  // Arrows running up both sides
  float side = step(abs(dx - 0.95), 0.42);
  float c = fract((vM.y - abs(dx - 0.95) * 0.8) / 0.95 - uTime * 0.9);
  float arrows = side * step(c, 0.42) * step(0.35, vM.y) * step(1.0, dy) * 0.55;
  // Finish: a checkered band under the top edge
  float band = step(0.3, dy) * step(dy, 1.3) * step(0.4, dx);
  float chk = mod(floor(vM.x / 0.5) + floor(dy / 0.5 + 0.4), 2.0);
  float a = line + glow + fill + arrows + uCheck * band * (0.12 + 0.6 * chk) + uFlash * 0.35;
  a *= smoothstep(-0.2, 0.5, vM.y + 0.2);
  a *= uAmt * smoothstep(${G.nearFade[0].toFixed(1)}, ${G.nearFade[1].toFixed(1)}, vDepth) * (1.0 - smoothstep(${G.farFade[0].toFixed(1)}, ${G.farFade[1].toFixed(1)}, vDepth));
  gl_FragColor = vec4(mix(uColor, vec3(1.0), line * 0.45), min(1.0, a) * (1.0 - 0.3 * uFilm)); // (mixed as light, half as much covers as much)
}`;

interface Gate {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  color: THREE.Color;
  amt: number;
  flash: number;
}

export class GateVisual {
  private readonly geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private readonly gates: Gate[] = [];
  private readonly passed = new THREE.Color(G.passed);
  private time = 0;

  /** Index 0 is the start line, then the checkpoints; the last one is the finish. */
  constructor(parent: THREE.Object3D, d: StageData) {
    const at = [d.startLineIndex, ...d.gates];
    at.forEach((i, n) => {
      const finish = n === at.length - 1;
      const color = new THREE.Color(finish ? G.finish : n === 0 ? G.start : G.next);
      const w = (d.width[i] ?? 6) + 2 * G.edgeM;
      const mat = filmed(new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          { uSize: { value: new THREE.Vector2(w, G.heightM) }, uColor: { value: color.clone() }, uAmt: { value: 0 }, uTime: { value: 0 }, uCheck: { value: finish ? 1 : 0 }, uFlash: { value: 0 } },
        ]),
      }));
      const m = new THREE.Mesh(this.geo, mat);
      const k = i * 3;
      m.position.set(d.pos[k] ?? 0, (d.pos[k + 1] ?? 0) - 0.15, d.pos[k + 2] ?? 0);
      m.rotation.y = Math.atan2(-(d.tan[k + 2] ?? 0), d.tan[k] ?? 1) - Math.PI / 2;
      m.scale.set(w, G.heightM, 1);
      m.renderOrder = 4;
      m.name = finish ? 'finishGate' : n === 0 ? 'startGate' : `gate_${n - 1}`;
      parent.add(m);
      this.gates.push({ mesh: m, mat, color, amt: 0, flash: 0 });
    });
  }

  /** next: index of the checkpoint to reach (0-based); racing: after GO. */
  update(dt: number, next: number, racing: boolean, finished: boolean): void {
    this.time = (this.time + dt) % 100;
    this.gates.forEach((g, n) => {
      const k = n - 1;
      const target = n === 0 ? (racing ? 0 : G.faint) : finished ? 0 : k === next ? 1 : k > next ? G.faint : 0;
      g.flash = Math.max(0, g.flash - dt / G.flashS);
      const want = Math.max(target, g.flash);
      g.amt += (want - g.amt) * Math.min(1, dt * 7);
      g.mesh.visible = g.amt > 0.01;
      const u = g.mat.uniforms;
      if (u['uAmt']) u['uAmt'].value = g.amt;
      if (u['uTime']) u['uTime'].value = k === next ? this.time : 0;
      if (u['uFlash']) u['uFlash'].value = g.flash;
      (u['uColor']?.value as THREE.Color).copy(g.color).lerp(this.passed, Math.min(1, g.flash * 2));
    });
  }

  pass(gate: number): void {
    const g = this.gates[gate + 1];
    if (g) g.flash = 1;
  }

  reset(): void {
    for (const g of this.gates) g.flash = 0;
  }

  dispose(): void {
    this.geo.dispose();
    for (const g of this.gates) g.mat.dispose();
  }
}
