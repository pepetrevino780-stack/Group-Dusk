// Who says what, and when. Every line that fits the moment (what happened between you, the place, the sky, your car,
// who else is there) goes into one hat; lines a rival has said before stay out until all of them were heard, and then
// the oldest come back first. What was said is kept in the save. Pure.
import { hashString } from '../core/rng';
import type { Biome, CarId, Difficulty } from '../types';
import type { WeatherId } from '../stage/weather';
import { RIVALS, RIVAL_IDS, moodOf, type GrudgeState, type Grudges, type RivalId } from './grudge';
import { VOICES } from './voices';
import { EXCHANGES, FILLER_LINES } from './voices/extras';
import type { Lines, Place, Sky } from './voices/voice';

/** Marks of the lines each of them said, oldest first. */
export type Said = Record<RivalId, number[]>;
export const SAID_MAX = 110;
const BITS = 0xfffff;

export const newSaid = (): Said => ({ roxy: [], silas: [], wren: [], juno: [], greta: [] });
export function cleanSaid(x: unknown): Said {
  const o = typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {};
  const out = newSaid();
  for (const id of RIVAL_IDS) {
    const l = o[id];
    if (Array.isArray(l)) out[id] = l.filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= BITS).slice(-SAID_MAX);
  }
  return out;
}
export const markOf = (line: string): number => hashString(line) & BITS;

/** The race they talk about. */
export interface Scene {
  /** Another race = other lines; the same race shown again = the same line. */
  key: string;
  biome: Biome;
  sky: Sky | null;
  stageId: string;
  carId: CarId;
  /** Short name of your car. */
  car: string;
  /** '' = you have not told them. */
  name: string;
  difficulty?: Difficulty | undefined;
  duel: boolean;
  /** The rivals on this grid. */
  here: readonly RivalId[];
}

export type RoadEvent = 'hit' | 'took' | 'passed' | 'overtaken' | 'chase' | 'end' | 'style' | 'crash' | 'banter';

export function skyFor(weather: WeatherId, night: boolean): Sky | null {
  switch (weather) {
    case 'rain': return 'rain';
    case 'storm': return 'storm';
    case 'fog': return 'fog';
    case 'snowfall':
    case 'blizzard': return 'snow';
    case 'sandstorm': return 'sand';
    case 'ashfall': return 'ash';
    case 'night':
    case 'aurora': return 'night';
    default: return night ? 'night' : null;
  }
}

interface Group {
  w: number;
  lines: Lines | undefined;
}
interface Words {
  name?: string;
  car?: string;
  n?: number;
  gap?: number;
}

/** Longest line that is said while you drive. */
export const ROAD_MAX = 62;
/** Seconds a line stays up. */
export const readS = (text: string): number => Math.max(2, Math.min(4.6, 1.3 + text.length * 0.052));

export class Talk {
  private readonly said: () => Said;
  private readonly r: () => number;
  /** Lines of the race on the screen, so that a page drawn again does not change its mind. */
  private readonly kept = new Map<string, string>();
  private readonly fillers: string[] = [];

  constructor(said: () => Said, r: () => number = Math.random) {
    this.said = said;
    this.r = r;
  }

  private remember(id: RivalId, line: string): void {
    const l = this.said()[id];
    l.push(markOf(line));
    if (l.length > SAID_MAX) l.splice(0, l.length - SAID_MAX);
  }

  /** Is there one they have not said lately? */
  private has(id: RivalId, l: Lines): boolean {
    return l.some((t) => !this.said()[id].includes(markOf(t)));
  }

  /** One line out of the hat. A group's weight counts for the group, however many lines it has. */
  private draw(id: RivalId, groups: readonly Group[], w: Words, max = 999): string {
    const fits = (t: string): boolean => (!t.includes('{name}') || !!w.name) && (!t.includes('{car}') || !!w.car) && (!t.includes('{n}') || w.n !== undefined) && (!t.includes('{gap}') || w.gap !== undefined) && t.length <= max;
    const heard = this.said()[id];
    const all = groups.map((g) => ({ w: g.w, lines: (g.lines ?? []).filter(fits) })).filter((g) => g.lines.length > 0);
    const fresh = all.map((g) => ({ w: g.w, lines: g.lines.filter((t) => !heard.includes(markOf(t))) })).filter((g) => g.lines.length > 0);
    let line = '';
    if (fresh.length > 0) {
      let k = this.r() * fresh.reduce((s, g) => s + g.w, 0);
      const g = fresh.find((q) => (k -= q.w) < 0) ?? fresh[fresh.length - 1];
      line = g?.lines[Math.floor(this.r() * g.lines.length)] ?? '';
    } else {
      const old = all.flatMap((g) => g.lines).sort((a, b) => heard.lastIndexOf(markOf(a)) - heard.lastIndexOf(markOf(b)));
      line = old[Math.floor(this.r() * Math.max(1, Math.floor(old.length / 5)))] ?? '';
    }
    if (!line) return '';
    this.remember(id, line);
    return line.replaceAll('{name}', w.name ?? '').replaceAll('{car}', w.car ?? '').replaceAll('{n}', String(w.n ?? '')).replaceAll('{gap}', (w.gap ?? 0).toFixed(1));
  }

  private once(key: string, make: () => string): string {
    const old = this.kept.get(key);
    if (old !== undefined) return old;
    if (this.kept.size > 60) this.kept.clear();
    const line = make();
    this.kept.set(key, line);
    return line;
  }

  /** What there is to say about the place, the sky, the cars and the others. */
  private around(id: RivalId, c: Scene): Group[] {
    const v = VOICES[id];
    return [
      { w: 1.6, lines: v.land[c.biome] },
      { w: 1.8, lines: c.sky ? v.sky[c.sky] : undefined },
      { w: 3, lines: RIVALS[id].home === c.stageId ? v.home : undefined },
      { w: 1.6, lines: RIVALS[id].carId === c.carId ? v.sameCar : v.car },
      ...c.here.filter((o) => o !== id).map((o) => ({ w: 1.1, lines: v.about[o] })),
      { w: 1.2, lines: v.self },
    ];
  }

  /** Before the race: on the race card and on the loading screen, two different lines. */
  before(id: RivalId, slot: 'card' | 'load', s: GrudgeState, c: Scene): string {
    return this.once(`${slot}|${id}|${c.key}`, () => {
      const v = VOICES[id];
      const w: Words = { name: c.name, car: c.car };
      if (!s.met) return this.draw(id, [{ w: 1, lines: v.before.none }], w);
      if (s.beat >= 2 && s.last === 'beat' && this.r() < 0.22 && this.has(id, v.streakYou)) return this.draw(id, [{ w: 1, lines: v.streakYou }], { ...w, n: s.beat });
      if (s.lost >= 2 && s.last === 'lost' && this.r() < 0.22 && this.has(id, v.streakMe)) return this.draw(id, [{ w: 1, lines: v.streakMe }], { ...w, n: s.lost });
      return this.draw(id, [
        { w: slot === 'card' ? 5 : 3, lines: s.last === 'none' ? undefined : v.before[s.last] },
        { w: 2, lines: v.mood[moodOf(s.heat)] },
        { w: c.duel ? 6 : 2.5, lines: s.duel || c.duel ? v.duel : undefined },
        { w: 1.2, lines: c.difficulty === 'hard' ? v.hard : undefined },
        ...this.around(id, c),
      ], w);
    });
  }

  /** On the results: how they took it. */
  after(id: RivalId, s: GrudgeState, c: Scene): string {
    return this.once(`after|${id}|${s.last}|${c.key}`, () => {
      const v = VOICES[id];
      const w: Words = { name: c.name, car: c.car };
      const told = this.r() < 0.25;
      if (told && s.last === 'beat' && s.beat >= 2 && this.has(id, v.streakYou)) return this.draw(id, [{ w: 1, lines: v.streakYou }], { ...w, n: s.beat });
      if (told && s.last === 'lost' && s.lost >= 2 && this.has(id, v.streakMe)) return this.draw(id, [{ w: 1, lines: v.streakMe }], { ...w, n: s.lost });
      return this.draw(id, [{ w: 1, lines: v.after[s.last] }], w);
    });
  }

  /** Who speaks first: a new face, else one of them; the stronger the feelings, the likelier. */
  speaker(ids: readonly RivalId[], g: Grudges): RivalId | null {
    const fresh = ids.find((id) => !g[id].met);
    if (fresh) return fresh;
    const w = (id: RivalId): number => 1 + Math.abs(g[id].heat) * 1.5;
    let k = this.r() * ids.reduce((s, id) => s + w(id), 0);
    return ids.find((id) => (k -= w(id)) < 0) ?? ids[ids.length - 1] ?? null;
  }

  /** On the grid: a newcomer says hello, two of them talk to each other, or one of them calls over to you. */
  grid(ids: readonly RivalId[], g: Grudges, c: Scene): Array<{ id: RivalId; text: string }> {
    const id = this.speaker(ids, g);
    if (!id) return [];
    if (!g[id].met) return [{ id, text: this.draw(id, [{ w: 1, lines: VOICES[id].before.none }, { w: 1, lines: VOICES[id].grid }], { name: c.name }, ROAD_MAX) }];
    const pairs = EXCHANGES.filter((x) => ids.includes(x.a) && ids.includes(x.b));
    const fresh = pairs.filter((x) => !this.said()[x.a].includes(markOf(x.says)));
    if (fresh.length > 0 && moodOf(g[id].heat) !== 'revenge' && this.r() < 0.45) {
      const x = fresh[Math.floor(this.r() * fresh.length)];
      if (x) {
        this.remember(x.a, x.says);
        return [{ id: x.a, text: x.says }, { id: x.b, text: x.answers }];
      }
    }
    const v = VOICES[id];
    const angry = g[id].heat >= 1;
    return [{ id, text: this.draw(id, [{ w: 3, lines: v.grid }, { w: angry ? 3 : 1, lines: v.mood[moodOf(g[id].heat)] }, { w: 1, lines: c.sky ? v.sky[c.sky] : undefined }], { name: c.name }, ROAD_MAX) }];
  }

  /** On the road. `gap`: seconds between the two of you. */
  road(id: RivalId, what: RoadEvent, c: Scene, gap?: number): string {
    const w: Words = { name: c.name, car: c.car, ...(gap === undefined ? {} : { gap }) };
    return this.draw(id, what === 'banter' ? this.around(id, c) : [{ w: 1, lines: VOICES[id][what] }], w, ROAD_MAX);
  }

  /** On the podium. `you`: your place. */
  podium(id: RivalId, place: Place, you: number, name: string): string {
    const v = VOICES[id];
    return this.draw(id, [{ w: 3, lines: v.podium[place] }, { w: 1.3, lines: you > place ? v.above : v.below }], { name });
  }

  /** The drivers without a story, by temper. */
  filler(name: string, place: Place): string {
    const l = FILLER_LINES[(hashString(name) >>> 3) % FILLER_LINES.length]?.[place] ?? [];
    const fresh = l.filter((t) => !this.fillers.includes(t));
    const from = fresh.length > 0 ? fresh : l;
    const t = from[Math.floor(this.r() * from.length)] ?? '';
    this.fillers.push(t);
    if (this.fillers.length > 14) this.fillers.shift();
    return t;
  }
}
