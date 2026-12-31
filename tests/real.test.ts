// The realistic snow look: everything about it that can be checked without a graphics card.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { migrate } from '../src/core/save';
import { buildBanks, buildPond, buildShade, roadMetres } from '../src/real/ground';
import { firGeometry, FIRS } from '../src/real/trees';
import { AutoQuality, realLadder } from '../src/render/autoQuality';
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
  it('only names maps that exist, all of them snow', () => {
    for (const id of CONFIG.real.stages) {
      expect(STAGES.some((q) => q.def.id === id)).toBe(true);
      expect(getStage(id).def.biome).toBe('snow');
    }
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
    const list = CONFIG.real.ponds['snow-01' as keyof typeof CONFIG.real.ponds];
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
  it('keeps a near fir affordable and inside its size', () => {
    for (const f of Object.values(FIRS)) {
      const g = firGeometry(f, 1);
      expect((g.getIndex()?.count ?? 0) / 3).toBeLessThan(1500);
      g.computeBoundingBox();
      expect(g.boundingBox?.max.y ?? 0).toBeLessThan(f.h * 1.02);
      expect(g.boundingBox?.max.x ?? 0).toBeLessThan(f.r * 1.3);
      g.dispose();
    }
  });

  it('steps down on a slow machine and gives the look up in the end', () => {
    const steps = realLadder(2);
    expect(steps.map((s) => s.pixels)).toEqual([1.5, 1.25, 1, 0.8, 0.8]);
    expect(steps[steps.length - 1]?.quality).toBe('low');
    expect(realLadder(1).map((s) => s.pixels)).toEqual([1, 0.8, 0.8]);
    const a = new AutoQuality('high', 1, 0, realLadder(1));
    expect(a.level).toEqual({ quality: 'high', pixels: 1 });
    for (let i = 0; i < 20 * 60 && a.level.quality === 'high'; i++) a.note(1 / 12);
    expect(a.level.quality).toBe('low');
    const b = new AutoQuality('high', 1, 0, realLadder(1));
    for (let i = 0; i < 60 * 60; i++) b.note(1 / 60);
    expect(b.level).toEqual({ quality: 'high', pixels: 1 });
  });

  it('gives old saves the realistic look and remembers when it is switched off', () => {
    expect(migrate({ v: 2 }).settings.realSnow).toBe(true);
    expect(migrate({ v: 2, settings: { realSnow: false } }).settings.realSnow).toBe(false);
  });
});
