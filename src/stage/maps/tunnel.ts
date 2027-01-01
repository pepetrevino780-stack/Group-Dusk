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
        marks: ['hoist', 'hoist', 'dripstone'], leaf: 0.05, jungle: 0, land: { ...WALLS, wallM: 32, wallAtM: 32, steps: 0.6, stepM: 5 },
        cave: { high: 14, reach: 21.5, hall: 27, rough: 2.2, tone: [0x4a423e, 0x8a7a6c], sets: { kind: 'timber', every: 12.5, lamp: 0xffb054 }, track: 0.6, holes: 2, hang: ['mineLamp', 'mineLamp', 'stalactites', 'chains'], every: 26 },
        sky: { sunLight: 0xffd8ac, hemiSky: 0x8ea6a2, hemiGround: 0x5a4c3e, fog: 0x2c4648, horizon: 0x3a5c5e },
        along: [{ from: 0.02, to: 0.98, props: ['mineProps', 'cartTrack', 'crates', 'drill', 'caveLamp', 'caveRocks'], every: 30 }],
        tube: { inside: 0x4a3830, frame: 0x8a5f42, rock: 0x4a3a40, top: 0x5a4640 },
      },
    },
    {
      id: 'tunnel-02', name: 'Crystal Cavern', character: 'Flowing bends between giant crystals', stars: 3, road: N.CRYSTAL_CAVERN, widthM: 15, treeDensity: 0.55, weather: 'clear', night: 0.3,
      scene: {
        marks: ['crystalGiant', 'shroomGrove', 'crystalPinkGiant', 'crystalGiant'], leaf: 0.6, jungle: 0.55, fluid: 'glow', land: { ...WALLS, wallM: 46, wallAtM: 40, steps: 0.4, stepM: 7 },
        cave: { high: 21, reach: 29, hall: 34, rough: 4.2, tone: [0x46403e, 0x857a72], gems: { every: 9, tones: [0xff8a2a, 0xffc838, 0xa050f0, 0xff6a3a, 0x5a9af0, 0xe060d8] }, track: 0.45, holes: 3, hang: ['crystals', 'stalactites', 'crystals', 'glowDrops'], every: 24 },
        sky: { sunLight: 0xe4d8dc, hemiSky: 0x9c9aac, hemiGround: 0x66584e, fog: 0x38304a, horizon: 0x4a3f60 },
        along: [{ from: 0.02, to: 0.98, props: ['shrooms', 'poolGlow', 'crystalsPink', 'crates', 'caveRocks'], every: 44 }],
        over: [{ at: 0.14, kind: 'crystalArch' }, { at: 0.5, kind: 'crystalArch' }, { at: 0.82, kind: 'crystalArch' }],
        tube: { deck: 0x6a523e, deck2: 0x77603c, rail: 0x8a6a4a, post: 0x4e3a2c, rock: 0x4a3e66, top: 0x5a4a7a },
      },
    },
    {
      id: 'tunnel-03', name: 'Underground Express', character: 'The metro line as a race track, long and banked', stars: 3, road: N.EXPRESS, widthM: 17, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.2,
      scene: {
        marks: ['platform', 'platform', 'platform'], leaf: 0, land: { ...WALLS, wallM: 26, wallAtM: 32, hillsM: 0, steps: 0 },
        cave: { high: 13.8, reach: 20.5, square: 2.3, hall: 15, rough: 0, lining: 'concrete', tone: [0x8c9096, 0xa6aab0], hang: ['tubeLight', 'tubeLight', 'pipes'], every: 20 },
        sky: { sunLight: 0xe8f2ff, hemiSky: 0xb8c4cc, hemiGround: 0x66686c, fog: 0x5c6872, horizon: 0x70808c },
        along: [{ from: 0, to: 1, props: ['tilePanel', 'metroWagon', 'signalRed', 'tilePanel'], every: 24 }],
        tube: { inside: 0x7a8090, frame: 0xb0b8c8, rock: 0x6a6c78, top: 0x7a7c88, lamp: 0xe0f4ff },
      },
    },
    {
      id: 'tunnel-04', name: 'Forgotten Railway', character: 'Old sleepers, a viaduct and a train nobody came back for', stars: 3, road: N.FORGOTTEN_RAILWAY, widthM: 14.5, treeDensity: 0.2, weather: 'clear', night: 0.4,
      scene: {
        marks: ['deadStation', 'deadStation', 'dripstone'], leaf: 0, jungle: 0.2, land: { ...WALLS, wallM: 32, wallAtM: 32 },
        cave: { high: 14.2, reach: 21, hall: 24, rough: 0.25, lining: 'brick', tone: [0x6a463a, 0x86604e], sets: { kind: 'brick', every: 15, lamp: 0xffc888 }, track: 0.5, holes: 2, hang: ['roots', 'mineLamp', 'stalactites', 'roots'], every: 28 },
        sky: { sunLight: 0xffdcb8, hemiSky: 0xb4c0c0, hemiGround: 0x66584e, fog: 0x3c4c52, horizon: 0x4e6268 },
        along: [{ from: 0, to: 1, props: ['brickNiche', 'cartTrack', 'signalRed', 'brickNiche', 'caveRocks', 'caveLamp'], every: 28 }],
        over: [{ at: 0.48, kind: 'trestle' }],
        tube: { inside: 0x6a4238, frame: 0xa89a90, rock: 0x5a4440, top: 0x6a5048 },
      },
    },
    {
      id: 'tunnel-05', name: 'Lava Passage', character: 'Three bridges over glowing rivers', stars: 4, road: N.LAVA_PASSAGE, widthM: 14.5, ground: 'loose', treeDensity: 0.2, weather: 'clear', night: 0.3,
      scene: {
        marks: ['dripstone', 'crystalPinkGiant', 'dripstone'], leaf: 0, fluid: 'lava', land: { ...WALLS, wallM: 40, wallAtM: 37, steps: 0.6, stepM: 6 },
        cave: { high: 19, reach: 26, hall: 29, rough: 4, tone: [0x3a3236, 0x6e5c5a], gems: { every: 15, tones: [0xff5a1a, 0xff8a2a, 0xffb040] }, hang: ['stalactites'], every: 18 },
        sky: { sunLight: 0xffc8a4, hemiSky: 0xd8c0b4, hemiGround: 0xa85a3a, fog: 0x6a342a, horizon: 0xa0482e },
        along: [{ from: 0, to: 1, props: ['lavaPool', 'basaltRow', 'lavaPool', 'caveRocks'], every: 28 }],
        over: [{ at: 0.1, kind: 'lavaFall' }, { at: 0.46, kind: 'lavaFall' }, { at: 0.84, kind: 'lavaFall' }],
        tube: { deck: 0x4a4048, deck2: 0x584c54, rail: 0xb0583a, post: 0x2a2228, rock: 0x3a2c30, top: 0x4a3638 },
      },
    },
    {
      id: 'tunnel-06', name: 'Bunker 09', character: 'Corridors and halls in right angles, 2 laps', stars: 4, road: N.BUNKER, laps: 2, widthM: 15, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.45,
      scene: {
        marks: ['blastDoor', 'reactor', 'blastDoor'], leaf: 0, land: { ...WALLS, wallM: 24, wallAtM: 31, hillsM: 0, steps: 0 },
        cave: { high: 13.6, reach: 20, square: 3.4, hall: 16, rough: 0, lining: 'bunker', tone: [0x70746a, 0x8c9084], sets: { kind: 'steel', every: 14, lamp: 0xffe2b0 }, hang: ['tubeLight', 'pipes', 'tubeLight'], every: 22 },
        sky: { sunLight: 0xffe8c0, hemiSky: 0xa8b0a0, hemiGround: 0x55554a, fog: 0x485048, horizon: 0x5a6458 },
        along: [{ from: 0, to: 1, props: ['lockers', 'generator', 'fanWall', 'crates', 'pipeStack'], every: 26 }],
        over: [{ at: 0.05, kind: 'steelFrame' }, { at: 0.3, kind: 'steelFrame' }, { at: 0.55, kind: 'steelFrame' }, { at: 0.8, kind: 'steelFrame' }],
        tube: { inside: 0x5a5e50, frame: 0xc09a30, rock: 0x5a5c54, top: 0x6a6c60, lamp: 0xff8a6a },
      },
    },
    {
      id: 'tunnel-07', name: 'Echo Chambers', character: 'From one round hall to the next, almost all the way round', stars: 4, road: N.ECHO_CHAMBERS, widthM: 15.5, ground: 'dirt', treeDensity: 0.7, weather: 'clear', night: 0.25,
      scene: {
        marks: ['dripstone', 'dripstone', 'shroomGrove', 'dripstone'], leaf: 0.12, jungle: 0.3, land: { ...WALLS, wallM: 48, wallAtM: 41, steps: 0.5, stepM: 8 },
        cave: { high: 24, reach: 30, hall: 40, rough: 5, tone: [0x66564c, 0xb29a86], holes: 3, hang: ['stalactites', 'stalactites', 'glowDrops'], every: 15 },
        sky: { sunLight: 0xffe6c4, hemiSky: 0xb0a89c, hemiGround: 0x50565c, fog: 0x4c5054, horizon: 0x62686c },
        along: [{ from: 0, to: 1, props: ['dripPair', 'poolGlow', 'dripPair', 'caveRocks', 'torchRing'], every: 28 }],
        over: [{ at: 0.3, kind: 'dripArch' }, { at: 0.62, kind: 'dripArch' }, { at: 0.9, kind: 'dripArch' }],
        tube: { rock: 0x8a7064, top: 0xa08474 },
      },
    },
    {
      id: 'tunnel-08', name: 'Sewer Run', character: 'Brick pipes and green basins, wet in every second corner', stars: 4, road: N.SEWER_RUN, widthM: 13.5, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.35,
      scene: {
        marks: ['outfall', 'outfall', 'outfall'], leaf: 0, fluid: 'slime', land: { ...WALLS, wallM: 26, wallAtM: 32, hillsM: 1, steps: 0 },
        cave: { high: 13.6, reach: 20.5, hall: 15, rough: 0.1, lining: 'brick', tone: [0x64624c, 0x84805e], sets: { kind: 'brick', every: 17, lamp: 0xe0ff9a }, hang: ['pipes', 'mineLamp', 'pipes', 'roots'], every: 24 },
        sky: { sunLight: 0xf4ffdc, hemiSky: 0xa4b098, hemiGround: 0x5c6650, fog: 0x36463a, horizon: 0x485e4c },
        along: [{ from: 0, to: 1, props: ['grate', 'pipeStack', 'valves', 'brickNiche', 'grate'], every: 26 }],
        over: [{ at: 0.12, kind: 'pipeCross' }, { at: 0.56, kind: 'pipeCross' }],
        tube: { inside: 0x5a5a40, frame: 0x8a8a78, rock: 0x5a5242, top: 0x6a624c, lamp: 0xd0ff9a },
      },
    },
    {
      id: 'tunnel-09', name: 'The Abyss', character: 'A shelf of rock above nothing, down one side and up the other', stars: 5, road: N.THE_ABYSS, widthM: 14.5, treeDensity: 0.15, weather: 'clear', night: 0.4,
      scene: {
        marks: ['abyssPillar', 'abyssPillar', 'abyssPillar', 'abyssPillar'], leaf: 0.4, jungle: 0.1, fluid: 'glow', land: { ...WALLS, wallM: 70, wallAtM: 84, hillsM: 0, pitM: 46, steps: 0.5, stepM: 9 },
        cave: { high: 66, reach: 120, rough: 12, gems: { every: 15, tones: [0x4ab0ff, 0x6ae0e0, 0x8a80ff] }, tone: [0x34363e, 0x6a6e7c], hang: ['glowDrops', 'crystals', 'stalactites'], every: 18 },
        sky: { sunLight: 0xc4d2ec, hemiSky: 0x98a6c0, hemiGround: 0x46707e, fog: 0x28384e, horizon: 0x344a64 },
        along: [{ from: 0, to: 1, props: ['caveLamp', 'crystalsBlue'], every: 34 }],
        over: [{ at: 0.22, kind: 'chainBridge' }, { at: 0.58, kind: 'chainBridge' }, { at: 0.88, kind: 'crystalArch' }],
        tube: { deck: 0x565660, deck2: 0x64646e, rail: 0x7a8088, post: 0x2e3038, rock: 0x3a3e58, top: 0x4a4e6a },
      },
    },
    {
      id: 'tunnel-10', name: 'Subterranean Lab', character: 'White halls, two airlocks and a jump through the test hall', stars: 5, road: N.SUBTERRANEAN_LAB, widthM: 15, ground: 'tarmac', treeDensity: 0, weather: 'clear', night: 0.1,
      scene: {
        marks: ['labDome', 'reactor', 'labDome', 'crystalGiant'], leaf: 0.2, fluid: 'glow', land: { ...WALLS, wallM: 28, wallAtM: 32, hillsM: 0, steps: 0 },
        cave: { high: 14, reach: 20.5, square: 2.6, hall: 17, rough: 0, lining: 'panel', tone: [0xc4ccd6, 0xdce2ea], sets: { kind: 'white', every: 18, lamp: 0x9ae8ff }, hang: ['tubeLight', 'tubeLight'], every: 17 },
        sky: { sunLight: 0xf4fbff, hemiSky: 0xccdae6, hemiGround: 0x7c94a0, fog: 0x62788a, horizon: 0x7e98aa },
        along: [{ from: 0, to: 1, props: ['labWall', 'tankBright', 'consoles', 'labWall', 'tankBright'], every: 22 }],
        over: [{ at: 0.08, kind: 'labRing' }, { at: 0.3, kind: 'labRing' }, { at: 0.5, kind: 'labRing' }, { at: 0.74, kind: 'labRing' }, { at: 0.92, kind: 'labRing' }],
        tube: { deck: 0xb0bccc, deck2: 0xc4ceda, rail: 0x5ae0ff, post: 0x8a94a8, inside: 0xc0ccdc, frame: 0x5ae0ff, rock: 0xa8b4c6, top: 0xb8c2d2, lamp: 0xbff4ff },
      },
    },
  ],
};
