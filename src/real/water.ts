// Water of the realistic look: ripples from the shared slope picture, the sky in it, light coming up from the shallows, foam
// where low-poly water has it. A second way of drawing for the material of stage/waterVisual.ts; lava, slime and glowing
// water keep their picture and only shine brighter.
import * as THREE from 'three';
import { AIR } from './air';
import { SLOPE_GAIN } from './noise';
import type { RealUniforms } from './surface';

const HEAD = /* glsl */ `
uniform sampler2D uNoise; uniform sampler2D uSlope; uniform vec3 uSunW; uniform vec3 uSunC;
varying vec3 vWW;
${AIR}
vec2 ripple(vec2 uv) { return (texture2D(uSlope, uv).rg - 0.502) * ${(2 / SLOPE_GAIN).toFixed(3)}; }
vec3 realWater(vec4 flow, float run) {
  vec3 to = cameraPosition - vWW;
  float dist = length(to);
  vec3 V = to / dist;
  float sea = step(0.5, uSea);
  vec2 p = mix(flow.xy - vec2(0.0, run * 6.0), vWW.xz, sea);
  // Two sets of waves across each other, small ones only near by; all of it calmer far away (where it would flicker)
  vec2 g = ripple(p * mix(0.045, 0.021, sea) + uTime * vec2(0.011, 0.007)) * mix(0.9, 1.3, sea)
    + ripple(p.yx * mix(0.11, 0.057, sea) - uTime * vec2(0.013, 0.017)) * 0.9
    + ripple(p * 0.31 + uTime * vec2(-0.03, 0.041)) * 0.7 * (1.0 - smoothstep(30.0, 110.0, dist));
  g *= (3.2 + 5.0 * flow.w) * mix(1.0, 0.35, smoothstep(60.0, 420.0, dist));
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 sky = airColor(normalize(R + vec3(0.0, 0.03, 0.0)), uSunW);
  float shallow = smoothstep(0.1, 0.95, flow.z);
  // The painted colour of the water, deeper outside
  vec3 deep = mix(uB * 0.42, mix(uB * 0.7, uA * 0.75, 0.35 + 0.4 * shallow), mix(0.55, smoothstep(0.0, 0.8, flow.z), sea));
  deep *= uLight * (0.8 + 0.5 * max(0.0, N.x * uSunW.x + N.z * uSunW.z) * 4.0);
  vec3 c = mix(deep, sky, clamp(f * 0.92 + 0.03, 0.0, 1.0));
  c += uSunC * pow(max(dot(R, uSunW), 0.0), 420.0) * 1.6 * (1.0 - smoothstep(300.0, 900.0, dist) * 0.7);
  // Foam: a ragged line along the banks, more where it runs fast, and long rows rolling in from the sea
  float n = texture2D(uNoise, p * vec2(0.16, 0.09) + uTime * 0.01).g * 0.6 + texture2D(uNoise, p * 0.47 - uTime * 0.02).g * 0.4;
  float roll = sea * smoothstep(0.86, 1.0, sin((flow.z * 9.0 - uTime * 0.55) + n * 4.0)) * smoothstep(0.35, 0.8, flow.z);
  float foam = smoothstep(0.62, 0.8, n + 0.55 * smoothstep(0.78, 1.0, flow.z) + 0.75 * flow.w + 0.3 * roll - 0.24);
  return mix(c, vec3(0.86, 0.9, 0.94) * (uLight * 0.8 + uSunC * 0.1), foam * 0.85);
}`;

/** `air`: the colours of the sky it mirrors. */
export function realWater(m: THREE.ShaderMaterial, u: RealUniforms, air: Record<string, THREE.IUniform>, glow: number): void {
  if (m.userData['real']) return;
  m.userData['real'] = 'water';
  Object.assign(m.uniforms, { uNoise: u.uNoise, uSlope: u.uSlope, uSunW: u.uSunW, uSunC: u.uSunC, ...air });
  m.vertexShader = m.vertexShader.replace('void main() {', 'varying vec3 vWW;\nvoid main() {').replace('vec4 mvPosition', 'vWW = w.xyz;\n  vec4 mvPosition');
  m.fragmentShader = m.fragmentShader
    .replace('float tri(vec2 p)', `${HEAD}\nfloat tri(vec2 p)`)
    .replace('  if (uIce > 0.0) {', '  if (uHot <= 0.0) col = realWater(vFlow, uTime * uFlow * (1.0 + vFlow.w * 5.0)) / max(uLight, vec3(0.001));\n  if (uIce > 0.0) {')
    .replace('gl_FragColor = vec4(col, uAlpha);', `gl_FragColor = vec4(col * (1.0 + ${glow.toFixed(2)} * uHot), uAlpha);`);
  m.needsUpdate = true;
}
