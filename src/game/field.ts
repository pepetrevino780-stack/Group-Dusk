// Who else is on the start line (pure). Career stages get a pack of rivals to chase; Challenge
// races fill the grid behind the named rival. Same stage = same field, every attempt.
import { CONFIG } from '../config';
import { Rng, hashString } from '../core/rng';
import { KIT_PARTS, KIT_SLOTS } from '../car/kit';
import { CAR_IDS, type CarId, type CarKit, type CarLook, type TyreType } from '../types';
import { defaultSetup } from '../car/setup';
import type { Rival } from './challenge';
import { RIVALS, attitude, type RivalId } from './grudge';
import type { CarSetup } from '../types';

const F = CONFIG.field;

/** Pace of a Career grid: slowest and fastest rival. */
export function careerPace(tier: number, form: number): [number, number] {
  const add = (tier - 1) * F.careerPacePerTier + form * F.form.pace;
  return [F.careerPace[0] + add, F.careerPace[1] + add];
}

/** Invented drivers. */
export const DRIVERS: readonly string[] = [
  'Tove Lund', 'Benny Okafor', 'Carla Quill', 'Otto Brandt', 'Suki Ames', 'Dario Pell', 'Freya Holt', 'Gus Marlow',
  'Lena Voss', 'Pilar Reyes', 'Hank Dobbs', 'Yuna Sato', 'Milo Crane', 'Astrid Bell', 'Rocco Finn', 'Nadia Frost',
];

const PAINT: ReadonlyArray<readonly [string, string]> = [
  ['#e8604c', '#fff4e0'], ['#2de2e6', '#2b1055'], ['#ffd166', '#c8344a'], ['#3f7d4e', '#ffd27a'], ['#6a4bd8', '#ff8fb0'],
  ['#f7f3ea', '#1f3a6b'], ['#ff5a8a', '#fff4e0'], ['#30384f', '#ffb04a'], ['#4aa3df', '#fff4e0'], ['#a33a2a', '#ffd166'],
];
const LIVERIES = [null, 'livery-stripes', 'livery-band', 'livery-split', 'livery-hoops', 'livery-sunset'] as const;
const RIMS = ['rim-classic', 'rim-star', 'rim-mesh', 'rim-dish', 'rim-twin', 'rim-tri', 'rim-wire'] as const;

export interface FieldEntry {
  rival: Rival;
  setup: CarSetup;
  gripUse: number;
  seed: number;
  /** One of the two rivals who remember you, and how angry. */
  grudge?: { id: RivalId; heat: number };
  /** Eases off / catches up to stay in the race (never the named rival). */
  rubber: boolean;
}

export interface FieldOptions {
  /** Seed text: stage or race id. */
  key: string;
  count: number;
  /** Pace of the slowest and fastest filler, as grip use of the reference car. */
  pace: readonly [number, number];
  /** Pace is relative to this car, so any car makes a fair rival. */
  reference: CarId;
  tyre: TyreType;
  /** Cars allowed on this grid. */
  cars?: readonly CarId[];
  /** Names already taken. */
  taken?: readonly string[];
}

/** A few bolt-on parts, so two rivals in the same car do not look the same. */
function rivalKit(seed: number): CarKit {
  const rng = new Rng((seed ^ 0x51ed27) >>> 0);
  const kit: CarKit = {};
  for (const { id } of KIT_SLOTS) {
    const opts = KIT_PARTS.filter((p) => p.slot === id && p.price > 0);
    if (rng.chance(0.4)) kit[id] = rng.pick(opts).opt;
  }
  return kit;
}

/** Rival cars, fastest first (they start in this order). */
export function buildField(o: FieldOptions): FieldEntry[] {
  const base = hashString(`field-${o.key}`);
  const rng = new Rng(base);
  const names = DRIVERS.filter((n) => !o.taken?.includes(n));
  const paints = PAINT.map((_, i) => i);
  const cars = [...(o.cars ?? CAR_IDS)];
  const pool: CarId[] = [];
  const take = <T>(a: T[]): T | undefined => a.splice(rng.int(0, Math.max(0, a.length - 1)), 1)[0];
  const out: FieldEntry[] = [];
  const ref = CONFIG.cars[o.reference];
  for (let i = 0; i < o.count; i++) {
    if (pool.length === 0) pool.push(...cars);
    const carId = take(pool) ?? 'comet';
    if (paints.length === 0) paints.push(...PAINT.map((_, k) => k));
    const paint = PAINT[take(paints) ?? 0] ?? ['#e8604c', '#fff4e0'];
    const c = CONFIG.cars[carId];
    const f = o.count > 1 ? 1 - i / (o.count - 1) : 1;
    const pace = o.pace[0] + (o.pace[1] - o.pace[0]) * f;
    const stock = defaultSetup(carId);
    const look: CarLook = {
      ...stock.look,
      primary: paint[0],
      secondary: paint[1],
      liveryId: rng.pick(LIVERIES),
      rimId: rng.pick(RIMS),
      rimColor: rng.chance(0.3) ? '#ffd166' : '#d9d9d9',
      raceNumber: rng.int(2, 99),
      kit: rivalKit(base + i * 131),
    };
    out.push({
      rival: {
        name: take(names) ?? `Driver ${i + 1}`,
        carId,
        personality: { lineNoiseM: rng.range(0.4, 0.8), mistakeChancePerCorner: rng.range(0.04, 0.1), reactionDelayS: rng.range(0.2, 0.32), aggression: rng.range(0.4, 0.8) },
      },
      setup: { ...stock, look, tyre: o.tyre },
      gripUse: Math.min(F.maxGripUse, (pace * ref.baseGrip * ref.gravelMul) / (c.baseGrip * c.gravelMul)),
      seed: (base + i * 7919) >>> 0,
      rubber: true,
    });
  }
  return out;
}

/** Roxy or Silas, ready to race. pace: the grid's slowest and fastest. */
export function grudgeEntry(id: RivalId, heat: number, o: Pick<FieldOptions, 'key' | 'pace' | 'reference' | 'tyre'>, extra = 0): FieldEntry {
  const r = RIVALS[id];
  const a = attitude(r, heat);
  const c = CONFIG.cars[r.carId];
  const ref = CONFIG.cars[o.reference];
  const pace = o.pace[0] + (o.pace[1] - o.pace[0]) * r.pace + a.pace + extra;
  const stock = defaultSetup(r.carId);
  return {
    rival: { name: r.name, carId: r.carId, personality: { ...r.personality, aggression: a.aggression } },
    setup: { ...stock, tyre: o.tyre, look: { ...stock.look, primary: r.look.primary, secondary: r.look.secondary, liveryId: r.look.livery, rimId: r.look.rim, rimColor: r.look.rimColor, raceNumber: r.number, kit: r.look.kit } },
    gripUse: Math.min(F.maxGripUse, (pace * ref.baseGrip * ref.gravelMul) / (c.baseGrip * c.gravelMul)),
    seed: hashString(`grudge-${id}-${o.key}`),
    rubber: true,
    grudge: { id, heat },
  };
}

/** Puts the two of them on a Career grid. Whoever is out for revenge starts right next to you. */
export function addGrudges(field: FieldEntry[], heats: Readonly<Record<RivalId, number>>, o: Pick<FieldOptions, 'key' | 'pace' | 'reference' | 'tyre'>): FieldEntry[] {
  if (field.length < 3) return field;
  const out = field.slice(0, field.length - 2);
  const silas = grudgeEntry('silas', heats.silas, o);
  const roxy = grudgeEntry('roxy', heats.roxy, o);
  const hunts = (e: FieldEntry): boolean => e.grudge !== undefined && attitude(RIVALS[e.grudge.id], e.grudge.heat).hunts;
  if (hunts(silas)) out.push(silas);
  else out.unshift(silas);
  if (hunts(roxy)) out.push(roxy);
  else out.splice(Math.min(2, out.length), 0, roxy);
  return out;
}
