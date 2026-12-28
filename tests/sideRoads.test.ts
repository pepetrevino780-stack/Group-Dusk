import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier, RAPIER } from '../src/core/physics';
import { parseSave } from '../src/core/save';
import { bendHelp, easeHelp, helpedSteer, roadSteer, sideRoadUnder } from '../src/game/steerHelp';
import { collectEgg, eggSpot, EGGS, EGG_COUNT } from '../src/stage/eggs';
import { SIDE_ROADS } from '../src/stage/sideRoadTable';
import { buildStagePhysics, generateStageGeometry } from '../src/stage/stagePhysics';
import { CAREER_IDS, STAGES, getStage } from '../src/stage/stages';
import { makeRoadHit } from '../src/stage/roadIndex';

beforeAll(async () => {
  await initRapier();
});

describe('alternative paths', () => {
  it('nearly every Career stage has at least one, clear of checkpoints', () => {
    // No room between walls, lava or houses in a few of them
    const none = new Set(['loop-stadium', 'tunnel-05', 'tunnel-06', 'tunnel-08', 'volcano-05', 'savanna-07']);
    for (const id of CAREER_IDS) if (!none.has(id)) expect(SIDE_ROADS[id]?.length ?? 0, id).toBeGreaterThan(0);
    for (const p of STAGES) {
      const g = generateStageGeometry(p);
      for (const s of g.sides) for (const gi of g.data.gates) {
        const at = g.data.dist[gi] ?? 0;
        expect(at > s.def.from && at < s.def.to, `${p.def.id} gate ${at.toFixed(0)}`).toBe(false);
      }
    }
  });

  for (const id of ['forest-02', 'desert-06', 'snow-05']) {
    it(`${id}: the ground never pokes through, and there is no step where they meet the road`, () => {
      const pw = createPhysicsWorld();
      const st = buildStagePhysics(pw, getStage(id));
      pw.world.step(pw.eventQueue);
      const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
      const road = new Set(st.roadHandles);
      let poke = 0;
      let step = 0;
      for (const s of st.sides) {
        const l = s.line;
        for (const lat of [-2.63, 0.07, 2.57]) {
          let last = Number.NaN;
          for (let i = 0; i < l.count; i++) {
            // a hair off the triangle edges, which a ray can slip through
            ray.origin = { x: (l.pos[i * 3] ?? 0) + (l.tan[i * 3] ?? 0) * 0.2 + (l.right[i * 3] ?? 0) * lat, y: st.terrain.maxH + 20, z: (l.pos[i * 3 + 2] ?? 0) + (l.tan[i * 3 + 2] ?? 0) * 0.2 + (l.right[i * 3 + 2] ?? 0) * lat };
            const top = pw.world.castRay(ray, 400, true);
            expect(top).not.toBeNull();
            if (!top) continue;
            if (top.collider.handle === st.terrainHandle) poke++;
            const y = -top.timeOfImpact;
            const kick = Math.abs((l.kick[i] ?? 0) - (l.kick[i - 1] ?? 0));
            if (!Number.isNaN(last)) step = Math.max(step, Math.abs(y - last) - kick - 0.18 * CONFIG.stage.sampleM);
            last = y;
          }
        }
      }
      expect(road.size).toBeGreaterThan(0);
      expect(poke).toBe(0);
      expect(step).toBeLessThan(0.2);
      st.dispose();
      expect(pw.world.colliders.len()).toBe(0);
      pw.world.free();
    });
  }
});

describe('steering help', () => {
  const g = generateStageGeometry(getStage('desert-01'));
  const d = g.data;
  const car = (i: number, turn = 0): Parameters<typeof roadSteer>[3] => {
    const a = Math.atan2(d.tan[i * 3 + 2] ?? 0, d.tan[i * 3] ?? 1) + turn;
    return { x: d.pos[i * 3] ?? 0, z: d.pos[i * 3 + 2] ?? 0, fx: Math.cos(a), fz: Math.sin(a), speed: 25 };
  };

  it('points a car that drifted off its heading back along the road', () => {
    expect(Math.abs(roadSteer(d, 30, 0, car(30)))).toBeLessThan(0.25);
    expect(roadSteer(d, 30, 0, car(30, 0.3))).toBeLessThan(-0.2);
    expect(roadSteer(d, 30, 0, car(30, -0.3))).toBeGreaterThan(0.2);
    expect(roadSteer(d, 30, 0, car(30, Math.PI))).toBe(0);
  });

  it('works with the keys released, never fights the player', () => {
    expect(helpedSteer(0, 0.5, 25)).toBeCloseTo(0.5 * CONFIG.steerHelp.idle);
    expect(helpedSteer(1, 0.3, 25)).toBeLessThan(1);
    expect(helpedSteer(1, 0.3, 25)).toBeGreaterThan(0.3);
    expect(helpedSteer(-1, 0.8, 8)).toBe(-1); // turning off the road, slowly: all yours
    expect(helpedSteer(-1, 0.8, 35)).toBeLessThan(-0.5);
  });

  it('catches a car that runs wide in a bend, and leaves a tidy or turning-off one alone', () => {
    let i = 0;
    for (let k = d.spawnIndex; k < d.count; k++) if (Math.abs(d.curvature[k] ?? 0) > Math.abs(d.curvature[i] ?? 0)) i = k;
    const c = d.curvature[i] ?? 0;
    const out = Math.sign(c); // + = left bend, so the outside is on the right (+)
    const half = (d.width[i] ?? 8) / 2;
    const v = 24;
    const b = { hold: 0, ease: 0 };
    const at = (demand: number, lateral: number, steer: number): { hold: number; ease: number } => {
      bendHelp(d, d.curvature, i, lateral, v, (Math.abs(c) * v) / demand, steer, b);
      return { ...b };
    };
    expect(at(0.7, 0, -out).ease).toBe(0); // well inside the limit
    expect(at(1, -out * half * 0.5, -out).ease).toBeLessThan(0.05); // at the limit on a good line
    const wide = at(1.1, out * half * 0.8, -out);
    expect(wide.hold).toBeGreaterThan(0.9);
    expect(wide.ease).toBeGreaterThan(0.6);
    expect(at(1.1, out * half * 0.8, out).hold).toBe(0); // steering off the road is the player's choice
    const m = { hold: 0, ease: 0 };
    easeHelp(m, wide, 1 / 60);
    expect(m.hold).toBeLessThan(0.2); // never in one jump
  });

  it('switches to an alternative path once the car is on it', () => {
    const s = g.sides[0];
    if (!s) throw new Error('no path');
    const i = Math.floor(s.line.count / 2);
    const x = s.line.pos[i * 3] ?? 0;
    const z = s.line.pos[i * 3 + 2] ?? 0;
    const hit = makeRoadHit();
    g.index.nearest(x, z, 80, hit);
    expect(sideRoadUnder(g.sides, x, z, hit.dist - hit.width / 2)).toBe(s);
    expect(sideRoadUnder(g.sides, x, z, -4)).toBeNull();
  });
});

describe('hidden finds', () => {
  it('stand beside a path, inside the track limits, with no tree in the way', () => {
    for (const id of Object.keys(EGGS)) {
      const g = generateStageGeometry(getStage(id));
      const e = eggSpot(id, g.sides);
      expect(e, id).not.toBeNull();
      if (!e) continue;
      const hit = makeRoadHit();
      expect(Math.min(...g.sides.map((s) => (s.index.nearest(e.x, e.z, 40, hit) ? hit.dist - hit.width / 2 : 99)))).toBeLessThan(CONFIG.boundary.warnM);
      expect(g.index.nearest(e.x, e.z, 60, hit) ? hit.dist - hit.width / 2 : 99, id).toBeGreaterThan(6);
      for (let i = 0; i < g.trees.count; i++) expect(Math.hypot((g.trees.pos[i * 3] ?? 0) - e.x, (g.trees.pos[i * 3 + 2] ?? 0) - e.z)).toBeGreaterThan(4);
    }
  });

  it('pay once, and extra for the last one', () => {
    const s = { eggs: [] as string[] };
    const paid = Object.keys(EGGS).map((id) => collectEgg(s, id));
    expect(paid[0]).toBe(CONFIG.eggs.coins);
    expect(paid[EGG_COUNT - 1]).toBe(CONFIG.eggs.coins + CONFIG.eggs.allCoins);
    expect(collectEgg(s, 'forest-02')).toBe(0);
    expect(collectEgg(s, 'forest-01')).toBe(0);
  });
});

describe('older saves', () => {
  it('keep medals and coins; times from the smaller tracks go', () => {
    const s = parseSave(JSON.stringify({ v: 2, coins: 900, medals: { 'forest-01': 'gold' }, bestMs: { 'forest-01': 30000 }, ghosts: { 'forest-01': 'AAAA' } }));
    expect(s.coins).toBe(900);
    expect(s.medals['forest-01']).toBe('gold');
    expect(s.bestMs).toEqual({});
    expect(s.ghosts).toEqual({});
    expect(parseSave(JSON.stringify({ ...s, bestMs: { 'forest-01': 50000 } })).bestMs['forest-01']).toBe(50000);
  });
});
