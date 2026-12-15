// Ghost record / encode / decode / sample (CLAUDE.md section 13.5). Pure: no Three.js / DOM.
//
// Binary (little endian): Uint16 header length, header JSON (UTF-8), Uint32 sample count, then
// count * 7 Float32 (px py pz qx qy qz qw), then count * Int8 steer (-127..127). Base64 for storage.
import { CONFIG } from '../config';
import { base64ToBytes, bytesToBase64 } from '../core/base64';
import type { CarSetup } from '../types';

export interface GhostHeader {
  v: 1;
  physicsVersion: number;
  stageId: string;
  totalMs: number;
  splitsMs: number[];
  setup: CarSetup;
  name: string;
  sampleHz: number;
}

export interface Ghost {
  header: GhostHeader;
  count: number;
  /** count * 7 floats: px py pz qx qy qz qw */
  data: Float32Array;
  /** steer per sample, -1..1 */
  steer: Float32Array;
  /** true when recorded with another physics version: plays back, time marked "legacy". */
  legacy: boolean;
}

const STRIDE = 7;

/** Fixed-capacity recorder (preallocated; push() never allocates). */
export class GhostRecorder {
  readonly capacity: number;
  readonly data: Float32Array;
  readonly steer: Int8Array;
  count = 0;

  constructor(capacity = CONFIG.ghost.sampleHz * CONFIG.ghost.maxSeconds) {
    this.capacity = capacity;
    this.data = new Float32Array(capacity * STRIDE);
    this.steer = new Int8Array(capacity);
  }

  reset(): void {
    this.count = 0;
  }

  /** Copy another recorder's samples (best-lap ghost); no allocation. */
  copyFrom(o: GhostRecorder): void {
    const n = Math.min(o.count, this.capacity);
    this.data.set(o.data.subarray(0, n * STRIDE));
    this.steer.set(o.steer.subarray(0, n));
    this.count = n;
  }

  /** Returns false when full (recording simply stops). */
  push(px: number, py: number, pz: number, qx: number, qy: number, qz: number, qw: number, steer: number): boolean {
    if (this.count >= this.capacity) return false;
    const o = this.count * STRIDE;
    const d = this.data;
    d[o] = px;
    d[o + 1] = py;
    d[o + 2] = pz;
    d[o + 3] = qx;
    d[o + 4] = qy;
    d[o + 5] = qz;
    d[o + 6] = qw;
    this.steer[this.count] = Math.max(-127, Math.min(127, Math.round(steer * 127)));
    this.count++;
    return true;
  }
}

export function encodeGhost(header: GhostHeader, rec: { count: number; data: Float32Array; steer: Int8Array }): string {
  const json = new TextEncoder().encode(JSON.stringify(header));
  if (json.length > 0xffff) throw new Error('ghost header too large');
  const n = rec.count;
  const size = 2 + json.length + 4 + n * STRIDE * 4 + n;
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let o = 0;
  dv.setUint16(o, json.length, true);
  o += 2;
  bytes.set(json, o);
  o += json.length;
  dv.setUint32(o, n, true);
  o += 4;
  for (let i = 0; i < n * STRIDE; i++) {
    dv.setFloat32(o, rec.data[i] ?? 0, true);
    o += 4;
  }
  for (let i = 0; i < n; i++) dv.setInt8(o++, rec.steer[i] ?? 0);
  return bytesToBase64(bytes);
}

function isHeader(x: unknown): x is GhostHeader {
  if (typeof x !== 'object' || x === null) return false;
  const h = x as Record<string, unknown>;
  return (
    h.v === 1 &&
    typeof h.physicsVersion === 'number' &&
    typeof h.stageId === 'string' &&
    typeof h.totalMs === 'number' &&
    Array.isArray(h.splitsMs) &&
    h.splitsMs.every((v) => typeof v === 'number') &&
    typeof h.setup === 'object' &&
    h.setup !== null &&
    typeof h.name === 'string' &&
    typeof h.sampleHz === 'number' &&
    h.sampleHz > 0
  );
}

/** Never throws: corrupt / foreign data -> null. */
export function decodeGhost(b64: string): Ghost | null {
  try {
    const bytes = base64ToBytes(b64);
    if (!bytes || bytes.length < 6) return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = 0;
    const hl = dv.getUint16(o, true);
    o += 2;
    if (o + hl + 4 > bytes.length) return null;
    const header: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(o, o + hl)));
    if (!isHeader(header)) return null;
    o += hl;
    const n = dv.getUint32(o, true);
    o += 4;
    if (o + n * STRIDE * 4 + n !== bytes.length) return null;
    const data = new Float32Array(n * STRIDE);
    for (let i = 0; i < n * STRIDE; i++) {
      data[i] = dv.getFloat32(o, true);
      o += 4;
    }
    const steer = new Float32Array(n);
    for (let i = 0; i < n; i++) steer[i] = dv.getInt8(o++) / 127;
    return { header, count: n, data, steer, legacy: header.physicsVersion !== CONFIG.physics.version };
  } catch {
    return null;
  }
}

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  steer: number;
}

export function makeGhostPose(): GhostPose {
  return { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, steer: 0 };
}

/**
 * Pose at time t (s since start): samples found by t * sampleHz, position lerp, quaternion slerp.
 * Clamps to the last sample. Writes into `out` (no allocation).
 */
export function sampleGhost(g: Ghost, t: number, out: GhostPose): GhostPose {
  const n = g.count;
  if (n === 0) return out;
  const f = Math.max(0, t * g.header.sampleHz);
  let i = Math.floor(f);
  let a = f - i;
  if (i >= n - 1) {
    i = n - 1;
    a = 0;
  }
  const j = Math.min(n - 1, i + 1);
  const d = g.data;
  const o = i * STRIDE;
  const p = j * STRIDE;
  out.x = lerp(d[o] ?? 0, d[p] ?? 0, a);
  out.y = lerp(d[o + 1] ?? 0, d[p + 1] ?? 0, a);
  out.z = lerp(d[o + 2] ?? 0, d[p + 2] ?? 0, a);
  slerpInto(d[o + 3] ?? 0, d[o + 4] ?? 0, d[o + 5] ?? 0, d[o + 6] ?? 1, d[p + 3] ?? 0, d[p + 4] ?? 0, d[p + 5] ?? 0, d[p + 6] ?? 1, a, out);
  out.steer = lerp(g.steer[i] ?? 0, g.steer[j] ?? 0, a);
  return out;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Spherical lerp of two unit quaternions (same maths as THREE.Quaternion.slerp). */
export function slerpInto(ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number, t: number, out: GhostPose): void {
  let cos = ax * bx + ay * by + az * bz + aw * bw;
  if (cos < 0) {
    cos = -cos;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  let k0 = 1 - t;
  let k1 = t;
  if (cos < 0.9995) {
    const ang = Math.acos(cos);
    const sin = Math.sin(ang);
    k0 = Math.sin((1 - t) * ang) / sin;
    k1 = Math.sin(t * ang) / sin;
  }
  let x = ax * k0 + bx * k1;
  let y = ay * k0 + by * k1;
  let z = az * k0 + bz * k1;
  let w = aw * k0 + bw * k1;
  const len = Math.hypot(x, y, z, w) || 1;
  x /= len;
  y /= len;
  z /= len;
  w /= len;
  out.qx = x;
  out.qy = y;
  out.qz = z;
  out.qw = w;
}

/** Approximate stored size of an encoded ghost (bytes of its base64 string). */
export function ghostBytes(b64: string): number {
  return b64.length;
}
