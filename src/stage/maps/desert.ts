// DESERT: a fifth of the road passes something built (pyramids and temples in some maps, the old west in others),
// the rest is sand, dunes and red rock.
import * as C from '../courses';
import * as N from './roads';
import type { LandMaps } from './types';

export const DESERT: LandMaps = {
  biome: 'desert',
  maps: [
    {
      id: 'desert-01', name: 'Outlaw Highway', character: 'Flat out across the mesa', stars: 2, weather: 'clear',
      scene: {
        marks: ['butte', 'gasStop', 'arch', 'station', 'windpumps', 'butte'], land: { dunesM: 4 },
        along: [{ from: 0.06, to: 0.3, props: ['poles', 'cactusPatch', 'redRock'], every: 80 }, { from: 0.46, to: 0.58, props: ['westHouse', 'tankTower', 'barrelBit'], every: 55 }, { from: 0.78, to: 0.92, props: ['cactusPatch', 'skull'], every: 85 }],
        over: [{ at: 0.38, kind: 'trestle' }, { at: 0.74, kind: 'rockArch' }],
      },
    },
    {
      id: 'loop-mesa', name: 'Pyramid Valley', character: 'Flat-out oval round the pyramids, 3 laps', stars: 3, weather: 'clear',
      scene: {
        marks: ['pyramids', 'sphinx', 'pyramid', 'pylon'], land: { dunesM: 7, hillsM: 6, ridgeM: 30, steps: 0.3 },
        sky: { top: 0x3a5a9a, mid: 0xe0a070, horizon: 0xffe0a0, fog: 0xe8b88a, sunLight: 0xffe0a8, hemiSky: 0xffe8c8 },
        along: [{ from: 0.03, to: 0.34, props: ['obelisk', 'colRow', 'statueSit'], every: 70 }, { from: 0.7, to: 0.8, props: ['camel', 'tentRow'], every: 80 }],
        over: [{ at: 0.02, kind: 'sandGate' }],
      },
    },
    {
      id: 'desert-05', name: 'Dune Runner', character: 'Banked bends like walls, 2 laps', stars: 3, road: C.SCORPION, laps: 2, widthM: 17, ground: 'sand', treeDensity: 0.7, weather: 'clear',
      scene: {
        marks: ['oasis', 'hoodoos', 'camp', 'butte'], land: { dunesM: 11, hillsM: 8, steps: 0.25 },
        sky: { top: 0x4a2a6a, mid: 0xe07a5a, horizon: 0xffd890, fog: 0xe8a878 },
        along: [{ from: 0.1, to: 0.22, props: ['camel', 'tentRow'], every: 70 }, { from: 0.6, to: 0.72, props: ['skull', 'cactusPatch'], every: 80 }],
        over: [{ at: 0.42, kind: 'bones' }],
      },
    },
    {
      id: 'desert-07', name: 'Wild West', character: 'Past the saloon, under the railway bridge', stars: 3, road: N.WILD_WEST, widthM: 15, weather: 'clear',
      scene: {
        marks: ['westTown', 'station', 'butte', 'windpumps', 'arch'], land: { dunesM: 2, hillsM: 10 },
        sky: { top: 0x4a1a4a, mid: 0xc84a3a, horizon: 0xffa850, fog: 0xd87a5a },
        along: [{ from: 0.02, to: 0.26, props: ['westHouse', 'wagonBit', 'corral', 'tankTower', 'barrelBit', 'windmill'], every: 42 }, { from: 0.52, to: 0.7, props: ['poles', 'cactusPatch', 'wagonBit'], every: 70 }],
        over: [{ at: 0.4, kind: 'trestle' }, { at: 0.76, kind: 'wireLine' }],
      },
    },
    {
      id: 'desert-02', name: 'Sunken Temple', character: 'Water crossings and jumps by a drowned temple', stars: 3, road: C.DRY_WASH, widthM: 15, weather: 'rain',
      scene: {
        marks: ['sunkHall', 'oasis', 'pylon', 'buried', 'hall'], land: { hillsM: 15, steps: 0.4 },
        sky: { top: 0x2a3a5a, mid: 0x7a7a80, horizon: 0xf0c890, fog: 0xa89a90 },
        along: [{ from: 0.12, to: 0.4, props: ['colRow', 'sandWall', 'pots', 'statueSit'], every: 55 }, { from: 0.72, to: 0.84, props: ['cactusPatch', 'redRock'], every: 75 }],
        over: [{ at: 0.33, kind: 'sandGate' }],
      },
    },
    {
      id: 'desert-03', name: 'Red Canyon', character: 'Rock on both sides, chicanes, stone arches', stars: 4, road: C.CANYON, widthM: 14.5, treeDensity: 1.2, weather: 'clear',
      scene: {
        marks: ['arch', 'hoodoos', 'butte', 'pueblo'], land: { wallM: 34, wallAtM: 27, steps: 0.85, stepM: 9, dunesM: 0 },
        sky: { top: 0x2a1a4a, mid: 0xb03a3a, horizon: 0xff8a50, fog: 0xc85a4a },
        along: [{ from: 0.3, to: 0.42, props: ['redRock', 'cactusPatch'], every: 60 }, { from: 0.7, to: 0.86, props: ['redRock', 'skull', 'minecart'], every: 60 }],
        over: [{ at: 0.14, kind: 'rockArch' }, { at: 0.46, kind: 'rockArch' }, { at: 0.84, kind: 'rockArch' }],
      },
    },
    {
      id: 'desert-08', name: 'Ghost Town', character: 'Nobody home since the well ran dry. Tight corners, at night', stars: 4, road: N.GHOST_TOWN, widthM: 14.5, weather: 'night', night: 0.75,
      scene: {
        marks: ['ghostTown', 'mine', 'windpumps', 'ghostTown', 'butte'], land: { dunesM: 3, hillsM: 14 },
        sky: { top: 0x0e1034, mid: 0x3a2a5a, horizon: 0x8a7a9a, fog: 0x5a4a6a, sunLight: 0xb0b8f0, hemiSky: 0xb8b8e8 },
        along: [{ from: 0.05, to: 0.32, props: ['westHouse', 'wagonBit', 'skull', 'corral', 'windmill'], every: 46 }, { from: 0.6, to: 0.8, props: ['poles', 'skull', 'barrelBit'], every: 62 }],
        over: [{ at: 0.36, kind: 'wireLine' }, { at: 0.82, kind: 'bones' }],
      },
    },
    {
      id: 'desert-06', name: 'Gold Rush', character: 'One long climb to the mine that only gets tighter', stars: 4, road: C.CORKSCREW, widthM: 14, treeDensity: 0.9, weather: 'night', night: 0.8,
      scene: {
        marks: ['mine', 'station', 'butte', 'hoodoos'], land: { hillsM: 18, ridgeM: 80, steps: 0.8, stepM: 12, dunesM: 0 },
        along: [{ from: 0.04, to: 0.24, props: ['minecart', 'barrelBit', 'westHouse', 'tankTower'], every: 52 }, { from: 0.5, to: 0.66, props: ['minecart', 'redRock'], every: 70 }],
        over: [{ at: 0.12, kind: 'trestle' }],
      },
    },
    {
      id: 'desert-04', name: 'Sandstorm', character: 'Fast sweepers, big jumps, blind in the dust', stars: 4, road: C.SUNDOWN, widthM: 16.5, treeDensity: 0.9, weather: 'sandstorm',
      scene: {
        marks: ['buried', 'pumpjacks', 'pylon', 'butte', 'hall'], land: { dunesM: 10 },
        along: [{ from: 0.08, to: 0.2, props: ['obelisk', 'sandWall'], every: 62 }, { from: 0.42, to: 0.56, props: ['obelisk', 'colRow', 'skull'], every: 58 }, { from: 0.82, to: 0.93, props: ['poles', 'skull'], every: 70 }],
        over: [{ at: 0.24, kind: 'bones' }, { at: 0.7, kind: 'rockArch' }],
      },
    },
    {
      id: 'desert-09', name: 'Ancient Passage', character: 'Through the valley of the kings: gates, stairs of bends, one big jump', stars: 5, road: N.ANCIENT_PASSAGE, widthM: 14.5, weather: 'clear', night: 0.35,
      scene: {
        marks: ['pylon', 'pyramid', 'sphinx', 'hall', 'buried'], land: { wallM: 22, wallAtM: 38, steps: 0.8, stepM: 10, dunesM: 5 },
        sky: { top: 0x1c1a5a, mid: 0x8a4a7a, horizon: 0xffb060, fog: 0xb87a78 },
        along: [{ from: 0.05, to: 0.42, props: ['statueSit', 'obelisk', 'colRow', 'sandWall', 'pots'], every: 40 }, { from: 0.68, to: 0.9, props: ['obelisk', 'statueSit', 'colRow'], every: 50 }],
        over: [{ at: 0.08, kind: 'sandGate' }, { at: 0.36, kind: 'sandGate' }, { at: 0.78, kind: 'sandGate' }],
      },
    },
  ],
};
