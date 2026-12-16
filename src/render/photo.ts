// Photo mode capture (section 13.8): render a frame, draw the watermark over it in a second
// pass (orthographic overlay, no clear), then read the canvas with renderer.domElement.toBlob()
// in the same task, before the browser presents and clears the drawing buffer (no
// preserveDrawingBuffer needed). The overlay owns a texture/material/geometry: dispose().
import * as THREE from 'three';
import { CONFIG } from '../config';

const P = CONFIG.photo;
const MARK_W = 512;
const MARK_H = 112;

export class PhotoCapture {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  private readonly geo = new THREE.PlaneGeometry(1, 1);
  private readonly tex: THREE.CanvasTexture;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly mark: THREE.Mesh;

  constructor() {
    const c = document.createElement('canvas');
    c.width = MARK_W;
    c.height = MARK_H;
    drawMark(c);
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: P.opacity, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    this.mark = new THREE.Mesh(this.geo, this.mat);
    this.scene.add(this.mark);
  }

  /** Render scene + watermark and encode the canvas as PNG (null if the browser refuses). */
  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<Blob | null> {
    const canvas = renderer.domElement;
    const w = canvas.width;
    const h = canvas.height;
    renderer.render(scene, camera);
    // Overlay in drawing-buffer pixels (setViewport works in CSS pixels; the camera does not care).
    this.cam.left = 0;
    this.cam.right = w;
    this.cam.top = h;
    this.cam.bottom = 0;
    this.cam.updateProjectionMatrix();
    const mh = h * P.watermarkHeightFrac;
    const mw = (mh * MARK_W) / MARK_H;
    const m = h * P.marginFrac;
    this.mark.scale.set(mw, mh, 1);
    this.mark.position.set(w - m - mw / 2, m + mh / 2, 0);
    const auto = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(this.scene, this.cam);
    renderer.autoClear = auto;
    renderer.shadowMap.autoUpdate = shadows;
    return new Promise((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), 'image/png');
      } catch {
        resolve(null); // e.g. a tainted canvas: never here (no cross-origin textures), but safe
      }
    });
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}

/** Sun disc with horizon stripes + the game name (our own mark, no third-party logos). */
function drawMark(c: HTMLCanvasElement): void {
  const g = c.getContext('2d');
  if (!g) return;
  const h = c.height;
  const r = h * 0.36;
  const cx = r + 8;
  const cy = h / 2;
  const grad = g.createLinearGradient(0, cy - r, 0, cy + r);
  grad.addColorStop(0, '#ffd166');
  grad.addColorStop(1, '#ff5e9c');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  // Horizon stripes cut through the lower half of the sun.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 4; i++) g.fillRect(cx - r, cy + r * (0.12 + i * 0.22), r * 2, r * (0.05 + i * 0.03));
  g.globalCompositeOperation = 'source-over';
  g.font = `${Math.round(h * 0.42)}px 'Russo One', system-ui, sans-serif`;
  g.textBaseline = 'middle';
  g.lineWidth = h * 0.08;
  g.strokeStyle = '#2b1055';
  g.strokeText(P.watermark, cx + r + 14, cy + 2);
  g.fillStyle = '#fff4e0';
  g.fillText(P.watermark, cx + r + 14, cy + 2);
}

/** Save a blob as a file (anchor with download attribute). */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
