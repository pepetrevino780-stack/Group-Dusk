// CITY: ten quarters, each built in its own way. Houses along both sides (scene.town), and between them the squares,
// works, docks and signs that tell one quarter from the next.
import * as C from '../courses';
import type { TownSpec } from '../towers';
import * as N from './roadsCity';
import type { LandMaps } from './types';

const GLASS = [0x5a6a92, 0x6a7ca8, 0x4a5a80, 0x7a86a8, 0x8a92b0];
const BRICK = [0x9a5a4e, 0xb0705a, 0x7a5a5e, 0xa88a78, 0x8a7a8a];
const midrise: TownSpec = { styles: [0, 1, 1], near: [14, 34], far: [30, 78], front: [13, 21], fill: 0.86, walls: [...GLASS, ...BRICK] };

export const CITY: LandMaps = {
  biome: 'city',
  maps: [
    {
      id: 'city-01', name: 'Downtown Rush', character: 'Right angles between glass towers, once round the plaza', stars: 2, road: N.DOWNTOWN, widthM: 17, treeDensity: 0.35, weather: 'clear', night: 0.15,
      scene: {
        marks: ['skyTower', 'plazaCity', 'parkingDeck', 'theatre'], leaf: 0.5,
        sky: { top: 0x2c4a8c, mid: 0x8c94bc, horizon: 0xffcc94, fog: 0xb0acb8, sunLight: 0xffdcb4, hemiSky: 0xdfe4f6 },
        street: { lampEvery: 27, lamp: 0xffe0b4, zebras: 4, bits: 0.5 },
        town: { signs: 0.45, ...midrise, styles: [0, 0, 1], near: [18, 46], far: [40, 96] },
        along: [{ from: 0.05, to: 0.95, props: ['busStop', 'treeTubs', 'carsParked', 'billboard', 'statueCity', 'subway'], every: 120 }],
        over: [{ at: 0.3, kind: 'skybridge' }, { at: 0.62, kind: 'signGantry' }],
      },
    },
    {
      id: 'city-02', name: 'Neon District', character: 'Wet side streets full of signs, 2 laps at night', stars: 3, road: N.NEON, laps: 2, widthM: 15, treeDensity: 0.12, weather: 'rain', night: 0.8,
      scene: {
        marks: ['wheelBig', 'theatre', 'town', 'theatre'], leaf: 0.2,
        sky: { top: 0x050814, mid: 0x141e42, horizon: 0x4a5cb4, fog: 0x232f58, hemiSky: 0xa0b0e4, hemiGround: 0x30303e, sunLight: 0xb4c0f0 },
        street: { lampEvery: 24, lamp: 0xffd2a0, zebras: 3, bits: 0.5 },
        town: { signs: 1, styles: [2, 2, 1], near: [12, 26], far: [28, 70], front: [10, 16], fill: 0.95, walls: [0x2a2450, 0x34284e, 0x242c50, 0x3a2a4a], neon: [0xff4ac0, 0x3ae0ff, 0xffd04a, 0x9a5aff, 0x4affa0] },
        along: [{ from: 0.02, to: 0.98, props: ['vendRow', 'billboard', 'busStop'], every: 120 }],
        over: [{ at: 0.06, kind: 'neonArch' }, { at: 0.42, kind: 'lampString' }, { at: 0.72, kind: 'neonArch' }],
      },
    },
    {
      id: 'city-03', name: 'Industrial Zone', character: 'Loose yards, a drive through a hall, chimneys all round', stars: 3, road: N.INDUSTRIAL, widthM: 15, treeDensity: 0.12, weather: 'fog', night: 0.1,
      scene: {
        marks: ['factory', 'gasWorks', 'factory', 'carLot'], leaf: 0.1,
        sky: { top: 0x46506a, mid: 0x9a8a80, horizon: 0xffbe78, fog: 0xae9a88 },
        street: { lampEvery: 36, lamp: 0xffc888, zebras: 0, bits: 0.12 },
        town: { styles: [3, 3, 1], near: [7, 13], far: [10, 26], front: [18, 32], fill: 0.62, walls: [0x9a6a5a, 0x7a7e92, 0x8a8a6e, 0x6a5a60, 0xa8785a], rows: 4 },
        along: [{ from: 0.02, to: 0.98, props: ['pipeRack', 'silos', 'smokeStack', 'containers', 'truck', 'forklift'], every: 46 }],
        over: [{ at: 0.2, kind: 'pipeBridge' }, { at: 0.56, kind: 'craneBeam' }, { at: 0.86, kind: 'pipeBridge' }],
      },
    },
    {
      id: 'city-04', name: 'Old Quarter', character: 'Uphill between leaning houses, the old bridge, the market', stars: 3, road: N.OLD_QUARTER, widthM: 13.5, treeDensity: 0.4, weather: 'clear',
      scene: {
        marks: ['oldSquare', 'church', 'plazaCity', 'oldSquare'], houses: 'forest', leaf: 0.7, land: { hillsM: 14, ridgeM: 30 }, skyline: 'range',
        sky: { top: 0x4470b8, mid: 0xb4b2c6, horizon: 0xffe2b0, fog: 0xccc0b6, sunLight: 0xffe2b6, hemiSky: 0xf4ecdf },
        street: { lampEvery: 24, lamp: 0xffc888, zebras: 2, bits: 0.5 },
        town: { signs: 0.0, styles: [5], near: [7, 11], far: [8, 15], front: [8, 12], fill: 0.8, walls: [0xe0c4a0, 0xc88a6a, 0xd8a86a, 0xb8c0b0, 0xe8d8c0, 0xc06a54], rows: 4 },
        along: [{ from: 0.02, to: 0.98, props: ['oldHouse', 'marketStalls', 'treeTubs', 'oldHouse', 'statueCity'], every: 32 }],
        over: [{ at: 0.16, kind: 'oldBridge' }, { at: 0.5, kind: 'lampString' }, { at: 0.9, kind: 'oldBridge' }],
      },
    },
    {
      id: 'city-05', name: 'Skyline Express', character: 'The fast road over the roofs, long banked bends', stars: 3, road: N.SKYLINE, widthM: 18, treeDensity: 0.15, weather: 'clear', night: 0.4,
      scene: {
        marks: ['skyTower', 'parkingDeck', 'skyTower', 'wheelBig'], leaf: 0.3,
        sky: { top: 0x1a2458, mid: 0x6c6096, horizon: 0xff9c68, fog: 0x8a7c96, sunLight: 0xffc6a0 },
        street: { lampEvery: 32, lamp: 0xffd8a8, zebras: 0, bits: 0.06 },
        town: { ...midrise, styles: [0, 0, 2], near: [16, 30], far: [44, 118], fill: 0.66, neon: [0x5ad8ff, 0xffb04a], rows: 6 },
        along: [{ from: 0.1, to: 0.9, props: ['billboard', 'truck', 'carsParked'], every: 170 }],
        over: [{ at: 0.12, kind: 'monorail' }, { at: 0.34, kind: 'flyover' }, { at: 0.58, kind: 'signGantry' }, { at: 0.8, kind: 'monorail' }],
      },
    },
    {
      id: 'city-06', name: 'Harbor City', character: 'Quay after quay between containers and cranes', stars: 3, road: N.HARBOR, widthM: 15.5, treeDensity: 0.1, weather: 'storm', night: 0.3,
      scene: {
        marks: ['docks', 'docks', 'gasWorks', 'carLot'], leaf: 0.2, sea: { dir: 90, below: 2.6, at: 27, slope: 3 },
        sky: { top: 0x1a2c44, mid: 0x46687a, horizon: 0xe8b680, fog: 0x6e858e },
        street: { lampEvery: 34, lamp: 0xffc080, zebras: 0, bits: 0.14 },
        town: { styles: [3, 1, 3], near: [7, 14], far: [12, 40], front: [15, 26], fill: 0.5, walls: [0xa85a4a, 0x5a7a92, 0x8a8a7a, 0xb0704a], rows: 4 },
        along: [{ from: 0.02, to: 0.98, props: ['containers', 'hallSmall', 'containers', 'truck', 'forklift'], every: 36 }],
        over: [{ at: 0.18, kind: 'craneBeam' }, { at: 0.5, kind: 'craneBeam' }, { at: 0.82, kind: 'signGantry' }],
      },
    },
    {
      id: 'city-07', name: 'Underground Circuit', character: 'Three tunnels a lap, daylight in between, 2 laps', stars: 4, road: N.UNDERGROUND, laps: 2, widthM: 15, treeDensity: 0.2, weather: 'night', night: 0.6,
      scene: {
        marks: ['parkingDeck', 'plazaCity', 'skyTower', 'carLot'], leaf: 0.3, land: { hillsM: 8 },
        sky: { top: 0x060b16, mid: 0x16293c, horizon: 0x4a8490, fog: 0x223c48, hemiSky: 0xb0d0dc, sunLight: 0xb4ccf0 },
        street: { lampEvery: 24, lamp: 0xe8f0ff, zebras: 3, bits: 0.4 },
        town: { signs: 0.6, ...midrise, near: [12, 28], far: [30, 74], fill: 0.8 },
        along: [{ from: 0, to: 1, props: ['subway', 'carsParked', 'vendRow'], every: 120 }],
        over: [{ at: 0.4, kind: 'flyover' }, { at: 0.86, kind: 'monorail' }],
      },
    },
    {
      id: 'loop-stadium', name: 'Construction Chaos', character: 'Square corners under floodlights, a ramp, 3 laps', stars: 3, road: C.STADIUM, laps: 3, widthM: 15, treeDensity: 0.6, weather: 'rain', night: 0.7,
      scene: {
        marks: ['site', 'site', 'carLot'], leaf: 0.6,
        sky: { top: 0x141a34, mid: 0x504a62, horizon: 0xe89a60, fog: 0x706470 },
        street: { lampEvery: 30, lamp: 0xffd0a0, zebras: 1, bits: 0.2 },
        town: { signs: 0.25, ...midrise, near: [10, 24], far: [24, 62], fill: 0.6 },
        along: [{ from: 0, to: 1, props: ['scaffold', 'digger', 'roadWorks', 'mixer', 'towerRest', 'containers'], every: 30 }],
        over: [{ at: 0.3, kind: 'scaffoldGate' }, { at: 0.62, kind: 'craneBeam' }],
      },
    },
    {
      id: 'city-08', name: 'Midnight Boulevard', character: 'Palms, theatres and lights: wide open, one roundabout', stars: 4, road: N.BOULEVARD, widthM: 18, treeDensity: 0.1, weather: 'night', night: 0.75,
      scene: {
        marks: ['theatre', 'theatre', 'wheelBig', 'plazaCity', 'theatre'], leaf: 0.3,
        sky: { top: 0x070a1c, mid: 0x20224c, horizon: 0x9a6488, fog: 0x343050, hemiSky: 0xbcb4e4, sunLight: 0xc4bcee },
        street: { lampEvery: 24, lamp: 0xffd0a0, zebras: 4, bits: 0.55 },
        town: { signs: 0.8, styles: [1, 2, 0], near: [14, 30], far: [26, 72], front: [14, 22], fill: 0.88, walls: [0x74605e, 0x5c566c, 0x8c6c62, 0x4e5266], neon: [0xffc04a, 0xff5a9a, 0x5ad8ff] },
        along: [{ from: 0, to: 1, props: ['palmPlanter', 'palmPlanter', 'carsParked'], every: 70 }],
        over: [{ at: 0.05, kind: 'lampString' }, { at: 0.36, kind: 'neonArch' }, { at: 0.7, kind: 'lampString' }],
      },
    },
    {
      id: 'city-09', name: 'Metropolis', character: 'The whole city: tunnel, ramp, jump, building site, bridge', stars: 5, road: N.METROPOLIS, widthM: 15.5, treeDensity: 0.2, weather: 'storm', night: 0.9,
      scene: {
        marks: ['skyTower', 'site', 'skyTower', 'wheelBig', 'theatre'], leaf: 0.3,
        sky: { top: 0x070a14, mid: 0x1a2138, horizon: 0xa8643c, fog: 0x302e3e },
        street: { lampEvery: 26, lamp: 0xffdcb0, zebras: 4, bits: 0.4 },
        town: { signs: 0.75, styles: [0, 2, 1, 0], near: [20, 52], far: [50, 128], front: [13, 21], fill: 0.92, walls: [...GLASS, 0x4a3a5a, 0x6a4a5a], neon: [0xff8a3a, 0x3ad8ff, 0xff4a9a], rows: 6 },
        along: [{ from: 0.03, to: 0.97, props: ['billboard', 'subway', 'roadWorks', 'busStop', 'carsParked'], every: 110 }],
        over: [{ at: 0.1, kind: 'skybridge' }, { at: 0.36, kind: 'flyover' }, { at: 0.62, kind: 'scaffoldGate' }, { at: 0.84, kind: 'monorail' }],
      },
    },
  ],
};
