// FOREST: old stone temples under tall trees. About a third of the road passes something built, the rest is wild.
import * as C from '../courses';
import * as N from './roads';
import type { LandMaps } from './types';

export const FOREST: LandMaps = {
  biome: 'forest',
  maps: [
    {
      id: 'forest-01', name: 'Emerald Woods', character: 'Flat out, start to finish', stars: 1, weather: 'clear',
      scene: {
        marks: ['falls', 'faces', 'cabins', 'lake', 'kapok', 'templeSmall'], leaf: 0.5, meadow: 0.38, jungle: 0.35,
        along: [{ from: 0.05, to: 0.2, props: ['mossRock', 'fallenLog', 'flowersBig'], every: 70 }, { from: 0.42, to: 0.58, props: ['stela', 'columns', 'headSmall'], every: 55 }, { from: 0.74, to: 0.9, props: ['mossRock', 'bigRoot', 'flowersBig'], every: 75 }],
        over: [{ at: 0.3, kind: 'rootArch' }, { at: 0.66, kind: 'ruinArch' }],
      },
    },
    {
      id: 'forest-05', name: 'Timber Trail', character: 'Technical circuit, one hairpin, 2 laps', stars: 2, road: C.SAWMILL, laps: 2, widthM: 15, weather: 'clear',
      scene: {
        marks: ['sawmill', 'lake', 'lookout', 'cabins'], leaf: 0.3, meadow: 0.35,
        sky: { top: 0x3a2a5a, mid: 0xb8604a, horizon: 0xffb04a, fog: 0xc87a5a },
        along: [{ from: 0.02, to: 0.3, props: ['fallenLog', 'bigRoot', 'mossRock'], every: 60 }, { from: 0.55, to: 0.8, props: ['fallenLog', 'mossRock'], every: 60 }],
        over: [{ at: 0.24, kind: 'logGantry' }, { at: 0.72, kind: 'logGantry' }],
      },
    },
    {
      id: 'forest-02', name: 'Jungle Serpent', character: 'S-bends in the rain, trees close to the road', stars: 2, road: C.LUMBER, widthM: 14, treeClearM: 4.5, treeDensity: 1.15, weather: 'rain',
      scene: {
        marks: ['kapok', 'falls', 'face', 'camp', 'kapok'], leaf: 0.3, meadow: 0.08, jungle: 0.95, land: { hillsM: 32 },
        sky: { top: 0x14343a, mid: 0x2f6a5a, horizon: 0xc8d07a, fog: 0x5a8a74, hemiSky: 0xc8f0d0, hemiGround: 0x2a4a34, sunLight: 0xe8e0a0 },
        along: [{ from: 0.08, to: 0.36, props: ['bigRoot', 'flowersBig', 'hutLeaf', 'mossRock'], every: 60 }, { from: 0.5, to: 0.62, props: ['headSmall', 'idol', 'brazierPair'], every: 45 }, { from: 0.8, to: 0.95, props: ['flowersBig', 'bigRoot'], every: 65 }],
        over: [{ at: 0.2, kind: 'rootArch' }, { at: 0.56, kind: 'ropeBridge' }, { at: 0.86, kind: 'rootArch' }],
      },
    },
    {
      id: 'forest-07', name: 'Temple Rush', character: 'Down the old procession road, past the great temple', stars: 3, road: N.TEMPLE_RUSH, widthM: 15, weather: 'clear',
      scene: {
        marks: ['temple', 'plaza', 'gate', 'templeSmall', 'face'], leaf: 0.4, meadow: 0.3, jungle: 0.75, land: { hillsM: 26 },
        sky: { top: 0x1f4a80, mid: 0x5aa0a8, horizon: 0xffd890, fog: 0x9cbca0, sunLight: 0xffd8a0, hemiSky: 0xe8f0d8 },
        along: [{ from: 0.03, to: 0.12, props: ['mossRock', 'flowersBig'], every: 60 }, { from: 0.2, to: 0.5, props: ['brazierPair', 'idol', 'stela', 'stairs', 'columns'], every: 38 }, { from: 0.72, to: 0.92, props: ['headSmall', 'archRuin', 'brazierPair'], every: 45 }],
        over: [{ at: 0.18, kind: 'templeGate' }, { at: 0.48, kind: 'templeGate' }, { at: 0.8, kind: 'ruinArch' }],
      },
    },
    {
      id: 'forest-03', name: 'Ancient Ridge', character: 'Blind crests in the fog, jumps and a mud hole', stars: 3, road: C.FERN, widthM: 15, weather: 'fog',
      scene: {
        marks: ['arches', 'templeSmall', 'castle', 'ruins'], leaf: 0.5, meadow: 0.5, jungle: 0.2, land: { hillsM: 34, ridgeM: 130 },
        along: [{ from: 0.1, to: 0.3, props: ['wallRuin', 'columns', 'mossRock'], every: 50 }, { from: 0.55, to: 0.75, props: ['archRuin', 'stela', 'wallRuin'], every: 50 }],
        over: [{ at: 0.42, kind: 'ruinArch' }, { at: 0.84, kind: 'rockArch' }],
      },
    },
    {
      id: 'loop-quarry', name: 'Sacred Grounds', character: 'Down into the old quarry and out, 3 laps', stars: 3, road: C.QUARRY, laps: 3, widthM: 15, treeDensity: 0.9, weather: 'rain',
      scene: {
        marks: ['templeSmall', 'faces', 'plaza', 'kapok'], leaf: 0.4, meadow: 0.35, jungle: 0.6, land: { steps: 0.75, stepM: 9 },
        sky: { top: 0x1c2a4a, mid: 0x4a5a6a, horizon: 0xe0b070, fog: 0x7a8a84 },
        along: [{ from: 0.02, to: 0.4, props: ['stela', 'idol', 'brazierPair', 'columns'], every: 44 }, { from: 0.62, to: 0.82, props: ['mossRock', 'flowersBig'], every: 60 }],
        over: [{ at: 0.05, kind: 'templeGate' }],
      },
    },
    {
      id: 'forest-06', name: 'Waterfall Pass', character: 'Steep climb, seven hairpins, a tunnel', stars: 3, road: C.EAGLE, widthM: 14, treeClearM: 6, weather: 'clear',
      scene: {
        marks: ['falls', 'falls', 'observatory', 'falls', 'cabins'], leaf: 0.2, meadow: 0.25, jungle: 0.15, land: { hillsM: 34, ridgeM: 190, steps: 0.45, stepM: 16 },
        sky: { top: 0x1c4a8a, mid: 0x6aa0c0, horizon: 0xffe0b0, fog: 0x9ac0cc, sunLight: 0xffe8c8, hemiSky: 0xd8f0ff },
        along: [{ from: 0.06, to: 0.2, props: ['mossRock', 'fallenLog'], every: 60 }, { from: 0.7, to: 0.92, props: ['mossRock', 'flowersBig', 'wallRuin'], every: 65 }],
        over: [{ at: 0.4, kind: 'ropeBridge' }, { at: 0.9, kind: 'rockArch' }],
      },
    },
    {
      id: 'forest-08', name: 'Forgotten City', character: 'Old streets, square corners and roots across the walls', stars: 4, road: N.FORGOTTEN_CITY, widthM: 14.5, weather: 'clear',
      scene: {
        marks: ['lostCity', 'arches', 'plaza', 'gate', 'ruins'], leaf: 0.3, meadow: 0.3, jungle: 0.85, land: { hillsM: 18 },
        sky: { top: 0x2a4a5a, mid: 0x7aa88a, horizon: 0xf4f0b0, fog: 0xa8c49a, hemiSky: 0xe0f4d8, sunLight: 0xffe8b0 },
        along: [{ from: 0.04, to: 0.16, props: ['bigRoot', 'flowersBig'], every: 60 }, { from: 0.24, to: 0.66, props: ['wallRuin', 'columns', 'archRuin', 'stairs', 'stela', 'headSmall'], every: 34 }, { from: 0.84, to: 0.96, props: ['dig', 'mossRock'], every: 60 }],
        over: [{ at: 0.22, kind: 'ruinArch' }, { at: 0.44, kind: 'rootArch' }, { at: 0.68, kind: 'ruinArch' }],
      },
    },
    {
      id: 'forest-04', name: 'Mossy Valley', character: 'Mud, the mill stream, then square village corners', stars: 4, road: C.OLD_MILL, widthM: 14, treeDensity: 0.9, night: 0.7, weather: 'storm',
      scene: {
        marks: ['town', 'watermill', 'church', 'farm'], leaf: 0.6, meadow: 0.55,
        along: [{ from: 0.06, to: 0.3, props: ['mossRock', 'fallenLog', 'bigRoot'], every: 55 }, { from: 0.82, to: 0.94, props: ['mossRock', 'wallRuin'], every: 60 }],
        over: [{ at: 0.34, kind: 'rootArch' }],
      },
    },
    {
      id: 'forest-09', name: 'Lost Civilization', character: 'By firelight: the whole city, a jump and three hairpins', stars: 5, road: N.LOST_CIVILIZATION, widthM: 14.5, weather: 'night', night: 0.5,
      scene: {
        marks: ['temple', 'lostCity', 'faces', 'gate', 'falls'], leaf: 0.3, meadow: 0.2, jungle: 0.9, land: { hillsM: 30, steps: 0.35 },
        sky: { top: 0x0c1440, mid: 0x1f3a6a, horizon: 0x4ab0a0, fog: 0x2f5a6a, hemiSky: 0x9ac8e8, sunLight: 0x9ac0ff },
        along: [{ from: 0.04, to: 0.3, props: ['brazierPair', 'idol', 'stela', 'headSmall'], every: 42 }, { from: 0.46, to: 0.78, props: ['brazierPair', 'stairs', 'columns', 'archRuin'], every: 40 }],
        over: [{ at: 0.12, kind: 'templeGate' }, { at: 0.42, kind: 'ropeBridge' }, { at: 0.74, kind: 'templeGate' }],
      },
    },
  ],
};
