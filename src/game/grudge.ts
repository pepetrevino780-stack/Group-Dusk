// Rivals who remember. Five named drivers turn up on Career grids, one after another; what you do to them on the road
// changes how they treat you next time, what they say (voices/, picked by talk.ts), and whether they want a duel. Pure.
import { CONFIG } from '../config';
import type { CarId, CarKit } from '../types';
import type { Personality } from './challenge';
import type { ProfileId } from './difficulty';

const G = CONFIG.grudge;

export type RivalId = 'roxy' | 'silas' | 'wren' | 'juno' | 'greta';
export const RIVAL_IDS: readonly RivalId[] = ['roxy', 'silas', 'wren', 'juno', 'greta'];

/** What makes them different on the road:
 *  lean  bumps you when angry
 *  clean drives a tidy line, and a faster one when angry
 *  fox   takes the alternative paths
 *  sling sits in your slipstream, then shoots past
 *  late  starts slowly and gets faster all race */
export type Style = 'lean' | 'clean' | 'fox' | 'sling' | 'late';

export interface GrudgeState {
  /** -3 (respects you) .. 5 (out for revenge). */
  heat: number;
  /** Finishes ahead of / behind them since the last duel. */
  beat: number;
  lost: number;
  /** A duel is on offer. */
  duel: boolean;
  duelsWon: number;
  met: boolean;
  /** What they remember of the last race. */
  last: Memory;
}

export type Memory = 'none' | 'hit' | 'stole' | 'beat' | 'lost' | 'clean' | 'theyHit' | 'duelWon' | 'duelLost';
export const MEMORIES: readonly Memory[] = ['none', 'hit', 'stole', 'beat', 'lost', 'clean', 'theyHit', 'duelWon', 'duelLost'];
export type Mood = 'respect' | 'neutral' | 'angry' | 'revenge';

/** What happened between you and one of them in a race. */
export interface Encounter {
  id: RivalId;
  /** Hard knocks you gave / took. */
  gave: number;
  took: number;
  /** You passed them for the win in the last moments. */
  stole: boolean;
  /** You finished ahead. */
  beat: boolean;
}

export interface RivalDef {
  id: RivalId;
  name: string;
  nick: string;
  about: string;
  style: Style;
  /** Races you have finished before they turn up. */
  joins: number;
  carId: CarId;
  color: string;
  number: number;
  look: { primary: string; secondary: string; livery: string; rim: string; rimColor: string; kit: CarKit };
  personality: Personality;
  /** Place on a Career grid: 1 = the fastest filler's pace. */
  pace: number;
  /** Share of the tight bends taken sideways. */
  drift: number;
  /** What their car is good at. */
  profile: ProfileId;
  home: string;
  prize: string;
}

export const RIVALS: Readonly<Record<RivalId, RivalDef>> = {
  roxy: {
    id: 'roxy',
    name: 'Roxy Vance',
    nick: 'BULLDOZER',
    about: 'Blocks, bumps and never forgets a dent.',
    style: 'lean',
    joins: 1,
    carId: 'mule',
    color: '#ff5a4a',
    number: 13,
    look: { primary: '#d8362a', secondary: '#15101f', livery: 'livery-roxy', rim: 'rim-star', rimColor: '#ffd166', kit: { front: 'bullbar', lights: 'pod4', flares: 'box', hood: 'scoop' } },
    personality: { lineNoiseM: 0.6, mistakeChancePerCorner: 0.07, reactionDelayS: 0.22, aggression: 0.95 },
    pace: 0.55,
    drift: 0.75,
    profile: 'accel',
    home: 'forest-02',
    prize: 'livery-roxy',
  },
  silas: {
    id: 'silas',
    name: 'Silas Winter',
    nick: 'THE CLOCK',
    about: 'Fast, clean, polite. Hates losing at the line.',
    style: 'clean',
    joins: 1,
    carId: 'zero',
    color: '#5ad8ff',
    number: 1,
    look: { primary: '#e8f0ff', secondary: '#1f3a8b', livery: 'livery-silas', rim: 'rim-mesh', rimColor: '#e8f0ff', kit: { wing: 'big', front: 'splitter', rear: 'diffuser' } },
    personality: { lineNoiseM: 0.3, mistakeChancePerCorner: 0.03, reactionDelayS: 0.18, aggression: 0.45 },
    pace: 1,
    drift: 0.35,
    profile: 'corners',
    home: 'forest-03',
    prize: 'livery-silas',
  },
  wren: {
    id: 'wren',
    name: 'Wren Tully',
    nick: 'THE FOX',
    about: 'Knows every shortcut. Gone one moment, ahead of you the next.',
    style: 'fox',
    joins: 4,
    carId: 'lucciola',
    color: '#ff9a3a',
    number: 27,
    look: { primary: '#e8782a', secondary: '#23402e', livery: 'livery-wren', rim: 'rim-tri', rimColor: '#fff4e0', kit: { lights: 'pod2', rear: 'flaps', roof: 'scoop' } },
    personality: { lineNoiseM: 0.5, mistakeChancePerCorner: 0.05, reactionDelayS: 0.2, aggression: 0.55 },
    pace: 0.7,
    drift: 0.8,
    profile: 'grip',
    home: 'forest-04',
    prize: 'livery-wren',
  },
  juno: {
    id: 'juno',
    name: 'Juno Calder',
    nick: 'SLINGSHOT',
    about: 'Hides in your slipstream, then shoots past on nitro.',
    style: 'sling',
    joins: 7,
    carId: 'kaze',
    color: '#ffe14a',
    number: 88,
    look: { primary: '#f2c81e', secondary: '#5a1f9a', livery: 'livery-juno', rim: 'rim-fan', rimColor: '#5a1f9a', kit: { wing: 'double', skirts: 'blade', front: 'aero', hood: 'ducts' } },
    personality: { lineNoiseM: 0.4, mistakeChancePerCorner: 0.05, reactionDelayS: 0.18, aggression: 0.7 },
    pace: 0.85,
    drift: 0.6,
    profile: 'speed',
    home: 'desert-02',
    prize: 'livery-juno',
  },
  greta: {
    id: 'greta',
    name: 'Greta Morholt',
    nick: 'THE LEGEND',
    about: '71 years old, family wagon. Starts slow. Never stops getting faster.',
    style: 'late',
    joins: 10,
    carId: 'vagn',
    color: '#c79bff',
    number: 71,
    look: { primary: '#f7f0dc', secondary: '#7a1f3a', livery: 'livery-greta', rim: 'rim-wire', rimColor: '#e8d9a0', kit: { roof: 'rack', lights: 'pod4', rear: 'flaps' } },
    personality: { lineNoiseM: 0.25, mistakeChancePerCorner: 0.02, reactionDelayS: 0.24, aggression: 0.5 },
    pace: 0.9,
    drift: 0.95,
    profile: 'allround',
    home: 'snow-01',
    prize: 'livery-greta',
  },
};

export type Grudges = Record<RivalId, GrudgeState>;

export function newGrudge(): GrudgeState {
  return { heat: 0, beat: 0, lost: 0, duel: false, duelsWon: 0, met: false, last: 'none' };
}

export function newGrudges(): Grudges {
  return { roxy: newGrudge(), silas: newGrudge(), wren: newGrudge(), juno: newGrudge(), greta: newGrudge() };
}

const clampHeat = (h: number): number => Math.max(G.heatMin, Math.min(G.heatMax, h));

export function moodOf(heat: number): Mood {
  return heat >= G.revengeAt ? 'revenge' : heat >= 1 ? 'angry' : heat <= G.respectAt ? 'respect' : 'neutral';
}

/** The race is over: how they feel about you now. */
export function afterRace(s: GrudgeState, e: Encounter): GrudgeState {
  const gave = Math.min(2, e.gave);
  const clean = e.gave === 0 && !e.stole;
  const heat = clampHeat(s.heat + gave * G.hitHeat + (e.stole ? G.stealHeat : 0) - (clean ? 1 : 0));
  const beat = s.beat + (e.beat ? 1 : 0);
  const last: Memory = e.gave > 0 ? 'hit' : e.stole ? 'stole' : e.took > 1 ? 'theyHit' : e.beat ? 'beat' : s.heat > 0 ? 'clean' : 'lost';
  const need = s.duelsWon > 0 ? G.duelAgainBeats : G.duelBeats;
  return { ...s, heat, beat, lost: s.lost + (e.beat ? 0 : 1), last, met: true, duel: s.duel || beat >= need || (heat >= G.duelHeat && beat > 0) };
}

/** Settled, or not: a lost duel can be tried again. */
export function afterDuel(s: GrudgeState, won: boolean): GrudgeState {
  if (!won) return { ...s, last: 'duelLost', heat: clampHeat(s.heat - 1) };
  return { ...s, heat: -1, beat: 0, lost: 0, duel: false, duelsWon: s.duelsWon + 1, last: 'duelWon' };
}

/** How a mood shows on the road. */
export interface Attitude {
  aggression: number;
  /** Grip use on top of the grid's pace. */
  pace: number;
  /** Starts next to you. */
  hunts: boolean;
  /** Bumps you when alongside. */
  leans: boolean;
  /** Leaves you room instead of blocking. */
  polite: boolean;
}

export function attitude(def: RivalDef, heat: number): Attitude {
  const m = moodOf(heat);
  return {
    aggression: Math.max(0, Math.min(1, def.personality.aggression + heat * 0.08)),
    pace: Math.max(0, heat) * G.pacePerHeat * (def.style === 'clean' ? 1.6 : 1),
    hunts: m === 'revenge',
    leans: m === 'revenge' && def.style === 'lean',
    polite: m === 'respect',
  };
}

export const MOOD_TEXT: Record<Mood, string> = { respect: 'RESPECTS YOU', neutral: 'WATCHING YOU', angry: 'HOLDS A GRUDGE', revenge: 'OUT FOR REVENGE' };

export const hasJoined = (id: RivalId, races: number): boolean => races >= RIVALS[id].joins;

/** Defeats still needed before they offer a duel. */
export function beatsToDuel(s: GrudgeState): number {
  return s.duel ? 0 : Math.max(0, (s.duelsWon > 0 ? G.duelAgainBeats : G.duelBeats) - s.beat);
}

/** Who turns up for this race: newcomers first, then strong feelings, with everybody getting a turn. */
export function lineUp(g: Grudges, races: number, slots: number): RivalId[] {
  const n = RIVAL_IDS.length;
  const score = (id: RivalId, k: number): number => (g[id].met ? 0 : 20) + Math.abs(g[id].heat) * 0.5 + (g[id].duel ? 0.5 : 0) + ((k * 2 + races * 3) % n) * 1.1;
  return RIVAL_IDS.map((id, k) => ({ id, v: score(id, k) }))
    .filter((x) => hasJoined(x.id, races))
    .sort((a, b) => b.v - a.v)
    .slice(0, slots)
    .map((x) => x.id);
}
