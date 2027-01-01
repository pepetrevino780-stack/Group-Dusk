// Draws the people who watch (crowd.ts). One model for everybody, in two sizes of detail: joints, clothes, hats, phones and
// flags are worked out on the graphics chip from a few numbers per person, so a full stand costs one draw call. They sit,
// chat and look about; they turn their heads to the car, and the nearer it comes the more they cheer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { ACTS, crowdDistance, HATS, type Group } from './crowd';

const C = CONFIG.crowd;

/** Limbs, as the shader counts them. */
const BODY = 0, HEAD = 1, ARM_L = 2, LOW_L = 3, ARM_R = 4, LOW_R = 5, LEG_L = 6, SHIN_L = 7, LEG_R = 8, SHIN_R = 9, PHONE = 10, FLAG = 11, CLOTH = 12, HAT = 13, BRIM = 14, HOOD = 15;
/** Colours. */
const COAT = 0, LEGS = 1, SKIN = 2, HAIR = 3, SHOE = 4, ACCENT = 5, SLEEVE = 6, DARK = 7, SCREEN = 8, BAND = 9, HEM = 10;
const SHOULDER = [0.19, 1.41] as const;
const ELBOW = [0.225, 1.14] as const;
const HIP = [0.088, 0.92] as const;
const KNEE = [0.094, 0.5] as const;

type Ring = readonly [y: number, rx: number, rz: number, x?: number, z?: number];

/** A closed tube through rings; `tone` may differ from ring to ring. */
function tube(rings: readonly Ring[], n: number, limb: number, tone: number | ((ring: number, angle: number) => number)): THREE.BufferGeometry {
  const pos: number[] = [];
  const part: number[] = [];
  const at = (i: number, k: number): [number, number, number] => {
    const [y, rx, rz, x = 0, z = 0] = rings[i] ?? [0, 0, 0];
    const a = (k / n) * Math.PI * 2 + Math.PI / n;
    return [x + Math.sin(a) * rx, y, z + Math.cos(a) * rz];
  };
  const tri = (i: number, k: number, a: number[], b: number[], c: number[]): void => {
    pos.push(...a, ...b, ...c);
    const t = typeof tone === 'number' ? tone : tone(i, ((k + 0.5) / n) * Math.PI * 2 + Math.PI / n);
    for (let q = 0; q < 3; q++) part.push(limb, t);
  };
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
    const up = (rings[i + 1]?.[0] ?? 0) > (rings[i]?.[0] ?? 0);
    const flat = (r: Ring | undefined): boolean => (r?.[1] ?? 0) < 1e-4;
    if (!flat(rings[i])) tri(i, k, a, ...((up ? [b, c] : [c, b]) as [number[], number[]]));
    if (!flat(rings[i + 1])) tri(i, k, a, ...((up ? [c, d] : [d, c]) as [number[], number[]]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2));
  return g;
}

function block(w: number, h: number, d: number, x: number, y: number, z: number, limb: number, tone: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const n = g.getAttribute('position').count;
  for (const k of ['uv', 'normal']) g.deleteAttribute(k);
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [limb, tone]).flat(), 2));
  return g;
}

/** Smooth where the same limb bends softly, sharp at edges. */
function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeVertexNormals();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const a = g.getAttribute('aPart');
  const sum = new Map<string, number[]>();
  const keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${a.getX(i)}|${p.getX(i).toFixed(3)}|${p.getY(i).toFixed(3)}|${p.getZ(i).toFixed(3)}`;
    keys.push(k);
    const s = sum.get(k) ?? [0, 0, 0];
    sum.set(k, [(s[0] ?? 0) + n.getX(i), (s[1] ?? 0) + n.getY(i), (s[2] ?? 0) + n.getZ(i)]);
  }
  keys.forEach((k, i) => {
    const s = sum.get(k) ?? [0, 1, 0];
    const l = Math.hypot(...s) || 1;
    n.setXYZ(i, (s[0] ?? 0) / l, (s[1] ?? 0) / l, (s[2] ?? 0) / l);
  });
  return g;
}

/** Somebody 1.74 m high, arms down, feet at 0, looking along +Z. */
function person(full: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = full ? 6 : 4;
  const m = full ? 4 : 3;
  parts.push(tube(full
    ? [[0.84, 0.17, 0.13], [0.95, 0.165, 0.125], [1.14, 0.16, 0.115], [1.32, 0.195, 0.13], [1.42, 0.18, 0.11], [1.49, 0.07, 0.065]]
    : [[0.84, 0.165, 0.12], [1.32, 0.2, 0.125], [1.48, 0.09, 0.08], [1.48, 0, 0]], n, BODY, full ? (r) => (r === 0 ? HEM : r === 2 ? BAND : COAT) : COAT));
  // Hair from behind and above, the face in front
  const hair = (ring: number, a: number): number => (ring >= (full ? 3 : 2) || (ring > 0 && Math.cos(a) < 0.1) ? HAIR : SKIN);
  parts.push(tube(full
    ? [[1.46, 0.05, 0.05], [1.545, 0.06, 0.07, 0, 0.008], [1.65, 0.087, 0.106, 0, 0.005], [1.725, 0.076, 0.094], [1.77, 0, 0]]
    : [[1.47, 0.055, 0.055], [1.58, 0.08, 0.1], [1.7, 0.086, 0.104], [1.77, 0, 0]], n, HEAD, hair));
  for (const s of [1, -1]) {
    const [a, l, leg, shin] = s > 0 ? [ARM_L, LOW_L, LEG_L, SHIN_L] : [ARM_R, LOW_R, LEG_R, SHIN_R];
    parts.push(tube(full ? [[SHOULDER[1] + 0.045, 0, 0, s * (SHOULDER[0] - 0.03)], [SHOULDER[1] + 0.01, 0.064, 0.068, s * SHOULDER[0]], [ELBOW[1], 0.047, 0.05, s * ELBOW[0]]] : [[SHOULDER[1] + 0.03, 0.055, 0.06, s * SHOULDER[0]], [ELBOW[1], 0.047, 0.05, s * ELBOW[0]]], m, a, COAT));
    parts.push(tube(full ? [[ELBOW[1] + 0.02, 0, 0, s * ELBOW[0]], [ELBOW[1], 0.047, 0.05, s * ELBOW[0]], [0.91, 0.036, 0.038, s * 0.235, 0.012]] : [[ELBOW[1], 0.047, 0.05, s * ELBOW[0]], [0.91, 0.036, 0.038, s * 0.235, 0.012]], m, l, SLEEVE));
    parts.push(tube(full ? [[0.92, 0.028, 0.034, s * 0.236, 0.012], [0.86, 0.028, 0.046, s * 0.236, 0.018], [0.8, 0, 0, s * 0.232, 0.024]] : [[0.91, 0.032, 0.036, s * 0.236, 0.012], [0.81, 0, 0, s * 0.232, 0.02]], m, l, SKIN));
    const thigh: Ring[] = [[HIP[1], 0.088, 0.1, s * HIP[0]], [KNEE[1], 0.062, 0.068, s * KNEE[0]]];
    const calf: Ring[] = [[KNEE[1] + 0.01, 0.06, 0.066, s * KNEE[0]], [0.28, 0.056, 0.062, s * 0.096, -0.012], [0.07, 0.045, 0.05, s * 0.098]];
    parts.push(tube(thigh, m, leg, LEGS));
    parts.push(tube(full ? calf : calf.filter((_, i) => i !== 1), m, shin, LEGS));
    parts.push(block(0.095, 0.085, 0.26, s * 0.1, 0.045, 0.045, shin, SHOE));
  }
  const plain = parts.reduce((a, q) => a + q.getAttribute('position').count, 0);
  // What they wear on the head: one round shape and one brim, which the shader turns into a cap, a helmet or a straw hat
  const q = full ? 6 : 4;
  parts.push(tube(full ? [[0, 1, 1.16], [0.6, 0.86, 1.02], [1, 0, 0]] : [[0, 1, 1.16], [1, 0, 0]], q, HAT, ACCENT));
  parts.push(tube([[0, 1, 1], [1, 0, 0]], q, BRIM, ACCENT));
  parts.push(tube([[1.42, 0.14, 0.13, 0, -0.01], [1.53, 0.115, 0.13, 0, -0.008], [1.69, 0.108, 0.13, 0, -0.008], [1.775, 0.075, 0.09, 0, -0.02], [1.805, 0, 0, 0, -0.025]], full ? 8 : 4, HOOD, (r, a) => (r === 1 && Math.cos(a) > 0.72 ? SKIN : COAT)));
  parts.push(block(0.078, 0.15, 0.012, -0.232, 0.8, 0.06, PHONE, DARK), block(0.066, 0.132, 0.004, -0.232, 0.8, 0.052, PHONE, SCREEN));
  parts.push(block(0.018, full ? 1.05 : 1, 0.018, -0.232, 0.52, 0.03, FLAG, DARK));
  const cols = full ? 5 : 2;
  const cloth: number[] = [];
  for (let i = 0; i < cols; i++) {
    const [a, b] = [i / cols, (i + 1) / cols];
    const v = (u: number, h: number): number[] => [-0.232 - u * 0.72, 0.02 + h * 0.46, 0.03];
    cloth.push(...v(a, 0), ...v(b, 0), ...v(b, 1), ...v(a, 0), ...v(b, 1), ...v(a, 1), ...v(a, 0), ...v(b, 1), ...v(b, 0), ...v(a, 0), ...v(a, 1), ...v(b, 1));
  }
  const cg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cloth, 3));
  cg.setAttribute('aPart', new THREE.Float32BufferAttribute(cloth.filter((_, i) => i % 3 === 0).flatMap(() => [CLOTH, ACCENT]), 2));
  parts.push(cg);
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('crowd merge failed');
  g.userData['plain'] = plain;
  return smooth(g);
}

const HEADER = /* glsl */ `
uniform float uTime; uniform vec3 uCar; uniform vec2 uWake;
attribute vec2 aPart; attribute vec4 aWho; attribute vec3 aLegs; attribute vec3 aSkin; attribute vec3 aHair; attribute vec3 aAccent;
varying float vLit;
mat3 wX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 wY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 wZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
/** aWho: act, phase, hat + 10 if sleeves are short, 1 if this one sits. Puts p and n where the limb is now. */
void watch(inout vec3 p, inout vec3 n) {
  float limb = floor(aPart.x + 0.5), act = floor(aWho.x + 0.5), ph = aWho.y;
  float hat = mod(floor(aWho.z + 0.5), 10.0);
  if ((limb == 10.0 && act != 2.0) || ((limb == 11.0 || limb == 12.0) && act != 4.0) || ((limb == 13.0 || limb == 14.0) && (hat < 0.5 || hat > 4.5)) || (limb == 14.0 && hat == 2.0) || (limb == 15.0 && hat != 5.0)) { p = vec3(0.0, 1.2, 0.0); return; }
  // Cap, beanie, helmet, straw hat: foot, width and height; the brim
  if (limb == 13.0) { vec3 k = hat == 1.0 ? vec3(1.675, 0.094, 0.115) : hat == 2.0 ? vec3(1.652, 0.097, 0.155) : hat == 3.0 ? vec3(1.67, 0.112, 0.13) : vec3(1.685, 0.095, 0.1); p = vec3(p.x * k.y, k.x + p.y * k.z, p.z * k.y); }
  if (limb == 14.0) p = hat == 1.0 ? vec3(p.x * 0.085, 1.682 + p.y * 0.02, 0.11 + p.z * 0.1) : hat == 3.0 ? vec3(p.x * 0.14, 1.66 + p.y * 0.06, p.z * 0.17) : vec3(p.x * 0.215, 1.672 + p.y * 0.07, p.z * 0.235);
  vec3 to = uCar - (modelMatrix * instanceMatrix[3]).xyz;
  vec3 face = normalize((modelMatrix * vec4(instanceMatrix[2].xyz, 0.0)).xyz);
  float dist = length(to.xz);
  // 0: chatting .. 1: here it comes. Not all at the same moment
  float wake = 1.0 - smoothstep(uWake.x, uWake.y * (0.7 + 0.5 * ph), dist);
  float t = uTime * (0.85 + 0.3 * ph) + ph * 40.0;
  float beat = sin(t * 7.0);
  // Heading of the car as seen from here
  float turn = atan(face.z * to.x - face.x * to.z, face.x * to.x + face.z * to.z);
  float idle = 0.5 * sin(t * 0.37) + 0.25 * sin(t * 0.83 + 2.0);
  float look = mix(idle, clamp(turn, -1.35, 1.35), smoothstep(0.02, 0.35, wake));
  float sit = aWho.w * (1.0 - smoothstep(0.35, 0.8, wake) * step(0.25, ph));
  float hop = act < 0.5 ? max(0.0, sin(t * 7.5)) * 0.13 * wake * wake * (1.0 - sit) : 0.0;
  float sway = 0.02 * sin(t * 0.9) * (1.0 - sit);
  // Shoulders: raise (0 down, 1.57 forward, 3.14 up), spread; elbows: bend
  vec3 L = vec3(0.1, 0.08, 0.25 + 0.15 * ph), R = vec3(0.12, 0.08, 0.3);
  if (sit > 0.5) { L = vec3(0.75, 0.0, 0.5); R = vec3(0.75, 0.0, 0.5); }
  vec3 wl = L, wr = R;
  if (act < 0.5) { wl = vec3(2.75 + 0.3 * beat, 0.3, 0.25); wr = vec3(2.65 - 0.3 * beat, 0.34, 0.3); }
  else if (act < 1.5) { float c = 0.5 + 0.5 * sin(t * 13.0); wl = vec3(1.05, -0.24 - 0.2 * c, 1.0); wr = vec3(1.05, -0.24 - 0.2 * c, 1.0); }
  else if (act < 2.5) { wl = vec3(1.0, -0.3, 1.5); wr = vec3(1.28, -0.26, 0.62); R = mix(R, vec3(0.7, -0.1, 1.2), 0.8); }
  else if (act < 3.5) { wr = vec3(2.8, 0.25 + 0.42 * sin(t * 8.0), 0.2); }
  else if (act < 4.5) { wr = vec3(2.55, 0.15 + 0.5 * sin(t * 4.2), 0.2); R = vec3(0.5, 0.1, 1.0); }
  else if (act < 5.5) { wl = L = vec3(0.55, -0.42, 1.75); wr = R = vec3(0.62, -0.42, 1.7); }
  else { float g = max(0.0, sin(t * 1.1)); R = mix(R, vec3(0.6, -0.1, 1.3 + 0.3 * sin(t * 3.0)), g * (1.0 - sit)); wl = vec3(0.2, 0.05, 0.5); wr = vec3(1.9, 0.2, 0.9 + 0.3 * beat); }
  float up = smoothstep(0.15, 0.55, wake);
  L = mix(L, wl, up); R = mix(R, wr, up);
  float body = 0.38 * look;
  if (limb == 1.0 || limb > 12.5) {
    mat3 h = wY(look - body) * wX(0.06 * sin(t * 1.3) - 0.03);
    p = h * (p - vec3(0.0, 1.5, 0.0)) + vec3(0.0, 1.5, 0.0); n = h * n;
  } else if (limb >= 2.0 && limb <= 5.0 || limb >= 10.0) {
    bool left = limb == 2.0 || limb == 3.0;
    float s = left ? 1.0 : -1.0;
    vec3 a = left ? L : R;
    if (limb == 11.0 || limb == 12.0) {
      // The flag stands on from the hand
      if (limb == 12.0) { float u = -(p.x + 0.232) / 0.72; float w = sin(u * 5.0 - t * 9.0) * 0.1 * u; p.z += w; p.y -= 0.06 * u * u; n = normalize(vec3(0.5 * cos(u * 5.0 - t * 9.0) * u, 0.0, 1.0)); }
      p -= vec3(-0.232, 0.84, 0.02); p.xz = p.xz; p = wX(0.5) * p; n = wX(0.5) * n; p += vec3(-0.232, 0.84, 0.02);
    }
    vec3 elbow = vec3(s * ${ELBOW[0]}, ${ELBOW[1]}, 0.0), shoulder = vec3(s * ${SHOULDER[0]}, ${SHOULDER[1]}, 0.0);
    if (limb != 2.0 && limb != 4.0) { mat3 e = wX(-a.z); p = e * (p - elbow) + elbow; n = e * n; }
    mat3 m = wZ(s * a.y) * wX(-a.x);
    p = m * (p - shoulder) + shoulder; n = m * n;
  } else if (limb >= 6.0) {
    bool left = limb < 7.5;
    float s = left ? 1.0 : -1.0;
    vec3 hip = vec3(s * ${HIP[0]}, ${HIP[1]}, 0.0), knee = vec3(s * ${KNEE[0]}, ${KNEE[1]}, 0.0);
    float bend = sit * 1.5;
    if (limb == 7.0 || limb == 9.0) { mat3 k = wX(bend * 0.97); p = k * (p - knee) + knee; n = k * n; }
    mat3 h = wZ(s * (0.05 + 0.04 * ph)) * wX(-bend + s * sway);
    p = h * (p - hip) + hip; n = h * n;
  }
  if (limb < 5.5 || limb > 9.5) {
    mat3 b = wZ(sway) * wX(0.05 * sit + 0.03 * sin(t * 1.9) * (1.0 - up)) * wY(body);
    p = b * (p - vec3(0.0, 0.9, 0.0)) + vec3(0.0, 0.9, 0.0); n = b * n;
  }
  p.y += hop - 0.46 * sit;
}`;

/** Lets a material (or the one for its shadow) move like this. */
function rig(m: THREE.Material, u: Record<string, THREE.IUniform>, shaded: boolean): void {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEADER}`);
    if (shaded) {
      s.vertexShader = s.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 wp = position; vec3 objectNormal = normal; watch(wp, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = wp;')
        .replace('#include <color_vertex>', `#include <color_vertex>
          { float k = floor(aPart.y + 0.5); vec3 coat = instanceColor;
          vec3 c = coat;
          if (k == 1.0) c = aLegs; else if (k == 2.0) c = aSkin; else if (k == 3.0) c = aHair; else if (k == 4.0) c = vec3(0.035, 0.032, 0.035);
          else if (k == 5.0) c = aAccent; else if (k == 6.0) c = aWho.z > 9.5 ? aSkin : coat; else if (k == 7.0) c = vec3(0.02); else if (k == 8.0) c = vec3(0.3);
          else if (k == 9.0) c = fract(aWho.y * 7.0) > 0.62 ? aAccent : coat; else if (k == 10.0) c = coat * 0.62;
          vLit = k == 8.0 ? 1.0 : 0.0; vColor.rgb = c; }`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vLit;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLit * vec3(0.5, 0.7, 0.95);');
    } else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 wn = vec3(0.0, 1.0, 0.0); vLit = 0.0; watch(transformed, wn);');
  };
  m.customProgramCacheKey = () => (shaded ? 'watchers' : 'watchers-shadow');
}

interface Drawn {
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  x: number;
  z: number;
  r: number;
}

export class CrowdVisual {
  readonly group = new THREE.Group();
  private readonly groups: readonly Group[];
  private readonly drawn: Drawn[] = [];
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };
  private readonly car = { value: new THREE.Vector3(0, -999, 0) };

  /** `rich`: everybody and their shadows; else every second one. */
  constructor(parent: THREE.Object3D, groups: readonly Group[], shadows: boolean, rich: boolean, soft: boolean) {
    this.groups = groups;
    this.group.name = 'crowd';
    parent.add(this.group);
    if (!groups.length) return;
    const u = { uTime: this.time, uCar: this.car, uWake: { value: new THREE.Vector2(C.wakeM[0], C.wakeM[1]) } };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !soft, roughness: 0.88, side: THREE.FrontSide });
    mat.userData['surface'] = 'cloth';
    rig(mat, u, true);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    rig(depth, u, false);
    const shapes = [person(true), person(false)] as const;
    this.own.push(mat, depth, ...shapes);
    const [m4, q, up, p, s, c] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
    for (const g of groups) {
      const people = rich ? g.people : g.people.filter((_, i) => i % 2 === 0);
      const n = people.length;
      if (!n) continue;
      const who = new Float32Array(n * 4);
      const cols = { aLegs: new Float32Array(n * 3), aSkin: new Float32Array(n * 3), aHair: new Float32Array(n * 3), aAccent: new Float32Array(n * 3) };
      people.forEach((w, i) => {
        who.set([ACTS.indexOf(w.act), w.phase, HATS.indexOf(w.hat) + (w.bare ? 10 : 0), w.sits ? 1 : 0], i * 4);
        for (const [k, hex] of [['aLegs', w.legs], ['aSkin', w.skin], ['aHair', w.hair], ['aAccent', w.accent]] as const) cols[k].set(c.setHex(hex).toArray(), i * 3);
      });
      const shared = new Map<string, THREE.InstancedBufferAttribute>([['aWho', new THREE.InstancedBufferAttribute(who, 4)], ...Object.entries(cols).map(([k, a]) => [k, new THREE.InstancedBufferAttribute(a, 3)] as const)]);
      const make = (shape: THREE.BufferGeometry, name: string): THREE.InstancedMesh => {
        const geo = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(shape.attributes)) geo.setAttribute(k, a);
        for (const [k, a] of shared) geo.setAttribute(k, a);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.4);
        const im = new THREE.InstancedMesh(geo, mat, n);
        people.forEach((w, i) => {
          im.setMatrixAt(i, m4.compose(p.set(w.x, w.y, w.z), q.setFromAxisAngle(up, w.yaw), s.setScalar(w.size)));
          im.setColorAt(i, c.setHex(w.coat));
        });
        im.computeBoundingSphere();
        im.customDepthMaterial = depth;
        im.name = name;
        im.receiveShadow = true;
        this.own.push(geo, im);
        this.group.add(im);
        return im;
      };
      const near = make(shapes[0], 'crowd_near');
      const far = make(shapes[1], 'crowd_far');
      near.castShadow = shadows && rich;
      // (the shadow needs no hat, phone or flag)
      const g3 = near.geometry;
      near.onBeforeShadow = () => g3.setDrawRange(0, shapes[0].userData['plain'] as number);
      near.onAfterShadow = () => g3.setDrawRange(0, Infinity);
      near.visible = false;
      this.drawn.push({ near, far, x: g.x, z: g.z, r: g.r });
    }
  }

  /** `car`: what they look at. */
  update(dt: number, camera: THREE.Camera, car: THREE.Vector3 | null): void {
    this.time.value += dt;
    if (car) this.car.value.copy(car);
    const e = camera.matrixWorld.elements;
    for (const d of this.drawn) {
      const l = Math.hypot((e[12] ?? 0) - d.x, (e[14] ?? 0) - d.z) - d.r;
      d.near.visible = l < C.nearM;
      d.far.visible = !d.near.visible && l < C.farM;
    }
  }

  /** Distance from (x, z) to the nearest people (m). */
  distance(x: number, z: number): number {
    return crowdDistance(this.groups, x, z);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
