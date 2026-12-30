// The four cars that came later (Habicht Sturm, Kessler Tempest, Vesper Spectra, Calloway Titan): that their drivetrains
// make them drive differently, that their abilities do something, that rivals drive them the same way, and that the
// nine cars before them did not change at all.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { capHold, defFor, getCarDef, groundHold, rideHeight, wheelRoom } from '../src/car/carDefs';
import { buildCarModel } from '../src/car/carModel';
import { carStats } from '../src/car/carStats';
import { defaultSetup } from '../src/car/setup';
import { poseFromYaw } from '../src/car/vehicle';
import { KIT_PARTS } from '../src/car/kit';
import { buildField, matchCars } from '../src/game/field';
import { Opponent } from '../src/game/ai/opponent';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { tuneField } from '../src/game/difficulty';
import { carPrice } from '../src/game/progression';
import { bestTyre } from '../src/game/ai/aiSetup';
import { pickTip, TIPS } from '../src/game/tips';
import { defaultSave, parseSave } from '../src/core/save';
import { CAREER_IDS, getStage } from '../src/stage/stages';
import { generateStage } from '../src/stage/stageGen';
import { CAR_IDS, SECRET_CAR, type CarId, type Ground } from '../src/types';
import { drivetrainTable, type DriveNumbers } from './helpers/driveCompare';
import { drivePrint, FIRST_NINE, OLD_GROUNDS, shapePrint } from './helpers/oldCars';
import { keyboardLap } from './helpers/keyboard';
import { makeOpenSim } from './helpers/sim';

beforeAll(() => initRapier());

const NEW = ['sturm', 'tempest', 'spectra', 'titan'] as const;
type New = (typeof NEW)[number];

describe('the garage', () => {
  it('has the four new cars, and the secret one is still not for sale', () => {
    expect(NEW.map((id) => [CONFIG.cars[id].name, CONFIG.cars[id].drive])).toEqual([['Habicht Sturm', 'AWD'], ['Kessler Tempest', 'AWD'], ['Vesper Spectra', 'RWD'], ['Calloway Titan', '4WD']]);
    expect(CAR_IDS).toHaveLength(12);
    expect(CAR_IDS).not.toContain(SECRET_CAR);
    expect(CONFIG.cars[SECRET_CAR].price).toBe(0);
    for (const id of NEW) {
      expect(carPrice(id)).toBeGreaterThan(carPrice('mule'));
      expect(carPrice(id)).toBeLessThan(carPrice('kaze'));
      expect(CONFIG.cars[id].perk.text.length).toBeGreaterThan(20);
    }
    expect(NEW.map((id) => CONFIG.cars[id].perk.name)).toEqual(['Rally control', 'Turbo response', 'Cornering flow', 'All-terrain dominance']);
  });

  it('gives each of them something it is best at and something it pays for', () => {
    const bars = (id: CarId): Record<string, number> => Object.fromEntries(carStats(id));
    const b = Object.fromEntries(NEW.map((id) => [id, bars(id)])) as Record<New, Record<string, number>>;
    for (const id of NEW) {
      const v = Object.values(b[id]);
      expect(Math.max(...v), id).toBeGreaterThan(0.7);
      expect(Math.min(...v), id).toBeLessThan(0.5);
      expect(v.reduce((x, y) => x + y, 0), id).toBeLessThan(4.2); // no car is good at everything
    }
    const most = (s: string): string => [...NEW].sort((x, y) => (b[y][s] ?? 0) - (b[x][s] ?? 0))[0] as string;
    expect([most('TOP SPEED'), most('DRIFT'), most('NITRO'), most('TOUGHNESS')]).toEqual(['tempest', 'spectra', 'spectra', 'titan']);
    expect(b.sturm['GRIP']).toBeGreaterThan(b.tempest['GRIP'] ?? 1);
    expect(b.titan['ACCELERATION']).toBeLessThan(b.spectra['ACCELERATION'] ?? 0);
    expect(b.spectra['TOUGHNESS']).toBeLessThan(b.sturm['TOUGHNESS'] ?? 0);
    // Top speeds stay inside what the garage had
    const old = FIRST_NINE.map((id) => CONFIG.cars[id]);
    for (const id of NEW) expect(CONFIG.cars[id].vmax).toBeLessThan(Math.max(...old.map((x) => x.vmax)));
  });

  it('keeps an old save as it was and adds the new cars to it unbought', () => {
    const s = defaultSave();
    s.ownedCars = ['comet', 'mule'];
    s.selectedCar = 'mule';
    s.coins = 1234;
    s.setups.mule.upgrades.engine = 3;
    const raw = JSON.parse(JSON.stringify(s)) as { setups: Record<string, unknown> };
    for (const id of NEW) delete raw.setups[id]; // written before they existed
    const r = parseSave(JSON.stringify(raw));
    expect([r.coins, r.selectedCar, r.setups.mule.upgrades.engine]).toEqual([1234, 'mule', 3]);
    expect(r.ownedCars).toEqual(['comet', 'mule']);
    for (const id of NEW) expect(r.setups[id]).toEqual(defaultSetup(id));
  });

  it('has a tip about four-wheel drive that is not the one about all-wheel drive', () => {
    const tags = (['AWD', '4WD'] as const).map((drive) => TIPS.find((t) => t.id !== 'sport' && t.when?.({ drive, easy: true, zones: [], grounds: [], rivals: [] } as never) && t.tag.includes('WHEEL'))?.tag);
    expect(tags).toEqual(['ALL-WHEEL DRIVE', 'FOUR-WHEEL DRIVE']);
    expect(pickTip).toBeTypeOf('function');
  });
});

describe('drivetrains on the same corners', () => {
  const run = async (g: Ground): Promise<Record<New, DriveNumbers>> => {
    const out = {} as Record<New, DriveNumbers>;
    for (const id of NEW) out[id] = await drivetrainTable(id, g);
    return out;
  };

  it('on gravel', async () => {
    const t = await run('gravel');
    // Thrown into a bend off the gas: the Sturm pushes wide, the Spectra tucks in
    expect(t.sturm.entry).toBeLessThan(t.tempest.entry - 4);
    expect(t.spectra.entry).toBeGreaterThan(t.tempest.entry + 6);
    // Out of it on the gas: only rear-wheel drive hangs the tail out, and it can be driven that way
    expect(t.spectra.exitTail).toBeGreaterThan(8);
    expect(t.spectra.exitTail).toBeLessThan(22);
    for (const id of ['sturm', 'tempest', 'titan'] as const) expect(t[id].exitTail, id).toBeLessThan(5);
    expect(t.sturm.exitV).toBeGreaterThan(t.spectra.exitV);
    // The Titan answers late and turns on after the wheel is let go
    for (const id of ['sturm', 'tempest', 'spectra'] as const) {
      expect(t.titan.answerS, id).toBeGreaterThan(t[id].answerS * 1.1);
      expect(t.titan.stopS, id).toBeGreaterThan(t[id].stopS * 1.35);
      expect(t.titan.to30S, id).toBeGreaterThan(t[id].to30S * 1.15);
    }
    // Slides: hardly any, middling, wild
    expect(t.titan.drift).toBeLessThan(t.sturm.drift - 6);
    expect(t.sturm.drift).toBeLessThan(t.tempest.drift - 2);
    expect(t.tempest.drift).toBeLessThan(t.spectra.drift - 5);
  }, 60_000);

  it('and all of them can be driven with nothing but keys: a clumsy player with the steering help stays on the road', async () => {
    for (const id of NEW) {
      const laps = [];
      for (const map of ['desert-03', 'city-03', 'savanna-05', 'volcano-04']) laps.push(await keyboardLap(map, id));
      expect(laps.every((l) => l.finished), id).toBe(true);
      expect(laps.reduce((n, l) => n + l.respawns, 0), id).toBeLessThanOrEqual(1);
      expect(laps.reduce((n, l) => n + l.off, 0), id).toBeLessThan(20); // of about 250 s
    }
  }, 120_000);

  it('from asphalt to snow and mud: what is driven at both ends loses least', async () => {
    const [dry, snow, mud] = [await run('tarmac'), await run('snow'), await run('mud')];
    const lost = (t: Record<New, DriveNumbers>, id: New): number => t[id].to30S / dry[id].to30S;
    for (const t of [snow, mud]) for (const id of ['sturm', 'tempest', 'titan'] as const) expect(lost(t, id), id).toBeLessThan(lost(t, 'spectra') - 0.12);
    expect(lost(mud, 'titan')).toBeLessThan(lost(mud, 'sturm'));
    // At home and away
    expect(dry.titan.bendG).toBeLessThan(dry.tempest.bendG - 0.3);
    expect(mud.titan.bendG).toBeGreaterThan(mud.tempest.bendG + 0.1);
    expect(snow.sturm.bendG).toBeGreaterThan(snow.titan.bendG);
    // The tail stays with the driver on the most slippery road too
    expect(snow.spectra.exitTail).toBeLessThan(25);
  }, 90_000);
});

describe('special abilities', () => {
  /** The same car without its ability, side by side. */
  const pair = async (id: New, ground: Ground, off: Partial<ReturnType<typeof getCarDef>['perk']>, drive: (sim: Awaited<ReturnType<typeof makeOpenSim>>) => number): Promise<[number, number]> => {
    const out: number[] = [];
    for (const without of [false, true]) {
      const sim = await makeOpenSim(id, ground, true);
      if (without) Object.assign(sim.car, { def: { ...sim.car.def, perk: { ...sim.car.def.perk, ...off } } });
      sim.car.reset(poseFromYaw(-2000, 1.2, 0, 0));
      out.push(drive(sim));
      sim.dispose();
    }
    return out as [number, number];
  };

  it('Rally control and All-terrain dominance turn harder on loose ground and do nothing on asphalt', async () => {
    const round = (sim: Awaited<ReturnType<typeof makeOpenSim>>): number => {
      for (let t = 0; t < 1200 && sim.car.speed < 38; t++) sim.tick(sim.input.set(0, 1));
      const a = Math.atan2(sim.car.vel.z, sim.car.vel.x);
      for (let t = 0; t < 60; t++) sim.tick(sim.input.set(1, 0.6));
      return Math.abs(Math.atan2(sim.car.vel.z, sim.car.vel.x) - a);
    };
    for (const id of ['sturm', 'titan'] as const) {
      const [on, off] = await pair(id, 'gravel', { loose: 1, steady: 1 }, round);
      expect(on, id).toBeGreaterThan(off * 1.02);
      const [a, b] = await pair(id, 'tarmac', { loose: 1, steady: 1 }, round);
      expect(a, id).toBeCloseTo(b, 6);
      expect(capHold(getCarDef(id), 'tarmac')).toBe(getCarDef(id).tune.cap);
    }
  }, 60_000);

  it('Turbo response is ahead a second after the nitro lights', async () => {
    const burn = (sim: Awaited<ReturnType<typeof makeOpenSim>>): number => {
      for (let t = 0; t < 1200 && sim.car.speed < 25; t++) sim.tick(sim.input.set(0, 1));
      const v = sim.car.speed;
      for (let t = 0; t < 60; t++) sim.tick(sim.input.set(0, 1, 0, false, true));
      return sim.car.speed - v;
    };
    const [on, off] = await pair('tempest', 'gravel', { nitroRise: 1, surge: 1 }, burn);
    expect(on).toBeGreaterThan(off * 1.1);
  }, 30_000);

  it('Cornering flow fills the tank faster in a held slide, not when the car is thrown about', async () => {
    const slide = (wild: boolean) => (sim: Awaited<ReturnType<typeof makeOpenSim>>): number => {
      for (let t = 0; t < 1200 && sim.car.speed < 22; t++) sim.tick(sim.input.set(0, 1));
      sim.car.nitro = 0;
      for (let t = 0; t < 12; t++) sim.tick(sim.input.set(1, 1, 0, true));
      for (let t = 0; t < 100; t++) sim.tick(sim.input.set(wild ? (Math.floor(t / 9) % 2 ? -1 : 1) : 0.5, 1));
      return sim.car.nitro;
    };
    const [held, plain] = await pair('spectra', 'gravel', { flow: 0 }, slide(false));
    const [wild, plainWild] = await pair('spectra', 'gravel', { flow: 0 }, slide(true));
    expect(held / plain).toBeGreaterThan(1.4);
    expect(wild / plainWild).toBeLessThan(held / plain - 0.15);
  }, 30_000);
});

describe('rivals in the new cars', () => {
  it('keep the drivetrain of the car they sit in, with the numbers of the player', () => {
    const like = { carId: 'comet' as const, upgrades: defaultSetup('comet').upgrades, chassisChoice: 'armour' as const, level: 1 };
    const me = CONFIG.cars.comet;
    for (const id of NEW) {
      const d = defFor({ carId: id, like });
      expect([d.cfg.vmax, d.cfg.engineForce, d.cfg.massKg, d.cfg.baseGrip, d.cfg.brakeForce], id).toEqual([me.vmax, me.engineForce, me.massKg, me.baseGrip, me.brakeForce]);
      expect(d.cfg.drive).toBe(CONFIG.cars[id].drive);
      expect(d.tune).toEqual(getCarDef(id).tune);
      expect(d.wheelSet).toEqual(getCarDef(id).wheelSet);
      for (const g of ['tarmac', 'gravel', 'mud', 'snow'] as const) expect(groundHold(d, g)).toBeCloseTo(groundHold(getCarDef(id), g), 9);
      expect(d.perk.nitroTank).toBe(getCarDef('comet').perk.nitroTank);
    }
    // The first nine drive exactly like the player, as they always did
    for (const id of FIRST_NINE) expect(defFor({ carId: id, like: { ...like, carId: 'sturm' } }).tune).toEqual(getCarDef('sturm').tune);
    expect(rideHeight(getCarDef('titan'))).toBeGreaterThan(rideHeight(getCarDef('sturm')) + 0.2);
  });

  it.each(['volcano-04', 'snow-02', 'city-03'])('%s: get round in each of them, on the road, close together', async (id) => {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const times: number[] = [];
    for (const car of [...NEW, 'kaze'] as const) {
      const [f] = matchCars(buildField({ key: id, pace: [1, 1], tyre: bestTyre(stage.data), count: 1, cars: [car] }), defaultSetup('comet'));
      if (!f) throw new Error('no rival');
      const r = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, drift: 1, explore: 0, rubber: false, tier: 1, ghost: false, grid: stage.spawn });
      let [off, back] = [0, 0];
      for (let t = 0; t < 150 * 60 && !r.finished; t++) {
        r.savePrev();
        r.fixedUpdate(true, t, r.position, r.u, true, r.u);
        pw.world.step(pw.eventQueue);
        const u = r.u;
        r.postPhysics(t + 1, true);
        if (u - r.u > 5) back++;
        if (Math.abs(r.lateral) > r.halfRoad) off++;
      }
      expect(r.finished, car).toBe(true);
      expect(back, car).toBe(0);
      expect(off / 60, car).toBeLessThan(2);
      times.push(r.finishMs);
      r.dispose();
    }
    expect(Math.max(...times) / Math.min(...times)).toBeLessThan(1.09);
    stage.dispose();
    pw.world.free();
  }, 60_000);

  it('choose the truck for the rough, not for a race on asphalt', () => {
    const on = (tyre: 'tarmac' | 'gravel'): CarId[] => Array.from({ length: 40 }, (_, k) => buildField({ key: `x${k}`, count: 5, pace: [0.9, 1], tyre })).flat().map((f) => f.setup.carId);
    expect(on('tarmac')).not.toContain('titan');
    expect(on('gravel')).toContain('titan');
  });

  it('turn up in the Career, all four of them, and never the secret car', () => {
    const seen = new Map<CarId, number>();
    for (const id of CAREER_IDS) {
      const tyre = bestTyre(generateStage(getStage(id)));
      for (const f of tuneField(buildField({ key: id, count: 5, pace: [0.9, 1], tyre }), defaultSetup('comet'), 'normal', id)) seen.set(f.setup.carId, (seen.get(f.setup.carId) ?? 0) + 1);
    }
    for (const id of NEW) expect(seen.get(id) ?? 0, id).toBeGreaterThan(12);
    expect(seen.has(SECRET_CAR)).toBe(false);
  }, 60_000);
});

describe('the models', () => {
  it('are whole with every bolt-on part, and the wheels turn at their hubs', () => {
    for (const id of NEW) {
      for (const p of [null, ...KIT_PARTS]) {
        const b = buildCarModel(id, 'rim-star', 1, p ? { [p.slot]: p.opt } : undefined);
        for (const g of b.geometries) for (const v of g.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error(`${id} ${p?.opt}: bad vertex`);
        for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] as const) {
          const box = new THREE.Box3().setFromObject(b.nodes[w]);
          const hub = b.nodes[w].position;
          expect(Math.abs((box.min.y + box.max.y) / 2 - hub.y), id).toBeLessThan(0.03);
          expect(hub.y).toBeCloseTo(wheelRoom(id).y, 6);
        }
        for (const g of b.geometries) g.dispose();
      }
    }
  }, 120_000);

  it('are about as detailed as the others', () => {
    const tris = (id: CarId): number => buildCarModel(id, 'rim-classic', 1).geometries.reduce((a, g) => a + g.getAttribute('position').count / 3, 0);
    const old = FIRST_NINE.map(tris);
    for (const id of NEW) {
      expect(tris(id), id).toBeGreaterThan(Math.min(...old) * 0.8);
      expect(tris(id), id).toBeLessThan(Math.max(...old) * 1.25);
    }
  });
});

describe('the nine cars before them', () => {
  // Recorded before the new cars were added (tests/probe/oldcars.probe.test.ts records them again after a wanted change).
  const old = JSON.parse(readFileSync(new URL('./helpers/oldCars.json', import.meta.url), 'utf8')) as Record<string, { drive: Record<string, string>; shape: string }>;
  it('look exactly the same, the secret one too', () => {
    for (const id of FIRST_NINE) expect(shapePrint(id), id).toBe(old[id]?.shape);
  });
  it('drive exactly the same, the secret one too', async () => {
    for (const id of FIRST_NINE) for (const g of OLD_GROUNDS) for (const easy of [true, false]) expect(await drivePrint(id, g, easy), `${id} ${g} ${easy}`).toBe(old[id]?.drive[`${g}${easy ? '' : ' sport'}`]);
  }, 60_000);
});
