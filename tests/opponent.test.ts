// Challenge opponents: ghost rival (kinematic), simulation bubble switching without a pop.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { getStage } from '../src/stage/stages';
import { Opponent } from '../src/game/ai/opponent';
import { TIERS } from '../src/game/challenge';
import { defaultSetup } from '../src/car/setup';
import { bestTyre } from '../src/game/ai/aiSetup';
import { poseAtSample } from '../src/stage/stageGen';
import { makePose } from '../src/stage/stagePhysics';


async function setup(stageId: string, ghost: boolean) {
  await initRapier();
  const pw = createPhysicsWorld();
  const stage = buildStagePhysics(pw, getStage(stageId));
  const scene = new THREE.Scene();
  const rival = TIERS[ghost ? 0 : 2]!.rivals[0]!;
  const opp = new Opponent({
    pw,
    stage,
    scene,
    rival,
    setup: { ...defaultSetup(rival.carId), tyre: bestTyre(stage.data) },
    gripUse: 0.91,
    tier: ghost ? 1 : 3,
    seed: 1234,
    ghost,
    grid: stage.spawn,
  });
  return { pw, stage, scene, opp };
}

describe('opponent', () => {
  it('ghost rival finishes on its own (kinematic only, deterministic)', async () => {
    const times: number[] = [];
    for (let run = 0; run < 2; run++) {
      const { pw, stage, opp } = await setup('forest-02', true);
      const far = new THREE.Vector3(1e5, 0, 1e5);
      for (let t = 0; t < 120 * 60 && !opp.finished; t++) {
        opp.savePrev();
        opp.fixedUpdate(true, t, far, 0, false);
        pw.world.step(pw.eventQueue);
        opp.postPhysics(t + 1, true);
        opp.render(1);
      }
      expect(opp.finished).toBe(true);
      expect(opp.mode).toBe('kinematic');
      times.push(opp.finishMs);
      const author = getStage('forest-02').def.medalTimesMs.author;
      expect(opp.finishMs).toBeGreaterThan(author * 0.9);
      expect(opp.finishMs).toBeLessThan(author * 1.6);
      opp.dispose();
      stage.dispose();
      pw.world.free();
    }
    expect(times[0]).toBe(times[1]);
  }, 60_000);

  it('leaves the bubble, then wakes into full physics without a pop, and finishes', async () => {
    const { pw, stage, opp } = await setup('desert-01', false);
    const d = stage.data;
    const start = stage.spawn.pos;
    const player = new THREE.Vector3(start.x, start.y, start.z);
    let wentKinematic = -1;
    let woke = -1;
    let maxJump = 0;
    const prev = new THREE.Vector3();
    const pose = makePose();
    for (let t = 0; t < 150 * 60 && !opp.finished; t++) {
      // Player parked at the start until the AI is 600 m along, then follows 30 m behind it.
      if (wentKinematic >= 0 && opp.u > 600) {
        const i = Math.max(0, d.dist.findIndex((s) => s >= opp.u) - 20);
        poseAtSample(d, i, 1, pose);
        player.set(pose.pos.x, pose.pos.y, pose.pos.z);
      }
      prev.copy(opp.position);
      const before = opp.mode;
      opp.savePrev();
      opp.fixedUpdate(true, t, player, 0, true);
      if (before !== opp.mode) {
        if (opp.mode === 'kinematic' && wentKinematic < 0) wentKinematic = t;
        else if (opp.mode === 'full' && woke < 0) woke = t;
        maxJump = Math.max(maxJump, prev.distanceTo(opp.position));
      }
      pw.world.step(pw.eventQueue);
      opp.postPhysics(t + 1, true);
    }
    expect(wentKinematic).toBeGreaterThan(0);
    expect(woke).toBeGreaterThan(wentKinematic);
    expect(maxJump).toBeLessThan(1.5); // one tick of travel + small lift: no visible pop
    expect(opp.finished).toBe(true);
    expect(opp.mode).toBe('full');
    opp.dispose();
    stage.dispose();
    pw.world.free();
  }, 60_000);
});
