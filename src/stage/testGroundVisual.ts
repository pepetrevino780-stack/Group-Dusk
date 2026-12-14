// Visuals for the phase-2 driving playground (built from the same data as the colliders).
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { TestGround } from './testGround';

export interface Disposable {
  dispose(): void;
}

function gridTexture(): THREE.CanvasTexture {
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  g.fillStyle = '#6b3a5c';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = '#8a4a6e';
  g.lineWidth = 4;
  g.strokeRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTestGroundVisual(scene: THREE.Scene, ground: TestGround): Disposable {
  const g = CONFIG.testGround;
  const group = new THREE.Group();
  const tex = gridTexture();
  tex.repeat.set(g.size / 8, g.size / 8);
  const floorMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(g.size, g.size), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const rampMat = new THREE.MeshStandardMaterial({ color: 0xffb04a, flatShading: true });
  const geos: THREE.BufferGeometry[] = [floor.geometry];
  for (const w of ground.wedges) {
    const p = w.points;
    // faces: bottom (0,1,3,2), slope (0,1,5,4), back (2,3,5,4), sides (0,2,4) (1,5,3)
    const idx = [0, 2, 1, 1, 2, 3, 0, 1, 5, 0, 5, 4, 2, 4, 5, 2, 5, 3, 0, 4, 2, 1, 3, 5];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p.slice(), 3));
    geo.setIndex(idx);
    const ng = geo.toNonIndexed();
    ng.computeVertexNormals();
    geo.dispose();
    const m = new THREE.Mesh(ng, rampMat);
    m.castShadow = m.receiveShadow = true;
    m.material.side = THREE.DoubleSide;
    group.add(m);
    geos.push(ng);
  }
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2b1055, flatShading: true });
  for (const w of g.walls) {
    const geo = new THREE.BoxGeometry(w.hx * 2, w.hy * 2, w.hz * 2);
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set(w.x, w.hy, w.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    geos.push(geo);
  }
  scene.add(group);
  return {
    dispose() {
      scene.remove(group);
      for (const geo of geos) geo.dispose();
      floorMat.dispose();
      rampMat.dispose();
      wallMat.dispose();
      tex.dispose();
    },
  };
}
