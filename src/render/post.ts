// What happens to the finished picture (high quality): lights bloom, the edges rush past at speed, and a copy
// is kept for the wet road to mirror in the next frame. No separate render of the scene.
import * as THREE from 'three';
import { CONFIG } from '../config';

const P = CONFIG.weatherFx.bloom;
const vert = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const brightFrag = /* glsl */ `
uniform sampler2D tFrame; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) c += texture2D(tFrame, vUv + vec2(float(x), float(y)) * uTexel).rgb;
  c *= 0.25;
  float m = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  // Bright and coloured first: lamps, neon and sun, not plain snow
  float k = smoothstep(${P.threshold.toFixed(2)}, 1.0, m) * (0.45 + 0.55 * smoothstep(0.1, 0.5, m - lo));
  gl_FragColor = vec4(c * k, 1.0);
}`;
const blurFrag = /* glsl */ `
uniform sampler2D tFrame; uniform vec2 uStep; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tFrame, vUv).rgb * 0.2;
  c += (texture2D(tFrame, vUv + uStep * 1.4).rgb + texture2D(tFrame, vUv - uStep * 1.4).rgb) * 0.2;
  c += (texture2D(tFrame, vUv + uStep * 3.3).rgb + texture2D(tFrame, vUv - uStep * 3.3).rgb) * 0.13;
  c += (texture2D(tFrame, vUv + uStep * 5.6).rgb + texture2D(tFrame, vUv - uStep * 5.6).rgb) * 0.07;
  gl_FragColor = vec4(c, 1.0);
}`;
const addFrag = 'uniform sampler2D tFrame; uniform float uAmount; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tFrame, vUv).rgb * uAmount, 1.0); }';

export class Bloom {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geo = new THREE.BufferGeometry();
  private readonly quad: THREE.Mesh;
  private readonly bright: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly add: THREE.ShaderMaterial;
  private a: THREE.WebGLRenderTarget | null = null;
  private b: THREE.WebGLRenderTarget | null = null;

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, uniforms, ...o });
    this.bright = mat(brightFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blur = mat(blurFrag, { tFrame: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.add = mat(addFrag, { tFrame: { value: null }, uAmount: { value: 0 } }, { transparent: true, blending: THREE.AdditiveBlending });
    this.quad = new THREE.Mesh(this.geo, this.bright);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** frame: a copy of the screen, w x h pixels. */
  render(r: THREE.WebGLRenderer, frame: THREE.Texture, w: number, h: number, amount: number): void {
    const tw = Math.max(8, w >> 2);
    const th = Math.max(8, h >> 2);
    if (!this.a || this.a.width !== tw || this.a.height !== th) {
      this.a?.dispose();
      this.b?.dispose();
      const o = { depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
      this.a = new THREE.WebGLRenderTarget(tw, th, o);
      this.b = new THREE.WebGLRenderTarget(tw, th, o);
    }
    const a = this.a;
    const b = this.b as THREE.WebGLRenderTarget;
    const pass = (m: THREE.ShaderMaterial, tex: THREE.Texture, to: THREE.WebGLRenderTarget | null): void => {
      if (m.uniforms['tFrame']) m.uniforms['tFrame'].value = tex;
      this.quad.material = m;
      r.setRenderTarget(to);
      r.render(this.scene, this.cam);
    };
    const auto = r.autoClear;
    r.autoClear = false;
    (this.bright.uniforms['uTexel']?.value as THREE.Vector2).set(1 / w, 1 / h);
    pass(this.bright, frame, a);
    const step = this.blur.uniforms['uStep']?.value as THREE.Vector2;
    for (const k of [1, 2.2]) {
      step.set((P.radius * k) / tw, 0);
      pass(this.blur, a.texture, b);
      step.set(0, (P.radius * k) / th);
      pass(this.blur, b.texture, a);
    }
    if (this.add.uniforms['uAmount']) this.add.uniforms['uAmount'].value = amount;
    pass(this.add, a.texture, null);
    r.autoClear = auto;
  }

  dispose(): void {
    this.a?.dispose();
    this.b?.dispose();
    this.geo.dispose();
    this.bright.dispose();
    this.blur.dispose();
    this.add.dispose();
  }
}
