// WebGLRenderer + scene + dusk lighting. Not WebGPU (CLAUDE.md section 2).
import { fitPoints } from './pointScale';
import * as THREE from 'three';
import { CONFIG, type QualityPreset } from '../config';
import type { SkyColors } from '../stage/scenery';
import type { Biome } from '../types';
import { setCarEnvironment, setCarPaintQuality } from '../car/carModel';
import type { WeatherId } from '../stage/weather';
import { Backdrop } from './backdrop';
import { Sky } from './sky';
import type { RealLook } from '../real/look';

export interface RenderContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: Sky;
  /** Mountains, mesas or a city on the horizon. */
  backdrop: Backdrop;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  quality: QualityPreset;
  /** Live part of a quality preset: pixel ratio, shadow map size, view distance + fog. (Anti-
   *  aliasing needs a new context: reload; tree density / shadows: next stage load.) `pixels`: other pixel ratio. */
  setQuality(q: QualityPreset, pixels?: number): void;
  /** Biome sky + lights; night 0..1 darkens toward the finale's night sky; weather hangs over it. */
  /** `own`: colours of a map that differ from its land's. */
  setBiome(b: Biome, night?: number, weather?: WeatherId, own?: Partial<SkyColors>): void;
  /** This frame's light: share of the daylight, and lightning on top. */
  shade(light: number, flash: number): void;
  /** Light on things that are not lit by the scene's lamps (water): 1 = a clear dusk. */
  daylight(): THREE.Color;
  /** Fog now: how far into a dust cloud (0..1) of this colour. */
  dust(k: number, color: number): void;
  /** The realistic look (src/real/), while a stage wears it. Call setBiome after changing it. */
  real: RealLook | null;
  /** The player's headlights on the road (high quality only). */
  head: THREE.SpotLight | null;
  /** Keep the shadow frustum centred on a point (the car). */
  followShadow(x: number, y: number, z: number): void;
  resize(): void;
  dispose(): void;
}

const _sunDir = new THREE.Vector3();
const _c = new THREE.Color();
const _r = new THREE.Vector3();
const _t = new THREE.Vector3();

export function createRenderContext(container: HTMLElement, quality: QualityPreset, onContextLost: () => void): RenderContext {
  const q = CONFIG.quality[quality];
  setCarPaintQuality(quality === 'high');
  const renderer = new THREE.WebGLRenderer({ antialias: q.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  fitPoints(renderer.domElement.height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.id = 'game-canvas';
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    onContextLost();
  });
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CONFIG.camera.fovMin, window.innerWidth / window.innerHeight, CONFIG.render.near, q.farM);
  scene.add(camera);

  const sky = new Sky();
  scene.add(sky.mesh);
  const backdrop = new Backdrop(sky.sun);
  scene.add(backdrop.mesh);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
  const f = CONFIG.render.shadowFrustum;
  const sc = sun.shadow.camera;
  sc.left = -f;
  sc.right = f;
  sc.top = f;
  sc.bottom = -f;
  sc.near = 1;
  sc.far = CONFIG.render.sunDistance * 2.5;
  sun.shadow.bias = CONFIG.render.shadowBias;
  sun.shadow.normalBias = CONFIG.render.shadowNormalBias;
  scene.add(sun);
  scene.add(sun.target);

  let head: THREE.SpotLight | null = null;
  if (quality === 'high') {
    const H = CONFIG.weatherFx.head;
    head = new THREE.SpotLight(H.color, 0, H.rangeM, H.angle, 0.65, 1.1);
    scene.add(head, head.target);
  }
  const base = { sun: 1, hemi: 1, near: 90, far: 900, fog: new THREE.Color(), haze: 0, sunOn: 1, moon: 0 };

  // One small dusk reflection map for car paint, glass and rims.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envSky = new Sky();
  envSky.setPalette(CONFIG.sky.forest);
  const envScene = new THREE.Scene();
  envScene.add(envSky.mesh);
  // Soft boxes: long bright strips that slide over the paint and show its shape.
  const lit = (w: number, h2: number, x: number, y: number, z: number, color: number, power: number): void => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide, fog: false }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    envScene.add(p);
  };
  lit(9, 1.1, 0, 7, 2.6, 0xfff0e0, 9);
  lit(9, 0.7, 0, 7, -2.6, 0xffe0f0, 6);
  lit(12, 0.5, 0, 2.4, 9, 0xffc890, 5);
  lit(12, 0.5, 0, 2.4, -9, 0x9ab4ff, 4);
  lit(5, 1.4, 9, 3, 0, 0xffd8a8, 4);
  lit(5, 1.4, -9, 3, 0, 0xd8b0ff, 3);
  const env = pmrem.fromScene(envScene, 0.02, 1, CONFIG.render.far * 4);
  setCarEnvironment(env.texture);
  envSky.dispose();
  envScene.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== envSky.mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();

  /** Low sun and sky light from the look's own air (src/real/air.ts); back to the biome's dusk without it. */
  const realLight = (): void => {
    const real = ctx.real;
    const Q = CONFIG.real;
    sky.mesh.visible = backdrop.mesh.visible = !real;
    scene.environment = real?.env ?? null;
    scene.environmentIntensity = real ? real.sky.power : 1;
    const half = real ? Q.shadow.halfM : CONFIG.render.shadowFrustum;
    sc.left = sc.bottom = -half;
    sc.right = sc.top = half;
    sc.updateProjectionMatrix();
    sun.shadow.radius = real ? Q.shadow.radius : 1;
    sun.shadow.bias = real ? Q.shadow.bias : CONFIG.render.shadowBias;
    sun.shadow.normalBias = real ? Q.shadow.normalBias : CONFIG.render.shadowNormalBias;
    const map = real && ctx.quality === 'high' ? Q.shadow.map : CONFIG.quality[ctx.quality].shadowMap;
    if (sun.shadow.mapSize.x !== map) {
      sun.shadow.mapSize.set(map, map);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    if (!real) return;
    const A = real.air;
    base.sun = sun.intensity = Math.max(A.sun.r, A.sun.g, A.sun.b);
    sun.color.copy(A.sun).multiplyScalar(1 / base.sun);
    hemi.color.setHex(0xffffff);
    hemi.groundColor.setHex(0xc0b8c8);
    base.hemi = hemi.intensity = Q.hemi;
    base.near = A.near;
    base.far = A.far;
  };

  const ctx: RenderContext = {
    renderer,
    scene,
    camera,
    sky,
    backdrop,
    sun,
    hemi,
    head,
    real: null,
    quality,
    setQuality(name, pixels = 0) {
      const qq = CONFIG.quality[name];
      ctx.quality = name;
      setCarPaintQuality(name === 'high');
      const map = ctx.real && name === 'high' ? CONFIG.real.shadow.map : qq.shadowMap;
      const ratio = Math.min(window.devicePixelRatio || 1, pixels || qq.pixelRatioCap);
      if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
      fitPoints(renderer.domElement.height);
      const sm = sun.shadow;
      if (sm.mapSize.x !== map) {
        sm.mapSize.set(map, map);
        sm.map?.dispose();
        sm.map = null;
      }
      if (camera.far > qq.farM && !ctx.real) {
        camera.far = qq.farM;
        camera.updateProjectionMatrix();
      }
      if (scene.fog instanceof THREE.Fog) {
        base.far = Math.min(base.far, qq.fogFarM);
        scene.fog.far = base.far;
      }
    },
    setBiome(b: Biome, night = 0, weather: WeatherId = 'clear', own?: Partial<SkyColors>) {
      const W = CONFIG.weather[weather];
      const p: SkyColors = { ...CONFIG.sky[b], ...own };
      const N = CONFIG.sky.night;
      const k = Math.max(0, Math.min(1, night));
      const dark = (hex: number, f: number): number => _c.setHex(hex).multiplyScalar(1 - f * k).getHex();
      sky.setPalette({ top: dark(p.top, N.skyDark), mid: dark(p.mid, N.skyDark), horizon: dark(p.horizon, N.horizonDark), ground: dark(p.ground, N.skyDark), sun: p.sun });
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      base.hemi = p.hemiIntensity * (1 - N.lightDark * k) * W.hemi;
      hemi.intensity = base.hemi;
      sun.color.setHex(p.sunLight);
      base.sun = p.sunIntensity * (1 - N.lightDark * k) * W.sun;
      sun.intensity = base.sun;
      renderer.toneMappingExposure = p.exposure * (1 - N.exposureDark * k);
      // Fog and sky lean toward the weather's colour, so the road ends in the same grey as the sky
      const tint = new THREE.Color(W.tint).multiplyScalar(1 - 0.62 * k);
      base.fog.setHex(dark(p.fog, N.horizonDark)).lerp(tint, Math.min(1, W.haze * 1.1));
      base.haze = W.haze;
      base.sunOn = W.stars > 0 ? 0 : Math.max(0, 1 - W.haze * 1.3);
      base.moon = W.stars;
      const moon = W.stars > 0;
      backdrop.light(moon ? 0x8a9aff : p.sunLight, moon ? 0.35 : 0.95 * Math.sqrt(W.sun), p.hemiSky, 0.42, 1 - 0.5 * k, Math.max(k, W.stars));
      base.near = W.fog ? W.fog[0] : CONFIG.sky.fogNear;
      base.far = Math.min(W.fog ? W.fog[1] : Infinity, CONFIG.quality[ctx.quality].fogFarM * W.far);
      if (!(scene.fog instanceof THREE.Fog)) scene.fog = new THREE.Fog(0, 1, 100);
      realLight();
      ctx.dust(0, 0);
      sky.setFlash(0);
      if (head) head.intensity = 0;
      // Nothing is drawn far beyond where the fog closes
      camera.far = ctx.real && !W.fog ? CONFIG.real.farM : Math.min(CONFIG.quality[ctx.quality].farM, W.fog ? Math.max(360, base.far * 1.15) : Infinity);
      camera.updateProjectionMatrix();
      renderer.setClearColor(dark(p.top, N.skyDark));
    },
    shade(light: number, flash: number) {
      sun.intensity = base.sun * light;
      hemi.intensity = base.hemi * light + flash;
      sky.setFlash(flash * 0.5);
      if (ctx.real) {
        scene.environmentIntensity = ctx.real.sky.power * (0.45 + 0.55 * light);
        ctx.real.sky.flash = flash * 0.5;
      }
    },
    daylight() {
      const c = new THREE.Color().copy(hemi.color).multiplyScalar(base.hemi * 0.5).add(_c.copy(sun.color).multiplyScalar(base.sun * 0.21));
      const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
      return c.lerp(_c.setRGB(l, l, l), 0.68).multiplyScalar(1.25);
    },
    dust(k: number, color: number) {
      const f = scene.fog as THREE.Fog;
      const D = CONFIG.weatherFx.dustFog;
      // Air has the colour of the sky behind it: warm toward the sun, cool away from it
      if (ctx.real) ctx.real.sky.toward(base.fog, camera.getWorldDirection(_t));
      const thick = ctx.real?.sky.blow(k);
      f.color.copy(base.fog);
      if (k > 0) f.color.lerp(thick ?? _c.setHex(color), k);
      f.near = base.near + (Math.min(base.near, D[0]) - base.near) * k;
      f.far = base.far + (Math.min(base.far, D[1]) - base.far) * k;
      backdrop.haze(f.color, base.haze + (1 - base.haze) * k);
      sky.setWeather(f.color, base.haze + (1 - base.haze) * k * 0.96, base.sunOn * (1 - k), base.moon * (1 - k));
    },
    followShadow(x: number, y: number, z: number) {
      if (ctx.real) {
        // Wider, and further ahead of the car; moves in whole points of the map so that edges do not crawl
        const S = CONFIG.real.shadow;
        const l = ctx.real.sky.sunDir;
        camera.getWorldDirection(_t);
        const flat = Math.hypot(_t.x, _t.z) || 1;
        _t.set(x + (_t.x / flat) * S.aheadM, y, z + (_t.z / flat) * S.aheadM);
        _r.set(-l.z, 0, l.x).normalize();
        _sunDir.crossVectors(l, _r).normalize();
        const step = (S.halfM * 2) / S.map;
        const a = _t.dot(_r);
        const b = _t.dot(_sunDir);
        _t.addScaledVector(_r, Math.round(a / step) * step - a).addScaledVector(_sunDir, Math.round(b / step) * step - b);
        sun.target.position.copy(_t);
        sun.position.copy(_t).addScaledVector(l, CONFIG.render.sunDistance);
        ctx.real.u.uSharp.value.set(_t.x, _t.z, S.halfM);
        return;
      }
      sky.getSunDirection(_sunDir);
      const el = (CONFIG.sky.lightElevationDeg * Math.PI) / 180;
      const flat = Math.hypot(_sunDir.x, _sunDir.z) || 1;
      _sunDir.set((_sunDir.x / flat) * Math.cos(el), Math.sin(el), (_sunDir.z / flat) * Math.cos(el));
      const d = CONFIG.render.sunDistance;
      sun.position.set(x + _sunDir.x * d, y + _sunDir.y * d, z + _sunDir.z * d);
      sun.target.position.set(x, y, z);
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      fitPoints(renderer.domElement.height);
    },
    dispose() {
      setCarEnvironment(null);
      env.dispose();
      sky.dispose();
      backdrop.dispose();
      renderer.dispose();
    },
  };
  ctx.setBiome('forest');
  return ctx;
}
