// What the sky does on a stage. Every stage has its own weather and keeps it, so times stay comparable;
// daily stages draw theirs from the date. Pure data.
import type { Biome } from '../types';

export type WeatherId = 'clear' | 'rain' | 'storm' | 'fog' | 'snowfall' | 'blizzard' | 'sandstorm' | 'night' | 'aurora' | 'ashfall';

export const WEATHER_LABEL: Readonly<Record<WeatherId, string>> = {
  clear: 'Clear dusk',
  rain: 'Rain',
  storm: 'Thunderstorm',
  fog: 'Fog',
  snowfall: 'Snowfall',
  blizzard: 'Blizzard',
  sandstorm: 'Sandstorm',
  night: 'Clear night',
  aurora: 'Northern lights',
  ashfall: 'Falling ash',
};

/** Grip on everything while it lasts (x). */
export const WEATHER_GRIP: Readonly<Record<WeatherId, number>> = { clear: 1, rain: 0.94, storm: 0.91, fog: 0.98, snowfall: 0.97, blizzard: 0.94, sandstorm: 0.95, night: 1, aurora: 1, ashfall: 0.98 };

/** What can happen where (daily stages). */
export const WEATHER_OF: Readonly<Record<Biome, readonly WeatherId[]>> = {
  forest: ['clear', 'rain', 'fog', 'storm', 'night'],
  desert: ['clear', 'sandstorm', 'night', 'rain'],
  snow: ['snowfall', 'blizzard', 'aurora', 'clear', 'fog'],
  city: ['night', 'rain', 'clear', 'storm', 'fog'],
  tunnel: ['clear'],
  coast: ['clear', 'rain', 'storm', 'fog', 'night'],
  volcano: ['clear', 'night', 'ashfall'],
  savanna: ['clear', 'night', 'storm', 'rain'],
};
