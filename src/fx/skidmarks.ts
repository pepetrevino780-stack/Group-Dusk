// Persistent skidmarks: ONE ring-buffer mesh (max CONFIG.skid.maxQuads quads), alpha by slip.
// Fed from the fixed tick (physics contact points); cleared on restart.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';

const K = CONFIG.skid;

export class Skidmarks {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private next = 0;
  private count = 0;
  /** Last point per wheel (x,y,z) and whether a strip is active. */
  private readonly last = new Float32Array(12);
  private readonly lastSide = new Float32Array(12);
  private readonly active = [false, false, false, false];
  private readonly baseColor = new THREE.Color(K.color);
  private readonly snowColor = new THREE.Color(K.snowColor);
  private readonly mudColor = new THREE.Color(K.mudColor);
  private readonly sandColor = new THREE.Color(K.sandColor);

  constructor(scene: THREE.Scene) {
    const n = K.maxQuads;
    this.pos = new Float32Array(n * 4 * 3);
    this.col = new Float32Array(n * 4 * 4);
    const idx = new Uint32Array(n * 6);
    for (let q = 0; q < n; q++) {
      const v = q * 4;
      idx.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], q * 6);
    }
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('color', this.colAttr);
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: true,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  /** Called once per fixed tick after the physics step. */
  update(v: Vehicle): void {
    for (let i = 0; i < 4; i++) {
      const slip = v.wheelSlip[i] ?? 0;
      const ground = v.wheelGround[i] ?? 'gravel';
      // Soft ground keeps a rut even from a rolling wheel.
      const rut = v.wheelOffroad[i] ? 0 : K.rut[ground] * Math.min(1, Math.abs(v.speed) / 12);
      if (!v.wheelContact[i] || (slip < K.minSlip && rut < 0.05)) {
        this.active[i] = false;
        continue;
      }
      const x = v.wheelContactPos[i * 3] ?? 0;
      const y = (v.wheelContactPos[i * 3 + 1] ?? 0) + K.lift;
      const z = v.wheelContactPos[i * 3 + 2] ?? 0;
      const i3 = i * 3;
      if (!this.active[i]) {
        this.active[i] = true;
        this.last[i3] = x;
        this.last[i3 + 1] = y;
        this.last[i3 + 2] = z;
        this.lastSide[i3] = 0;
        this.lastSide[i3 + 1] = 0;
        this.lastSide[i3 + 2] = 0;
        continue;
      }
      const dx = x - (this.last[i3] ?? 0);
      const dz = z - (this.last[i3 + 2] ?? 0);
      const d = Math.hypot(dx, dz);
      if (d < K.minSegment) continue;
      if (d > K.maxSegment) {
        // teleport / respawn: start a new strip
        this.last[i3] = x;
        this.last[i3 + 1] = y;
        this.last[i3 + 2] = z;
        continue;
      }
      // side vector perpendicular to the segment, on the ground plane
      const sx = (-dz / d) * K.width * 0.5;
      const sz = (dx / d) * K.width * 0.5;
      const alpha = Math.max(rut, Math.min(1, Math.max(0, slip - K.minSlip) / (K.slipForFull - K.minSlip))) * K.maxAlpha;
      const color = ground === 'snow' || ground === 'ice' ? this.snowColor : ground === 'mud' ? this.mudColor : ground === 'sand' ? this.sandColor : this.baseColor;
      const hasPrevSide = (this.lastSide[i3] ?? 0) !== 0 || (this.lastSide[i3 + 2] ?? 0) !== 0;
      this.addQuad(
        this.last[i3] ?? 0, this.last[i3 + 1] ?? 0, this.last[i3 + 2] ?? 0,
        hasPrevSide ? (this.lastSide[i3] ?? 0) : sx, hasPrevSide ? (this.lastSide[i3 + 2] ?? 0) : sz,
        x, y, z, sx, sz, color, alpha,
      );
      this.last[i3] = x;
      this.last[i3 + 1] = y;
      this.last[i3 + 2] = z;
      this.lastSide[i3] = sx;
      this.lastSide[i3 + 2] = sz;
    }
  }

  private addQuad(
    ax: number, ay: number, az: number, asx: number, asz: number,
    bx: number, by: number, bz: number, bsx: number, bsz: number,
    color: THREE.Color, alpha: number,
  ): void {
    const q = this.next;
    this.next = (this.next + 1) % K.maxQuads;
    if (this.count < K.maxQuads) this.count++;
    const p = q * 12;
    const P = this.pos;
    P[p] = ax - asx; P[p + 1] = ay; P[p + 2] = az - asz;
    P[p + 3] = ax + asx; P[p + 4] = ay; P[p + 5] = az + asz;
    P[p + 6] = bx - bsx; P[p + 7] = by; P[p + 8] = bz - bsz;
    P[p + 9] = bx + bsx; P[p + 10] = by; P[p + 11] = bz + bsz;
    const c = q * 16;
    for (let k = 0; k < 4; k++) {
      this.col[c + k * 4] = color.r;
      this.col[c + k * 4 + 1] = color.g;
      this.col[c + k * 4 + 2] = color.b;
      this.col[c + k * 4 + 3] = alpha;
    }
    this.posAttr.addUpdateRange(p, 12);
    this.colAttr.addUpdateRange(c, 16);
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.geo.setDrawRange(0, this.count * 6);
  }

  clear(): void {
    this.next = 0;
    this.count = 0;
    this.active.fill(false);
    this.col.fill(0);
    this.colAttr.clearUpdateRanges();
    this.colAttr.needsUpdate = true;
    this.geo.setDrawRange(0, 0);
  }

  get quadCount(): number {
    return this.count;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
