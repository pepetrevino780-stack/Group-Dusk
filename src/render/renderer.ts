// WebGLRenderer + scene + dusk lighting. Not WebGPU (CLAUDE.md section 2).
import * as THREE from 'three';
import { CONFIG, type QualityPreset } from '../config';
import type { Biome } from '../types';
import { Sky } from './sky';

export interface RenderContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: Sky;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  quality: QualityPreset;
  setBiome(b: Biome): void;
  /** Keep the shadow frustum centred on a point (the car). */
  followShadow(x: number, y: number, z: number): void;
  resize(): void;
  dispose(): void;
}

const _sunDir = new THREE.Vector3();

export function createRenderContext(container: HTMLElement, quality: QualityPreset, onContextLost: () => void): RenderContext {
  const q = CONFIG.quality[quality];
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
  const camera = new THREE.PerspectiveCamera(CONFIG.camera.fovMin, window.innerWidth / window.innerHeight, CONFIG.render.near, CONFIG.render.far);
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

  const ctx: RenderContext = {
    renderer,
    scene,
    camera,
    sky,
    sun,
    hemi,
    quality,
    setBiome(b: Biome) {
      const p = CONFIG.sky[b];
      sky.setPalette(p);
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      hemi.intensity = p.hemiIntensity;
      sun.color.setHex(p.sunLight);
      sun.intensity = p.sunIntensity;
      renderer.toneMappingExposure = p.exposure;
      scene.fog = new THREE.Fog(p.fog, CONFIG.sky.fogNear, CONFIG.sky.fogFar);
      renderer.setClearColor(p.top);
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
      sky.dispose();
      renderer.dispose();
    },
  };
  ctx.setBiome('forest');
  return ctx;
}
