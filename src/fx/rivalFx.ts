// Rivals show what they do: blue flames while they burn nitro, thick smoke from the rear tyres in a drift.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Opponent } from '../game/ai/opponent';
import { NitroJets } from './carFx';
import { slidePuffs } from './driftFx';
import { Particles } from './particles';

const F = CONFIG.driftFx;

export class RivalFx {
  private readonly puffs: Particles;
  private readonly jets = new Map<Opponent, NitroJets>();
  private readonly acc = new Map<Opponent, number>();
  wet = false;

  private readonly tint: number | undefined;

  constructor(scene: THREE.Scene, density: number, tint?: number) {
    this.tint = tint;
    this.puffs = new Particles({ max: Math.max(60, Math.round(F.puffMax * 1.4 * density)), drag: 1.8, gravity: -0.5, cel: true });
    scene.add(this.puffs.points);
  }

  update(dt: number, rivals: readonly Opponent[], eye: THREE.Vector3): void {
    const rand = this.puffs.rand;
    for (const o of rivals) {
      const body = o.body;
      if (o.ghost || !body) continue;
      const near = o.position.distanceTo(eye) < F.rivalM;
      const on = o.boosting && near;
      let j = this.jets.get(o);
      if (!j && on) this.jets.set(o, (j = new NitroJets(rand)));
      j?.update(dt, on, body.sprung, body.exhaust);
      const v = o.vehicle;
      if (!v || o.mode !== 'full' || v.driftDir === 0 || v.groundedCount === 0 || !near) {
        this.acc.set(o, 0);
        continue;
      }
      this.acc.set(o, slidePuffs(this.puffs, v, this.acc.get(o) ?? 0, dt, this.wet, this.tint));
    }
    this.puffs.update(dt);
  }

  clear(): void {
    this.puffs.clear();
    for (const j of this.jets.values()) j.clear();
  }

  dispose(): void {
    this.puffs.dispose();
    for (const j of this.jets.values()) j.dispose();
  }
}
