// Pictures of the player's own car with a clear background: from the side with spinning wheels (Career), and parked,
// three-quarter from the front (loading screen of a map whose road does not stand yet). Drawn once into a small texture and
// turned into a canvas; the game view is not touched.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { getCarDef, rideHeight } from '../car/carDefs';
import { CarVisual } from '../car/carVisual';
import type { Biome, CarId, CarLook } from '../types';

/** The film curve the game view uses (ACES, as in three.js), then sRGB. In and out: 0..1 colour. */
function film(r: number, g: number, b: number, exposure: number, out: Uint8ClampedArray, o: number): void {
  const k = exposure / 0.6;
  const x = (0.59719 * r + 0.35458 * g + 0.04823 * b) * k;
  const y = (0.076 * r + 0.90834 * g + 0.01566 * b) * k;
  const z = (0.0284 * r + 0.13383 * g + 0.83777 * b) * k;
  const f = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const [p, q, s] = [f(x), f(y), f(z)];
  const srgb = (v: number): number => 255 * (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);
  out[o] = srgb(1.60475 * p - 0.53108 * q - 0.07367 * s);
  out[o + 1] = srgb(-0.10208 * p + 1.10813 * q - 0.00605 * s);
  out[o + 2] = srgb(-0.00327 * p - 0.07276 * q + 1.07602 * s);
}

export function carShot(renderer: THREE.WebGLRenderer, carId: CarId, look: CarLook, biome: Biome, w = 640, h = 256, parked = false): HTMLCanvasElement | null {
  const scene = new THREE.Scene();
  const sky = CONFIG.sky[biome];
  scene.add(new THREE.HemisphereLight(sky.hemiSky, sky.hemiGround, 1.9));
  const sun = new THREE.DirectionalLight(sky.sunLight, 3.2);
  sun.position.set(5, 3.4, 4);
  const rim = new THREE.DirectionalLight(sky.horizon, 2.2);
  rim.position.set(-5, 2.5, -4);
  scene.add(sun, rim);
  const car = new CarVisual(carId, look);
  scene.add(car.root);
  const def = getCarDef(carId);
  const d = def.cfg.dims;
  const tall = rideHeight(def) - CONFIG.challenge.rideHeightM; // the truck stands higher
  const cam = new THREE.PerspectiveCamera(16, w / h, 1, 60);
  const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const prev = renderer.getRenderTarget();
  const clear = new THREE.Color();
  renderer.getClearColor(clear);
  const alpha = renderer.getClearAlpha();
  try {
    if (!g) return null;
    // Nose toward the left front, as in the film that follows
    const nose = (CONFIG.homeView.noseDeg * Math.PI) / 180;
    if (parked) {
      cam.position.set(Math.cos(nose) * 13, 1.5, Math.sin(nose) * 13);
      sun.position.set(6, 5, 5);
    } else cam.position.set(3.4, 1.15, 15.5);
    cam.lookAt(0, -0.02 + tall * 0.6, 0);
    // Fit the car's length into the picture.
    const half = parked ? d.hx * Math.sin(nose) + d.hz * Math.cos(nose) + 0.3 : Math.hypot(d.hx + 0.25, 0.4);
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan((half * 1.14 * (1 + tall * 0.5)) / (w / h) / cam.position.length()));
    cam.updateProjectionMatrix();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    // Several wheel angles on top of each other: rims in motion.
    const N = parked ? 1 : 5;
    const sum = new Float32Array(w * h * 4);
    const buf = new Uint16Array(w * h * 4);
    for (let k = 0; k < N; k++) {
      car.setWheelPose(parked ? 0.28 : 0, (k / N) * 0.36);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, buf);
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i] ?? 0;
        if (v !== 0) sum[i] = (sum[i] ?? 0) + THREE.DataUtils.fromHalfFloat(v) / N;
      }
    }
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = Math.min(1, sum[i + 3] ?? 0);
        if (a <= 0.004) continue;
        const o = ((h - 1 - y) * w + x) * 4;
        film((sum[i] ?? 0) / a, (sum[i + 1] ?? 0) / a, (sum[i + 2] ?? 0) / a, sky.exposure, img.data, o);
        img.data[o + 3] = a * 255;
      }
    }
    g.putImageData(img, 0, 0);
    return canvas;
  } catch {
    return null; // a missing picture must never stop a race
  } finally {
    renderer.setRenderTarget(prev);
    renderer.setClearColor(clear, alpha);
    target.dispose();
    car.dispose();
  }
}
