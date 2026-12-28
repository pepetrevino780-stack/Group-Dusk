// The six stat bars of a car (garage, tests): real numbers from CONFIG.cars on one scale, 0..1. Pure.
import { CONFIG } from '../config';
import { CAR_IDS, SECRET_CAR, type CarId, type Ground } from '../types';
import { getCarDef, groundHold, ownDrive, type CarDef } from './carDefs';

/** Roads between the towns: what the grip bar is measured on, the way the 80 maps mix them. */
const ROADS: ReadonlyArray<readonly [Ground, number]> = [['gravel', 0.3], ['dirt', 0.17], ['tarmac', 0.3], ['loose', 0.11], ['snow', 0.12]];

const LIST: ReadonlyArray<readonly [string, (d: CarDef) => number]> = [
  ['TOP SPEED', (d) => d.cfg.vmax],
  ['ACCELERATION', (d) => (d.cfg.engineForce / d.cfg.massKg) * (0.5 + 0.5 * d.cfg.lagMin) * d.perk.launch * Math.min(1, d.tune.spin / CONFIG.drives.RWD.spin) ** 0.5 * (1 - d.tune.gasS * 0.4)],
  ['GRIP', (d) => d.cfg.baseGrip * (d.cfg.gripFront + d.cfg.gripRear) * d.cfg.gravelMul * d.perk.offroad * ROADS.reduce((a, [g, w]) => a + w * groundHold(d, g), 0)],
  ['DRIFT', (d) => d.cfg.driftMaxDeg * d.cfg.rotation],
  ['NITRO', (d) => d.perk.nitroTank * d.perk.nitroPower * Math.sqrt(d.perk.driftNitro * (1 + d.perk.flow * 0.3)) * (1 + (d.perk.surge - 1) * 0.25)],
  ['TOUGHNESS', (d) => d.cfg.massKg * d.perk.armour],
];

/** Bars across the garage. The cars that came first set the scale, so theirs never move when others are added. */
export function carStats(id: CarId): Array<[string, number]> {
  const scale = [...CAR_IDS.filter((c) => !ownDrive(CONFIG.cars[c])), ...(id === SECRET_CAR ? [SECRET_CAR] : [])].map((c) => getCarDef(c));
  return LIST.map(([label, f]) => {
    const v = scale.map(f);
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return [label, Math.max(0.15, Math.min(1, 0.25 + (0.75 * (f(getCarDef(id)) - lo)) / Math.max(1e-6, hi - lo)))];
  });
}
