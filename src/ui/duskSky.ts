// The evening sky behind the garage and the driver page.
import * as THREE from 'three';

export function duskSky(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1a1030');
    grad.addColorStop(0.45, '#5b2a6e');
    grad.addColorStop(0.75, '#e8604c');
    grad.addColorStop(1, '#ffb04a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
