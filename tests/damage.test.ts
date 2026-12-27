// Phase 4 acceptance: damage (CLAUDE.md sections 9 and 14).
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { partBit } from '../src/car/damage';
import { DamageVisual } from '../src/car/damageVisual';
import { CarVisual } from '../src/car/carVisual';
import { defaultLook } from '../src/car/setup';
import { CAR_IDS, DAMAGE_PARTS } from '../src/types';
import { makeCrashRig } from './helpers/crash';

const D = CONFIG.damage;
const kmh = (v: number): number => v / 3.6;

describe('damage', () => {
  it('head-on at full speed detaches the hood (every car)', async () => {
    for (const id of CAR_IDS) {
      if (CONFIG.cars[id].perk.armour > 1) continue; // the "Tank" wagon keeps its hood hanging on
      const rig = await makeCrashRig([id]);
      const car = rig.cars[0];
      const dmg = rig.damages[0];
      if (!car || !dmg) throw new Error('rig');
      // Full speed = the car's top speed, nose first into the x = 40 wall, throttle held.
      rig.launch(0, 0, 0, 0, car.def.cfg.vmax, 0);
      let detachedTick = -1;
      for (let t = 0; t < 120; t++) {
        rig.tick(rig.input.set(0, 1, 0, false));
        if (dmg.events.detached & partBit('hood')) detachedTick = t;
      }
      expect(dmg.parts.hood.state, id).toBe('detached');
      expect(detachedTick, id).toBeGreaterThanOrEqual(0);
      expect(dmg.parts.bumperF.state, id).toBe('detached');
      expect(dmg.parts.bumperR.state, id).toBe('ok');
      expect(car.mods.topSpeedMul, id).toBe(D.hoodDetachedTopSpeedMul);
      expect(car.mods.engineMul, id).toBeLessThan(1);
      expect(car.mods.engineMul, id).toBeGreaterThanOrEqual(1 - D.engineMaxLoss);
      expect(rig.system.debris.count, id).toBe(2);
      // The hood is a free body now: it left the car and is not inside the world floor.
      const hood = dmg.parts.hood;
      expect(hood.body, id).not.toBeNull();
      expect(hood.joint, id).toBeNull();
      expect(hood.currPos.y, id).toBeGreaterThan(-0.5);
      rig.dispose();
    }
  });

  it('a light tap does no lasting harm; a medium hit leaves the hood hanging on its hinge', async () => {
    // A parking-speed nudge (6 km/h) does nothing; a 15 km/h bump dents but nothing comes loose.
    for (const [speed, minHealth] of [[6, 100], [15, 85]] as const) {
      const tap = await makeCrashRig();
      tap.launch(0, 37, 0, 0, kmh(speed), 0);
      let touched = false;
      for (let t = 0; t < 120; t++) {
        tap.tick();
        if ((tap.damages[0]?.events.maxForce ?? 0) > 0) touched = true;
      }
      const td = tap.damages[0];
      expect(touched, `${speed} km/h reached the wall`).toBe(true);
      expect(td?.list.every((p) => p.state === 'ok' && p.health >= minHealth), `${speed} km/h`).toBe(true);
      expect(td?.engineHealth ?? 0).toBeGreaterThanOrEqual(minHealth);
      tap.dispose();
    }

    const mid = await makeCrashRig();
    mid.launch(0, 20, 0, 0, kmh(70), 0);
    for (let t = 0; t < 240; t++) mid.tick();
    const md = mid.damages[0];
    const car = mid.cars[0];
    if (!md || !car) throw new Error('rig');
    const hood = md.parts.hood;
    expect(hood.state).toBe('hanging');
    expect(hood.joint).not.toBeNull();
    expect(mid.system.debris.count).toBe(0);
    // Still attached: the hinge point stays at the windscreen edge.
    const pivot = new THREE.Vector3(hood.layout.pivot.x, hood.layout.pivot.y, hood.layout.pivot.z).applyQuaternion(car.currQuat).add(car.currPos);
    expect(pivot.distanceTo(hood.currPos)).toBeLessThan(0.05);
    // Gravity rests a loose hood closed, never through the car (hinge limit sign check).
    const free = new THREE.Vector3(hood.layout.center.x * 2, 0, 0).applyQuaternion(hood.currQuat).add(hood.currPos);
    const local = free.sub(car.currPos).applyQuaternion(car.currQuat.clone().invert());
    expect(local.y).toBeGreaterThan(hood.layout.pivot.y - 0.05);
    mid.dispose();
  });

  it('maps hit directions to parts (car yawed 90 degrees)', async () => {
    const rig = await makeCrashRig();
    const car = rig.cars[0];
    const dmg = rig.damages[0];
    if (!car || !dmg) throw new Error('rig');
    // Yaw +90 deg: forward = world -Z, right (+Z local) = world +X.
    rig.launch(0, 0, 0, Math.PI / 2, 0, 0);
    rig.tick();
    const f = D.damageThresholdN + 10 / D.k; // 10 health per hit
    const hitWorld = (dx: number, dy: number, dz: number): void => {
      dmg.beginTick();
      dmg.collect(f, dx, dy, dz);
      dmg.processHits();
    };
    hitWorld(0, 0, -1); // front
    expect(dmg.parts.hood.health).toBeCloseTo(90);
    expect(dmg.parts.bumperF.health).toBeCloseTo(90);
    hitWorld(0, 0, 1); // rear
    expect(dmg.parts.bumperR.health).toBeCloseTo(90);
    hitWorld(1, 0, 0); // right side
    expect(dmg.parts.doorR.health).toBeCloseTo(90);
    hitWorld(-1, 0, 0); // left side
    expect(dmg.parts.doorL.health).toBeCloseTo(90);
    const before = dmg.list.map((p) => p.health);
    const eng = dmg.engineHealth;
    hitWorld(0, 1, 0); // roof: engine only
    expect(dmg.list.map((p) => p.health)).toEqual(before);
    expect(dmg.engineHealth).toBeLessThan(eng);
    expect(dmg.events.maxPart).toBe('engine');
    rig.dispose();
  });

  it('survives two hits on one part in one tick, and hits on a detached part', async () => {
    const rig = await makeCrashRig();
    const dmg = rig.damages[0];
    if (!dmg) throw new Error('rig');
    rig.tick();
    const huge = D.damageThresholdN + 500 / D.k;
    dmg.beginTick();
    dmg.collect(huge, 1, 0, 0);
    dmg.collect(huge, 1, 0.1, 0);
    dmg.collect(huge, 0.9, 0, 0.1);
    expect(() => dmg.processHits()).not.toThrow();
    expect(dmg.parts.hood.state).toBe('detached');
    expect(dmg.events.detached & partBit('hood')).toBeTruthy();
    expect(rig.system.debris.count).toBe(2); // hood + bumperF, each counted once
    for (let t = 0; t < 30; t++) rig.tick();
    dmg.beginTick();
    dmg.collect(huge, 1, 0, 0);
    expect(() => dmg.processHits()).not.toThrow();
    expect(dmg.events.detached).toBe(0);
    expect(rig.system.debris.count).toBe(2);
    rig.dispose();
  });

  it('front damage over 60% pulls the steering; engine damage costs up to 10%', async () => {
    const rig = await makeCrashRig();
    const car = rig.cars[0];
    const dmg = rig.damages[0];
    if (!car || !dmg) throw new Error('rig');
    rig.tick();
    const f = D.damageThresholdN + 35 / D.k;
    for (let i = 0; i < 2; i++) {
      dmg.beginTick();
      dmg.collect(f, 0.95, 0, 0.31); // front-right
      dmg.processHits();
    }
    expect(dmg.frontDamage).toBeGreaterThan(D.frontPullAbove);
    expect(car.mods.steerOffset).toBe(D.steerPullRad); // pulls right (toward the damage)
    // Easy handling: the same wreck drives straight.
    car.easy = true;
    dmg.beginTick();
    dmg.collect(f, 0.95, 0, 0.31);
    dmg.processHits();
    expect(car.mods.steerOffset).toBe(0);
    for (let i = 0; i < 40; i++) {
      dmg.beginTick();
      dmg.collect(D.damageThresholdN + 1000 / D.k, 0, -1, 0);
      dmg.processHits();
    }
    expect(dmg.engineHealth).toBe(0);
    expect(car.mods.engineMul).toBeCloseTo(1 - D.engineMaxLoss);
    rig.dispose();
  });

  it('restart removes every part body and restores the car', async () => {
    const rig = await makeCrashRig();
    const car = rig.cars[0];
    const dmg = rig.damages[0];
    if (!car || !dmg) throw new Error('rig');
    const bodies0 = rig.pw.world.bodies.len();
    const colliders0 = rig.pw.world.colliders.len();
    const joints0 = rig.pw.world.impulseJoints.len();
    rig.launch(0, 20, 0, 0, kmh(70), 0); // hanging hood + bumper (joints)
    for (let t = 0; t < 60; t++) rig.tick();
    rig.launch(0, -500, 38.5, 0, 0, kmh(120)); // side hit: doorR off
    for (let t = 0; t < 60; t++) rig.tick();
    expect(rig.pw.world.bodies.len()).toBeGreaterThan(bodies0);
    expect(rig.pw.world.impulseJoints.len()).toBeGreaterThan(joints0);
    dmg.reset();
    expect(rig.pw.world.bodies.len()).toBe(bodies0);
    expect(rig.pw.world.colliders.len()).toBe(colliders0);
    expect(rig.pw.world.impulseJoints.len()).toBe(joints0);
    expect(rig.system.debris.count).toBe(0);
    expect(dmg.list.every((p) => p.state === 'ok' && p.health === 100 && !p.body)).toBe(true);
    expect(car.mods).toEqual({ topSpeedMul: 1, engineMul: 1, steerOffset: 0, draft: 0, catchUp: 0, hold: 0, ease: 0, tight: 1, pullMax: Infinity });
    rig.dispose();
  });

  it('crashes in a row: no errors, debris never above the cap, no body leak', async () => {
    // All cars share one debris pool so the 20-part cap is really exercised (5 parts each).
    const rig = await makeCrashRig([...CAR_IDS]);
    const bodies0 = rig.pw.world.bodies.len();
    let maxDebris = 0;
    let crashes = 0;
    for (let round = 0; round < 5; round++) {
      for (let i = 0; i < rig.cars.length; i++) {
        const car = rig.cars[i];
        if (!car) continue;
        // Alternate front, rear and side crashes, all at top speed, cars spread along the wall.
        const kind = (round + i) % 3;
        const z = -300 + i * 40;
        if (kind === 0) rig.launch(i, 0, z, 0, car.def.cfg.vmax, 0);
        else if (kind === 1) rig.launch(i, 0, z, Math.PI, car.def.cfg.vmax, 0);
        else rig.launch(i, -200 - i * 40, 30, 0, 0, car.def.cfg.vmax);
        rig.damages[i]?.snapHanging();
        crashes++;
      }
      for (let t = 0; t < 150; t++) {
        expect(() => rig.tick(rig.input.set(0, 1, 0, false))).not.toThrow();
        maxDebris = Math.max(maxDebris, rig.system.debris.count);
      }
    }
    expect(crashes).toBe(5 * CAR_IDS.length);
    expect(maxDebris).toBeGreaterThan(10);
    expect(maxDebris).toBeLessThanOrEqual(D.maxDebris);
    // Bounded world: cars' bodies + at most the debris cap + still-hanging parts.
    expect(rig.pw.world.bodies.len()).toBeLessThanOrEqual(bodies0 + D.maxDebris + 5 * rig.cars.length);
    for (const d of rig.damages) d.reset();
    expect(rig.pw.world.bodies.len()).toBe(bodies0);
    expect(rig.system.debris.count).toBe(0);
    rig.dispose();
  });

  it('crashes are deterministic (same inputs -> same debris positions)', async () => {
    const run = async (): Promise<number[]> => {
      const rig = await makeCrashRig();
      rig.launch(0, 0, 0, 0.2, 40, 4);
      for (let t = 0; t < 180; t++) rig.tick(rig.input.set(0.3, 1, 0, false));
      const out = rig.damages[0]?.list.flatMap((p) => [p.currPos.x, p.currPos.y, p.currPos.z, p.health]) ?? [];
      rig.dispose();
      return out;
    };
    expect(await run()).toEqual(await run());
  });

  it('visual: loose panels leave the car root and come back on restart', async () => {
    const rig = await makeCrashRig();
    const dmg = rig.damages[0];
    if (!dmg) throw new Error('rig');
    const scene = new THREE.Scene();
    const visual = new CarVisual('comet', defaultLook('comet'));
    scene.add(visual.root);
    const dv = new DamageVisual(scene, visual, dmg);
    rig.launch(0, 0, 0, 0, 46, 0);
    for (let t = 0; t < 90; t++) {
      rig.tick();
      dv.update(1);
    }
    const hood = visual.node('hood');
    expect(hood.parent).toBe(scene);
    expect(hood.position.distanceTo(dmg.parts.hood.currPos)).toBeLessThan(1e-6);
    dmg.reset();
    dv.update(1);
    for (const id of DAMAGE_PARTS) {
      expect(visual.node(id).parent).toBe(visual.built.sprung);
      expect(visual.node(id).visible).toBe(true);
    }
    dv.dispose();
    visual.dispose();
    rig.dispose();
  });
});
