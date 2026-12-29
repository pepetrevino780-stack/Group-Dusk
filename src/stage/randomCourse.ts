// A new course from a seed (daily stages): short written passages put in a random order, steered so the
// road never turns back into itself. Same seed, same course. Pure.
import type { Rng } from '../core/rng';
import type { Biome, Ground } from '../types';
import { L, R, S, chicane, compileCourse, esses, type Course, type Leg, type LegExtras } from './course';

/** What a passage may use: bends mirrored by `m`, and the ground it runs on. */
type Passage = (rng: Rng, m: 1 | -1, o: LegExtras) => Leg[];
const turn = (m: 1 | -1, deg: number, r: number, o: LegExtras & { r2?: number } = {}): Leg => (m > 0 ? L(deg, r, o) : R(deg, r, o));
const first = (m: 1 | -1): 'L' | 'R' => (m > 0 ? 'L' : 'R');
const outer = (m: 1 | -1): 'L' | 'R' => (m > 0 ? 'R' : 'L');

const PASSAGES: Readonly<Record<string, Passage>> = {
  // Net heading change in brackets
  sweeper: (r, m, o) => [turn(m, r.range(40, 70), r.range(90, 150), o), S(r.range(30, 60), { ...o, hump: r.range(1.5, 3) })], // ~55
  esses: (r, m, o) => [...esses(4, r.range(56, 76), r.range(42, 62), first(m), o), S(30, o)], // 0
  hairpin: (r, m, o) => [S(r.range(60, 100), { ...o, dh: r.range(-5, 5) }), turn(m, r.range(140, 172), r.range(23, 28), { ...o, bales: outer(m) }), S(40, o)], // ~155
  tightens: (r, m, o) => [turn(m, r.range(80, 110), r.range(60, 80), { ...o, r2: r.range(28, 38) }), S(r.range(30, 50), o)], // ~95
  opens: (r, m, o) => [turn(m, r.range(80, 110), r.range(30, 38), { ...o, r2: r.range(60, 85), boulder: r.chance(0.5) ? 'in' : 'out' }), S(24, o)], // ~95
  chicane: (r, m, o) => [S(50, o), ...chicane(first(m), r.range(30, 40), r.range(38, 48), o), S(40, o)], // 0
  jump: (r, m, o) => [S(r.range(130, 155), { ...o, jump: r.range(0.9, 1.4), at: 0.27, dh: r.range(-3, 0) }), turn(m, r.range(30, 60), r.range(70, 110), o)], // ~45
  crest: (r, m, o) => [S(r.range(54, 70), { ...o, hump: r.range(2.4, 3.6) }), turn(m, r.range(50, 80), r.range(42, 60), o)], // ~65
  square: (r, m, o) => [S(r.range(40, 70), o), turn(m, 90, r.range(22, 27), { ...o, bank: 0, bales: outer(m) }), S(r.range(36, 60), o), turn(m > 0 ? -1 : 1, 90, r.range(22, 28), { ...o, bank: 0 })], // 0
  climb: (r, m, o) => [turn(m, r.range(40, 60), r.range(50, 70), { ...o, dh: r.range(5, 9) }), S(r.range(40, 70), { ...o, dh: r.range(4, 8) }), turn(m > 0 ? -1 : 1, r.range(40, 60), r.range(44, 64), { ...o, dh: 3 })], // 0
  drop: (r, m, o) => [S(r.range(40, 60), { ...o, dh: -r.range(4, 7) }), turn(m, r.range(60, 90), r.range(40, 56), { ...o, dh: -r.range(4, 6) })], // ~75
  narrows: (r, m, o) => [S(30, { ...o, w: 12, rocks: 'LR' }), turn(m, r.range(50, 70), r.range(40, 52), { ...o, w: 12, rocks: 'LR' }), S(40, { ...o, w: 12, rocks: 'LR' })], // ~60
  bridge: (r, m, o) => [S(46, { ...o, dh: -2 }), S(56, { ...o, zone: 'bridge', w: 10.5 }), turn(m, r.range(46, 70), r.range(50, 66), { ...o, dh: 2 })], // ~58
  wade: (r, m, o) => [S(44, { ...o, dh: -4 }), S(42, { ...o, zone: 'wade' }), S(36, { ...o, dh: 4 }), turn(m, r.range(46, 70), r.range(48, 66), o)], // ~58
  tunnel: (r, m, o) => [S(r.range(54, 80), { ...o, zone: 'tunnel', w: 12.5 }), S(30, o), turn(m, r.range(50, 80), r.range(40, 56), o)], // ~65
};
/** Rough heading change of each passage (degrees), to steer the whole course. */
const TURNS: Readonly<Record<string, number>> = { sweeper: 55, esses: 0, hairpin: 155, tightens: 95, opens: 95, chicane: 0, jump: 45, crest: 65, square: 0, climb: 0, drop: 75, narrows: 60, bridge: 58, wade: 58, tunnel: 65 };
/** At most one of these per course. */
const ONCE = new Set(['bridge', 'wade', 'tunnel', 'narrows']);

const GROUNDS: Readonly<Record<Biome, readonly Ground[]>> = { forest: ['gravel', 'dirt', 'mud', 'loose', 'tarmac'], desert: ['gravel', 'sand', 'loose', 'tarmac'], snow: ['snow', 'ice', 'tarmac'], city: ['tarmac', 'loose'], tunnel: ['gravel', 'tarmac', 'loose'], coast: ['tarmac', 'gravel', 'sand', 'dirt'], volcano: ['loose', 'gravel', 'tarmac'], savanna: ['dirt', 'gravel', 'sand'] };

function write(rng: Rng, biome: Biome, lengthM: number): Leg[] {
  const legs: Leg[] = [S(120)];
  const main = GROUNDS[biome][0] as Ground;
  let len = 120;
  let heading = 0;
  let last = '';
  let ground: Ground = main;
  let groundLeft = 3;
  const used = new Set<string>();
  const names = Object.keys(PASSAGES).filter((n) => !(n === 'wade' && biome === 'snow'));
  while (len < lengthM - 170) {
    const pick = rng.pick(names.filter((n) => n !== last && !(ONCE.has(n) && used.has(n))));
    // Always the way that brings the road back to where it was heading
    const t = TURNS[pick] ?? 0;
    const m: 1 | -1 = t > 100 ? (heading > 0 ? -1 : 1) : Math.abs(heading) < 25 ? (rng.chance(0.5) ? 1 : -1) : heading > 0 ? -1 : 1;
    if (Math.abs(heading + m * t) > 105) continue;
    if (groundLeft-- <= 0) {
      ground = ground === main ? rng.pick(GROUNDS[biome].slice(1)) : main;
      groundLeft = ground === main ? rng.int(2, 4) : rng.int(1, 2);
    }
    const add = (PASSAGES[pick] as Passage)(rng, m, ground === main ? {} : { ground });
    legs.push(...add);
    for (const l of add) {
      len += l.len;
      heading += l.deg ?? 0;
    }
    used.add(pick);
    last = pick;
  }
  legs.push(S(150));
  return legs;
}

/** Does the road come closer to itself than `gap` metres (other than along itself)? */
export function meetsItself(c: Course, gap: number): boolean {
  const p = c.pts;
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i];
    if (!a) continue;
    // Points are 3 m apart: a hairpin's own legs are allowed to be near each other
    for (let j = i + 48; j < p.length; j += 4) {
      const b = p[j];
      if (b && Math.hypot(a.x - b.x, a.z - b.z) < gap) return true;
    }
  }
  return false;
}

export interface RandomCourse {
  legs: Leg[];
  widthM: number;
}

/** Tries courses from this seed until one never comes near itself. */
export function randomCourse(rng: Rng, biome: Biome, lengthM: number, widthM: number): RandomCourse {
  const base = { widthM, ground: GROUNDS[biome][0] as Ground };
  for (let n = 0; n < 40; n++) {
    const legs = write(rng, biome, lengthM);
    if (!meetsItself(compileCourse(legs, false, base), 62)) return { legs, widthM };
  }
  // Practically never: a plain wavy road
  return { legs: [S(120), ...esses(12, 60, 60, 'L'), S(150)], widthM };
}
