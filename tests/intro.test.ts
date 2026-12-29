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
import { spotOf } from '../src/home/spots';
import { sampleAtDist } from '../src/stage/stageGen';
import { STEPS } from '../src/game/loadSteps';
import { SECRET_HINT, TIPS, pickTip, tipText, type TipContext } from '../src/game/tips';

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
      const spot = spotOf(id);
      const at = sampleAtDist(st.data, spot.s) * 3;
      const place = new THREE.Vector3(st.data.pos[at] ?? 0, st.data.pos[at + 1] ?? 0, st.data.pos[at + 2] ?? 0);
      const cave = st.scenery.cave;
      const fly = new Flyby({ data: st.data, ground: (x, z) => terrainHeightAt(st.terrain, x, z), front, player, car: { s: spot.s, at: place, view: new THREE.Vector3(st.data.tan[at] ?? 1, 0, st.data.tan[at + 2] ?? 0).normalize() }, cave: cave !== null, calm: false });
      const focus = new THREE.Vector3();
      const last = new THREE.Vector3();
      const hit = makeRoadHit();
      let shot = -1;
      while (!fly.done) {
        cam.position.copy(drive);
        cam.quaternion.copy(look);
        cam.fov = 60;
        fly.update(1 / 60, cam, focus);
        // Your car has a camera of its own (home/parked.ts)
        if (fly.now().name === 'car') continue;
        const p = cam.position;
        const roof = cave?.roof.at(p.x, p.z) ?? Number.NaN;
        if (Number.isFinite(roof)) expect(p.y, `${id} ${fly.now().name} ${fly.t.toFixed(2)} s: under the roof`).toBeLessThan(roof - 0.8);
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

  it('take less than eight seconds; with reduced motion only your car and the grid', () => {
    const F = CONFIG.flyby;
    expect(F.wideS + F.runS + F.carS + F.gridS).toBeLessThan(7.7);
    const pw = createPhysicsWorld();
    const st = buildStagePhysics(pw, getStage('forest-01'));
    const o = { data: st.data, ground: () => 0, front: new THREE.Vector3(), player: new THREE.Vector3(), cave: false };
    const car = { s: 400, at: new THREE.Vector3(), view: new THREE.Vector3(1, 0, 0) };
    expect(new Flyby({ ...o, car, calm: false }).shots.map((s) => s.name)).toEqual(['wide', 'run', 'car', 'grid']);
    expect(new Flyby({ ...o, car, calm: true }).shots.map((s) => s.name)).toEqual(['car', 'grid']);
    expect(new Flyby({ ...o, car: null, calm: false }).shots.map((s) => s.name)).toEqual(['wide', 'run', 'grid']);
    st.dispose();
    pw.world.free();
  });

  it('say what the loading does, in order, and never go back', () => {
    const steps = Object.values(STEPS);
    steps.forEach(([v, what], i) => {
      expect(v).toBeGreaterThan(steps[i - 1]?.[0] ?? 0);
      expect(v).toBeLessThan(1);
      expect(what.length).toBeGreaterThan(5);
    });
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

  it('keep the secret car apart, and say no more than the hint', () => {
    expect(TIPS.some((t) => t.tag === 'SECRET CAR' || t.text === SECRET_HINT)).toBe(false);
    expect(SECRET_HINT).toBe('Somebody in the garage is waiting for a driver who wins every Career race on Hard.');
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
