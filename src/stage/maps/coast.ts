// COASTAL: the ocean is in the picture on every map, on one side of the road or all round it. Cliffs (deep and steep),
// beaches (low and long) and harbours; scene.sea says how far below, how near and how steep.
import * as N from './roadsCoast';
import type { LandMaps } from './types';

const LOW = { hillsM: 11, ridgeM: 34, ridgeScaleM: 210, steps: 0 } as const;
const HIGH = { hillsM: 26, ridgeM: 78, steps: 0.5, stepM: 11 } as const;

export const COAST: LandMaps = {
  biome: 'coast',
  maps: [
    {
      id: 'coast-01', name: 'Pacific Highway', character: 'The long road above the ocean, foot down', stars: 1, road: N.PACIFIC_HIGHWAY, widthM: 17, ground: 'tarmac', treeDensity: 0.4, weather: 'clear',
      scene: {
        marks: ['seaArch', 'lighthouse', 'sailBoats', 'seaArch'], leaf: 0.5, meadow: 0.55, jungle: 0, land: HIGH, sea: { dir: 75, below: 17, at: 24, slope: 11, islands: 0.25 },
        cloud: 0xfff4e8,
        sky: { top: 0x1a56b0, mid: 0x5ab8e8, horizon: 0xf4f0d0, fog: 0xb8dcea, sunLight: 0xfff0d0 },
        along: [{ from: 0.06, to: 0.2, props: ['hedgeFlowers', 'seaRocks'], every: 60 }, { from: 0.4, to: 0.52, props: ['whiteHouse', 'hedgeFlowers', 'iceCream'], every: 44 }, { from: 0.76, to: 0.86, props: ['seaRocks', 'watchTower'], every: 70 }],
        over: [{ at: 0.33, kind: 'cliffArch' }, { at: 0.68, kind: 'coastViaduct' }],
        tube: { deck: 0xd8ccb8, deck2: 0xe4dac8, rail: 0xff7a4a, post: 0xc85a34 },
      },
    },
    {
      id: 'coast-02', name: 'Tropical Paradise', character: 'Sand tracks round a warm lagoon', stars: 2, road: N.TROPICAL_PARADISE, widthM: 16, ground: 'sand', treeDensity: 0.95, weather: 'clear',
      scene: {
        marks: ['stiltHuts', 'beachClub', 'sailBoats', 'stiltHuts'], leaf: 0.1, meadow: 0.2, jungle: 0.95, land: LOW, sea: { dir: 90, below: 2.6, at: 19, slope: 36, islands: 0.5 },
        cloud: 0xffffff,
        sky: { top: 0x0a6ac0, mid: 0x3ad0e0, horizon: 0xfff0c0, fog: 0xa8f0e8, sunLight: 0xfff4d0, hemiSky: 0xd8fff4 },
        along: [{ from: 0.04, to: 0.2, props: ['palmTrio', 'surfRack', 'palmTrio'], every: 40 }, { from: 0.32, to: 0.46, props: ['parasols', 'palmTrio', 'beachHut'], every: 40 }, { from: 0.62, to: 0.8, props: ['boatShore', 'palmTrio', 'hedgeFlowers'], every: 46 }],
        over: [{ at: 0.1, kind: 'palmGate' }, { at: 0.55, kind: 'sailRope' }, { at: 0.86, kind: 'palmGate' }],
      },
    },
    {
      id: 'coast-03', name: 'Lighthouse Point', character: 'Up the headland and right round the light', stars: 2, road: N.LIGHTHOUSE_POINT, widthM: 15.5, treeDensity: 0.45, weather: 'clear', night: 0.3,
      scene: {
        marks: ['lighthouse', 'sailBoats', 'seaArch', 'lighthouse'], leaf: 0.6, meadow: 0.75, jungle: 0, land: { ...HIGH, hillsM: 20, ridgeM: 50 }, sea: { dir: 105, below: 9, at: 22, slope: 9, islands: 0.2 },
        sky: { top: 0x2a2a6a, mid: 0xd87a8a, horizon: 0xffc890, fog: 0xc8a0a8, sunLight: 0xffc8a0, hemiSky: 0xc8c0e8 },
        along: [{ from: 0.05, to: 0.18, props: ['netRack', 'seaRocks', 'buoys'], every: 55 }, { from: 0.5, to: 0.62, props: ['anchorBit', 'seaRocks', 'whiteHouse'], every: 55 }],
        over: [{ at: 0.72, kind: 'cliffArch' }],
      },
    },
    {
      id: 'coast-04', name: "Fisherman's Village", character: 'Between nets and painted houses, along the quay', stars: 3, road: N.FISHERMANS_VILLAGE, widthM: 14.5, treeDensity: 0.4, weather: 'clear',
      scene: {
        marks: ['fishTown', 'fishTown', 'sailBoats', 'wreck'], leaf: 0.7, meadow: 0.6, jungle: 0, land: { ...LOW, hillsM: 14, ridgeM: 60 }, sea: { dir: 120, below: 3, at: 21, slope: 14 },
        cloud: 0xf0f0f4,
        sky: { top: 0x3a6a9a, mid: 0xa8c8d8, horizon: 0xffe8d0, fog: 0xc8d8dc, sunLight: 0xffeed8, hemiSky: 0xdce8f0 },
        along: [{ from: 0.02, to: 0.24, props: ['netRack', 'crabPots', 'whiteHouse', 'buoys'], every: 32 }, { from: 0.34, to: 0.56, props: ['boatShore', 'whiteHouse', 'crabPots', 'anchorBit'], every: 34 }, { from: 0.68, to: 0.92, props: ['whiteHouse', 'netRack', 'boatShore'], every: 38 }],
        over: [{ at: 0.05, kind: 'sailRope' }, { at: 0.46, kind: 'dockCrane' }, { at: 0.74, kind: 'sailRope' }],
        houses: 'coast',
      },
    },
    {
      id: 'coast-05', name: 'Ocean Cliffs', character: 'A narrow road cut into the cliff', stars: 4, road: N.OCEAN_CLIFFS, widthM: 13.5, treeDensity: 0.3, weather: 'clear',
      scene: {
        marks: ['seaFort', 'seaArch', 'lighthouse', 'seaArch'], leaf: 0.5, meadow: 0.8, jungle: 0, land: { ...HIGH, hillsM: 30, ridgeM: 110, steps: 0.8, stepM: 14 }, sea: { dir: 90, below: 24, at: 17, slope: 7 },
        cloud: 0xe8ecee,
        sky: { top: 0x2a5a8a, mid: 0x88b0c0, horizon: 0xe8e4d0, fog: 0xb0c8cc, sunLight: 0xfff4e0, hemiSky: 0xc8dce4 },
        along: [{ from: 0.08, to: 0.24, props: ['seaRocks', 'watchTower'], every: 70 }, { from: 0.72, to: 0.88, props: ['seaRocks', 'hedgeFlowers'], every: 70 }],
        over: [{ at: 0.2, kind: 'cliffArch' }, { at: 0.55, kind: 'cliffArch' }, { at: 0.84, kind: 'cliffArch' }],
      },
    },
    {
      id: 'coast-06', name: 'Island Escape', character: 'Once round the island, twice', stars: 2, road: N.ISLAND_ESCAPE, laps: 2, widthM: 15.5, ground: 'dirt', treeDensity: 1.05, weather: 'clear',
      scene: {
        marks: ['wreck', 'stiltHuts', 'beachClub', 'seaArch'], leaf: 0.1, meadow: 0.1, jungle: 1, land: { hillsM: 30, hillScaleM: 90, ridgeM: 30, steps: 0.3 }, sea: { round: true, below: 3.4, at: 20, slope: 24, islands: 0.3 },
        cloud: 0xfff0d8,
        sky: { top: 0x1a5a9a, mid: 0x5ac8c0, horizon: 0xffe0a0, fog: 0x9adcd0, sunLight: 0xffeab0, hemiSky: 0xd0f4e0 },
        along: [{ from: 0.02, to: 0.2, props: ['palmTrio', 'crabPots', 'seaRocks'], every: 44 }, { from: 0.45, to: 0.6, props: ['boatShore', 'palmTrio', 'surfRack'], every: 44 }, { from: 0.76, to: 0.9, props: ['palmTrio', 'seaRocks'], every: 50 }],
        over: [{ at: 0.03, kind: 'palmGate' }, { at: 0.36, kind: 'cliffArch' }, { at: 0.7, kind: 'palmGate' }],
      },
    },
    {
      id: 'coast-07', name: 'Coral Coast', character: 'From sandbank to sandbank over long jetties', stars: 3, road: N.CORAL_COAST, widthM: 15.5, ground: 'dirt', treeDensity: 0.55, weather: 'clear',
      scene: {
        marks: ['seaFort', 'stiltHuts', 'sailBoats', 'beachClub'], leaf: 0.2, meadow: 0.5, jungle: 0.6, land: { ...LOW, hillsM: 6, ridgeM: 16 }, sea: { dir: 120, below: 2.2, at: 18, slope: 40, islands: 0.95 },
        sky: { top: 0x5a3a9a, mid: 0xff8aa0, horizon: 0xffd8a0, fog: 0xf0b0b0, sunLight: 0xffd0a8, hemiSky: 0xf0d0f0 },
        along: [{ from: 0.02, to: 0.16, props: ['lifeguard', 'parasols', 'palmTrio'], every: 46 }, { from: 0.36, to: 0.5, props: ['hedgeFlowers', 'palmTrio', 'boatShore'], every: 50 }, { from: 0.78, to: 0.92, props: ['beachHut', 'parasols', 'buoys'], every: 46 }],
        over: [{ at: 0.3, kind: 'sailRope' }, { at: 0.68, kind: 'palmGate' }],
        tube: { deck: 0xe0c8a0, deck2: 0xecd8b4, rail: 0xfcf4e8, post: 0xb08a68 },
      },
    },
    {
      id: 'coast-08', name: 'Stormfront', character: 'Wet gravel, flooded dips and a jump into the wind', stars: 4, road: N.STORMFRONT, widthM: 14.5, treeDensity: 0.45, weather: 'storm', night: 0.35,
      scene: {
        marks: ['lighthouse', 'wreck', 'wreck', 'seaArch'], leaf: 0.7, meadow: 0.75, jungle: 0, land: { ...HIGH, ridgeM: 60 }, sea: { dir: 300, below: 4.4, at: 20, slope: 8 },
        sky: { top: 0x1a2438, mid: 0x46586a, horizon: 0x8a96a0, fog: 0x5a6a78, sunLight: 0xb8c8d8, hemiSky: 0x9ab0c4 },
        along: [{ from: 0.05, to: 0.2, props: ['seaRocks', 'boatShore', 'buoys'], every: 55 }, { from: 0.44, to: 0.6, props: ['whiteHouse', 'crabPots', 'seaRocks'], every: 55 }],
        over: [{ at: 0.34, kind: 'cliffArch' }, { at: 0.78, kind: 'dockCrane' }],
      },
    },
    {
      id: 'coast-09', name: 'Seaside Resort', character: 'Laps along the promenade, 2 laps', stars: 3, road: N.SEASIDE_RESORT, laps: 2, widthM: 15.5, ground: 'tarmac', treeDensity: 0.35, weather: 'clear',
      scene: {
        marks: ['resort', 'beachClub', 'resort', 'sailBoats'],
        town: { styles: [5, 5, 1], near: [7, 13], far: [10, 26], front: [9, 14], fill: 0.72, walls: [0xffe4cc, 0xfcf4e8, 0xf8c8b0, 0xbfe4e0, 0xffd890, 0xf4b8b8], rows: 4 }, leaf: 0.05, meadow: 0.8, jungle: 0.7, land: { ...LOW, hillsM: 4, ridgeM: 40 }, sea: { dir: 105, below: 2.4, at: 24, slope: 30 },
        cloud: 0xffffff,
        sky: { top: 0x2a4ab0, mid: 0x6ab8f0, horizon: 0xffe8b8, fog: 0xc0e0f0, sunLight: 0xffeccc },
        along: [{ from: 0, to: 0.24, props: ['parasols', 'iceCream', 'palmTrio', 'beachHut'], every: 26 }, { from: 0.3, to: 0.56, props: ['whiteHouse', 'hedgeFlowers', 'whiteHouse', 'palmTrio'], every: 28 }, { from: 0.68, to: 0.94, props: ['lifeguard', 'surfRack', 'parasols', 'palmTrio'], every: 30 }],
        over: [{ at: 0.02, kind: 'sailRope' }, { at: 0.4, kind: 'coastViaduct' }, { at: 0.8, kind: 'palmGate' }],
      },
    },
    {
      id: 'coast-10', name: 'Grand Coastal Rally', character: 'Cliff, beach, village and headland in one long race', stars: 5, road: N.GRAND_COASTAL, widthM: 15, treeDensity: 0.6, weather: 'clear', night: 0.15,
      scene: {
        marks: ['lighthouse', 'fishTown', 'seaArch', 'stiltHuts', 'wreck'], leaf: 0.4, meadow: 0.5, jungle: 0.35, land: { ...HIGH, hillsM: 22 }, sea: { dir: 45, below: 6, at: 20, slope: 14, islands: 0.6 },
        sky: { top: 0x3a1a6a, mid: 0xf0705a, horizon: 0xffd070, fog: 0xe89a80, sunLight: 0xffc080, hemiSky: 0xf0c0c0 },
        along: [{ from: 0.04, to: 0.14, props: ['seaRocks', 'watchTower'], every: 60 }, { from: 0.3, to: 0.46, props: ['palmTrio', 'parasols', 'boatShore'], every: 42 }, { from: 0.56, to: 0.7, props: ['whiteHouse', 'netRack', 'crabPots'], every: 36 }, { from: 0.82, to: 0.92, props: ['hedgeFlowers', 'seaRocks'], every: 55 }],
        over: [{ at: 0.18, kind: 'cliffArch' }, { at: 0.4, kind: 'palmGate' }, { at: 0.6, kind: 'sailRope' }, { at: 0.88, kind: 'coastViaduct' }],
        houses: 'coast',
      },
    },
  ],
};
