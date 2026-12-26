// Rivals who remember. Two named drivers race on every Career grid; what you do to them on the road
// changes how they treat you next time, what they say, and whether they want a duel. Pure.
import { CONFIG } from '../config';
import type { CarId, CarKit } from '../types';
import type { Personality } from './challenge';

const G = CONFIG.grudge;

export type RivalId = 'roxy' | 'silas';
export const RIVAL_IDS: readonly RivalId[] = ['roxy', 'silas'];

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
  carId: CarId;
  color: string;
  number: number;
  look: { primary: string; secondary: string; livery: string; rim: string; rimColor: string; kit: CarKit };
  personality: Personality;
  /** Place on a Career grid: 1 = the fastest filler's pace. */
  pace: number;
  home: string;
  prize: string;
}

export const RIVALS: Readonly<Record<RivalId, RivalDef>> = {
  roxy: {
    id: 'roxy',
    name: 'Roxy Vance',
    nick: 'BULLDOZER',
    about: 'Blocks, bumps and never forgets a dent.',
    carId: 'mule',
    color: '#ff5a4a',
    number: 13,
    look: { primary: '#d8362a', secondary: '#15101f', livery: 'livery-roxy', rim: 'rim-star', rimColor: '#ffd166', kit: { front: 'bullbar', lights: 'pod4', flares: 'box', hood: 'scoop' } },
    personality: { lineNoiseM: 0.6, mistakeChancePerCorner: 0.07, reactionDelayS: 0.22, aggression: 0.95 },
    pace: 0.55,
    home: 'forest-02',
    prize: 'livery-roxy',
  },
  silas: {
    id: 'silas',
    name: 'Silas Winter',
    nick: 'THE CLOCK',
    about: 'Fast, clean, polite. Hates losing at the line.',
    carId: 'zero',
    color: '#5ad8ff',
    number: 1,
    look: { primary: '#e8f0ff', secondary: '#1f3a8b', livery: 'livery-silas', rim: 'rim-mesh', rimColor: '#e8f0ff', kit: { wing: 'big', front: 'splitter', rear: 'diffuser' } },
    personality: { lineNoiseM: 0.3, mistakeChancePerCorner: 0.03, reactionDelayS: 0.18, aggression: 0.45 },
    pace: 1,
    home: 'forest-03',
    prize: 'livery-silas',
  },
};

export type Grudges = Record<RivalId, GrudgeState>;

export function newGrudge(): GrudgeState {
  return { heat: 0, beat: 0, lost: 0, duel: false, duelsWon: 0, met: false, last: 'none' };
}

export function newGrudges(): Grudges {
  return { roxy: newGrudge(), silas: newGrudge() };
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
  /** Starts next to you and leans on you. */
  hunts: boolean;
  /** Leaves you room instead of blocking. */
  polite: boolean;
}

export function attitude(def: RivalDef, heat: number): Attitude {
  const m = moodOf(heat);
  return {
    aggression: Math.max(0, Math.min(1, def.personality.aggression + heat * 0.08)),
    pace: Math.max(0, heat) * G.pacePerHeat,
    hunts: m === 'revenge',
    polite: m === 'respect',
  };
}

type Line = readonly string[];
const BEFORE: Record<RivalId, Record<Memory, Line>> = {
  roxy: {
    none: ['New here? Stay out of my mirrors.'],
    hit: ['You still owe me a bumper.', 'That dent? I kept it. So I remember.'],
    stole: ['Last corner? Really? Not today.'],
    beat: ['Enjoyed the view of my hood? Last time.', 'You got lucky. I got a bigger engine.'],
    lost: ['Try to keep up this time.', 'Back for more dust?'],
    clean: ['No scratches last time. Going soft?'],
    theyHit: ['Oops. Was that your door?'],
    duelWon: ['Fine. You earned my colours. Do not scratch them.'],
    duelLost: ['Rematch? I have all day.'],
  },
  silas: {
    none: ['Silas. Good luck. You will need two tenths.'],
    hit: ['I counted your mistakes. One of them hit me.', 'My mechanic sends you his regards.'],
    stole: ['You beat me by a bumper. I have not slept.'],
    beat: ['You were quicker. I have checked it twice.', 'I changed my tyres, my line and my breakfast.'],
    lost: ['A clean race again, please.', 'You were late on the brakes. Four times.'],
    clean: ['Better. Thank you for the room.'],
    theyHit: ['My apologies for the contact. It was not planned.'],
    duelWon: ['You wear my colours well.'],
    duelLost: ['The offer stands. So does my time.'],
  },
};
const HIT: Record<RivalId, Line> = {
  roxy: ['HEY! That was my good side!', 'Oh, you want to play?', 'That is going on the list!'],
  silas: ['That was unnecessary.', 'Noted.', 'I will remember that.'],
};
const TOOK: Record<RivalId, Line> = { roxy: ['Move it!', 'Coming through!'], silas: ['Sorry!', 'My mistake.'] };
const PASSED: Record<RivalId, Line> = { roxy: ['Bye bye!', 'Out of the way!'], silas: ['On your left. Thank you.', 'Excuse me.'] };
const AFTER: Record<RivalId, Record<Memory, Line>> = {
  roxy: {
    none: ['See you out there.'],
    hit: ['Look at my car! Next race, you are mine.', 'You hit me. Bad idea.'],
    stole: ['On the LAST corner? Oh, this is personal.'],
    beat: ['Huh. Not bad. Do it again and I get angry.', 'Beat me clean? I hate that.'],
    lost: ['Eat my dust, rookie.', 'Was that your top speed?'],
    clean: ['No dents. OK. We are good. For now.'],
    theyHit: ['Rubbing is racing, rookie.'],
    duelWon: ['Take the paint. You earned it.'],
    duelLost: ['Told you. Come back when you grow up.'],
  },
  silas: {
    none: ['Until next time.'],
    hit: ['You hit me. I do not hit back. I just get faster.', 'I will send you the bill.'],
    stole: ['At the line. You took it at the LINE.'],
    beat: ['Well driven. I mean it. I do not like it.', 'You found time I did not know was there.'],
    lost: ['A fair race. Work on your exits.', 'You are close. Closer than most.'],
    clean: ['A clean race. We can start again.'],
    theyHit: ['The contact was my fault. I apologise.'],
    duelWon: ['The better driver won. My colours are yours.'],
    duelLost: ['Two tenths. It is always two tenths.'],
  },
};

const pick = (l: Line, n: number): string => l[((n % l.length) + l.length) % l.length] ?? '';
export const lineBefore = (id: RivalId, s: GrudgeState, n: number): string => pick(BEFORE[id][s.met ? s.last : 'none'], n);
export const lineAfter = (id: RivalId, s: GrudgeState, n: number): string => pick(AFTER[id][s.last], n);
export const lineRoad = (id: RivalId, what: 'hit' | 'took' | 'passed', n: number): string => pick((what === 'hit' ? HIT : what === 'took' ? TOOK : PASSED)[id], n);

export const MOOD_TEXT: Record<Mood, string> = { respect: 'RESPECTS YOU', neutral: 'WATCHING YOU', angry: 'HOLDS A GRUDGE', revenge: 'OUT FOR REVENGE' };

/** Which of the two speaks first: the one with the stronger feelings. */
export function loudest(g: Grudges): RivalId {
  return Math.abs(g.silas.heat) > Math.abs(g.roxy.heat) ? 'silas' : 'roxy';
}

/** Portraits: our own flat drawings. */
export function portrait(id: RivalId, mood: Mood): string {
  const cross = mood === 'angry' || mood === 'revenge';
  const brow = (x: number, s: number): string => `<path d="M${x - 7} ${cross ? 33 + s * 3 : 33}L${x + 7} ${cross ? 33 - s * 3 : 33}" stroke="#15101f" stroke-width="3.4" stroke-linecap="round"/>`;
  const mouth = mood === 'respect' ? 'M32 58Q40 65 48 58' : cross ? 'M32 61Q40 55 48 61' : 'M33 59L47 59';
  const face = (skin: string): string => `<path d="M22 24H58V48L50 64L40 69L30 64L22 48Z" fill="${skin}"/><path d="M40 24H58V48L50 64L40 69Z" fill="#00000022"/>`;
  const eyes = `<circle cx="32" cy="40" r="3" fill="#15101f"/><circle cx="48" cy="40" r="3" fill="#15101f"/>${brow(32, -1)}${brow(48, 1)}<path d="${mouth}" stroke="#15101f" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const body = (a: string, b: string): string => `<path d="M8 90L18 72L32 66H48L62 72L72 90Z" fill="${a}"/><path d="M36 66H44L46 90H34Z" fill="${b}"/>`;
  const art =
    id === 'roxy'
      ? `<rect width="80" height="90" fill="#5a1a3a"/><path d="M0 60L80 20V90H0Z" fill="#7a2440"/><path d="M14 30L20 10L34 14L42 4L52 14L66 12L66 36L70 58L60 62V30H20V62L10 58Z" fill="#2a1430"/><path d="M42 4L52 14L66 12L66 30L50 22Z" fill="#ff5a4a"/>${body('#d8362a', '#15101f')}${face('#c98a62')}${eyes}<path d="M50 46L56 52" stroke="#fff4e0" stroke-width="3"/><path d="M20 26H60V20Q40 12 20 20Z" fill="#ffd166"/><path d="M24 25H56V20H24Z" fill="#2a2140"/>`
      : `<rect width="80" height="90" fill="#16305e"/><path d="M0 70L80 34V90H0Z" fill="#1f4480"/>${body('#e8f0ff', '#1f3a8b')}${face('#f0cdb0')}<path d="M19 38L21 14L40 8L60 14L62 36L56 26L38 21L24 28Z" fill="#dfe6f2"/><path d="M40 8L60 14L62 36L56 26L40 21Z" fill="#b8c4dc"/>${eyes}<g fill="none" stroke="#15101f" stroke-width="2.4"><rect x="25" y="35" width="13" height="10" rx="2"/><rect x="42" y="35" width="13" height="10" rx="2"/><path d="M38 39H42"/></g>`;
  return `<svg viewBox="0 0 80 90" aria-hidden="true">${art}</svg>`;
}
