// Racing in a pack: which side to pass on, when to follow, and keeping cars side by side apart.
// Pure numbers (no Three / Rapier), deterministic, no allocation per tick.
import { CONFIG } from '../../config';

const K = CONFIG.pack;

/** One car as the pack sees it. */
export interface PackCar {
  /** Distance along the stage, unwrapped (m). */
  u: number;
  /** Offset from the centre line (m, + = right). */
  lat: number;
  speed: number;
}

export interface PackMove {
  /** Wanted sideways shift from the car's own racing line (m, + = right). */
  shift: number;
  /** Speed limit while stuck behind someone (m/s). */
  cap: number;
}

/** Decide for cars[me]. lineOff: racing line offset here; half: half the road width; curv: the
 *  tightest curvature just ahead (1/m, + = left). Nobody dives past in a tight corner, and side by
 *  side the car on the outside gives way. */
export function packMove(cars: readonly PackCar[], me: number, lineOff: number, half: number, out: PackMove, curv = 0): PackMove {
  out.shift = 0;
  out.cap = Infinity;
  const a = cars[me];
  if (!a) return out;
  const room = Math.max(0, half - K.edgeM);
  let gap = Infinity;
  let ahead: PackCar | null = null;
  let push = 0;
  const tight = Math.min(1, Math.abs(curv) / K.tightCurv);
  const outside = Math.sign(curv);
  for (let i = 0; i < cars.length; i++) {
    const b = cars[i];
    if (!b || i === me) continue;
    const du = b.u - a.u;
    const dl = b.lat - a.lat;
    if (Math.abs(du) < K.besideM) {
      // Side by side: give each other space.
      if (Math.abs(dl) < K.clearM) push -= (dl === 0 ? (i < me ? -1 : 1) : Math.sign(dl)) * (K.clearM - Math.abs(dl)) * K.pushK;
      if (tight > 0.3 && Math.abs(dl) < K.clearM * 1.2 && Math.sign(-dl) === outside) out.cap = Math.min(out.cap, Math.max(K.minCap, b.speed * K.yieldMul));
      continue;
    }
    const reach = K.lookM + Math.max(0, a.speed - b.speed) * K.lookS;
    if (du > 0 && du < reach && du < gap && Math.abs(b.lat - lineOff) < K.clearM) {
      gap = du;
      ahead = b;
    }
  }
  if (ahead) {
    const left = ahead.lat - K.clearM;
    const right = ahead.lat + K.clearM;
    const canL = left >= -room;
    const canR = right <= room;
    if (tight < K.noPassTight && (canL || canR)) {
      const goL = canL && (!canR || Math.abs(left - a.lat) < Math.abs(right - a.lat));
      out.shift = (goL ? left : right) - lineOff;
    }
    // Not clear of its bumper yet: do not drive into it.
    if (gap < K.followM && Math.abs(ahead.lat - a.lat) < K.bodyM) out.cap = Math.min(out.cap, Math.max(K.minCap, ahead.speed * (gap < K.followM * 0.6 ? K.easeOff : 1)));
  }
  let shift = out.shift + push;
  if (Math.sign(shift) === outside) shift *= 1 - K.outsideHold * tight;
  const lat = Math.max(-room, Math.min(room, lineOff + shift));
  out.shift = lat - lineOff;
  return out;
}

/** Is cars[me] close enough behind another car for a tow? */
export function inTow(cars: readonly PackCar[], me: number): boolean {
  const D = CONFIG.draft;
  const a = cars[me];
  if (!a || a.speed <= D.minSpeed) return false;
  for (let i = 0; i < cars.length; i++) {
    const b = cars[i];
    if (!b || i === me) continue;
    const du = b.u - a.u;
    if (du > D.minM && du < D.maxM && Math.abs(b.lat - a.lat) < D.widthM && b.speed > D.minSpeed * 0.7) return true;
  }
  return false;
}

/** The car whose slipstream matters to cars[me]: the nearest one giving a tow, else the nearest one in front that
 *  it could tuck in behind (hint 0..1). car = -1: none. */
export function findTow(cars: readonly PackCar[], me: number, out: { car: number; on: boolean; hint: number }): void {
  const D = CONFIG.draft;
  const F = CONFIG.draftFx;
  out.car = -1;
  out.on = false;
  out.hint = 0;
  const a = cars[me];
  if (!a || a.speed <= D.minSpeed) return;
  let near = Infinity;
  for (let i = 0; i < cars.length; i++) {
    const b = cars[i];
    if (!b || i === me || b.speed <= D.minSpeed * 0.7) continue;
    const du = b.u - a.u;
    const side = Math.abs(b.lat - a.lat);
    if (du <= D.minM || du >= F.hintM || side >= F.hintWideM) continue;
    const on = du < D.maxM && side < D.widthM;
    if (on === out.on ? du >= near : out.on) continue;
    near = du;
    out.car = i;
    out.on = on;
    const far = du > D.maxM ? (F.hintM - du) / (F.hintM - D.maxM) : 1;
    out.hint = on ? 1 : far * Math.min(1, (F.hintWideM - side) / (F.hintWideM - D.widthM));
  }
}

/** Metres to the nearest car in front of and behind cars[me], along the road. */
export function gaps(cars: readonly PackCar[], me: number, out: { ahead: number; behind: number }): void {
  out.ahead = Infinity;
  out.behind = Infinity;
  const a = cars[me];
  if (!a) return;
  for (let i = 0; i < cars.length; i++) {
    const b = cars[i];
    if (!b || i === me || b.u < -1e5) continue;
    const du = b.u - a.u;
    if (du > 0) out.ahead = Math.min(out.ahead, du);
    else out.behind = Math.min(out.behind, -du);
  }
}

/** Slipstream level after one tick. */
export function draftStep(level: number, tow: boolean, dt: number): number {
  const D = CONFIG.draft;
  return Math.max(0, Math.min(1, level + (tow ? D.rise : -D.fall) * dt));
}

/** Extra sideways shift of a car covering its line against the one behind (m). wanted: the shift it
 *  already has; it never defends in tight corners, nor when busy with a car of its own. */
export function defend(car: PackCar, behind: PackCar, lineOff: number, half: number, wanted: number, aggression: number, curv: number): number {
  const gap = car.u - behind.u;
  if (gap < K.defendM[0] || gap > K.defendM[1] || Math.abs(curv) > K.tightCurv * 0.5 || Math.abs(wanted) > 0.2 || behind.speed < car.speed - 1) return wanted;
  const room = Math.max(0, half - K.edgeM);
  const max = K.defendMax * aggression;
  const move = Math.max(-max, Math.min(max, behind.lat - (lineOff + wanted)));
  return Math.max(-room, Math.min(room, lineOff + wanted + move)) - lineOff;
}

/** Catch-up boost 0..1 for a car this far behind the leader. */
export function catchUp(behindM: number): number {
  const C = CONFIG.catchUp;
  return Math.max(0, Math.min(1, (behindM - C.freeM) / (C.fullM - C.freeM)));
}

/** Keeps the pack together: cars far in front ease off, cars far behind push a little. */
export function rubberBand(aheadM: number): number {
  const m = Math.abs(aheadM) - K.rubberFreeM;
  if (m <= 0) return 1;
  const f = Math.min(1, m / K.rubberFullM);
  return aheadM > 0 ? 1 - f * K.rubberSlow : 1 + f * K.rubberFast;
}
