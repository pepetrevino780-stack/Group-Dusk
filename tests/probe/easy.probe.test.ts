// How forgiving is the car for a keyboard player? (npm run probe -- easy)
import { it } from 'vitest';
import { poseFromYaw } from '../../src/car/vehicle';
import { CAR_IDS } from '../../src/types';
import { makeOpenSim } from '../helpers/sim';

const slide = (c: { currQuat: { x: number; y: number; z: number; w: number }; vel: { x: number; z: number } }): number => {
  const q = c.currQuat;
  const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
  const fz = 2 * (q.x * q.z - q.w * q.y);
  const a = Math.atan2(c.vel.z, c.vel.x) - Math.atan2(fz, fx);
  return (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180) / Math.PI;
};

it('easy probe', async () => {
  for (const id of CAR_IDS) {
    const sim = await makeOpenSim(id, (process.env['SURF'] ?? 'gravel') as 'gravel', !process.env['SPORT']);
    const go = (v: number): void => {
      sim.car.reset(poseFromYaw(0, 1.2, -150, -Math.PI / 2));
      for (let t = 0; t < 900 && (t < 20 || sim.car.speed < v); t++) sim.tick(sim.input.set(0, 1));
    };
    // Full key press, gas held, 1 s; then keys released: how far does it slide, how fast does it settle?
    go(25);
    let peak = 0;
    const yaw0 = Math.atan2(sim.car.vel.z, sim.car.vel.x);
    for (let t = 0; t < 60; t++) {
      sim.tick(sim.input.set(1, 1));
      peak = Math.max(peak, slide(sim.car));
    }
    const turned = ((Math.atan2(sim.car.vel.z, sim.car.vel.x) - yaw0) * 180) / Math.PI;
    let settle = -1;
    for (let t = 0; t < 180; t++) {
      sim.tick(sim.input.set(0, 1));
      const s = slide(sim.car);
      peak = Math.max(peak, s);
      if (s > 3) settle = -1;
      else if (settle < 0) settle = t / 60;
    }
    const kept = sim.car.speed;
    // Handbrake flick at 20 m/s: a proper slide, then a clean exit. Tight corner at 14 m/s.
    go(20);
    let hb = 0;
    let up = 1;
    for (let t = 0; t < 150; t++) {
      sim.tick(sim.input.set(t < 45 ? 1 : 0, 1, 0, t < 25));
      hb = Math.max(hb, slide(sim.car));
      const r = sim.car.chassis.rotation();
      up = Math.min(up, 1 - 2 * (r.x * r.x + r.z * r.z));
    }
    const hbEnd = slide(sim.car);
    go(14);
    const y1 = Math.atan2(sim.car.vel.z, sim.car.vel.x);
    for (let t = 0; t < 60; t++) sim.tick(sim.input.set(1, 0.5));
    const tight = Math.abs(((Math.atan2(sim.car.vel.z, sim.car.vel.x) - y1) * 180) / Math.PI);
    // Reverse from rest, 3 s
    sim.car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
    for (let t = 0; t < 180; t++) sim.tick(sim.input.set(0, 0, 1));
    console.log(`EASY ${id.padEnd(9)} turned in 1 s ${Math.abs(turned).toFixed(0)} deg | peak slide ${peak.toFixed(0)} deg | settles ${settle.toFixed(2)} s | handbrake slide ${hb.toFixed(0)}->${hbEnd.toFixed(0)} deg, upright ${up.toFixed(2)} | tight ${tight.toFixed(0)} deg/s | speed after ${(kept * 3.6).toFixed(0)} km/h | reverse ${(-sim.car.speed * 3.6).toFixed(0)} km/h`);
    sim.dispose();
  }
});
