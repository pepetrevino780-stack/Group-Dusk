// CITY: ten quarters, each built in its own way. Houses along both sides (scene.town), and between them the squares,
// works, docks and signs that tell one quarter from the next.
import * as C from '../courses';
import type { TownSpec } from '../towers';
import * as N from './roadsCity';
import type { LandMaps } from './types';

const GLASS = [0x5a6a92, 0x6a7ca8, 0x4a5a80, 0x7a86a8, 0x8a92b0];
const BRICK = [0x9a5a4e, 0xb0705a, 0x7a5a5e, 0xa88a78, 0x8a7a8a];
const LAMPS = { from: 0.01, to: 0.99, props: ['lampPair'], every: 46 } as const;
const midrise: TownSpec = { styles: [0, 1, 1], near: [14, 34], far: [30, 78], front: [13, 21], fill: 0.86, walls: [...GLASS, ...BRICK] };

export const CITY: LandMaps = {
  biome: 'city',
  maps: [
    {
      id: 'city-01', name: 'Downtown Rush', character: 'Right angles between glass towers, once round the plaza', stars: 2, road: N.DOWNTOWN, widthM: 17, treeDensity: 0.35, weather: 'clear', night: 0.15,
      scene: {
        marks: ['skyTower', 'plazaCity', 'parkingDeck', 'theatre'], leaf: 0.5,
        sky: { top: 0x24408a, mid: 0x8a7ac0, horizon: 0xffc890, fog: 0xb0a0c0, sunLight: 0xffd8b0, hemiSky: 0xd8dcff },
        town: { ...midrise, styles: [0, 0, 1], near: [18, 46], far: [40, 96] },
        along: [LAMPS, { from: 0.05, to: 0.95, props: ['busStop', 'treeTubs', 'carsParked', 'billboard', 'statueCity', 'subway'], every: 62 }],
        over: [{ at: 0.3, kind: 'skybridge' }, { at: 0.62, kind: 'signGantry' }],
      },
    },
    {
      id: 'city-02', name: 'Neon District', character: 'Wet side streets full of signs, 2 laps at night', stars: 3, road: N.NEON, laps: 2, widthM: 15, treeDensity: 0.12, weather: 'rain', night: 0.8,
      scene: {
        marks: ['wheelBig', 'theatre', 'town', 'theatre'], leaf: 0.2,
        sky: { top: 0x0c0630, mid: 0x3a1a72, horizon: 0xff4aa8, fog: 0x5a2a86, hemiSky: 0xc890ff, hemiGround: 0x3a1a5a, sunLight: 0xff90d8 },
        town: { styles: [2, 2, 1], near: [12, 26], far: [28, 70], front: [10, 16], fill: 0.95, walls: [0x2a2450, 0x34284e, 0x242c50, 0x3a2a4a], neon: [0xff4ac0, 0x3ae0ff, 0xffd04a, 0x9a5aff, 0x4affa0] },
        along: [{ from: 0, to: 1, props: ['lampNeon'], every: 34 }, { from: 0.02, to: 0.98, props: ['neonShop', 'vendRow', 'neonShop', 'billboard'], every: 30 }],
        over: [{ at: 0.06, kind: 'neonArch' }, { at: 0.42, kind: 'lampString' }, { at: 0.72, kind: 'neonArch' }],
      },
    },
    {
      id: 'city-03', name: 'Industrial Zone', character: 'Loose yards, a drive through a hall, chimneys all round', stars: 3, road: N.INDUSTRIAL, widthM: 15, treeDensity: 0.12, weather: 'fog', night: 0.1,
      scene: {
        marks: ['factory', 'gasWorks', 'factory', 'carLot'], leaf: 0.1,
        sky: { top: 0x3a3450, mid: 0x9a6a5a, horizon: 0xffb060, fog: 0xb88a70 },
        town: { styles: [3, 3, 1], near: [7, 13], far: [10, 26], front: [18, 32], fill: 0.62, walls: [0x9a6a5a, 0x7a7e92, 0x8a8a6e, 0x6a5a60, 0xa8785a], rows: 4 },
        along: [LAMPS, { from: 0.02, to: 0.98, props: ['pipeRack', 'silos', 'smokeStack', 'containers', 'truck', 'forklift'], every: 46 }],
        over: [{ at: 0.2, kind: 'pipeBridge' }, { at: 0.56, kind: 'craneBeam' }, { at: 0.86, kind: 'pipeBridge' }],
      },
    },
    {
      id: 'city-04', name: 'Old Quarter', character: 'Uphill between leaning houses, the old bridge, the market', stars: 3, road: N.OLD_QUARTER, widthM: 13.5, treeDensity: 0.4, weather: 'clear',
      scene: {
        marks: ['oldSquare', 'church', 'plazaCity', 'oldSquare'], houses: 'forest', leaf: 0.7, land: { hillsM: 14, ridgeM: 30 }, skyline: 'range',
        sky: { top: 0x4a6ab0, mid: 0xc0a0b0, horizon: 0xffe0a8, fog: 0xd8b8a8, sunLight: 0xffe0b0, hemiSky: 0xffecd8 },
        town: { styles: [5], near: [7, 11], far: [8, 15], front: [8, 12], fill: 0.8, walls: [0xe0c4a0, 0xc88a6a, 0xd8a86a, 0xb8c0b0, 0xe8d8c0, 0xc06a54], rows: 4 },
        along: [{ from: 0.02, to: 0.98, props: ['oldHouse', 'marketStalls', 'treeTubs', 'oldHouse', 'statueCity'], every: 32 }],
        over: [{ at: 0.16, kind: 'oldBridge' }, { at: 0.5, kind: 'lampString' }, { at: 0.9, kind: 'oldBridge' }],
      },
    },
    {
      id: 'city-05', name: 'Skyline Express', character: 'The fast road over the roofs, long banked bends', stars: 3, road: N.SKYLINE, widthM: 18, treeDensity: 0.15, weather: 'clear', night: 0.4,
      scene: {
        marks: ['skyTower', 'parkingDeck', 'skyTower', 'wheelBig'], leaf: 0.3,
        sky: { top: 0x101c5a, mid: 0x5a4aa8, horizon: 0xff9a78, fog: 0x8a70b0, sunLight: 0xffc0a0 },
        town: { ...midrise, styles: [0, 0, 2], near: [16, 30], far: [44, 118], fill: 0.66, neon: [0x5ad8ff, 0xffb04a], rows: 6 },
        along: [LAMPS, { from: 0.1, to: 0.9, props: ['billboard', 'truck', 'carsParked'], every: 90 }],
        over: [{ at: 0.12, kind: 'monorail' }, { at: 0.34, kind: 'flyover' }, { at: 0.58, kind: 'signGantry' }, { at: 0.8, kind: 'monorail' }],
      },
    },
    {
      id: 'city-06', name: 'Harbor City', character: 'Quay after quay between containers and cranes', stars: 3, road: N.HARBOR, widthM: 15.5, treeDensity: 0.1, weather: 'storm', night: 0.3,
      scene: {
        marks: ['docks', 'docks', 'gasWorks', 'carLot'], leaf: 0.2, sea: { dir: 90, below: 2.6, at: 27, slope: 3 },
        sky: { top: 0x142a4a, mid: 0x3a6a80, horizon: 0xe8b078, fog: 0x6a8a98 },
        town: { styles: [3, 1, 3], near: [7, 14], far: [12, 40], front: [15, 26], fill: 0.5, walls: [0xa85a4a, 0x5a7a92, 0x8a8a7a, 0xb0704a], rows: 4 },
        along: [LAMPS, { from: 0.02, to: 0.98, props: ['containers', 'hallSmall', 'containers', 'truck', 'forklift'], every: 36 }],
        over: [{ at: 0.18, kind: 'craneBeam' }, { at: 0.5, kind: 'craneBeam' }, { at: 0.82, kind: 'signGantry' }],
      },
    },
    {
      id: 'city-07', name: 'Underground Circuit', character: 'Three tunnels a lap, daylight in between, 2 laps', stars: 4, road: N.UNDERGROUND, laps: 2, widthM: 15, treeDensity: 0.2, weather: 'night', night: 0.6,
      scene: {
        marks: ['parkingDeck', 'plazaCity', 'skyTower', 'carLot'], leaf: 0.3, land: { hillsM: 8 },
        sky: { top: 0x0a1430, mid: 0x1a4a6a, horizon: 0x5ad0b0, fog: 0x2a6070, hemiSky: 0xa8e0e8, sunLight: 0xa8d0ff },
        town: { ...midrise, near: [12, 28], far: [30, 74], fill: 0.8 },
        along: [LAMPS, { from: 0, to: 1, props: ['subway', 'carsParked', 'vendRow', 'cityBlock'], every: 44 }],
        over: [{ at: 0.4, kind: 'flyover' }, { at: 0.86, kind: 'monorail' }],
      },
    },
    {
      id: 'loop-stadium', name: 'Construction Chaos', character: 'Square corners under floodlights, a ramp, 3 laps', stars: 3, road: C.STADIUM, laps: 3, widthM: 15, treeDensity: 0.6, weather: 'rain', night: 0.7,
      scene: {
        marks: ['site', 'site', 'carLot'], leaf: 0.6,
        sky: { top: 0x1a1a4a, mid: 0x6a4a7a, horizon: 0xffa860, fog: 0x8a6a80 },
        town: { ...midrise, near: [10, 24], far: [24, 62], fill: 0.6 },
        along: [{ from: 0, to: 1, props: ['scaffold', 'digger', 'roadWorks', 'mixer', 'towerRest', 'containers'], every: 30 }],
        over: [{ at: 0.3, kind: 'scaffoldGate' }, { at: 0.62, kind: 'craneBeam' }],
      },
    },
    {
      id: 'city-08', name: 'Midnight Boulevard', character: 'Palms, theatres and lights: wide open, one roundabout', stars: 4, road: N.BOULEVARD, widthM: 18, treeDensity: 0.1, weather: 'night', night: 0.75,
      scene: {
        marks: ['theatre', 'theatre', 'wheelBig', 'plazaCity', 'theatre'], leaf: 0.3,
        sky: { top: 0x080a2c, mid: 0x2a1a6a, horizon: 0xc04a9a, fog: 0x4a2a7a, hemiSky: 0xc0a8ff, sunLight: 0xd0a8ff },
        town: { styles: [1, 2, 0], near: [14, 30], far: [26, 72], front: [14, 22], fill: 0.88, walls: [0x6a4a6a, 0x5a4a80, 0x8a5a6a, 0x4a4a78], neon: [0xffc04a, 0xff5a9a, 0x5ad8ff] },
        along: [{ from: 0, to: 1, props: ['palmPlanter'], every: 24 }, { from: 0.04, to: 0.96, props: ['neonShop', 'billboard', 'carsParked'], every: 66 }],
        over: [{ at: 0.05, kind: 'lampString' }, { at: 0.36, kind: 'neonArch' }, { at: 0.7, kind: 'lampString' }],
      },
    },
    {
      id: 'city-09', name: 'Metropolis', character: 'The whole city: tunnel, ramp, jump, building site, bridge', stars: 5, road: N.METROPOLIS, widthM: 15.5, treeDensity: 0.2, weather: 'storm', night: 0.9,
      scene: {
        marks: ['skyTower', 'site', 'skyTower', 'wheelBig', 'theatre'], leaf: 0.3,
        sky: { top: 0x0a0c24, mid: 0x2a2a5a, horizon: 0xe0702a, fog: 0x4a3a5a },
        town: { styles: [0, 2, 1, 0], near: [20, 52], far: [50, 128], front: [13, 21], fill: 0.92, walls: [...GLASS, 0x4a3a5a, 0x6a4a5a], neon: [0xff8a3a, 0x3ad8ff, 0xff4a9a], rows: 6 },
        along: [LAMPS, { from: 0.03, to: 0.97, props: ['billboard', 'subway', 'neonShop', 'roadWorks', 'busStop', 'carsParked'], every: 48 }],
        over: [{ at: 0.1, kind: 'skybridge' }, { at: 0.36, kind: 'flyover' }, { at: 0.62, kind: 'scaffoldGate' }, { at: 0.84, kind: 'monorail' }],
      },
    },
  ],
};
