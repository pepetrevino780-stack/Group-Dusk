// WebGLRenderer + scene + dusk lighting. Not WebGPU (CLAUDE.md section 2).
import * as THREE from 'three';
import { CONFIG, type QualityPreset } from '../config';
import type { Biome } from '../types';
import { setCarEnvironment, setCarPaintQuality } from '../car/carModel';
import { Sky } from './sky';

export interface RenderContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: Sky;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  quality: QualityPreset;
  /** Live part of a quality preset: pixel ratio, shadow map size, view distance + fog. (Anti-
   *  aliasing needs a new context: reload; tree density / shadows: next stage load.) */
  setQuality(q: QualityPreset): void;
  /** Biome sky + lights; night 0..1 darkens toward the finale's night sky. */
  setBiome(b: Biome, night?: number): void;
  /** Keep the shadow frustum centred on a point (the car). */
  followShadow(x: number, y: number, z: number): void;
  resize(): void;
  dispose(): void;
}

const _sunDir = new THREE.Vector3();
const _c = new THREE.Color();

export function createRenderContext(container: HTMLElement, quality: QualityPreset, onContextLost: () => void): RenderContext {
  const q = CONFIG.quality[quality];
  setCarPaintQuality(quality === 'high');
  const renderer = new THREE.WebGLRenderer({ antialias: q.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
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

  const ctx: RenderContext = {
    renderer,
    scene,
    camera,
    sky,
    sun,
    hemi,
    quality,
    setQuality(name) {
      const qq = CONFIG.quality[name];
      ctx.quality = name;
      setCarPaintQuality(name === 'high');
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qq.pixelRatioCap));
      const sm = sun.shadow;
      if (sm.mapSize.x !== qq.shadowMap) {
        sm.mapSize.set(qq.shadowMap, qq.shadowMap);
        sm.map?.dispose();
        sm.map = null;
      }
      if (camera.far !== qq.farM) {
        camera.far = qq.farM;
        camera.updateProjectionMatrix();
      }
      if (scene.fog instanceof THREE.Fog) scene.fog.far = qq.fogFarM;
    },
    setBiome(b: Biome, night = 0) {
      const p = CONFIG.sky[b];
      const N = CONFIG.sky.night;
      const k = Math.max(0, Math.min(1, night));
      const dark = (hex: number, f: number): number => _c.setHex(hex).multiplyScalar(1 - f * k).getHex();
      sky.setPalette({ top: dark(p.top, N.skyDark), mid: dark(p.mid, N.skyDark), horizon: dark(p.horizon, N.horizonDark), ground: dark(p.ground, N.skyDark), sun: p.sun });
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      hemi.intensity = p.hemiIntensity * (1 - N.lightDark * k);
      sun.color.setHex(p.sunLight);
      sun.intensity = p.sunIntensity * (1 - N.lightDark * k);
      renderer.toneMappingExposure = p.exposure * (1 - N.exposureDark * k);
      if (scene.fog) (scene.fog as THREE.Fog).color.setHex(dark(p.fog, N.horizonDark));
      else scene.fog = new THREE.Fog(dark(p.fog, N.horizonDark), CONFIG.sky.fogNear, CONFIG.quality[ctx.quality].fogFarM);
      renderer.setClearColor(dark(p.top, N.skyDark));
    },
    followShadow(x: number, y: number, z: number) {
      sky.getSunDirection(_sunDir);
      const d = CONFIG.render.sunDistance;
      sun.position.set(x + _sunDir.x * d, y + _sunDir.y * d, z + _sunDir.z * d);
      sun.target.position.set(x, y, z);
      sky.mesh.position.set(x, 0, z);
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    },
    dispose() {
      setCarEnvironment(null);
      env.dispose();
      sky.dispose();
      renderer.dispose();
    },
  };
  ctx.setBiome('forest');
  return ctx;
}
