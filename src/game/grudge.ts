// Rivals who remember. Five named drivers turn up on Career grids, one after another; what you do to them on the road
// changes how they treat you next time, what they say, and whether they want a duel. Pure.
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
  wren: {
    none: ['Hi! I am Wren. Do not follow me. You will get lost.'],
    hit: ['Foxes bite back, you know.', 'You bent my door. I bent my morals.'],
    stole: ['I took a shortcut and you STILL got me? Rude.'],
    beat: ['I found a new path. You will hate it.', 'You won on the boring road. Well done, I guess.'],
    lost: ['Did you miss the sign? It said SHORTCUT.', 'Catch me if you can find me.'],
    clean: ['Nice and tidy. Want to know a secret path? No?'],
    theyHit: ['Sorry! There was a tree. And then there was you.'],
    duelWon: ['The fox tail looks good on you.'],
    duelLost: ['I know this forest. Bring a map next time.'],
  },
  juno: {
    none: ['Juno! Big fan of your rear bumper. I will be right behind it.'],
    hit: ['You brake-checked ME? Bold.', 'My wing has your paint on it now.'],
    stole: ['That was MY move! You stole MY move!'],
    beat: ['I had nitro left. That is the sad part.', 'OK. Rematch. Louder music.'],
    lost: ['Three, two, one... zoom. Remember?', 'Thanks for the tow yesterday!'],
    clean: ['No contact, all vibes. Love it.'],
    theyHit: ['Got a bit too close. Your bumper is very comfy.'],
    duelWon: ['Yellow suits you. Go be loud.'],
    duelLost: ['You were the stone. I was the slingshot. No wait.'],
  },
  greta: {
    none: ['Good evening, dear. I raced here before your car was built.'],
    hit: ['In my day we hit harder. And we said sorry.', 'I have knitted you a grudge.'],
    stole: ['At the line, dear? I taught that trick to your teacher.'],
    beat: ['I was only warming up.', 'Do not look back. I am coming.'],
    lost: ['You started well. It is the end that counts.', 'Slow down, dear. I almost had to try.'],
    clean: ['Such good manners. I will still pass you.'],
    theyHit: ['My eyes are not what they were. My right foot is fine.'],
    duelWon: ['Fifty years I kept those colours. They are in good hands.'],
    duelLost: ['Tea first. Then we go again.'],
  },
};
const HIT: Record<RivalId, Line> = {
  roxy: ['HEY! That was my good side!', 'Oh, you want to play?', 'That is going on the list!'],
  silas: ['That was unnecessary.', 'Noted.', 'I will remember that.'],
  wren: ['Ow! My tail!', 'Not nice!', 'I know where you brake now.'],
  juno: ['Hey! Paint costs money!', 'Oh it is ON.', 'Did you just BUMP me?'],
  greta: ['Young people!', 'I felt that in my hip.', 'Now I am awake.'],
};
const TOOK: Record<RivalId, Line> = { roxy: ['Move it!', 'Coming through!'], silas: ['Sorry!', 'My mistake.'], wren: ['Oops! Bendy path!', 'Coming out of the bushes!'], juno: ['Beep beep!', 'Too close! My bad!'], greta: ['Mind the wagon, dear.', 'Coming through, dear.'] };
const PASSED: Record<RivalId, Line> = { roxy: ['Bye bye!', 'Out of the way!'], silas: ['On your left. Thank you.', 'Excuse me.'], wren: ['Miss me?', 'Surprise!'], juno: ['Zoooom!', 'Thanks for the tow!'], greta: ['Good evening, dear.', 'Warm now.'] };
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
  wren: {
    none: ['See you in the trees.'],
    hit: ['You hit a fox. The whole forest saw it.', 'I will wait for you behind a bush.'],
    stole: ['Snatched it at the end! That is MY job!'],
    beat: ['You beat me and you did not even need the map.', 'Hm. I need a shorter shortcut.'],
    lost: ['I left the road twice and still beat you.', 'Keep looking for me. It is cute.'],
    clean: ['Truce? Truce. Until the next fork.'],
    theyHit: ['That was a tight exit. Sorry about the door!'],
    duelWon: ['Fair chase. Take my tail.'],
    duelLost: ['The fox got away!'],
  },
  juno: {
    none: ['Later!'],
    hit: ['Look at my wing! LOOK AT IT!', 'You are on my list. It has glitter on it.'],
    stole: ['You slingshotted the SLINGSHOT?'],
    beat: ['Good race! I hate it! Good race!', 'I pressed the button too late. Again.'],
    lost: ['Best tow I ever had. Five stars.', 'You make a very good windshield.'],
    clean: ['Smooth! We should do this again.'],
    theyHit: ['Tiny kiss on the bumper. Totally legal.'],
    duelWon: ['You win my colours. They come with noise.'],
    duelLost: ['And THAT is a slingshot!'],
  },
  greta: {
    none: ['Drive safely, dear.'],
    hit: ['That will cost you, dear. With interest.', 'I am writing your number down.'],
    stole: ['Cheeky. I like it. I will not forget it.'],
    beat: ['One more kilometre and I had you.', 'Well done, dear. Enjoy it while it lasts.'],
    lost: ['You see? Patience.', 'I even had time for the view.'],
    clean: ['Clean as a whistle. Your parents raised you well.'],
    theyHit: ['Oh, was that you, dear?'],
    duelWon: ['Finally somebody quick. Take the old colours.'],
    duelLost: ['Fifty years, dear. You had one evening.'],
  },
};

const pick = (l: Line, n: number): string => l[((n % l.length) + l.length) % l.length] ?? '';
export const lineBefore = (id: RivalId, s: GrudgeState, n: number): string => pick(BEFORE[id][s.met ? s.last : 'none'], n);
export const lineAfter = (id: RivalId, s: GrudgeState, n: number): string => pick(AFTER[id][s.last], n);
export const lineRoad = (id: RivalId, what: 'hit' | 'took' | 'passed', n: number): string => pick((what === 'hit' ? HIT : what === 'took' ? TOOK : PASSED)[id], n);

export const MOOD_TEXT: Record<Mood, string> = { respect: 'RESPECTS YOU', neutral: 'WATCHING YOU', angry: 'HOLDS A GRUDGE', revenge: 'OUT FOR REVENGE' };

/** Who speaks first: a new face, else the one with the strongest feelings. */
export function loudest(g: Grudges, ids: readonly RivalId[] = RIVAL_IDS): RivalId | null {
  const fresh = ids.find((id) => !g[id].met);
  if (fresh) return fresh;
  let best: RivalId | null = null;
  for (const id of ids) if (best === null || Math.abs(g[id].heat) > Math.abs(g[best].heat)) best = id;
  return best;
}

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

/** Portraits: our own flat drawings. */
export function portrait(id: RivalId, mood: Mood): string {
  const cross = mood === 'angry' || mood === 'revenge';
  const brow = (x: number, d: number): string => `<path d="M${x - 7} ${cross ? 33 + d * 3 : 33}L${x + 7} ${cross ? 33 - d * 3 : 33}" stroke="#15101f" stroke-width="3.4" stroke-linecap="round"/>`;
  const mouth = mood === 'respect' ? 'M32 58Q40 65 48 58' : cross ? 'M32 61Q40 55 48 61' : 'M33 59L47 59';
  const face = (skin: string): string => `<path d="M22 24H58V48L50 64L40 69L30 64L22 48Z" fill="${skin}"/><path d="M40 24H58V48L50 64L40 69Z" fill="#00000022"/>`;
  const eyes = `<circle cx="32" cy="40" r="3" fill="#15101f"/><circle cx="48" cy="40" r="3" fill="#15101f"/>${brow(32, -1)}${brow(48, 1)}<path d="${mouth}" stroke="#15101f" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const body = (a: string, b: string): string => `<path d="M8 90L18 72L32 66H48L62 72L72 90Z" fill="${a}"/><path d="M36 66H44L46 90H34Z" fill="${b}"/>`;
  const back = (a: string, b: string): string => `<rect width="80" height="90" fill="${a}"/><path d="M0 64L80 24V90H0Z" fill="${b}"/>`;
  const glasses = (c: string): string => `<g fill="none" stroke="${c}" stroke-width="2.4"><rect x="25" y="35" width="13" height="10" rx="2"/><rect x="42" y="35" width="13" height="10" rx="2"/><path d="M38 39H42"/></g>`;
  const ART: Record<RivalId, () => string> = {
    roxy: () =>
      `${back('#5a1a3a', '#7a2440')}<path d="M14 30L20 10L34 14L42 4L52 14L66 12L66 36L70 58L60 62V30H20V62L10 58Z" fill="#2a1430"/><path d="M42 4L52 14L66 12L66 30L50 22Z" fill="#ff5a4a"/>${body('#d8362a', '#15101f')}${face('#c98a62')}${eyes}<path d="M50 46L56 52" stroke="#fff4e0" stroke-width="3"/><path d="M20 26H60V20Q40 12 20 20Z" fill="#ffd166"/><path d="M24 25H56V20H24Z" fill="#2a2140"/>`,
    silas: () =>
      `${back('#16305e', '#1f4480')}${body('#e8f0ff', '#1f3a8b')}${face('#f0cdb0')}<path d="M19 38L21 14L40 8L60 14L62 36L56 26L38 21L24 28Z" fill="#dfe6f2"/><path d="M40 8L60 14L62 36L56 26L40 21Z" fill="#b8c4dc"/>${eyes}${glasses('#15101f')}`,
    // Ginger hair in two tufts like ears, freckles, green hood
    wren: () =>
      `${back('#1f3a2a', '#2c5a3f')}<path d="M10 84L16 40L26 22H54L64 40L70 84Z" fill="#23402e"/><path d="M18 34L16 4L32 16H48L64 4L62 34L56 26H24Z" fill="#e8782a"/><path d="M48 16L64 4L62 34L56 26H40V16Z" fill="#c45a1a"/>${body('#2c5a3f', '#fff4e0')}${face('#f2c6a0')}<path d="M22 24H58L50 34L42 26L30 35Z" fill="#e8782a"/>${eyes}<g fill="#c4703a"><circle cx="28" cy="48" r="1.3"/><circle cx="32" cy="50" r="1.3"/><circle cx="48" cy="50" r="1.3"/><circle cx="52" cy="48" r="1.3"/></g>`,
    // Violet quiff, big headphones, yellow jacket
    juno: () =>
      `${back('#3a1466', '#5a1f9a')}${body('#f2c81e', '#15101f')}${face('#8a5a3c')}<path d="M22 30L20 14L36 4L62 6L58 18L58 28L50 20H30Z" fill="#b46aff"/><path d="M36 4L62 6L58 18L58 28L50 20H40Z" fill="#8a3ae0"/>${eyes}<path d="M18 42Q14 10 40 9Q66 10 62 42" stroke="#15101f" stroke-width="4" fill="none"/><rect x="13" y="34" width="10" height="18" rx="4" fill="#ffe14a"/><rect x="57" y="34" width="10" height="18" rx="4" fill="#ffe14a"/>`,
    // White curls, red glasses, old leather helmet strap and a scarf
    greta: () =>
      `${back('#4a1a34', '#7a1f3a')}<g fill="#f4f0ea"><circle cx="20" cy="30" r="11"/><circle cx="60" cy="30" r="11"/><circle cx="18" cy="46" r="9"/><circle cx="62" cy="46" r="9"/><circle cx="30" cy="16" r="11"/><circle cx="50" cy="16" r="11"/></g>${body('#7a1f3a', '#c79bff')}${face('#efc7a8')}<path d="M22 28Q40 16 58 28V20Q40 8 22 20Z" fill="#fffaf2"/>${eyes}<path d="M25 50L30 52M55 50L50 52" stroke="#b98468" stroke-width="1.8"/>${glasses('#e8362a')}<path d="M26 64L40 71L54 64L58 74L40 82L22 74Z" fill="#c79bff"/>`,
  };
  return `<svg viewBox="0 0 80 90" aria-hidden="true">${ART[id]()}</svg>`;
}
