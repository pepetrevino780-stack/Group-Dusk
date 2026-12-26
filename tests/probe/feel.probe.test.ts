// Tests A..J of the driving brief as numbers, for every car. npm run probe -- feel   [CARS=comet,kaze]
import { it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../../src/config';
import { RAPIER } from '../../src/core/physics';
import { COLLISION } from '../../src/config';
import { poseFromYaw, type Vehicle } from '../../src/car/vehicle';
import { CAR_IDS, type CarId, type Ground } from '../../src/types';
import { makeOpenSim, makeSim, type Sim } from '../helpers/sim';

const cars = (process.env['CARS']?.split(',') ?? [...CAR_IDS]) as CarId[];
const K = (v: number): string => (v * 3.6).toFixed(0);
const yawOf = (c: Vehicle): number => {
  const q = c.currQuat;
  return Math.atan2(-2 * (q.x * q.z - q.w * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
};
const beta = (c: Vehicle): number => {
  const d = Math.atan2(-c.vel.z, c.vel.x) - yawOf(c);
  return (Math.atan2(Math.sin(d), Math.cos(d)) * 180) / Math.PI;
};
const go = (sim: Sim, v: number): void => {
  sim.car.reset(poseFromYaw(-1500, 1.2, 0, 0));
  sim.car.nitro = 0;
  for (let t = 0; t < 60; t++) sim.tick(sim.input.set(0, 0, 0, true));
  for (let t = 0; t < 1500 && sim.car.speed < v; t++) sim.tick(sim.input.set(0, 1));
};
/** Steady corner: lateral g and radius after 1 s at full lock. */
const corner = (sim: Sim, v: number): { g: number; r: number; slide: number; t90: number } => {
  go(sim, v);
  let last = yawOf(sim.car);
  let rate = 0;
  let slide = 0;
  const rates: number[] = [];
  for (let t = 0; t < 75; t++) {
    sim.tick(sim.input.set(1, sim.car.speed < v ? 0.7 : 0));
    let d = yawOf(sim.car) - last;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    last = yawOf(sim.car);
    rate = Math.abs(d) * 60;
    rates.push(rate);
    slide = Math.max(slide, Math.abs(beta(sim.car)));
  }
  const avg = rates.slice(50).reduce((a, b) => a + b, 0) / 25;
  const sp = sim.car.vel.length();
  return { g: (avg * sp) / 9.81, r: sp / Math.max(0.01, avg), slide, t90: rates.findIndex((x) => x > avg * 0.9) / 60 };
};
const brake = (sim: Sim, v: number): number => {
  go(sim, v);
  const x0 = sim.car.currPos.x;
  for (let t = 0; t < 600 && sim.car.speed > 0.6; t++) sim.tick(sim.input.set(0, 0, 1));
  return sim.car.currPos.x - x0;
};
/** Held drift from 20 m/s: angle, speed kept, radius, with steer / throttle given. */
const drift = (sim: Sim, steer: number, gas: number, v = 20): { deg: number; keep: number; r: number; held: number; out: number } => {
  go(sim, v);
  for (let t = 0; t < 14; t++) sim.tick(sim.input.set(1, 1, 0, true));
  let sum = 0;
  let n = 0;
  let held = 0;
  let yaw = 0;
  let last = Math.atan2(-sim.car.vel.z, sim.car.vel.x);
  for (let t = 0; t < 120; t++) {
    sim.tick(sim.input.set(steer, gas));
    const h = Math.atan2(-sim.car.vel.z, sim.car.vel.x);
    yaw += Math.abs(Math.atan2(Math.sin(h - last), Math.cos(h - last)));
    last = h;
    if (Math.abs(beta(sim.car)) > 9) held++;
    if (t > 40) {
      sum += Math.abs(beta(sim.car));
      n++;
    }
  }
  const sp = sim.car.vel.length();
  let out = -1;
  for (let t = 0; t < 180; t++) {
    sim.tick(sim.input.set(0, 1));
    if (Math.abs(beta(sim.car)) > 3) out = -1;
    else if (out < 0) out = t / 60;
  }
  return { deg: sum / n, keep: sp / v, r: sp / Math.max(0.05, yaw / 2), held: held / 60, out };
};

it('feel', async () => {
  for (const id of cars) {
    const sim = await makeOpenSim(id, 'gravel', true);
    const c = sim.car;
    // I: acceleration
    c.reset(poseFromYaw(-1500, 1.2, 0, 0));
    c.nitro = 0;
    let t60 = 0;
    let t100 = 0;
    let t140 = 0;
    const acc: number[] = [];
    let v0 = 0;
    for (let t = 1; t < 1200; t++) {
      sim.tick(sim.input.set(0, 1));
      if (t % 30 === 0) {
        acc.push((c.speed - v0) * 2);
        v0 = c.speed;
      }
      if (!t60 && c.speed > 60 / 3.6) t60 = t / 60;
      if (!t100 && c.speed > 100 / 3.6) t100 = t / 60;
      if (!t140 && c.speed > 140 / 3.6) t140 = t / 60;
    }
    const top = c.speed;
    // Lift off at speed: engine braking
    go(sim, 30);
    for (let t = 0; t < 60; t++) sim.tick(sim.input.set(0, 0));
    const lift = 30 - c.speed;
    console.log(`I ${id.padEnd(9)} 0-60 ${t60.toFixed(2)} 0-100 ${t100.toFixed(2)} 0-140 ${t140 ? t140.toFixed(2) : '-'} top ${K(top)} | accel m/s2 per half second ${acc.slice(0, 10).map((x) => x.toFixed(1)).join(' ')} | lift-off loses ${K(lift)} km/h in 1 s | brake 100-0 ${brake(sim, 100 / 3.6).toFixed(1)} m`);
    const a = corner(sim, 8);
    const rows = [15, 25, 35, 42].map((v) => {
      const r = corner(sim, v);
      return `${K(v)}: ${r.g.toFixed(2)}g r${r.r.toFixed(0)} slide ${r.slide.toFixed(0)} turn-in ${r.t90.toFixed(2)}s`;
    });
    console.log(`A ${id.padEnd(9)} 29 km/h full lock: r ${a.r.toFixed(1)} m slide ${a.slide.toFixed(0)} | B ${rows.join(' | ')}`);
    const d = [drift(sim, 1, 1), drift(sim, 0.4, 1), drift(sim, 0.4, 0.45), drift(sim, -0.1, 1)];
    console.log(`C ${id.padEnd(9)} drift ${['lock+gas', 'half+gas', 'half+half gas', 'neutral'].map((n, k) => `${n}: ${d[k]!.deg.toFixed(0)}deg r${d[k]!.r.toFixed(0)} keeps ${(d[k]!.keep * 100).toFixed(0)}% held ${d[k]!.held.toFixed(1)}s recovers ${d[k]!.out.toFixed(2)}`).join(' | ')}`);
    // E: handbrake turn at 50 km/h
    go(sim, 14);
    const y0 = yawOf(c);
    for (let t = 0; t < 72; t++) sim.tick(sim.input.set(1, 0, 0, true));
    let turned = yawOf(c) - y0;
    turned = (Math.atan2(Math.sin(turned), Math.cos(turned)) * 180) / Math.PI;
    // H: nitro
    go(sim, 20);
    c.nitro = 1;
    const n: number[] = [];
    let w0 = c.speed;
    for (let t = 1; t <= 90; t++) {
      sim.tick(sim.input.set(0, 1, 0, false, true));
      if (t % 10 === 0) {
        n.push((c.speed - w0) * 6);
        w0 = c.speed;
      }
    }
    go(sim, 20);
    c.nitro = 1;
    let ns = 0;
    for (let t = 1; t <= 60; t++) {
      sim.tick(sim.input.set(0.6, 1, 0, false, true));
      ns = Math.max(ns, Math.abs(beta(c)));
    }
    console.log(`E ${id.padEnd(9)} handbrake turn 1.2 s: ${Math.abs(turned).toFixed(0)} deg, speed left ${K(c.speed)} | H nitro accel per 1/6 s ${n.map((x) => x.toFixed(1)).join(' ')} | slide while steering on nitro ${ns.toFixed(0)} deg`);
    sim.dispose();
  }
}, 600000);

it('surfaces', async () => {
  for (const id of cars.slice(0, 3)) {
    for (const surf of (process.env['GROUNDS']?.split(',') ?? ['tarmac', 'gravel', 'dirt', 'sand', 'mud', 'snow']) as Ground[]) {
      const sim = await makeOpenSim(id, surf, true);
      const r = corner(sim, 22);
      const b = brake(sim, 100 / 3.6);
      const d = drift(sim, 0.6, 1);
      console.log(`D ${id.padEnd(9)} ${surf.padEnd(7)} corner ${r.g.toFixed(2)}g slide ${r.slide.toFixed(0)} | brake 100-0 ${b.toFixed(1)} m | drift ${d.deg.toFixed(0)} deg r${d.r.toFixed(0)} keeps ${(d.keep * 100).toFixed(0)}% recovers ${d.out.toFixed(2)}`);
      sim.dispose();
    }
  }
}, 600000);

it('jumps and crashes', async () => {
  for (const id of cars.slice(0, 4)) {
    const sim = await makeSim(id, true);
    const c = sim.car;
    // F: over the big ramp, straight
    c.reset(poseFromYaw(-20, 1.2, 0, 0));
    let air = 0;
    let pitchLand = 0;
    let bounce = 0;
    let settle = 0;
    let landed = -1;
    let minUp = 1;
    for (let t = 0; t < 600; t++) {
      sim.tick(sim.input.set(0, 1));
      const q = c.currQuat;
      const up = 1 - 2 * (q.x * q.x + q.z * q.z);
      minUp = Math.min(minUp, up);
      if (c.events.airTimeOnLand > 0.12) {
        if (landed < 0) {
          landed = t;
          air = c.events.airTimeOnLand;
          pitchLand = (Math.asin(2 * (q.x * q.y + q.w * q.z)) * 180) / Math.PI;
        } else bounce++;
      }
      if (landed > 0 && Math.abs(c.vel.y) > 0.25) settle = (t - landed) / 60;
      if (landed > 0 && t - landed > 120) break;
    }
    // G: into a wall at 30 degrees, 72 km/h
    const body = sim.pw.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    sim.pw.world.createCollider(RAPIER.ColliderDesc.cuboid(30, 3, 0.5).setTranslation(0, 3, 160).setRotation({ x: 0, y: Math.sin(Math.PI / 12), z: 0, w: Math.cos(Math.PI / 12) }).setCollisionGroups(COLLISION.world), body);
    c.reset(poseFromYaw(-70, 1.2, 158, 0));
    for (let t = 0; t < 400 && c.speed < 20; t++) sim.tick(sim.input.set(0, 1));
    const vIn = c.vel.length();
    let vOut = vIn;
    let spin = 0;
    for (let t = 0; t < 180; t++) {
      sim.tick(sim.input.set(0, vOut > vIn * 0.97 ? 0.6 : 0));
      vOut = Math.min(vOut, c.vel.length());
      spin = Math.max(spin, Math.abs(c.chassis.angvel().y));
      if (vOut < vIn * 0.75 && t > 100) break;
    }
    console.log(`F ${id.padEnd(9)} air ${air.toFixed(2)}s lands nose ${pitchLand.toFixed(0)} deg, extra bounces ${bounce}, settled after ${settle.toFixed(2)}s, least upright ${minUp.toFixed(2)} | G wall: ${K(vIn)} -> ${K(vOut)} km/h, spin ${spin.toFixed(1)} rad/s`);
    sim.dispose();
  }
}, 600000);
void THREE;
void CONFIG;
