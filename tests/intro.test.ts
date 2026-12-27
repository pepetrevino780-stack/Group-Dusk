// Opening shots and loading tips.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { Flyby } from '../src/camera/flyby';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { makeRoadHit } from '../src/stage/roadIndex';
import { getStage, CAREER_IDS } from '../src/stage/stages';
import { terrainHeightAt } from '../src/stage/terrain';
import { gridPoses } from '../src/game/session';
import { TIPS, pickTip, tipText, type TipContext } from '../src/game/tips';

beforeAll(() => initRapier());

describe('opening shots', () => {
  it('stay over the road, out of the hills and the trees, and end on the driving camera', () => {
    for (const id of [...CAREER_IDS, 'loop-quarry', 'loop-mesa', 'loop-lake', 'loop-stadium']) {
      const pw = createPhysicsWorld();
      const st = buildStagePhysics(pw, getStage(id));
      const grid = gridPoses(st.data, 6);
      const player = new THREE.Vector3().copy(grid[0]?.pos ?? st.spawn.pos);
      const front = new THREE.Vector3().copy(grid[1]?.pos ?? player);
      const k0 = st.data.spawnIndex * 3;
      const drive = new THREE.Vector3(player.x - 5.5 * (st.data.tan[k0] ?? 1), player.y + 2.6, player.z - 5.5 * (st.data.tan[k0 + 2] ?? 0));
      const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(drive, player, new THREE.Vector3(0, 1, 0)));
      const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
      const fly = new Flyby({ data: st.data, ground: (x, z) => terrainHeightAt(st.terrain, x, z), front, player, calm: false });
      const focus = new THREE.Vector3();
      const last = new THREE.Vector3();
      const hit = makeRoadHit();
      let shot = -1;
      while (!fly.done) {
        cam.position.copy(drive);
        cam.quaternion.copy(look);
        cam.fov = 60;
        fly.update(1 / 60, cam, focus);
        const p = cam.position;
        expect(Number.isFinite(p.x + p.y + p.z + cam.quaternion.w), id).toBe(true);
        const up = p.y - terrainHeightAt(st.terrain, p.x, p.z);
        expect(up, `${id} ${fly.now().name} ${fly.t.toFixed(2)} s: height`).toBeGreaterThan(0.55);
        if (up < 7 && st.index.nearest(p.x, p.z, 60, hit)) expect(hit.dist, `${id} ${fly.now().name} ${fly.t.toFixed(2)} s: from the road's edge`).toBeLessThan(hit.width / 2 + 4);
        for (let i = 0; i < st.trees.count; i++) {
          const dx = (st.trees.pos[i * 3] ?? 0) - p.x;
          const dz = (st.trees.pos[i * 3 + 2] ?? 0) - p.z;
          if (dx * dx + dz * dz < 2.2 && p.y < (st.trees.pos[i * 3 + 1] ?? 0) + 6 * (st.trees.scale[i] ?? 1)) throw new Error(`${id} ${fly.now().name} ${fly.t.toFixed(2)} s: inside a tree`);
        }
        const k = fly.now().k;
        if (k === shot) expect(p.distanceTo(last), `${id} ${fly.now().name} ${fly.t.toFixed(2)} s: jump`).toBeLessThan(2.2);
        shot = k;
        last.copy(p);
      }
      expect(cam.position.distanceTo(drive), id).toBeLessThan(0.02);
      expect(cam.quaternion.angleTo(look), id).toBeLessThan(0.02);
      expect(cam.fov).toBeCloseTo(60, 1);
      st.dispose();
      pw.world.free();
    }
  }, 120_000);

  it('take about six seconds, or just the grid with reduced motion', () => {
    const F = CONFIG.flyby;
    expect(F.glideS + F.runS + F.gridS).toBeLessThan(6.5);
  });
});

describe('loading tips', () => {
  const base: TipContext = { biome: 'forest', grounds: ['gravel'], drive: 'RWD', jumps: false, sides: 0, laps: 1, night: false, weather: 'clear', zones: [], fast: true, nitro: false, rivals: [], duel: false, egg: false, touch: false, easy: true, line: false, races: 0 };

  it('are short, unique and name no key on a phone', () => {
    expect(new Set(TIPS.map((t) => t.id)).size).toBe(TIPS.length);
    for (const t of TIPS) {
      expect(t.text.length, t.id).toBeLessThan(130);
      expect(tipText(t, true), t.id).not.toMatch(/\[|SPACE|press/i);
    }
  });

  it('start with the basics, then talk about the race ahead', () => {
    expect(pickTip(base).id).toBe('flat');
    expect(pickTip({ ...base, fast: false }).id).toBe('brake');
    expect(pickTip({ ...base, races: 2 }).id).toBe('drift');
    const seen = new Set<string>();
    for (let r = 10; r < 60; r++) {
      const t = pickTip({ ...base, races: r, grounds: ['snow'], rivals: ['greta'], drive: 'FWD' });
      expect(t.when ? t.when({ ...base, grounds: ['snow'], rivals: ['greta'], drive: 'FWD' }) : true).toBe(true);
      seen.add(t.id);
    }
    for (const id of ['snow', 'greta', 'fwd']) expect(seen).toContain(id);
    expect(seen).not.toContain('mud');
    expect(seen.size).toBeGreaterThan(8);
  });

  it('never repeat one from race to race', () => {
    for (let r = 0; r < 60; r++) {
      const c = { ...base, grounds: ['gravel', 'mud'] as const, sides: 2, jumps: true, nitro: true, rivals: ['roxy', 'wren'] as const };
      expect(pickTip({ ...c, races: r }).id).not.toBe(pickTip({ ...c, races: r + 1 }).id);
    }
  });
});
