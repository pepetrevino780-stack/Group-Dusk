// TUNNELS: ten places under the ground. Rock, brick, concrete or white panels; high halls and low tubes. The roof and
// what hangs from it: scene.cave. Tight pieces of road with their own arch are 'tunnel' zones, coloured by scene.tube.
import * as N from './roadsTunnel';
import type { LandMaps } from './types';

const WALLS = { closed: true, dunesM: 0, ridgeM: 0 } as const;

export const TUNNEL: LandMaps = {
  biome: 'tunnel',
  maps: [
    {
      id: 'tunnel-01', name: 'Deep Mine', character: 'Down the main gallery, round the shaft and up again', stars: 3, road: N.DEEP_MINE, widthM: 14, treeDensity: 0.25, weather: 'clear', night: 0.35,
      scene: {
        marks: ['hoist', 'hoist', 'dripstone'], leaf: 0.05, jungle: 0, land: { ...WALLS, wallM: 32, wallAtM: 27, steps: 0.6, stepM: 5 },
        cave: { high: 21, reach: 44, rough: 5, tone: [0x5e4954, 0xab857e], hang: ['mineLamp', 'mineLamp', 'stalactites', 'chains'], every: 26 },
        sky: { sunLight: 0xffc890, hemiSky: 0xc09070, hemiGround: 0x6a4a3a, fog: 0x573f3b, horizon: 0x735046 },
        along: [{ from: 0.02, to: 0.98, props: ['mineProps', 'cartTrack', 'crates', 'drill', 'caveLamp', 'caveRocks'], every: 30 }],
        over: [{ at: 0.08, kind: 'timberFrame' }, { at: 0.2, kind: 'timberFrame' }, { at: 0.36, kind: 'timberFrame' }, { at: 0.52, kind: 'timberFrame' }, { at: 0.68, kind: 'timberFrame' }, { at: 0.86, kind: 'timberFrame' }],
        tube: { inside: 0x4a3830, frame: 0x8a5f42, rock: 0x4a3a40, top: 0x5a4640 },
      },
    },
    {
      id: 'tunnel-02', name: 'Crystal Cavern', character: 'Flowing bends between giant crystals', stars: 3, road: N.CRYSTAL_CAVERN, widthM: 15, treeDensity: 0.55, weather: 'clear', night: 0.3,
      scene: {
        marks: ['crystalGiant', 'shroomGrove', 'crystalPinkGiant', 'crystalGiant'], leaf: 0.6, jungle: 0.55, fluid: 'glow', land: { ...WALLS, wallM: 46, wallAtM: 32, steps: 0.4, stepM: 7 },
        cave: { high: 36, reach: 54, rough: 9, tone: [0x4a4468, 0x857ab0], hang: ['crystals', 'stalactites', 'crystals', 'glowDrops'], every: 24 },
        sky: { sunLight: 0xc8c8ff, hemiSky: 0xb0b0e8, hemiGround: 0x8a5a9a, fog: 0x423b8c, horizon: 0x574db6 },
        along: [{ from: 0.02, to: 0.98, props: ['crystalsBlue', 'crystalsPink', 'shrooms', 'poolGlow', 'crystalsBlue'], every: 28 }],
        over: [{ at: 0.14, kind: 'crystalArch' }, { at: 0.5, kind: 'crystalArch' }, { at: 0.82, kind: 'crystalArch' }],
        tube: { deck: 0x4a4468, deck2: 0x585280, rail: 0x6ad8ff, post: 0x322c4c, rock: 0x4a3e66, top: 0x5a4a7a },
      },
    },
    {
      id: 'tunnel-03', name: 'Underground Express', character: 'The metro line as a race track, long and banked', stars: 3, road: N.EXPRESS, widthM: 17, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.2,
      scene: {
        marks: ['platform', 'platform', 'platform'], leaf: 0, land: { ...WALLS, wallM: 26, wallAtM: 25, hillsM: 0, steps: 0 },
        cave: { high: 17.5, reach: 40, rough: 0.4, tone: [0x8f93a8, 0xc7cbe3], hang: ['tubeLight', 'tubeLight', 'pipes'], every: 20 },
        sky: { sunLight: 0xe0f0ff, hemiSky: 0xc8d4e8, hemiGround: 0x6a7080, fog: 0x73819a, horizon: 0x8fa1bd },
        along: [{ from: 0, to: 1, props: ['tilePanel', 'metroWagon', 'signalRed', 'tilePanel'], every: 24 }],
        over: [{ at: 0.1, kind: 'concreteRing' }, { at: 0.24, kind: 'concreteRing' }, { at: 0.4, kind: 'concreteRing' }, { at: 0.55, kind: 'concreteRing' }, { at: 0.7, kind: 'concreteRing' }, { at: 0.88, kind: 'concreteRing' }],
        tube: { inside: 0x7a8090, frame: 0xb0b8c8, rock: 0x6a6c78, top: 0x7a7c88, lamp: 0xe0f4ff },
      },
    },
    {
      id: 'tunnel-04', name: 'Forgotten Railway', character: 'Old sleepers, a viaduct and a train nobody came back for', stars: 3, road: N.FORGOTTEN_RAILWAY, widthM: 14.5, treeDensity: 0.2, weather: 'clear', night: 0.4,
      scene: {
        marks: ['deadStation', 'deadStation', 'dripstone'], leaf: 0, jungle: 0.2, land: { ...WALLS, wallM: 32, wallAtM: 28 },
        cave: { high: 23, reach: 46, rough: 4, tone: [0x735450, 0xc78f81], hang: ['roots', 'mineLamp', 'stalactites', 'roots'], every: 28 },
        sky: { sunLight: 0xffb080, hemiSky: 0xb08878, hemiGround: 0x5a4a4a, fog: 0x5b494d, horizon: 0x735b5b },
        along: [{ from: 0, to: 1, props: ['brickNiche', 'cartTrack', 'signalRed', 'brickNiche', 'caveRocks', 'caveLamp'], every: 28 }],
        over: [{ at: 0.12, kind: 'brickArch' }, { at: 0.3, kind: 'brickArch' }, { at: 0.48, kind: 'trestle' }, { at: 0.72, kind: 'brickArch' }, { at: 0.9, kind: 'brickArch' }],
        tube: { inside: 0x6a4238, frame: 0xa89a90, rock: 0x5a4440, top: 0x6a5048 },
      },
    },
    {
      id: 'tunnel-05', name: 'Lava Passage', character: 'Three bridges over glowing rivers', stars: 4, road: N.LAVA_PASSAGE, widthM: 14.5, ground: 'loose', treeDensity: 0.2, weather: 'clear', night: 0.3,
      scene: {
        marks: ['dripstone', 'crystalPinkGiant', 'dripstone'], leaf: 0, fluid: 'lava', land: { ...WALLS, wallM: 40, wallAtM: 31, steps: 0.6, stepM: 6 },
        cave: { high: 29, reach: 50, rough: 8, tone: [0x322a30, 0x6e5c5c], hang: ['stalactites'], every: 18 },
        sky: { sunLight: 0xffb890, hemiSky: 0xc8a498, hemiGround: 0xa85a3a, fog: 0x733126, horizon: 0xab422a },
        along: [{ from: 0, to: 1, props: ['lavaPool', 'basaltRow', 'lavaPool', 'caveRocks'], every: 28 }],
        over: [{ at: 0.1, kind: 'lavaFall' }, { at: 0.46, kind: 'lavaFall' }, { at: 0.84, kind: 'lavaFall' }],
        tube: { deck: 0x4a4048, deck2: 0x584c54, rail: 0xb0583a, post: 0x2a2228, rock: 0x3a2c30, top: 0x4a3638 },
      },
    },
    {
      id: 'tunnel-06', name: 'Bunker 09', character: 'Corridors and halls in right angles, 2 laps', stars: 4, road: N.BUNKER, laps: 2, widthM: 15, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.45,
      scene: {
        marks: ['blastDoor', 'reactor', 'blastDoor'], leaf: 0, land: { ...WALLS, wallM: 24, wallAtM: 24, hillsM: 0, steps: 0 },
        cave: { high: 16.5, reach: 39, rough: 0.2, tone: [0x7a8170, 0xabb29a], hang: ['tubeLight', 'pipes', 'tubeLight'], every: 22 },
        sky: { sunLight: 0xffe0b0, hemiSky: 0xb0b8a0, hemiGround: 0x5a5a4a, fog: 0x4d5442, horizon: 0x657057 },
        along: [{ from: 0, to: 1, props: ['lockers', 'generator', 'fanWall', 'crates', 'pipeStack'], every: 26 }],
        over: [{ at: 0.05, kind: 'steelFrame' }, { at: 0.3, kind: 'steelFrame' }, { at: 0.55, kind: 'steelFrame' }, { at: 0.8, kind: 'steelFrame' }],
        tube: { inside: 0x5a5e50, frame: 0xc09a30, rock: 0x5a5c54, top: 0x6a6c60, lamp: 0xff8a6a },
      },
    },
    {
      id: 'tunnel-07', name: 'Echo Chambers', character: 'From one round hall to the next, almost all the way round', stars: 4, road: N.ECHO_CHAMBERS, widthM: 15.5, ground: 'dirt', treeDensity: 0.7, weather: 'clear', night: 0.25,
      scene: {
        marks: ['dripstone', 'dripstone', 'shroomGrove', 'dripstone'], leaf: 0.12, jungle: 0.3, land: { ...WALLS, wallM: 48, wallAtM: 36, steps: 0.5, stepM: 8 },
        cave: { high: 42, reach: 60, rough: 10, tone: [0x7a6560, 0xd0b09c], hang: ['stalactites', 'stalactites', 'glowDrops'], every: 15 },
        sky: { sunLight: 0xffe0b8, hemiSky: 0xc0a898, hemiGround: 0x4a5a6a, fog: 0x655762, horizon: 0x7e6c73 },
        along: [{ from: 0, to: 1, props: ['dripPair', 'poolGlow', 'dripPair', 'caveRocks', 'torchRing'], every: 28 }],
        over: [{ at: 0.3, kind: 'dripArch' }, { at: 0.62, kind: 'dripArch' }, { at: 0.9, kind: 'dripArch' }],
        tube: { rock: 0x8a7064, top: 0xa08474 },
      },
    },
    {
      id: 'tunnel-08', name: 'Sewer Run', character: 'Brick pipes and green basins, wet in every second corner', stars: 4, road: N.SEWER_RUN, widthM: 13.5, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.35,
      scene: {
        marks: ['outfall', 'outfall', 'outfall'], leaf: 0, fluid: 'slime', land: { ...WALLS, wallM: 26, wallAtM: 24, hillsM: 1, steps: 0 },
        cave: { high: 17, reach: 39, rough: 0.8, tone: [0x73735b, 0xb2ab81], hang: ['pipes', 'mineLamp', 'pipes', 'roots'], every: 24 },
        sky: { sunLight: 0xf0ffd0, hemiSky: 0xb4c0a0, hemiGround: 0x6a7a50, fog: 0x42573b, horizon: 0x577349 },
        along: [{ from: 0, to: 1, props: ['grate', 'pipeStack', 'valves', 'brickNiche', 'grate'], every: 26 }],
        over: [{ at: 0.12, kind: 'pipeCross' }, { at: 0.34, kind: 'brickArch' }, { at: 0.56, kind: 'pipeCross' }, { at: 0.86, kind: 'brickArch' }],
        tube: { inside: 0x5a5a40, frame: 0x8a8a78, rock: 0x5a5242, top: 0x6a624c, lamp: 0xd0ff9a },
      },
    },
    {
      id: 'tunnel-09', name: 'The Abyss', character: 'A shelf of rock above nothing, down one side and up the other', stars: 5, road: N.THE_ABYSS, widthM: 14.5, treeDensity: 0.15, weather: 'clear', night: 0.4,
      scene: {
        marks: ['abyssPillar', 'abyssPillar', 'abyssPillar', 'abyssPillar'], leaf: 0.4, jungle: 0.1, fluid: 'glow', land: { ...WALLS, wallM: 70, wallAtM: 84, hillsM: 0, pitM: 46, steps: 0.5, stepM: 9 },
        cave: { high: 66, reach: 120, rough: 12, tone: [0x2c3048, 0x606a8c], hang: ['glowDrops', 'crystals', 'stalactites'], every: 18 },
        sky: { sunLight: 0xb8ccf8, hemiSky: 0x9aa8d8, hemiGround: 0x3a7a9a, fog: 0x263162, horizon: 0x313f7e },
        along: [{ from: 0, to: 1, props: ['caveLamp', 'crystalsBlue'], every: 34 }],
        over: [{ at: 0.22, kind: 'chainBridge' }, { at: 0.58, kind: 'chainBridge' }, { at: 0.88, kind: 'crystalArch' }],
        tube: { deck: 0x4a4a5e, deck2: 0x585870, rail: 0x5ac8f0, post: 0x2a2c40, rock: 0x3a3e58, top: 0x4a4e6a },
      },
    },
    {
      id: 'tunnel-10', name: 'Subterranean Lab', character: 'White halls, two airlocks and a jump through the test hall', stars: 5, road: N.SUBTERRANEAN_LAB, widthM: 15, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.1,
      scene: {
        marks: ['labDome', 'reactor', 'labDome', 'crystalGiant'], leaf: 0.2, fluid: 'glow', land: { ...WALLS, wallM: 28, wallAtM: 25, hillsM: 0, steps: 0 },
        cave: { high: 19, reach: 41, rough: 0.2, tone: [0x8a94a8, 0xb8c2d4], hang: ['tubeLight', 'tubeLight'], every: 17 },
        sky: { sunLight: 0xf0faff, hemiSky: 0xd8ecff, hemiGround: 0x7ab0c8, fog: 0x5a7488, horizon: 0x7090a4 },
        along: [{ from: 0, to: 1, props: ['labWall', 'tankBright', 'consoles', 'labWall', 'tankBright'], every: 22 }],
        over: [{ at: 0.08, kind: 'labRing' }, { at: 0.3, kind: 'labRing' }, { at: 0.5, kind: 'labRing' }, { at: 0.74, kind: 'labRing' }, { at: 0.92, kind: 'labRing' }],
        tube: { deck: 0xb0bccc, deck2: 0xc4ceda, rail: 0x5ae0ff, post: 0x8a94a8, inside: 0xc0ccdc, frame: 0x5ae0ff, rock: 0xa8b4c6, top: 0xb8c2d2, lamp: 0xbff4ff },
      },
    },
  ],
};
