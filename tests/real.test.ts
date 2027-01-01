// The realistic snow look: everything about it that can be checked without a graphics card.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { migrate } from '../src/core/save';
import { buildBanks, buildPond, buildShade, roadMetres } from '../src/real/ground';
import { airColor, airOf, meanLight } from '../src/real/air';
import { roadKind } from '../src/real/look';
import { greatPeak, horizonRing, townRing } from '../src/real/sky';
import { BUSHES, treeGeometry, TREES } from '../src/real/trees';
import { ALL_BIOMES } from '../src/stage/biomes';
import type { PlantKind } from '../src/stage/flora';
import { Pace } from '../src/render/pace';
import { makeRoadHit } from '../src/stage/roadIndex';
import { sideEdge } from '../src/stage/sideRoads';
import { buildStagePhysics, type StagePhysics } from '../src/stage/stagePhysics';
import { getStage, STAGES } from '../src/stage/stages';
import { terrainHeightAt } from '../src/stage/terrain';

let st: StagePhysics;
beforeAll(async () => {
  await initRapier();
  st = buildStagePhysics(createPhysicsWorld(), getStage('snow-01'));
});

describe('realistic look: the ground', () => {
  it('only names ponds on maps that exist, all of them snow', () => {
    for (const id of Object.keys(CONFIG.real.ponds)) expect(getStage(id).def.biome).toBe('snow');
  });

  it('keeps the snow banks off the driving line, the side roads and the bridge', () => {
    const hit = makeRoadHit();
    let n = 0;
    for (const g of buildBanks(st)) {
      const p = g.getAttribute('position');
      const half = CONFIG.real.bank.across;
      for (let r = 0; r + half <= p.count; r += half) {
        const mid = r + (half >> 1);
        const [x, y, z] = [p.getX(mid), p.getY(mid), p.getZ(mid)];
        expect(st.index.nearest(x, z, 40, hit)).toBe(true);
        expect(hit.dist).toBeGreaterThan(hit.width / 2 + 0.4);
        expect(sideEdge(st.sides, x, z, 30)).toBeGreaterThan(0);
        expect(y - terrainHeightAt(st.terrain, x, z)).toBeLessThan(CONFIG.real.bank.highM * 1.6 + 0.5);
        n++;
      }
      g.dispose();
    }
    expect(n).toBeGreaterThan(1500);
  });

  it('fills hollows with level ice that never covers the road', () => {
    const hit = makeRoadHit();
    const list = CONFIG.real.ponds['snow-01'] ?? [];
    expect(list.length).toBeGreaterThan(3);
    for (const [s, side, drop] of list) {
      const p = buildPond(st, s, side, drop);
      expect(p, `${s}`).not.toBeNull();
      if (!p) continue;
      const v = p.geometry.getAttribute('position');
      for (let i = 0; i < v.count; i++) expect(v.getY(i)).toBeCloseTo(p.y, 4);
      // Wherever there is ice to be seen, the road is higher or somewhere else
      for (let x = p.x - p.r; x < p.x + p.r; x += 2) for (let z = p.z - p.r; z < p.z + p.r; z += 2) {
        if (!p.covers(x, z)) continue;
        if (!st.index.nearest(x, z, 40, hit)) continue;
        const edge = hit.dist - hit.width / 2;
        expect(edge).toBeGreaterThan(5);
        // Where a car can still get to, the ice lies as good as on the ground
        if (edge < 14) expect(p.y - terrainHeightAt(st.terrain, x, z)).toBeLessThan(0.25);
      }
      p.geometry.dispose();
    }
  });

  it('turns road uv into metres across and along', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -9, 0, 0, -8, 0, 0, 8, 0, 0, 9, 1.5, 0, -9, 1.5, 0, -8, 1.5, 0, 8, 1.5, 0, 9], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0.1, 2, 0.9, 2, 1, 2, 0, 2.15, 0.1, 2.15, 0.9, 2.15, 1, 2.15], 2));
    roadMetres(g);
    const at = g.getAttribute('aRoad');
    expect([at.getX(1), at.getX(2)]).toEqual([-8, 8]);
    expect(at.getY(0)).toBeCloseTo(20);
    expect(at.getY(7)).toBeCloseTo(21.5);
    expect(g.getAttribute('aAcross').getZ(5)).toBeCloseTo(1);
  });

  it('throws the shadow of a tree away from the sun', () => {
    const el = 0.25;
    const sun = new THREE.Vector3(Math.cos(el), Math.sin(el), 0);
    const t = { ...st.terrain, ncols: 40, nrows: 40, cell: 5, minX: 0, minZ: 0 };
    const m = buildShade(t, [[100, 100, 2, 10]], sun, 400);
    const at = (x: number, z: number, k: number): number => m.data[(Math.floor((z * m.size) / m.spanM) * m.size + Math.floor((x * m.size) / m.spanM)) * 2 + k] ?? 0;
    expect(at(100, 100, 0)).toBeGreaterThan(150); // under the crown
    expect(at(85, 100, 1)).toBeGreaterThan(200); // behind it
    expect(at(115, 100, 1)).toBe(0); // toward the sun
    expect(at(85, 110, 1)).toBe(0); // beside it
  });
});

describe('realistic look: trees and quality steps', () => {
  it('keeps every near tree affordable, on the ground and about as big as the low-poly one', () => {
    for (const k of [...Object.keys(TREES), ...Object.keys(BUSHES)] as PlantKind[]) {
      const g = treeGeometry(k);
      expect((g.getIndex()?.count ?? 0) / 3, k).toBeLessThan(1100);
      g.computeBoundingBox();
      const b = g.boundingBox;
      // (the lowest branches of the wide firs hang down into the snow)
      expect(b?.min.y ?? 0, k).toBeGreaterThan(-1.8);
      expect(b?.max.y ?? 0, k).toBeLessThan(16);
      expect(b?.max.x ?? 0, k).toBeLessThan(5.2);
      for (const a of ['position', 'normal', 'uv', 'aFir', 'color']) expect(g.getAttribute(a).array.every((v) => Number.isFinite(v)), `${k} ${a}`).toBe(true);
      g.dispose();
    }
  });

  it('gives old saves the realistic look and remembers when it is switched off', () => {
    expect(migrate({ v: 2 }).settings.realLook).toBe(true);
    expect(migrate({ v: 2, settings: { realLook: false } }).settings.realLook).toBe(false);
  });
});

describe('realistic look: one system for all lands', () => {
  const lum = (c: THREE.Color): number => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

  it('has a block of settings for every land', () => {
    for (const b of ALL_BIOMES) {
      const L = CONFIG.real.lands[b];
      expect(L, b).toBeDefined();
      expect(L.ambient).toBeGreaterThan(0.1);
      expect(L.hills.rock).toHaveLength(2);
    }
  });

  it('gives every map light to drive by, from what the map already has', () => {
    const c = new THREE.Color();
    const sun = new THREE.Vector3(0.9, 0.3, 0.1).normalize();
    for (const { def } of STAGES) {
      const p = getStage(def.id);
      const A = airOf(p);
      for (const q of [A.low, A.lowSun, A.mid, A.midSun, A.top, A.glow, A.haze, A.cloudLit, A.cloudShade, A.sun]) for (const v of [q.r, q.g, q.b]) {
        expect(Number.isFinite(v), def.id).toBe(true);
        expect(v, def.id).toBeGreaterThanOrEqual(-0.12);
      }
      // Never darker than this, never a searchlight
      expect(A.ambient, def.id).toBeGreaterThan(0.14);
      expect(lum(A.sun), def.id).toBeGreaterThan(0.12);
      expect(lum(A.sun), def.id).toBeLessThan(5.5);
      expect(A.far, def.id).toBeGreaterThan(150);
      const mean = meanLight(A, sun, new THREE.Color(0x404040));
      expect(mean, def.id).toBeGreaterThan(0.004);
      expect(lum(airColor(c, A, { x: 1, y: 0.03, z: 0 }, sun)), def.id).toBeLessThan(3);
    }
  });

  it('gets darker into the night and greyer in bad weather', () => {
    const p = getStage('forest-01');
    const [day, late, rain] = [airOf(p), airOf({ ...p, night: 0.9 }), airOf({ ...p, weather: 'storm' })];
    expect(lum(late.sun)).toBeLessThan(lum(day.sun));
    expect(late.stars).toBeGreaterThan(0.5);
    expect(day.stars).toBe(0);
    expect(lum(rain.sun)).toBeLessThan(lum(day.sun) * 0.4);
    expect(rain.cover).toBeGreaterThan(day.cover);
    expect(rain.far).toBeLessThan(day.far);
  });

  it('knows a surface for every kind of road in every land', () => {
    expect(roadKind('snow', 'tarmac')).toBe('cleared');
    expect(roadKind('snow', 'gravel')).toBe('road');
    expect(roadKind('city', 'tarmac')).toBe('tar');
    expect(roadKind('desert', 'sand')).toBe('track');
    expect(roadKind('tunnel', 'ice')).toBe('road');
  });

  it('builds every kind of horizon, lower toward the sea and tallest at the great mountain', () => {
    const base = { sea: null, island: false, peakAt: 1, high: 0.6 };
    for (const kind of ['range', 'mesas', 'peaks', 'city', 'volcano', 'plains', 'peak'] as const) {
      const g = horizonRing(7, { ...base, kind });
      const p = g.getAttribute('position');
      let [best, at] = [-Infinity, 0];
      for (let i = 0; i < p.count; i++) if (p.getY(i) > best) [best, at] = [p.getY(i), Math.atan2(p.getZ(i), p.getX(i))];
      expect(best, kind).toBeGreaterThan(60);
      expect(best, kind).toBeLessThan(1900);
      if (greatPeak({ ...base, kind })) expect(Math.abs(at - 1), kind).toBeLessThan(0.15);
      g.dispose();
    }
    const g = horizonRing(7, { ...base, kind: 'range', sea: 0 });
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (Math.abs(Math.atan2(p.getZ(i), p.getX(i))) < 0.9) expect(p.getY(i)).toBeLessThan(0);
    g.dispose();
    const t = townRing(3);
    expect(t.getAttribute('position').count).toBeLessThan(190 * 12 + 1);
    t.dispose();
  });
});

describe('realistic look: keeping the rhythm of the screen', () => {
  /** A computer: the chip needs `fixed` + `full` ms at one point per point of the page; `tells`: the browser says so. */
  const run = (p: Pace, seconds: number, m: { fixed: number; full: number; cpu?: number; hz?: number; tells?: boolean }): { fps: number; changes: number } => {
    const hz = m.hz ?? 60;
    let [t, n, changes, late] = [0, 0, 0, 0];
    while (t < seconds) {
      const gpu = m.fixed + m.full * p.level.pixels ** 2;
      const work = Math.max(gpu, m.cpu ?? 4) / 1000;
      const dt = Math.max(1, Math.ceil(work * hz - 0.02)) / hz;
      t += dt;
      n++;
      if (t > seconds - 10) late++;
      if (p.note(dt, m.tells === false || n % 5 ? null : gpu)) changes++;
    }
    return { fps: late / 10, changes };
  };

  it('finds 60 pictures a second on a weak chip, and stays there', () => {
    for (const tells of [true, false]) {
      const p = new Pace(1.25, 0);
      const r = run(p, 60, { fixed: 4, full: 22, tells });
      expect(r.fps, `tells ${String(tells)}`).toBeGreaterThan(tells ? 58 : 54);
      expect(p.level.pixels).toBeLessThan(0.8);
      expect(p.tooSlow).toBe(false);
    }
  });

  it('uses all points on a strong one', () => {
    const p = new Pace(2, 0);
    run(p, 30, { fixed: 1, full: 3 });
    expect(p.level.pixels).toBe(1.5);
    p.begin();
    expect(p.level).toEqual({ pixels: 1.5, out: 1.5, scale: 1, lite: false });
  });

  it('the finished picture has as many points as the screen, however few the scene gets', () => {
    for (const screen of [1, 1.25, 1.5]) {
      const p = new Pace(screen, 0);
      run(p, 60, { fixed: 7, full: 16 });
      expect(p.level.pixels).toBeLessThan(screen);
      expect(p.level.out).toBe(screen);
      expect(p.level.scale).toBeCloseTo(p.level.pixels / screen, 6);
    }
  });

  it('rather loses a few pictures a second than the sharpness of the screen', () => {
    const at = (fps: number, chip: number): number => {
      const p = new Pace(1.25, CONFIG.real.pace.steps[CONFIG.real.pace.steps.length - 1] ?? 0);
      for (let t = 0; t < 30; t += 1 / fps) p.note(1 / fps, chip);
      return p.level.out;
    };
    expect(at(52, 18)).toBe(1.25);
    expect(at(30, 30)).toBeLessThan(1);
  });

  it('forgets a step from the time when the picture was stretched', () => {
    expect(new Pace(1.25, 0.5).level.pixels).toBe(CONFIG.real.pace.start);
    expect(new Pace(1.25, 0.72).level.pixels).toBe(0.72);
  });

  it('comes back quickly when there is room', () => {
    const p = new Pace(1.25, 0.57);
    run(p, 8, { fixed: 3, full: 5 });
    expect(p.level.pixels).toBe(1.25);
  });

  it('does not wander about', () => {
    const p = new Pace(1.25, 0);
    run(p, 30, { fixed: 3, full: 14 });
    expect(run(p, 60, { fixed: 3, full: 14 }).changes).toBeLessThanOrEqual(4);
  });

  it('does not make the picture coarse when something else is slow', () => {
    const p = new Pace(1, 0);
    run(p, 20, { fixed: 2, full: 4, cpu: 22 });
    expect(p.level.pixels).toBeGreaterThanOrEqual(0.9);
  });

  it('gives up only where nothing helps', () => {
    const p = new Pace(1, 0);
    run(p, 40, { fixed: 40, full: 30 });
    expect(p.level.pixels).toBe(CONFIG.real.pace.steps[CONFIG.real.pace.steps.length - 1]);
    expect(p.level.out).toBe(CONFIG.real.pace.outLeast);
    expect(p.tooSlow).toBe(true);
  });

  it('takes a screen with 30 pictures a second for what it is, and a fast one too', () => {
    const slow = new Pace(1, 0);
    run(slow, 40, { fixed: 1, full: 3, hz: 30, tells: false });
    expect(slow.tooSlow).toBe(false);
    expect(slow.level.pixels).toBeGreaterThanOrEqual(0.9);
    const fast = new Pace(1, 0);
    expect(run(fast, 40, { fixed: 2, full: 8, hz: 144 }).fps).toBeGreaterThan(70);
  });

  it('HIGH keeps more points than AUTO', () => {
    const p = new Pace(1.25, CONFIG.real.pace.out, CONFIG.real.pace.highLeast);
    run(p, 40, { fixed: 30, full: 30 });
    expect(p.level.pixels).toBe(CONFIG.real.pace.highLeast);
  });
});
