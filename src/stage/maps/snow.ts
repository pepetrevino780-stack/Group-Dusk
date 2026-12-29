// SNOW: ice, igloos and stone bears. Settlements are small and far apart; most of the road is wind and pines.
import * as C from '../courses';
import * as N from './roads';
import type { LandMaps } from './types';

export const SNOW: LandMaps = {
  biome: 'snow',
  maps: [
    {
      id: 'snow-01', name: 'Polar Forest', character: 'Open bends, falling snow, one hairpin', stars: 3, road: C.PINE_FROST, widthM: 16, weather: 'snowfall',
      scene: {
        marks: ['bearWalk', 'lodge', 'lake', 'skijump', 'cabins'], meadow: 0.22,
        along: [{ from: 0.05, to: 0.2, props: ['snowDriftRock', 'cabinSnow', 'lanternPost'], every: 60 }, { from: 0.48, to: 0.6, props: ['snowman', 'sledBit', 'lanternPost'], every: 50 }, { from: 0.78, to: 0.92, props: ['snowDriftRock', 'frozenTree'], every: 70 }],
        over: [{ at: 0.34, kind: 'snowPines' }, { at: 0.72, kind: 'snowPines' }],
      },
    },
    {
      id: 'snow-07', name: 'Arctic Village', character: 'Between painted houses, lamps over the road, 2 laps', stars: 3, road: N.ARCTIC_VILLAGE, laps: 2, widthM: 15, weather: 'snowfall', night: 0.55,
      scene: {
        marks: ['arcticVillage', 'huts', 'igloos', 'chapel', 'bearWalk'], meadow: 0.5, land: { hillsM: 16 },
        sky: { top: 0x141a4a, mid: 0x5a4a8a, horizon: 0xffa878, fog: 0x8a80b0, hemiSky: 0xc8ccff },
        along: [{ from: 0.02, to: 0.36, props: ['cabinSnow', 'fishRack', 'sledBit', 'lanternPost', 'iglooBit', 'flagLine'], every: 38 }, { from: 0.66, to: 0.86, props: ['snowDriftRock', 'snowman'], every: 70 }],
        over: [{ at: 0.05, kind: 'lampString' }, { at: 0.18, kind: 'lampString' }, { at: 0.32, kind: 'lampString' }],
      },
    },
    {
      id: 'loop-lake', name: 'Frozen Lake', character: 'Long drifts on black ice, 3 laps', stars: 4, road: C.LAKE, laps: 3, widthM: 18, ground: 'ice', treeDensity: 0.7, weather: 'clear', night: 0.3,
      scene: {
        marks: ['ship', 'huts', 'iceArch', 'gondola'], meadow: 0.55, land: { hillsM: 12 },
        sky: { top: 0x0c2a5a, mid: 0x4a8ac0, horizon: 0xffd8c0, fog: 0x9ac0dc, sunLight: 0xffe8d8, hemiSky: 0xd0e8ff },
        along: [{ from: 0.05, to: 0.4, props: ['iceShards', 'fishRack', 'iceBlockWall'], every: 55 }, { from: 0.7, to: 0.86, props: ['flagLine', 'iceShards'], every: 60 }],
        over: [{ at: 0.45, kind: 'iceSpan' }],
      },
    },
    {
      id: 'snow-05', name: 'Northern Lights', character: 'Ice, hairpins and green skies, 2 laps', stars: 4, road: C.IGLOO, laps: 2, widthM: 15, treeDensity: 0.9, weather: 'aurora', night: 0.9,
      scene: {
        marks: ['igloos', 'polarBase', 'gondola', 'beacon'], meadow: 0.5, land: { hillsM: 20 },
        sky: { top: 0x04102a, mid: 0x0f3a5a, horizon: 0x3ab89a, fog: 0x2a5a7a, hemiSky: 0x9ae0e0, sunLight: 0xa0d8ff },
        along: [{ from: 0.04, to: 0.3, props: ['iglooBit', 'lanternPost', 'sledBit'], every: 50 }, { from: 0.55, to: 0.75, props: ['iceShards', 'snowDriftRock'], every: 60 }],
        over: [{ at: 0.03, kind: 'lampString' }],
      },
    },
    {
      id: 'snow-02', name: 'Mountain Rescue', character: 'Seven hairpins, one after another', stars: 4, road: C.ICE_LADDER, widthM: 15, treeDensity: 0.9, weather: 'clear',
      scene: {
        marks: ['rescue', 'icefall', 'gondola', 'cabins', 'chapel'], meadow: 0.25, land: { steps: 0.45, stepM: 16 },
        along: [{ from: 0.04, to: 0.2, props: ['flagLine', 'baseBox', 'snowDriftRock'], every: 55 }, { from: 0.6, to: 0.8, props: ['cabinSnow', 'lanternPost', 'snowDriftRock'], every: 60 }],
        over: [{ at: 0.3, kind: 'cableLine' }, { at: 0.94, kind: 'cableLine' }],
      },
    },
    {
      id: 'snow-03', name: 'Blizzard Run', character: 'A narrow, banked trench and a snow shed', stars: 4, road: C.GULLY, widthM: 13.5, treeClearM: 5, treeDensity: 1.1, weather: 'blizzard', grip: 0.97, night: 0.35,
      scene: {
        marks: ['bearWalk', 'chapel', 'icefall', 'cabins', 'lodge'], meadow: 0.15, land: { wallM: 20, wallAtM: 26, hillsM: 32 },
        along: [{ from: 0.05, to: 0.35, props: ['lanternPost', 'flagLine', 'snowDriftRock'], every: 48 }, { from: 0.6, to: 0.86, props: ['lanternPost', 'cabinSnow'], every: 55 }],
        over: [{ at: 0.45, kind: 'snowPines' }, { at: 0.93, kind: 'iceSpan' }],
      },
    },
    {
      id: 'snow-08', name: 'Ice Cathedral', character: 'Blue ice, long arcs under the arches', stars: 4, road: N.ICE_CATHEDRAL, widthM: 15.5, ground: 'ice', weather: 'clear', night: 0.45,
      scene: {
        marks: ['cathedral', 'iceArch', 'shards', 'glacier', 'iceArch'], meadow: 0.6, land: { hillsM: 24, steps: 0.5, stepM: 12 },
        sky: { top: 0x0a1a5a, mid: 0x2a5ab0, horizon: 0x9ae0ff, fog: 0x7ab0e0, sunLight: 0xd8f0ff, hemiSky: 0xb8e0ff, hemiGround: 0x3a5aa0 },
        along: [{ from: 0.04, to: 0.5, props: ['iceShards', 'frozenTree', 'iceBlockWall'], every: 42 }, { from: 0.76, to: 0.92, props: ['iceShards', 'snowDriftRock'], every: 60 }],
        over: [{ at: 0.16, kind: 'iceSpan' }, { at: 0.4, kind: 'iceSpan' }, { at: 0.64, kind: 'iceSpan' }, { at: 0.88, kind: 'iceSpan' }],
      },
    },
    {
      id: 'snow-06', name: 'Glacier Pass', character: 'Steep downhill on ice, a bridge over nothing', stars: 5, road: C.GLACIER, widthM: 14.5, treeDensity: 0.9, weather: 'fog',
      scene: {
        marks: ['glacier', 'icefall', 'iceArch', 'cabins'], meadow: 0.3, land: { ridgeM: 210, steps: 0.4, stepM: 18 },
        along: [{ from: 0.08, to: 0.3, props: ['iceShards', 'snowDriftRock', 'flagLine'], every: 58 }, { from: 0.7, to: 0.88, props: ['iceShards', 'baseBox'], every: 60 }],
        over: [{ at: 0.52, kind: 'iceSpan' }],
      },
    },
    {
      id: 'snow-09', name: 'Frozen Kingdom', character: 'Up to the ice castle, guarded by bears', stars: 5, road: N.FROZEN_KINGDOM, widthM: 15, weather: 'clear', night: 0.35,
      scene: {
        marks: ['iceCastle', 'bearUp', 'bearUp', 'chapel', 'iceArch'], meadow: 0.4, land: { hillsM: 26, ridgeM: 200 },
        sky: { top: 0x1a1458, mid: 0x7a4ab8, horizon: 0xffc0d8, fog: 0xb08ad0, hemiSky: 0xd8ccff, sunLight: 0xffd0e8 },
        along: [{ from: 0.04, to: 0.4, props: ['bearSmall', 'lanternPost', 'iceShards', 'flagLine'], every: 44 }, { from: 0.62, to: 0.9, props: ['bearSmall', 'iceBlockWall', 'lanternPost'], every: 48 }],
        over: [{ at: 0.1, kind: 'iceSpan' }, { at: 0.84, kind: 'iceSpan' }],
      },
    },
    {
      id: 'snow-04', name: 'Whiteout Summit', character: 'Finale: everything, in a blizzard, in the dark', stars: 5, road: C.SUMMIT, widthM: 14.5, weather: 'blizzard', night: 0.85,
      scene: {
        marks: ['bearUp', 'beacon', 'polarBase', 'alpine', 'icefall'], meadow: 0.3,
        along: [{ from: 0.05, to: 0.34, props: ['lanternPost', 'flagLine', 'baseBox', 'snowDriftRock'], every: 46 }, { from: 0.7, to: 0.9, props: ['lanternPost', 'cabinSnow'], every: 52 }],
        over: [{ at: 0.4, kind: 'cableLine' }, { at: 0.92, kind: 'lampString' }],
      },
    },
  ],
};
