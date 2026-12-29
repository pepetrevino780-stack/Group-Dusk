// What a rival's voice is made of. Lines may hold {name} (the name the player chose; without one such a line is never
// used), {car} (the player's car), {n} (how many times) and {gap} (seconds between the two of you). Short, plain
// English, no apostrophes: many players read it as a second language. Pure data.
import type { Memory, Mood, RivalId } from '../grudge';
import type { Biome } from '../../types';

export type Lines = readonly string[];
export type Sky = 'rain' | 'storm' | 'fog' | 'snow' | 'sand' | 'night' | 'ash';
export type Place = 1 | 2 | 3;

export interface Bio {
  story: string;
  likes: string;
  hates: string;
  /** Told after you beat them in a duel. */
  secret: string;
}

export interface Voice {
  bio: Bio;
  /** Before a race: what they remember of the last one, and how they feel. */
  before: Readonly<Record<Memory, Lines>>;
  mood: Readonly<Record<Mood, Lines>>;
  /** Where the race is, and what the sky does. */
  land: Readonly<Record<Biome, Lines>>;
  sky: Readonly<Partial<Record<Sky, Lines>>>;
  /** Their own home stage. */
  home: Lines;
  /** You drive the same car as they do; your car in general. */
  sameCar: Lines;
  car: Lines;
  /** You beat them {n} times, they beat you {n} times (since the last duel). */
  streakYou: Lines;
  streakMe: Lines;
  /** A duel is on offer. */
  duel: Lines;
  hard: Lines;
  /** Another rival is on the same grid. */
  about: Readonly<Partial<Record<RivalId, Lines>>>;
  /** Small talk about themselves. */
  self: Lines;
  /** Short, on the grid. */
  grid: Lines;
  /** On the road, very short. */
  hit: Lines;
  took: Lines;
  passed: Lines;
  overtaken: Lines;
  chase: Lines;
  end: Lines;
  style: Lines;
  crash: Lines;
  /** After the race. */
  after: Readonly<Record<Memory, Lines>>;
  /** On the podium: on this step; standing above you; standing below you. */
  podium: Readonly<Record<Place, Lines>>;
  above: Lines;
  below: Lines;
}
