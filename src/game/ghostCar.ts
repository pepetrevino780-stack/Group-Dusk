// PB ghost playback visual (section 13.5): the recorded car and look, translucent. No colliders.
// Wheel spin is derived from the ghost's speed. Loops: a best-LAP ghost restarts every lap.
import { CONFIG } from '../config';
import { TranslucentCar } from '../car/translucentCar';
import { makeGhostPose, sampleGhost, type Ghost } from './ghost';

export class GhostCar {
  readonly ghost: Ghost;
  private readonly car: TranslucentCar;
  private readonly pose = makeGhostPose();
  private lastT = -1;

  constructor(ghost: Ghost) {
    this.ghost = ghost;
    this.car = new TranslucentCar(ghost.header.setup, 'ghost');
  }

  get root(): TranslucentCar['root'] {
    return this.car.root;
  }

  /** Show the ghost at tMs (ms since GO, or since the lap started for lap ghosts). */
  update(tMs: number): void {
    const t = tMs / 1000;
    if (t < this.lastT) this.car.teleported();
    this.lastT = t;
    sampleGhost(this.ghost, t, this.pose);
    const p = this.pose;
    this.car.setPose(p.x, p.y, p.z, p.qx, p.qy, p.qz, p.qw, p.steer);
    this.car.root.visible = tMs <= this.ghost.header.totalMs + CONFIG.race.finishCoastS * 1000;
  }

  dispose(): void {
    this.car.dispose();
  }
}
