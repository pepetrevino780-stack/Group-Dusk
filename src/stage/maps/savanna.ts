// SAVANNA: golden grass, wide horizons and lone trees. What makes a map is its one great thing (a rock, a tree, a
// village, the rift) with a lot of nothing round it. Not a desert: grass everywhere, water, animals, shade.
import * as N from './roadsSavanna';
import type { LandMaps } from './types';

const FLAT = { hillsM: 7, ridgeM: 18, ridgeScaleM: 260, steps: 0 } as const;

export const SAVANNA: LandMaps = {
  biome: 'savanna',
  maps: [
    {
      id: 'savanna-01', name: 'Golden Plains', character: 'Grass to the horizon and hardly a bend', stars: 1, road: N.GOLDEN_PLAINS, widthM: 17.5, treeDensity: 0.55, weather: 'clear',
      scene: {
        marks: ['balloons', 'elephants', 'baobabGiant', 'giraffes'], leaf: 0.2, meadow: 0.8, land: FLAT, cloud: 0xfff4e0, skyline: 'peak', peakAt: 12,
        sky: { top: 0x2a6ab8, mid: 0x8ac8e0, horizon: 0xffecc0, fog: 0xe0dcc0, sunLight: 0xfff0c8, hemiSky: 0xe0ecf4 },
        along: [{ from: 0.1, to: 0.2, props: ['grazers', 'boulderPile'], every: 80 }, { from: 0.5, to: 0.62, props: ['giraffePair', 'dryLogs', 'grazers'], every: 80 }],
        over: [{ at: 0.4, kind: 'treeRoof' }],
      },
    },
    {
      id: 'savanna-02', name: 'Baobab Valley', character: 'Slalom between giants, every bend round a tree', stars: 2, road: N.BAOBAB_VALLEY, widthM: 16, ground: 'dirt', treeDensity: 0.9, weather: 'clear',
      scene: {
        marks: ['baobabGiant', 'baobabGiant', 'baobabGiant', 'baobabGiant', 'elephants'], leaf: 0.95, meadow: 0.5, land: { ...FLAT, hillsM: 12, ridgeM: 50 }, cloud: 0xffe8d0,
        sky: { top: 0x4a4a9a, mid: 0xd89aa0, horizon: 0xffdc98, fog: 0xe0b898, sunLight: 0xffdca0, hemiSky: 0xf0d8d8 },
        along: [{ from: 0.03, to: 0.34, props: ['baobabOne', 'baobabOne', 'dryLogs', 'baobabOne'], every: 44 }, { from: 0.52, to: 0.86, props: ['baobabOne', 'aloes', 'baobabOne'], every: 46 }],
        over: [{ at: 0.5, kind: 'treeRoof' }],
      },
    },
    {
      id: 'savanna-03', name: 'Elephant Rock', character: 'Out to the great rock and right round it', stars: 2, road: N.ELEPHANT_ROCK, widthM: 16, treeDensity: 0.6, weather: 'clear',
      scene: {
        marks: ['elephantRock', 'elephants', 'kopjeCrown', 'elephantRock'], leaf: 0.2, meadow: 0.75, land: { ...FLAT, hillsM: 10, ridgeM: 40 }, cloud: 0xffe0c0,
        sky: { top: 0x2a5a9a, mid: 0xa8b8b0, horizon: 0xffe0a0, fog: 0xe0cca0, sunLight: 0xffe8b0 },
        along: [{ from: 0.05, to: 0.2, props: ['boulderPile', 'termites', 'elephantPair'], every: 58 }, { from: 0.62, to: 0.84, props: ['rockFin', 'boulderPile', 'grazers'], every: 62 }],
        over: [{ at: 0.8, kind: 'redArch' }],
      },
    },
    {
      id: 'savanna-04', name: 'Dry Riverbed', character: 'Down into the riverbed, along it and up the bank', stars: 3, road: N.DRY_RIVERBED, widthM: 14.5, ground: 'dirt', treeDensity: 0.8, weather: 'clear',
      scene: {
        marks: ['waterhole', 'kopjeCrown', 'giraffes'], leaf: 0.3, meadow: 0.5, land: { hillsM: 20, hillScaleM: 90, ridgeM: 40, steps: 0.7, stepM: 7 }, cloud: 0xfff0dc,
        sky: { top: 0x3a7ab0, mid: 0xb8d0c8, horizon: 0xfff0c8, fog: 0xdcd4b0, sunLight: 0xfff4d0 },
        along: [{ from: 0.1, to: 0.34, props: ['dryLogs', 'boulderPile', 'dryLogs'], every: 44 }, { from: 0.6, to: 0.86, props: ['dryLogs', 'termites', 'rockFin'], every: 48 }],
        over: [{ at: 0.24, kind: 'driftArch' }, { at: 0.72, kind: 'driftArch' }],
      },
    },
    {
      id: 'savanna-05', name: 'Safari Trail', character: 'Ruts, waterholes and animals beside the track', stars: 3, road: N.SAFARI_TRAIL, widthM: 14.5, ground: 'dirt', treeDensity: 1, weather: 'clear',
      scene: {
        marks: ['safariCamp', 'waterhole', 'giraffes', 'elephants'], leaf: 0.35, meadow: 0.35, land: { ...FLAT, hillsM: 13, ridgeM: 30 }, cloud: 0xffffff, skyline: 'peak', peakAt: -14,
        sky: { top: 0x2a7ac0, mid: 0x8ad0d8, horizon: 0xf8f0c0, fog: 0xd0dcc0, sunLight: 0xfff4d0, hemiSky: 0xdcf0ec },
        along: [{ from: 0.03, to: 0.14, props: ['jeepStop', 'lookoutPost'], every: 50 }, { from: 0.24, to: 0.46, props: ['giraffePair', 'grazers', 'elephantPair', 'termites'], every: 46 }, { from: 0.56, to: 0.9, props: ['grazers', 'jeepStop', 'aloes', 'elephantPair'], every: 54 }],
        over: [{ at: 0.06, kind: 'branchGate' }, { at: 0.7, kind: 'treeRoof' }],
      },
    },
    {
      id: 'savanna-06', name: 'Red Earth', character: 'A lap on red ground made for long slides, 3 laps', stars: 3, road: N.RED_EARTH, laps: 3, widthM: 17, ground: 'dirt', treeDensity: 0.4, weather: 'clear',
      scene: {
        marks: ['kopjeCrown', 'greatArch', 'baobabGiant'], leaf: 0.4, meadow: 0.8, land: { hillsM: 12, ridgeM: 46, steps: 0.85, stepM: 9 }, cloud: 0xffd0a8,
        sky: { top: 0x5a2a4a, mid: 0xe07a50, horizon: 0xffd890, fog: 0xd8946a, sunLight: 0xffc890, hemiSky: 0xf0c8b0, hemiGround: 0xa0583a },
        along: [{ from: 0.02, to: 0.34, props: ['termites', 'rockFin', 'boulderPile'], every: 46 }, { from: 0.5, to: 0.8, props: ['termites', 'rockFin'], every: 50 }],
        over: [{ at: 0.3, kind: 'redArch' }, { at: 0.72, kind: 'clothLine' }],
      },
    },
    {
      id: 'savanna-07', name: 'Tribal Village', character: 'From village to village, past the market and through the river', stars: 3, road: N.TRIBAL_VILLAGE, widthM: 14.5, ground: 'dirt', treeDensity: 0.7, weather: 'clear',
      scene: {
        marks: ['hutVillage', 'marketPlace', 'hutVillage', 'waterhole'], leaf: 0.6, meadow: 0.6, land: { ...FLAT, hillsM: 10, ridgeM: 40 }, cloud: 0xfff0e0,
        sky: { top: 0x3a5aa8, mid: 0xc8b0c0, horizon: 0xffe4a8, fog: 0xe0c8a8, sunLight: 0xffe8b8 },
        along: [{ from: 0.02, to: 0.22, props: ['hutPair', 'marketStall', 'clayPots', 'thornFence'], every: 32 }, { from: 0.36, to: 0.5, props: ['hutPair', 'thornFence', 'grazers'], every: 44 }, { from: 0.58, to: 0.8, props: ['marketStall', 'hutPair', 'clayPots'], every: 34 }],
        over: [{ at: 0.08, kind: 'branchGate' }, { at: 0.36, kind: 'clothLine' }, { at: 0.6, kind: 'branchGate' }],
        houses: 'savanna',
      },
    },
    {
      id: 'savanna-08', name: "Lion's Ridge", character: 'Up onto the ridge, along the edge and a jump back to the plain', stars: 4, road: N.LIONS_RIDGE, widthM: 14.5, treeDensity: 0.6, weather: 'storm', night: 0.2,
      scene: {
        marks: ['kopjeCrown', 'kopjeCrown', 'greatArch', 'giraffes'], leaf: 0.2, meadow: 0.7, land: { hillsM: 22, ridgeM: 90, steps: 0.9, stepM: 12 }, cloud: 0xf0b8a0, skyline: 'mesas',
        sky: { top: 0x2a2440, mid: 0x7a5a6a, horizon: 0xf0b070, fog: 0x9a7a78, sunLight: 0xffd0a0, hemiSky: 0xd0bcc8 },
        along: [{ from: 0.08, to: 0.34, props: ['rockFin', 'boulderPile', 'rockFin'], every: 48 }, { from: 0.6, to: 0.84, props: ['boulderPile', 'aloes', 'termites'], every: 56 }],
        over: [{ at: 0.2, kind: 'redArch' }, { at: 0.56, kind: 'redArch' }],
      },
    },
    {
      id: 'savanna-09', name: 'Sunset Savannah', character: 'Straight into the evening sun, long bends, long shadows', stars: 2, road: N.SUNSET_SAVANNAH, widthM: 17, treeDensity: 0.65, weather: 'clear', night: 0.35,
      scene: {
        marks: ['giraffes', 'balloons', 'baobabGiant', 'elephants'], leaf: 0.3, meadow: 0.7, land: FLAT, cloud: 0xff7a5a,
        sky: { top: 0x3a0e4a, mid: 0xe04a3a, horizon: 0xffb02a, fog: 0xe8804a, sunLight: 0xffa050, hemiSky: 0xf0a898, hemiGround: 0x7a4030 },
        along: [{ from: 0.08, to: 0.22, props: ['giraffePair', 'elephantPair'], every: 80 }, { from: 0.48, to: 0.64, props: ['grazers', 'giraffePair', 'dryLogs'], every: 80 }],
        over: [{ at: 0.34, kind: 'treeRoof' }, { at: 0.78, kind: 'treeRoof' }],
      },
    },
    {
      id: 'savanna-10', name: 'Great Rift', character: 'Down the wall of the rift, across its floor and up the other side', stars: 5, road: N.GREAT_RIFT, widthM: 14.5, treeDensity: 0.55, weather: 'clear',
      scene: {
        marks: ['greatArch', 'ventField', 'waterhole', 'safariCamp', 'balloons'], leaf: 0.3, meadow: 0.65, land: { hillsM: 30, ridgeM: 150, ridgeScaleM: 200, steps: 0.95, stepM: 18 }, cloud: 0xffe8d8, skyline: 'mesas',
        sky: { top: 0x1a4a9a, mid: 0xa0a0c0, horizon: 0xffd8a0, fog: 0xd0b8a8, sunLight: 0xffe4b8 },
        along: [{ from: 0.04, to: 0.26, props: ['rockFin', 'boulderPile', 'aloes'], every: 56 }, { from: 0.4, to: 0.58, props: ['termites', 'grazers', 'dryLogs'], every: 56 }, { from: 0.74, to: 0.9, props: ['rockFin', 'boulderPile'], every: 56 }],
        over: [{ at: 0.16, kind: 'redArch' }, { at: 0.5, kind: 'hangBridge' }, { at: 0.88, kind: 'clothLine' }],
      },
    },
  ],
};
