// The written stages: laps that close, roads that keep clear of themselves, bridges, tunnels and water that
// can be driven, weather, and rivals that brake for what is coming.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { Vehicle } from '../src/car/vehicle';
import { defaultSetup } from '../src/car/setup';
import { emptyInput } from '../src/core/input';
import { dailyParamsFor, dailyRecordParams } from '../src/game/daily';
import { bestTyre, planDriver } from '../src/game/ai/aiSetup';
import { Opponent } from '../src/game/ai/opponent';
import { grudgeEntry } from '../src/game/field';
import { L, R, S, compileCourse } from '../src/stage/course';
import { meetsItself } from '../src/stage/randomCourse';
import { makeRoadHit } from '../src/stage/roadIndex';
import { poseAtSample, sampleAtDist, zoneAt } from '../src/stage/stageGen';
import { buildStagePhysics, generateStageGeometry, makePose } from '../src/stage/stagePhysics';
import { STAGES, getStage } from '../src/stage/stages';
import { WEATHER_LABEL, WEATHER_OF } from '../src/stage/weather';

beforeAll(async () => {
  await initRapier();
});

const written = STAGES.filter((p) => p.course);

describe('courses', () => {
  it('a circuit closes by changing its flex straights only', () => {
    const base = { widthM: 14, ground: 'gravel' as const };
    const c = compileCourse([S(100, { flex: true }), L(90, 40), S(80, { flex: true }), L(90, 30), S(60, { flex: true }), L(90, 40), S(90, { flex: true }), L(90, 35)], true, base);
    const a = c.pts[0] as THREE.Vector3;
    const b = c.pts[c.pts.length - 1] as THREE.Vector3;
    expect(a.distanceTo(b)).toBeLessThan(4.5);
    expect(() => compileCourse([S(100), L(90, 40), S(80), R(90, 30)], true, base)).toThrow();
  });

  it('most stages are technical now, and no two have the same weather and character', () => {
    expect(written.length).toBe(STAGES.length - 3);
    expect(new Set(STAGES.map((p) => p.character)).size).toBe(STAGES.length);
    expect(new Set(STAGES.map((p) => p.weather)).size).toBe(Object.keys(WEATHER_LABEL).length);
    for (const p of written) expect(p.weather, p.def.id).toBeDefined();
  });

  it('the road keeps clear of itself, hairpin legs aside', () => {
    const hit = makeRoadHit();
    for (const p of written) {
      const d = generateStageGeometry(p).data;
      let least = Infinity;
      for (let i = 0; i < d.count; i += 4) for (let j = i + 60; j < d.count - (d.closed ? 60 : 0); j += 4) {
        const gap = Math.hypot((d.pos[i * 3] ?? 0) - (d.pos[j * 3] ?? 0), (d.pos[i * 3 + 2] ?? 0) - (d.pos[j * 3 + 2] ?? 0));
        least = Math.min(least, gap - ((d.width[i] ?? 0) + (d.width[j] ?? 0)) / 2);
      }
      expect(least, p.def.id).toBeGreaterThan(9);
      expect(hit).toBeDefined();
    }
  }, 60000);

  it('a road never drops or climbs more than a car can take, and never kinks', () => {
    for (const p of written) {
      const d = generateStageGeometry(p).data;
      for (let i = 1; i < d.count; i++) {
        expect(Math.abs(d.grade[i] ?? 0), `${p.def.id} @${i * 1.5}`).toBeLessThan(0.3);
        const dot = (d.tan[i * 3] ?? 0) * (d.tan[i * 3 - 3] ?? 0) + (d.tan[i * 3 + 1] ?? 0) * (d.tan[i * 3 - 2] ?? 0) + (d.tan[i * 3 + 2] ?? 0) * (d.tan[i * 3 - 1] ?? 0);
        expect(dot, `${p.def.id} @${i * 1.5}`).toBeGreaterThan(0.99);
      }
    }
  }, 60000);

  it('checkpoints stand clear of bridges, tunnels and water', () => {
    for (const p of written) {
      const d = generateStageGeometry(p).data;
      for (const g of d.gates.slice(0, -1)) {
        const z = zoneAt(d, d.dist[g] ?? 0, 2);
        expect(z === null || z === undefined || z.kind === 'dust' || z.kind === 'village', `${p.def.id} ${z?.kind}`).toBe(true);
      }
    }
  }, 60000);
});

describe('daily stages', () => {
  it('are written anew every day: same date, same road; never into themselves; weather of their own land', () => {
    const seen = new Set<string>();
    for (let k = 1; k <= 20; k++) {
      const day = `2027-02-${String(k).padStart(2, '0')}`;
      const p = dailyRecordParams(day);
      expect(p.course).toBeDefined();
      if (!p.course || !p.weather) continue;
      expect(meetsItself(p.course, 40)).toBe(false);
      expect(WEATHER_OF[p.def.biome]).toContain(p.weather);
      // Medal times fit the road: 21..29 s per km for the author
      const perKm = p.def.medalTimesMs.author / p.course.marks.lengthM;
      expect(perKm).toBeGreaterThan(20);
      expect(perKm).toBeLessThan(31);
      seen.add(p.course.marks.lengthM.toFixed(1));
      expect(dailyParamsFor(p.def.id)?.course?.marks.lengthM).toBe(p.course.marks.lengthM);
    }
    expect(seen.size).toBe(20);
  });
});

describe('in the way', () => {
  /** Puts a car on the road at s, `lat` metres right of the middle, rolling at v and turned by `turn`. */
  function drive(id: string, s: number, lat: number, v: number, turn: number, seconds: number, gas = 0): { speeds: number[]; car: Vehicle; water: number } {
    const pw = createPhysicsWorld();
    const st = buildStagePhysics(pw, getStage(id));
    const d = st.data;
    const pose = makePose();
    const i = sampleAtDist(d, s);
    poseAtSample(d, i, 0.7, pose);
    pose.pos.x += (d.right[i * 3] ?? 0) * lat;
    pose.pos.y += (d.right[i * 3 + 1] ?? 0) * lat;
    pose.pos.z += (d.right[i * 3 + 2] ?? 0) * lat;
    const car = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: defaultSetup('comet'), spawn: pose, easy: true, waterAt: st.waterAt });
    const inp = emptyInput();
    const step = (): void => {
      car.savePrev();
      car.fixedUpdate(inp, 1 / 60);
      pw.world.step(pw.eventQueue);
      car.captureCurrent();
    };
    for (let k = 0; k < 40; k++) step();
    const a = Math.atan2(d.tan[i * 3 + 2] ?? 0, d.tan[i * 3] ?? 1) + turn;
    car.chassis.setLinvel({ x: Math.cos(a) * v, y: (d.tan[i * 3 + 1] ?? 0) * v, z: Math.sin(a) * v }, true);
    inp.throttle = gas;
    const speeds: number[] = [];
    let water = 0;
    for (let k = 0; k < seconds * 60; k++) {
      step();
      speeds.push(car.vel.length());
      water = Math.max(water, car.water);
    }
    return { speeds, car, water };
  }

  it('a car that touches a railing or a tunnel wall slides along it', () => {
    for (const [id, kind] of [['forest-02', 'bridge'], ['forest-06', 'tunnel'], ['snow-06', 'bridge']] as const) {
      const z = getStage(id).course?.marks.zones.find((q) => q.kind === kind);
      expect(z, id).toBeDefined();
      if (!z) continue;
      const r = drive(id, z.from + 6, 2.5, 30, 0.12, 0.9);
      expect(Math.min(...r.speeds), `${id} ${kind}`).toBeGreaterThan(20);
    }
  }, 60000);

  it('water slows a fast car and never stops it', () => {
    const z = getStage('desert-02').course?.marks.zones.find((q) => q.kind === 'wade');
    if (!z) throw new Error('no water');
    const wet = drive('desert-02', z.from - 6, 0, 38, 0, 1.2, 1);
    expect(wet.water).toBe(1);
    const end = wet.speeds[wet.speeds.length - 1] ?? 0;
    expect(end).toBeLessThan(33);
    expect(end).toBeGreaterThan(14);
  });
});

describe('rivals on the written stages', () => {
  it('plan to brake for hairpins, and a better rival dares more', () => {
    const d = generateStageGeometry(getStage('forest-06')).data;
    const setup = { ...defaultSetup('comet'), tyre: bestTyre(d) };
    const slow = planDriver(d, setup, { gripUse: 0.8 });
    const fast = planDriver(d, setup, { gripUse: 1.02 });
    let tight = 0;
    for (let i = 0; i < d.count; i++) if (Math.abs(d.curvature[i] ?? 0) > Math.abs(d.curvature[tight] ?? 0)) tight = i;
    expect(fast.profile[tight] ?? 99).toBeLessThan(28);
    expect(slow.profile[tight] ?? 99).toBeLessThan((fast.profile[tight] ?? 0) * 0.92);
    // Off the gas well before it
    expect(Math.max(...fast.profile.slice(tight - 90, tight - 20))).toBeGreaterThan((fast.profile[tight] ?? 0) + 6);
    // The line uses the road, and is in the middle of a tunnel's mouth in good time
    const z = d.zones.find((q) => q.kind === 'tunnel');
    for (const p of [slow, fast]) {
      let widest = 0;
      for (let i = 0; i < d.count; i++) {
        const off = Math.abs(p.line.offset[i] ?? 0);
        widest = Math.max(widest, off);
        expect(off).toBeLessThanOrEqual((d.width[i] ?? 0) / 2 - 1);
      }
      expect(widest).toBeGreaterThan(3);
      if (z) expect(Math.abs(p.line.offset[sampleAtDist(d, z.from - 6)] ?? 9)).toBeLessThan(CONFIG.stage.sampleM * 3.2);
    }
  });

  it('one drives a stage with hairpins, a tunnel and a climb without a single reset', () => {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage('forest-06'));
    const f = grudgeEntry('silas', 0, { key: 'x', pace: [0.95, 1], reference: 'comet', tyre: bestTyre(stage.data) });
    const o = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, explore: 0, tier: 1, ghost: false, rubber: false, grid: stage.spawn });
    let t = 0;
    let back = 0;
    let slowest = Infinity;
    for (; t < 150 * 60 && !o.finished; t++) {
      const u = o.u;
      o.savePrev();
      o.fixedUpdate(true, t, o.position, o.u, true, o.u);
      pw.world.step(pw.eventQueue);
      o.postPhysics(t + 1, true);
      if (u - o.u > 5) back++;
      if (t > 400) slowest = Math.min(slowest, o.speed);
    }
    expect(o.finished).toBe(true);
    expect(back).toBe(0);
    expect(slowest).toBeLessThan(25);
    expect(slowest).toBeGreaterThan(8);
  }, 60000);
});
