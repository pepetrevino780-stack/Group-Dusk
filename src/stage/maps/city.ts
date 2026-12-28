// CITY.
import * as C from '../courses';
import type { LandMaps } from './types';

export const CITY: LandMaps = {
  biome: 'city',
  maps: [
    {
      id: 'loop-stadium', name: 'Construction Chaos', character: 'Square corners under floodlights, a ramp, 3 laps', stars: 3, road: C.STADIUM, laps: 3, widthM: 15, treeDensity: 0.6, weather: 'rain', night: 0.9,
      scene: { marks: ['town', 'town'], leaf: 0.6, meadow: 0.7 },
    },
  ],
};
