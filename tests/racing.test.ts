// The race pack, visible suspension, car bodies and roadside dressing.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { BodyMotion, type MotionInput } from '../src/car/bodyMotion';
import { buildCarModel } from '../src/car/carModel';
import { archTop, deckY } from '../src/car/bodyShape';
import { CarVisual } from '../src/car/carVisual';
import { getCarDef } from '../src/car/carDefs';
import { defaultSetup } from '../src/car/setup';
import { CAR_IDS } from '../src/types';
import { packMove, rubberBand, type PackMove } from '../src/game/ai/pack';
import { buildField } from '../src/game/field';
import { gridPoses } from '../src/game/session';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { getStage } from '../src/stage/stages';
import { buildRoadside } from '../src/stage/roadside';
import { makeRoadHit } from '../src/stage/roadIndex';

const DT = CONFIG.physics.step;
const flat = (): MotionInput => ({ fwd: 0, up: 0, right: 0, yawRate: 0, wheelX: 1.3, contact: [true, true, true, true], surface: ['tarmac', 'tarmac', 'tarmac', 'tarmac'], offroad: [false, false, false, false] });

describe('visible suspension', () => {
  const settle = (f: (m: MotionInput, t: number) => void, s = 0.6): BodyMotion => {
    const b = new BodyMotion();
    const m = flat();
    for (let i = 0; i < s / DT; i++) {
      f(m, i * DT);
      b.tick(m, DT);
    }
    return b;
  };
  it('squats under power, dives under braking', () => {
    expect(settle((m, t) => (m.fwd = 8 * t)).curr[0]).toBeGreaterThan(0.02);
    expect(settle((m, t) => (m.fwd = 30 - 9 * t)).curr[0]).toBeLessThan(-0.02);
  });
  it('leans out of the corner: a left turn drops the right side', () => {
    const b = settle((m) => {
      m.fwd = 20;
      m.yawRate = 0.6;
    });
    expect(b.curr[1]).toBeGreaterThan(0.03);
  });
  it('drops on a landing, then settles back', () => {
    const b = new BodyMotion();
    const m = flat();
    m.up = -6;
    b.tick(m, DT);
    m.up = 0;
    let low = 0;
    for (let i = 0; i < 180; i++) {
      b.tick(m, DT);
      low = Math.min(low, b.curr[2] ?? 0);
    }
    expect(low).toBeLessThan(-0.02);
    expect(Math.abs(b.curr[2] ?? 1)).toBeLessThan(0.002);
  });
});

describe('car bodies', () => {
  it('every wheel clears the bodywork at rest and every car builds without bad numbers', () => {
    const M = CONFIG.carModel;
    for (const id of CAR_IDS) {
      const def = getCarDef(id);
      const r = def.wheels[0].radius;
      expect(archTop(id, def.cfg.wheelX)).toBeGreaterThan(M.archY + r);
      expect(deckY(id, def.cfg.wheelX)).toBeGreaterThan(M.archY + r);
      const b = buildCarModel(id, 'rim-star', 1);
      for (const g of b.geometries) {
        const p = g.getAttribute('position');
        expect(p.count).toBeGreaterThan(0);
        for (const v of p.array) if (!Number.isFinite(v)) throw new Error(`${id}: bad vertex`);
      }
    }
  });
  it('rivals are merged into far fewer meshes', () => {
    const count = (merged: boolean): number => {
      const v = new CarVisual('kaze', defaultSetup('kaze').look, merged);
      let n = 0;
      v.root.traverseVisible((o) => {
        if (o instanceof THREE.Mesh) n++;
      });
      v.dispose();
      return n;
    };
    expect(count(true)).toBeLessThan(count(false) * 0.65);
  });
});

describe('pack racing', () => {
  const out: PackMove = { shift: 0, cap: Infinity };
  it('moves over to pass a slower car ahead, and holds back until it is clear', () => {
    packMove([{ u: 0, lat: 0, speed: 30 }, { u: 7, lat: 0.2, speed: 20 }], 0, 0, 4, out);
    expect(Math.abs(0.2 - out.shift)).toBeGreaterThan(CONFIG.pack.clearM - 0.01);
    expect(out.cap).toBeLessThanOrEqual(20);
  });
  it('does not pass in a tight corner', () => {
    packMove([{ u: 0, lat: 0, speed: 20 }, { u: 9, lat: 0, speed: 15 }], 0, 0, 4, out, 0.05);
    expect(Math.abs(out.shift)).toBeLessThan(0.01);
  });
  it('side by side: they spread apart but stay on the road', () => {
    const cars = [{ u: 0, lat: -0.5, speed: 25 }, { u: 1, lat: 0.5, speed: 25 }];
    packMove(cars, 0, 0, 3, out);
    expect(out.shift).toBeLessThan(-0.5);
    expect(out.shift).toBeGreaterThanOrEqual(-(3 - CONFIG.pack.edgeM) - 1e-9);
    packMove(cars, 1, 0, 3, out);
    expect(out.shift).toBeGreaterThan(0.5);
  });
  it('rubber band only acts beyond the free gap', () => {
    expect(rubberBand(CONFIG.pack.rubberFreeM)).toBe(1);
    expect(rubberBand(500)).toBeCloseTo(1 - CONFIG.pack.rubberSlow);
    expect(rubberBand(-500)).toBeCloseTo(1 + CONFIG.pack.rubberFast);
  });
  it('fields are repeatable, with different drivers, fastest first', () => {
    const o = { key: 'forest-02', count: 7, pace: [0.7, 0.9] as const, reference: 'comet' as const, tyre: 'gravel' as const };
    const a = buildField(o);
    expect(buildField(o)).toEqual(a);
    expect(new Set(a.map((f) => f.rival.name)).size).toBe(7);
    const eff = a.map((f) => f.gripUse * CONFIG.cars[f.rival.carId].baseGrip * CONFIG.cars[f.rival.carId].gravelMul);
    for (let i = 1; i < eff.length; i++) expect(eff[i]!).toBeLessThan(eff[i - 1]!);
  });
});

describe('start grid and roadside', () => {
  it('8 cars start apart from each other, the player last; props stay off the road', async () => {
    await initRapier();
    const pw = createPhysicsWorld();
    for (const id of ['forest-02', 'snow-04', 'loop-mesa']) {
      const st = buildStagePhysics(pw, getStage(id));
      const g = gridPoses(st.data, 8);
      expect(g.length).toBe(8);
      const hit = makeRoadHit();
      const s = g.map((p) => (st.index.nearest(p.pos.x, p.pos.z, 30, hit) ? hit.s : -1));
      expect(Math.min(...s)).toBeCloseTo(s[0]!, 0);
      for (let i = 0; i < 8; i++) for (let k = 0; k < i; k++) expect(Math.hypot(g[i]!.pos.x - g[k]!.pos.x, g[i]!.pos.z - g[k]!.pos.z)).toBeGreaterThan(2.4);
      const r = buildRoadside(st);
      expect(r.posts.count).toBeGreaterThan(40);
      expect(r.people.count).toBeGreaterThan(10);
      for (const set of [r.posts, r.tufts, r.people]) {
        for (let i = 0; i < set.count; i++) {
          st.index.nearest(set.pos[i * 3]!, set.pos[i * 3 + 2]!, 40, hit);
          expect(hit.dist - hit.width / 2).toBeGreaterThan(0.3);
        }
      }
      expect(buildRoadside(st)).toEqual(r);
      st.dispose();
    }
    pw.world.free();
  });
});
