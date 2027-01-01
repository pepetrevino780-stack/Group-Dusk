// The people who watch: one list for the whole stage, in groups that stand or sit where a rally lets them, in the stands and
// behind the barriers of the fan zones. Who wears what and who does what. Pure, seeded; crowdVisual.ts draws them.
import { CONFIG } from '../config';
import type { Rng } from '../core/rng';
import type { Biome } from '../types';
import type { WeatherId } from './weather';

const C = CONFIG.crowd;

/** What they do when a car comes (crowdVisual.ts has the moves). */
export const ACTS = ['cheer', 'clap', 'film', 'wave', 'flag', 'fold', 'talk'] as const;
export type Act = (typeof ACTS)[number];
export const HATS = ['none', 'cap', 'beanie', 'helmet', 'sun', 'hood'] as const;
export type Hat = (typeof HATS)[number];

export interface Watcher {
  x: number;
  y: number;
  z: number;
  /** Faces this way (local +Z). */
  yaw: number;
  /** Times 1.74 m. */
  size: number;
  act: Act;
  hat: Hat;
  /** In the stands: sits until something happens. */
  sits: boolean;
  /** Short sleeves. */
  bare: boolean;
  coat: number;
  legs: number;
  skin: number;
  hair: number;
  accent: number;
  /** 0..1: when it moves. */
  phase: number;
}

/** People who are drawn together. */
export interface Group {
  x: number;
  y: number;
  z: number;
  r: number;
  people: Watcher[];
}

const pickBy = <T extends string>(rng: Rng, w: Readonly<Partial<Record<T, number>>>, other: T): T => {
  let r = rng.float();
  for (const [k, v] of Object.entries(w) as Array<[T, number]>) if ((r -= v) < 0) return k;
  return other;
};

/** Somebody at this place. */
export function watcher(rng: Rng, biome: Biome, weather: WeatherId, x: number, y: number, z: number, yaw: number, sits = false): Watcher {
  const wear = C.wear[biome];
  const wet = weather === 'rain' || weather === 'storm';
  const hat = wet && biome !== 'tunnel' && rng.chance(0.55) ? 'hood' : pickBy<Hat>(rng, wear.hats, 'none');
  const act = pickBy<Act>(rng, C.acts, 'talk');
  return {
    x, y, z, yaw: yaw + rng.signed() * (sits ? 0.06 : 0.22), sits, hat, act,
    size: rng.range(C.size[0], C.size[1]) * (rng.chance(C.kids) ? 0.74 : 1),
    bare: !wet && rng.chance(wear.bare),
    coat: rng.pick(wear.coats), legs: rng.pick(C.legs), skin: rng.pick(C.skins), hair: rng.pick(C.hairs), accent: rng.pick(C.accents),
    phase: rng.float(),
  };
}

/** In an orange vest and a helmet: keeps the others behind the barrier. */
export function marshal(rng: Rng, x: number, y: number, z: number, yaw: number): Watcher {
  return { x, y, z, yaw, size: 1.02, act: 'fold', hat: 'helmet', sits: false, bare: false, coat: C.vest, legs: 0x2a2c3c, skin: rng.pick(C.skins), hair: rng.pick(C.hairs), accent: 0xf4f0e6, phase: rng.float() };
}

export function group(people: Watcher[]): Group {
  const n = Math.max(1, people.length);
  const [x, y, z] = [people.reduce((a, p) => a + p.x, 0) / n, people.reduce((a, p) => a + p.y, 0) / n, people.reduce((a, p) => a + p.z, 0) / n];
  return { x, y, z, r: people.reduce((a, p) => Math.max(a, Math.hypot(p.x - x, p.z - z)), 0), people };
}

/** Distance from (x, z) to the nearest group (m); for the cheering. */
export function crowdDistance(groups: readonly Group[], x: number, z: number): number {
  let best = Infinity;
  for (const g of groups) best = Math.min(best, Math.max(0, Math.hypot(g.x - x, g.z - z) - g.r * 0.5));
  return best;
}
