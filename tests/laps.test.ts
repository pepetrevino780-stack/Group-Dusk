// Phase 5 acceptance: the car never falls through the world in 50 laps (autopilot, varied car,
// grip use and line offset per lap). Logs any y < terrain - 5.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Rng } from '../src/core/rng';
import { terrainHeightAt } from '../src/stage/terrain';
import type { CarId } from '../src/types';
import { makeStageRig } from './helpers/stageRig';

describe('50 laps', () => {
  it('never falls through the world', async () => {
    const cars: CarId[] = ['comet', 'lucciola', 'ferro', 'blitz', 'zero', 'kaze'];
    const rng = new Rng(50);
    let laps = 0;
    let finished = 0;
    let falls = 0;
    let deepest = Infinity;
    for (const id of ['forest-01', 'forest-02']) {
      for (const car of cars) {
        const rig = await makeStageRig(id, { carId: car });
        const lapsHere = id === 'forest-01' ? 5 : 4;
        for (let k = 0; k < lapsHere; k++) {
          rig.restart();
          rig.setDriver(CONFIG.ai.gripUse[rng.int(0, 4)] ?? 0.9, rng.range(-1.5, 1.5));
          for (let t = 0; t < 60 * 150; t++) {
            rig.tick();
            const p = rig.vehicle.currPos;
            const below = terrainHeightAt(rig.stage.terrain, p.x, p.z) - p.y;
            if (below > 0) deepest = Math.min(deepest, -below);
            if (below > 5 || rig.race.events.fellThrough) {
              falls++;
              console.warn(`fell: ${id} ${car} lap ${k} tick ${t} at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
            }
            if (rig.race.phase === 'finished') {
              finished++;
              break;
            }
          }
          laps++;
        }
        rig.dispose();
      }
    }
    expect(laps).toBeGreaterThanOrEqual(50);
    expect(falls).toBe(0);
    expect(deepest === Infinity || deepest > -1).toBe(true);
    expect(finished / laps).toBeGreaterThan(0.85);
  }, 180_000);
});
