// The slipstream you can see follows the tow the car really gets.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { SlipstreamFx, type TowView } from '../src/fx/slipstream';
import { findTow, inTow, type PackCar } from '../src/game/ai/pack';

const D = CONFIG.draft;
const car = (u: number, lat: number, speed = 40): PackCar => ({ u, lat, speed }) as PackCar;
const find = (cars: PackCar[]): { car: number; on: boolean; hint: number } => {
  const out = { car: -1, on: false, hint: 0 };
  findTow(cars, 0, out);
  return out;
};

describe('whose slipstream', () => {
  it('says "on" exactly when the rule for the rivals does', () => {
    for (let du = -10; du <= 60; du += 1.5) for (let side = -8; side <= 8; side += 0.5) {
      const cars = [car(100, 0), car(100 + du, side)];
      expect(find(cars).on, `${du} ${side}`).toBe(inTow(cars, 0));
    }
    expect(find([car(100, 0, D.minSpeed - 1), car(110, 0)]).car).toBe(-1);
  });

  it('takes the nearest car that tows, before a nearer one that does not', () => {
    expect(find([car(100, 0), car(125, 0.5), car(115, 0)])).toMatchObject({ car: 2, on: true, hint: 1 });
    expect(find([car(100, 0), car(108, 4), car(120, 0)])).toMatchObject({ car: 2, on: true });
    expect(find([car(100, 0), car(120, 0), car(108, 4)])).toMatchObject({ car: 1, on: true });
  });

  it('hints at a car within reach, more the nearer its line is, and at nothing behind or far away', () => {
    const near = find([car(100, 0), car(115, 3)]);
    const wide = find([car(100, 0), car(115, 5)]);
    expect(near.on).toBe(false);
    expect(near.hint).toBeGreaterThan(wide.hint);
    expect(wide.hint).toBeGreaterThan(0);
    expect(find([car(100, 0), car(115, 9)]).car).toBe(-1);
    expect(find([car(100, 0), car(80, 0)]).car).toBe(-1);
    expect(find([car(100, 0), car(100 + CONFIG.draftFx.hintM + 1, 0)]).car).toBe(-1);
    expect(find([car(100, 0), car(-1e6, 0)]).car).toBe(-1); // ghosts and finished cars
  });
});

describe('the air you see', () => {
  const STEP = 1 / 60;
  const rig = (calm = false) => {
    const fx = new SlipstreamFx(new THREE.Scene(), 1);
    fx.calm = calm;
    const [lead, me] = [new THREE.Object3D(), new THREE.Object3D()];
    lead.position.set(14, 0, 0);
    const w: TowView = { lead, leadHalfLen: 2, me, meHalfLen: 2, vel: new THREE.Vector3(40, 0, 0), level: 0, hint: 0, boost: 0 };
    const get = (k: string): number => (fx.mesh.material as THREE.ShaderMaterial).uniforms[k]?.value as number;
    /** Drives on; returns how many boosts began and the biggest change of what is drawn from one frame to the next. */
    const run = (s: number, each: (t: number) => void = () => {}): { kicks: number; jump: number } => {
      let [kicks, jump] = [0, 0];
      let was = [get('uGain'), get('uOwn'), get('uShow')];
      for (let t = 0; t < s * 60; t++) {
        each(t * STEP);
        if (fx.update(STEP, w)) kicks++;
        const now = [get('uGain'), get('uOwn'), get('uShow')];
        now.forEach((v, i) => (jump = Math.max(jump, Math.abs(v - (was[i] ?? 0)))));
        was = now;
      }
      return { kicks, jump };
    };
    /** The tow as the race changes it: up while behind the car, down when out of it. */
    const tow = (on: boolean) => (): void => {
      w.level = Math.max(0, Math.min(1, w.level + (on ? D.rise : -D.fall) * STEP));
      w.hint = on ? 1 : Math.max(0, w.hint - STEP * 2);
    };
    const v3 = (k: string): THREE.Vector3 => (fx.mesh.material as THREE.ShaderMaterial).uniforms[k]?.value as THREE.Vector3;
    return { fx, w, run, get, tow, v3 };
  };

  it('goes through its stages: detect, build, active, exit, gone', () => {
    const { fx, w, run, get, tow } = rig();
    run(0.5);
    expect([fx.stage, fx.mesh.visible]).toEqual(['off', false]);
    w.hint = 0.8;
    run(1);
    expect([fx.stage, fx.mesh.visible]).toEqual(['detect', true]);
    const [faint, short] = [get('uGain'), get('uReach')];
    expect(short).toBeLessThan(get('uDist')); // the lines stay near the car ahead
    run(0.35, tow(true));
    expect(fx.stage).toBe('build');
    run(1, tow(true));
    expect(fx.stage).toBe('active');
    expect(get('uGain')).toBeGreaterThan(faint * 1.6);
    expect(get('uReach')).toBeGreaterThan(get('uDist') + 3); // round the player's car and behind it
    w.lead = null;
    run(0.3, tow(false));
    expect(fx.stage).toBe('exit');
    expect(fx.mesh.visible).toBe(true); // it flows out, it is not switched off
    expect(get('uFrom')).toBeGreaterThan(1); // the source dries up first
    run(1.5, tow(false));
    expect([fx.stage, fx.mesh.visible]).toEqual(['off', false]);
  });

  it('never jumps: in, out, in again, the car ahead lost at once', () => {
    const { w, run, tow } = rig();
    const lead = w.lead;
    let worst = 0;
    for (const [on, s] of [[true, 0.4], [false, 0.2], [true, 2], [false, 0.5], [true, 0.3], [false, 2]] as const) {
      w.lead = on ? lead : null;
      worst = Math.max(worst, run(s, tow(on)).jump);
    }
    expect(worst).toBeLessThan(0.06);
  });

  it('shows no more than the tow the car has, and follows it within a second', () => {
    const { fx, w, run, tow } = rig();
    for (let k = 0; k < 90; k++) {
      run(STEP, tow(true));
      expect(fx.show).toBeLessThanOrEqual(w.level + 1e-6);
    }
    expect(fx.show).toBeGreaterThan(0.95);
    run(1, tow(false));
    expect(fx.show).toBe(0);
  });

  it('a boost bursts once when it comes on, and again only after a rest', () => {
    const { fx, w, run } = rig();
    w.lead = null;
    expect(run(1).kicks).toBe(0);
    w.boost = 0.3;
    expect(run(0.1).kicks).toBe(1);
    expect(fx.punch).toBeGreaterThan(0.8);
    expect(fx.mesh.visible).toBe(true); // also without a car to follow
    expect(run(3).kicks).toBe(0);
    expect(fx.punch).toBe(0);
    // Flickering round the threshold is not a new boost
    expect(run(3, (t) => (w.boost = Math.floor(t * 4) % 2 ? 0.05 : 0.3)).kicks).toBe(0);
    w.boost = 0;
    run(3);
    w.boost = 0.3;
    expect(run(0.2).kicks).toBe(1);
  });

  it('looks different from a tow: a wave runs over the car, the air is faster', () => {
    const { w, run, get, tow } = rig();
    run(2, tow(true));
    const flow = (s: number): number => {
      const a = get('uOwnFlow');
      run(s, tow(true));
      return (get('uOwnFlow') - a) / s;
    };
    const calm = flow(0.2);
    w.boost = 0.5;
    run(0.1, tow(true));
    const at = get('uWave');
    expect(flow(0.2)).toBeGreaterThan(calm * 1.4);
    expect(get('uWave')).toBeGreaterThan(at + 3);
    expect(get('uPunch')).toBeGreaterThan(0.5);
  });

  it('glides from one car to the next, and does not follow two that take turns', () => {
    const { fx, w, run, get, tow, v3 } = rig();
    const [a, b] = [w.lead!, new THREE.Object3D()];
    b.position.set(20, 0, 3);
    run(2, tow(true));
    const z0 = v3('uP0').z;
    for (let k = 0; k < 12; k++) {
      w.lead = k % 2 ? a : b;
      run(0.1, tow(true));
      expect(get('uGain'), String(k)).toBeGreaterThan(0.4);
    }
    expect(Math.abs(v3('uP0').z - z0)).toBeLessThan(0.2);
    w.lead = b;
    let [was, step] = [v3('uP0').z, 0];
    run(1.5, () => {
      tow(true)();
      step = Math.max(step, Math.abs(v3('uP0').z - was));
      was = v3('uP0').z;
    });
    expect(v3('uP0').z).toBeCloseTo(3, 1);
    expect(step).toBeLessThan(0.6);
    fx.clear();
    expect(fx.mesh.visible).toBe(false);
    fx.dispose();
  });

  it('bends with the player and forgets it on the straight', () => {
    const { w, run, tow, v3 } = rig();
    run(1.5, tow(true));
    expect(v3('uBend').length()).toBeLessThan(1e-4);
    let a = 0;
    run(1, () => {
      tow(true)();
      a += 0.6 * STEP;
      w.vel.set(40 * Math.cos(a), 0, 40 * Math.sin(a));
    });
    // Toward the inside of the bend, half the curvature
    const inside = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    expect(v3('uBend').dot(inside)).toBeCloseTo(0.5 * (0.6 / 40), 3);
    run(1.5, tow(true));
    expect(v3('uBend').length()).toBeLessThan(1e-3);
  });

  it('"reduce motion" keeps it calm: fainter, slower, no wave', () => {
    const [loud, calm] = [rig(), rig(true)];
    for (const r of [loud, calm]) r.run(2, r.tow(true));
    expect(calm.get('uGain')).toBeLessThan(loud.get('uGain') * 0.8);
    calm.w.boost = 0.5;
    calm.run(0.1, calm.tow(true));
    expect(calm.get('uPunch')).toBe(0);
  });
});
