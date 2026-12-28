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
  const rig = (calm = false): { fx: SlipstreamFx; w: TowView; run: (s: number) => number; get: (k: string) => number } => {
    const fx = new SlipstreamFx(new THREE.Scene(), 1);
    fx.calm = calm;
    const [lead, me] = [new THREE.Object3D(), new THREE.Object3D()];
    lead.position.set(14, 0, 0);
    const w: TowView = { lead, leadHalfLen: 2, me, vel: new THREE.Vector3(40, 0, 0), level: 0, hint: 0 };
    const run = (s: number): number => {
      let pops = 0;
      for (let t = 0; t < s * 60; t++) if (fx.update(1 / 60, w)) pops++;
      return pops;
    };
    const get = (k: string): number => (fx.mesh.material as THREE.ShaderMaterial).uniforms[k]?.value as number;
    return { fx, w, run, get };
  };

  it('is not there without a car, faint within reach, strong and all the way back with a full tow', () => {
    const { fx, w, run, get } = rig();
    run(0.5);
    expect(fx.mesh.visible).toBe(false);
    w.hint = 0.8;
    run(0.5);
    expect(fx.mesh.visible).toBe(true);
    const [faint, short] = [get('uAlpha'), get('uReach')];
    expect(short).toBeLessThan(0.6); // near the car ahead only
    w.level = w.hint = 1;
    run(0.5);
    expect(get('uAlpha')).toBeGreaterThan(faint * 2);
    expect(get('uReach')).toBeGreaterThan(1.2); // round the player's car and behind it
    expect(get('uFlow')).not.toBeNaN();
  });

  it('bursts once when he pulls out with a good tow, then it is gone; not after a short one', () => {
    const { fx, w, run } = rig();
    const drive = (top: number): number => {
      w.level = w.hint = 0;
      run(1);
      w.hint = 1;
      for (; w.level < top; w.level += 0.03) run(1 / 60);
      let pops = 0;
      for (; w.level > 0; w.level = Math.max(0, w.level - 0.04)) pops += run(1 / 60);
      w.hint = 0;
      return pops + run(1.5);
    };
    expect(drive(1)).toBe(1);
    expect(fx.mesh.visible).toBe(false);
    expect(drive(0.4)).toBe(0);
  });

  it('stays with one car while two take turns being nearest, and changes over when it is the other for good', () => {
    const { fx, w, run, get } = rig();
    const [a, b] = [w.lead!, new THREE.Object3D()];
    b.position.set(20, 0, 2);
    w.level = w.hint = 1;
    run(1);
    for (let k = 0; k < 12; k++) {
      w.lead = k % 2 ? a : b;
      run(0.1);
      expect(get('uAlpha'), String(k)).toBeGreaterThan(0.6);
    }
    w.lead = b;
    run(1);
    expect(get('uAlpha')).toBeGreaterThan(0.6);
    const p0 = (fx.mesh.material as THREE.ShaderMaterial).uniforms['uP0']!.value as THREE.Vector3;
    expect(p0.z).toBeCloseTo(2, 1);
    fx.clear();
    expect(fx.mesh.visible).toBe(false);
    fx.dispose();
  });

  it('"reduce motion" keeps it calm: fainter, slower, no burst', () => {
    const [loud, calm] = [rig(), rig(true)];
    for (const r of [loud, calm]) {
      r.w.level = r.w.hint = 1;
      r.run(0.5);
    }
    expect(calm.get('uAlpha')).toBeLessThan(loud.get('uAlpha') * 0.8);
    calm.w.level = 0.7;
    calm.run(0.1);
    expect(calm.fx.burst).toBe(0);
  });
});
