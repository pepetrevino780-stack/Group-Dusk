import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { FixedLoop } from '../src/core/loop';
import { poseFromYaw } from '../src/car/vehicle';
import { makeSim, scriptedInput } from './helpers/sim';

describe('vehicle (phase 2 acceptance)', () => {
  it('same inputs for 600 ticks twice -> identical final position', async () => {
    const run = async (): Promise<number[]> => {
      const sim = await makeSim();
      for (let t = 0; t < 600; t++) sim.tick(scriptedInput(t, sim.input));
      const p = sim.car.chassis.translation();
      const r = sim.car.chassis.rotation();
      const out = [p.x, p.y, p.z, r.x, r.y, r.z, r.w];
      sim.dispose();
      return out;
    };
    const a = await run();
    const b = await run();
    expect(a).toEqual(b);
    // sanity: the car actually moved
    expect(Math.hypot(a[0] ?? 0, a[2] ?? 0)).toBeGreaterThan(30);
  });

  it('identical tick count and final position at 30/60/144/165 Hz display rates', async () => {
    const results: string[] = [];
    for (const hz of [30, 60, 144, 165]) {
      const sim = await makeSim();
      let tickNo = 0;
      const loop = new FixedLoop({
        savePrevTransforms: () => sim.car.savePrev(),
        pollInput: () => {},
        fixedUpdate: (step) => {
          sim.car.fixedUpdate(scriptedInput(tickNo, sim.input), step);
        },
        stepPhysics: () => sim.pw.world.step(sim.pw.eventQueue),
        drainEvents: () => {
          sim.pw.eventQueue.drainContactForceEvents(() => {});
          sim.pw.eventQueue.drainCollisionEvents(() => {});
        },
        postPhysics: () => {
          sim.car.captureCurrent();
          tickNo++;
        },
        render: () => {},
      });
      const frames = hz * 10;
      for (let i = 0; i <= frames; i++) loop.frame((i * 1000) / hz);
      const p = sim.car.chassis.translation();
      results.push(`${tickNo}:${p.x},${p.y},${p.z}`);
      sim.dispose();
    }
    expect(results[0]?.startsWith('600:')).toBe(true);
    expect(new Set(results).size).toBe(1);
  });

  it('pressing left turns the car left', async () => {
    const sim = await makeSim();
    // Accelerate straight along +X, then steer left. Facing +X, left is -Z.
    for (let t = 0; t < 90; t++) sim.tick(sim.input.set(0, 1));
    for (let t = 0; t < 90; t++) sim.tick(sim.input.set(-1, 1));
    const p = sim.car.chassis.translation();
    expect(p.z).toBeLessThan(-2);
    sim.dispose();
    const sim2 = await makeSim();
    for (let t = 0; t < 90; t++) sim2.tick(sim2.input.set(0, 1));
    for (let t = 0; t < 90; t++) sim2.tick(sim2.input.set(1, 1));
    expect(sim2.car.chassis.translation().z).toBeGreaterThan(2);
    sim2.dispose();
  });

  it('accelerates forward on throttle and speed reads positive', async () => {
    const sim = await makeSim();
    // Face +Z (clear lane on the test ground): yaw -90 deg maps +X onto +Z.
    sim.car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
    let t100 = -1;
    for (let t = 0; t < 600 && t100 < 0; t++) {
      sim.tick(sim.input.set(0, 1));
      if (sim.car.speed >= 100 / 3.6) t100 = (t + 1) / 60;
    }
    expect(sim.car.speed).toBeGreaterThan(100 / 3.6 - 0.5);
    expect(sim.car.chassis.translation().z).toBeGreaterThan(30);
    expect(t100).toBeGreaterThan(2.5);
    expect(t100).toBeLessThan(8);
    console.log(`comet 0-100 km/h: ${t100.toFixed(2)} s`);
    sim.dispose();
  });

  it('cannot stay flipped: upside-down + slow raises autoRight within 1.5 s', async () => {
    const sim = await makeSim();
    // Place the car on its roof at rest.
    const roof = { pos: { x: -20, y: 2, z: 30 }, rot: { x: 1, y: 0, z: 0, w: 0 } };
    sim.car.reset(roof);
    let fired = -1;
    for (let t = 0; t < 240 && fired < 0; t++) {
      sim.tick(sim.input.set(0, 0));
      if (sim.car.events.autoRight) fired = t;
    }
    expect(fired).toBeGreaterThan(0);
    expect(fired / 60).toBeLessThanOrEqual(CONFIG.handling.autoRightAfterS + 1.0);
    // Session respawns the car upright; it should then settle on its wheels.
    sim.car.respawn(sim.ground.spawn);
    for (let t = 0; t < 120; t++) sim.tick(sim.input.set(0, 0));
    expect(sim.car.groundedCount).toBe(4);
    sim.dispose();
  });

  it('restart resets pose and velocity in well under 1 s', async () => {
    const sim = await makeSim();
    for (let t = 0; t < 300; t++) sim.tick(sim.input.set(0.3, 1));
    const t0 = performance.now();
    sim.car.reset(poseFromYaw(0, 1.2, 0, 0));
    const ms = performance.now() - t0;
    const v = sim.car.chassis.linvel();
    expect(Math.hypot(v.x, v.y, v.z)).toBe(0);
    expect(sim.car.chassis.translation().x).toBeCloseTo(0, 5);
    expect(ms).toBeLessThan(1000);
    sim.dispose();
  });

  it('jumps a ramp and lands with an impact event', async () => {
    const sim = await makeSim();
    let landed = 0;
    let maxAir = 0;
    for (let t = 0; t < 600; t++) {
      sim.tick(sim.input.set(0, 1));
      maxAir = Math.max(maxAir, sim.car.airTime);
      if (sim.car.events.landingImpact > 0) landed++;
    }
    expect(maxAir).toBeGreaterThan(0.3);
    expect(landed).toBeGreaterThan(0);
    sim.dispose();
  });
});
