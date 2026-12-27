// Rivals drive the player's car: the same numbers, a touch above or below. They burn nitro and they drift.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { defFor, getCarDef, mulFor } from '../src/car/carDefs';
import { defaultSetup } from '../src/car/setup';
import { upgradeMultipliers } from '../src/car/upgrades';
import { Vehicle } from '../src/car/vehicle';
import { bestTyre, planDriver, topSpeed } from '../src/game/ai/aiSetup';
import { wantsNitro, type NitroView } from '../src/game/ai/craft';
import { findZones } from '../src/game/ai/driftPilot';
import { Opponent } from '../src/game/ai/opponent';
import { addGrudges, buildField, gridLevels, matchCars } from '../src/game/field';
import { nextForm } from '../src/game/form';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { getStage } from '../src/stage/stages';
import type { CarId, CarSetup } from '../src/types';

const mine = (carId: CarId, l: number): CarSetup => ({ ...defaultSetup(carId), upgrades: { engine: l, turbo: l, suspension: l, tyres: l, brakes: l, chassis: l } });
const calm: NitroView = { tank: 0.6, burning: false, speed: 60, vmax: 62, t: 30, freeS: 4, ahead: Infinity, behind: Infinity, toLeader: 0, toFinishM: 2000, blocked: false, aggression: 0.5, saving: false, burst: false };

describe('fair rivals', () => {
  it('puts two cars a bit above yours, the rest level or a touch below', () => {
    const l = gridLevels(5);
    expect(l.filter((x) => x > 1).length).toBe(2);
    expect(l.filter((x) => x === 1).length).toBeGreaterThanOrEqual(1);
    expect(l.filter((x) => x < 1).length).toBeGreaterThanOrEqual(1);
    for (const n of [1, 2, 3, 4, 5, 7]) {
      expect(gridLevels(n)).toHaveLength(n);
      for (const x of gridLevels(n)) expect(Math.abs(x - 1)).toBeLessThanOrEqual(0.0301);
    }
  });

  it.each([['comet', 0], ['comet', 5], ['kaze', 3], ['mule', 2]] as const)('gives everybody the numbers of a %s with level %i parts', (car, lvl) => {
    const me = mine(car, lvl);
    const o = { key: 'forest-02', pace: [0.96, 1.06] as const, tyre: 'gravel' as const };
    const field = matchCars(addGrudges(buildField({ ...o, count: 5 }), ['roxy', 'silas', 'juno'], { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 }, o), me);
    const levels = field.map((f) => f.setup.like?.level ?? 0);
    expect([...levels].sort()).toEqual([...gridLevels(5)].sort());
    const m = upgradeMultipliers(me.upgrades, me.chassisChoice);
    for (const f of field) {
      const [c, k, l] = [defFor(f.setup).cfg, mulFor(f.setup), f.setup.like?.level ?? 0];
      const own = CONFIG.cars[car];
      expect([c.vmax, c.engineForce, c.massKg, c.baseGrip, c.brakeForce, c.drive]).toEqual([own.vmax, own.engineForce, own.massKg, own.baseGrip, own.brakeForce, own.drive]);
      expect(k.topSpeed).toBeCloseTo(m.topSpeed * l, 6);
      expect(k.engine).toBeCloseTo(m.engine * l, 6);
      expect(k.grip).toBeCloseTo(m.grip * l, 6);
      expect(topSpeed(f.setup)).toBeCloseTo(topSpeed(me) * l, 4);
      // ... in a body of their own
      expect(defFor(f.setup).cfg.dims).toEqual(getCarDef(f.setup.carId).cfg.dims);
    }
    // The quickest drivers sit in the two better cars
    const best = [...field].sort((a, b) => b.gripUse - a.gripUse).slice(0, 2);
    for (const f of best) expect(f.setup.like?.level).toBeGreaterThan(1);
  });

  it('does not touch the player: no `like`, own numbers', () => {
    const me = mine('ferro', 4);
    expect(defFor(me)).toBe(getCarDef('ferro'));
    expect(mulFor(me)).toEqual(upgradeMultipliers(me.upgrades, me.chassisChoice));
  });

  it('accelerates like the player: two equal cars, side by side', async () => {
    await initRapier();
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage('desert-01'));
    const me = mine('kaze', 3);
    const rival: CarSetup = { ...defaultSetup('vagn'), like: { carId: me.carId, upgrades: me.upgrades, chassisChoice: me.chassisChoice, level: 1 } };
    const p = stage.spawn;
    const cars = [me, rival].map((s, i) => new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: s, easy: true, isAI: i === 1, spawn: { pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z + (i ? 3 : -3) }, rot: p.rot } }));
    const input = { steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false, resetPressed: false, cameraPressed: false };
    const at: number[][] = [];
    for (let t = 0; t < 8 * 60; t++) {
      for (const c of cars) c.fixedUpdate(input as never, 1 / 60);
      pw.world.step(pw.eventQueue);
      for (const c of cars) c.captureCurrent();
      if (t % 120 === 119) at.push(cars.map((c) => c.speed));
    }
    for (const [a = 0, b = 0] of at) expect(Math.abs(a - b) / a).toBeLessThan(0.03);
    for (const c of cars) c.dispose();
    stage.dispose();
    pw.world.free();
  }, 60_000);
});

describe('nitro sense', () => {
  it('goes for a pass, holds a place, leaves nothing for after the finish', () => {
    expect(wantsNitro(calm)).toBe(false);
    expect(wantsNitro({ ...calm, tank: 0.99 })).toBe(true);
    expect(wantsNitro({ ...calm, ahead: 25 })).toBe(true);
    expect(wantsNitro({ ...calm, behind: 10 })).toBe(true);
    expect(wantsNitro({ ...calm, toLeader: 120 })).toBe(true);
    expect(wantsNitro({ ...calm, speed: 30 })).toBe(true);
    expect(wantsNitro({ ...calm, tank: 0.2, toFinishM: 300 })).toBe(true);
  });
  it('never burns into a bend, into a bumper or an empty tank', () => {
    expect(wantsNitro({ ...calm, tank: 1, ahead: 20, freeS: 0.8 })).toBe(false);
    expect(wantsNitro({ ...calm, tank: 1, burning: true, freeS: 0.1 })).toBe(false);
    expect(wantsNitro({ ...calm, tank: 1, ahead: 8, blocked: true })).toBe(false);
    expect(wantsNitro({ ...calm, tank: 0.03, toFinishM: 200 })).toBe(false);
  });
  it('keeps burning once it burns, and Greta saves hers', () => {
    expect(wantsNitro({ ...calm, tank: 0.1, burning: true })).toBe(true);
    expect(wantsNitro({ ...calm, tank: 0.9, ahead: 20, saving: true })).toBe(false);
  });
});

describe('drifting rivals', () => {
  it('finds the hairpins and leaves the fast stages alone', async () => {
    await initRapier();
    const zones = (id: string): number => {
      const pw = createPhysicsWorld();
      const st = buildStagePhysics(pw, getStage(id));
      const setup = { ...defaultSetup('comet'), tyre: bestTyre(st.data) };
      const n = findZones(st.data, planDriver(st.data, setup, { gripUse: 1, topMs: 200 }), setup).length;
      st.dispose();
      pw.world.free();
      return n;
    };
    expect(zones('forest-06')).toBeGreaterThanOrEqual(4);
    expect(zones('snow-02')).toBeGreaterThanOrEqual(5);
    expect(zones('desert-01')).toBe(0);
  }, 60_000);

  it.each(['forest-04', 'snow-02', 'desert-03'])('%s: slides, uses nitro, stays on the road and finishes', async (id) => {
    await initRapier();
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const me = mine('comet', 2);
    const o = { key: id, pace: [1, 1] as const, tyre: bestTyre(stage.data) };
    const [f] = matchCars(buildField({ ...o, count: 1 }), me);
    if (!f) throw new Error('no rival');
    const r = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, drift: 1, explore: 0, rubber: false, tier: 1, ghost: false, grid: stage.spawn });
    let [off, back, slide] = [0, 0, 0];
    for (let t = 0; t < 150 * 60 && !r.finished; t++) {
      r.savePrev();
      r.fixedUpdate(true, t, r.position, r.u, true, r.u);
      pw.world.step(pw.eventQueue);
      const u = r.u;
      r.postPhysics(t + 1, true);
      if (u - r.u > 5) back++;
      if (Math.abs(r.lateral) > r.halfRoad) off++;
      if (r.vehicle && r.vehicle.driftDir !== 0) slide++;
    }
    expect(r.finished).toBe(true);
    expect(r.drifts).toBeGreaterThanOrEqual(2);
    expect(slide / 60).toBeGreaterThan(2);
    expect(r.boosts).toBeGreaterThanOrEqual(3);
    expect(back).toBe(0);
    expect(off / 60).toBeLessThan(1);
    r.dispose();
    stage.dispose();
    pw.world.free();
  }, 60_000);
});

describe('form', () => {
  it('takes two steps after an easy win', () => {
    expect(nextForm(0, 1, 6, 1.2)).toBe(1);
    expect(nextForm(0, 1, 6, 4)).toBe(2);
    expect(nextForm(0, 1, 6, Infinity)).toBe(2);
    expect(nextForm(0, 5, 6, 4)).toBe(-1);
  });
});
