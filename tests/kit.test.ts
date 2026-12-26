// Body kits, catch-up and the way both reach the game.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { KIT_PARTS, KIT_SLOTS, cleanKit, kitSilhouette } from '../src/car/kit';
import { buildCarModel } from '../src/car/carModel';
import { SIL } from '../src/car/layout';
import { defaultSave, parseSave, serializeSave } from '../src/core/save';
import { catchUp } from '../src/game/ai/pack';
import { itemFor } from '../src/game/shop';
import { CAR_IDS } from '../src/types';
import { makeOpenSim } from './helpers/sim';

describe('body kit', () => {
  it('every part builds on every car, is sold, and leaves the stock shape alone', () => {
    const before = JSON.stringify(SIL);
    for (const p of KIT_PARTS) {
      expect(KIT_SLOTS.some((s) => s.id === p.slot)).toBe(true);
      expect(itemFor('body', `${p.slot}:${p.opt}`)?.priceCoins).toBe(p.price);
      for (const id of CAR_IDS) {
        const b = buildCarModel(id, 'rim-wire', 1, { [p.slot]: p.opt });
        for (const g of b.geometries) {
          for (const v of g.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error(`${id} ${p.slot}:${p.opt}`);
          g.dispose();
        }
      }
    }
    expect(JSON.stringify(SIL)).toBe(before);
  }, 60_000);
  it('is kept in the save; unknown parts are dropped', () => {
    const s = defaultSave();
    const st = s.setups.comet;
    if (!st) throw new Error('setup');
    st.look = { ...st.look, kit: { wing: 'double', flares: 'wide' } };
    expect(parseSave(serializeSave(s)).setups.comet?.look.kit).toEqual({ flares: 'wide', wing: 'double' });
    expect(cleanKit({ wing: 'rocket', nope: 'x', roof: 'rack' })).toEqual({ roof: 'rack' });
  });
  it('a pickup keeps the spare in its bed with a bare roof', () => {
    expect(kitSilhouette('mule', { roof: 'none' }).traits).toContain('spare');
    expect(kitSilhouette('vagn', { roof: 'none' }).traits).not.toContain('rack');
  });
});

describe('catch-up', () => {
  it('nothing near the leader, full far behind', () => {
    expect(catchUp(0)).toBe(0);
    expect(catchUp(CONFIG.catchUp.freeM)).toBe(0);
    expect(catchUp(CONFIG.catchUp.fullM)).toBe(1);
    expect(catchUp(900)).toBe(1);
  });
  it('makes the car faster', async () => {
    const run = async (help: number): Promise<number> => {
      const sim = await makeOpenSim('comet', 'gravel', true);
      sim.car.mods.catchUp = help;
      for (let t = 0; t < 240; t++) sim.tick(sim.input.set(0, 1, 0, false));
      const v = sim.car.speed;
      sim.dispose();
      return v;
    };
    expect(await run(1)).toBeGreaterThan((await run(0)) * 1.1);
  });
});
