import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { poseFromYaw } from '../src/car/vehicle';
import { DriftScore, driftCoins, driftRating } from '../src/game/driftScore';
import { makeOpenSim } from './helpers/sim';

const S = CONFIG.drift.score;
const STEP = CONFIG.physics.step;

function hold(d: DriftScore, seconds: number, over: { off?: boolean } = {}): ReturnType<DriftScore['tick']> {
  for (let t = 0; t < Math.round(seconds / STEP); t++) d.tick(STEP, true, 32, 24, over.off ?? false, false);
  return d.tick(STEP, false, 0, 24, false, false);
}
const rest = (d: DriftScore, s: number): void => {
  for (let t = 0; t < Math.round(s / STEP); t++) d.tick(STEP, false, 0, 24, false, false);
};

describe('drift score', () => {
  it('rates by time and pays more for longer slides', () => {
    expect([0.5, 0.8, 1.5, 2.3, 4].map(driftRating)).toEqual(['DRIFT', 'GOOD', 'GREAT', 'PERFECT', 'LEGENDARY']);
    const a = new DriftScore();
    const b = new DriftScore();
    expect(hold(b, 2)?.points ?? 0).toBeGreaterThan(hold(a, 1)?.points ?? 0);
    expect(hold(new DriftScore(), S.minS / 2)).toBeNull();
  });

  it('chains proper drifts, and the chain runs out', () => {
    const d = new DriftScore();
    const first = hold(d, 1)?.points ?? 0;
    rest(d, S.comboS / 2);
    expect(hold(d, 1)?.points ?? 0).toBeGreaterThan(first * 1.3);
    expect(d.combo).toBe(2);
    rest(d, S.comboS + 0.1);
    expect(d.combo).toBe(0);
    expect(d.bestCombo).toBe(2);
  });

  it('wiggling does not build a chain', () => {
    const d = new DriftScore();
    for (let i = 0; i < 10; i++) hold(d, 0.5);
    expect(d.combo).toBe(0);
    expect(d.multiplier).toBe(1);
  });

  it('a crash loses the drift and the chain; the verge makes it scrappy', () => {
    const d = new DriftScore();
    hold(d, 1);
    const banked = d.total;
    for (let t = 0; t < 60; t++) d.tick(STEP, true, 32, 24, false, false);
    expect(d.tick(STEP, true, 32, 24, false, true)?.kind).toBe('crash');
    expect([d.total, d.combo]).toEqual([banked, 0]);
    expect(hold(d, 1, { off: true })?.kind).toBe('scrappy');
    expect(driftCoins(1e9)).toBe(S.coinsMax);
  });
});

describe('held drift', () => {
  const run = async (easy: boolean): Promise<{ dir: number; deg: number; v0: number; v1: number; kick: number; end: number; upright: boolean }> => {
    const sim = await makeOpenSim('comet', 'gravel', easy);
    sim.car.reset(poseFromYaw(0, 1.2, -100, -Math.PI / 2));
    for (let t = 0; t < 900 && (t < 20 || sim.car.speed < 22); t++) sim.tick(sim.input.set(0, 1));
    const v0 = sim.car.vel.length();
    for (let t = 0; t < 110; t++) sim.tick(sim.input.set(1, 1, 0, t < 10));
    const at = { dir: sim.car.driftDir, deg: (Math.abs(sim.car.slideAngle) * 180) / Math.PI, v0, v1: sim.car.vel.length() };
    let kick = 0;
    for (let t = 0; t < 90; t++) {
      sim.tick(sim.input.set(t < 14 ? -1 : 0, 1));
      kick = Math.max(kick, sim.car.kickS);
    }
    const r = sim.car.chassis.rotation();
    const out = { ...at, kick, end: (Math.abs(sim.car.slideAngle) * 180) / Math.PI, upright: 1 - 2 * (r.x * r.x + r.z * r.z) > 0.9 };
    sim.dispose();
    return out;
  };

  it('a tap of the handbrake in a corner starts a slide that holds, and opposite lock ends it with a kick', async () => {
    const r = await run(true);
    expect(r.dir).toBe(1);
    expect(r.deg).toBeGreaterThan(25);
    expect(r.deg).toBeLessThan(50);
    expect(r.v1).toBeGreaterThan(r.v0 * 0.8);
    expect(r.kick).toBeGreaterThan(0);
    expect(r.end).toBeLessThan(5);
    expect(r.upright).toBe(true);
  });

  it('works the same way in Sport', async () => {
    expect((await run(false)).dir).toBe((await run(true)).dir);
    expect((await run(false)).dir).not.toBe(0);
  });
});
