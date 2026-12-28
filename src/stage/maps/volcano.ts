// VOLCANIC: black rock first, fire second. Every map has its own amount of glow, from a grey valley without a spark to
// a mountain that is going off. Lava beside the road is scene.sea (a river with a far bank, a crater lake, an open side).
import * as N from './roadsVolcano';
import type { LandMaps } from './types';

const ASH = 0x4a3c44;

export const VOLCANO: LandMaps = {
  biome: 'volcano',
  maps: [
    {
      id: 'volcano-01', name: 'Blackstone Valley', character: 'Wide open bends through black stone', stars: 2, road: N.BLACKSTONE_VALLEY, widthM: 16, treeDensity: 0.7, weather: 'clear',
      scene: {
        marks: ['basaltSteps', 'obsidianCrown', 'drillRig', 'basaltSteps'], leaf: 0.2, meadow: 0.4, land: { hillsM: 16, ridgeM: 80, steps: 0.7, stepM: 9 }, cloud: 0xc8b8c0, skyline: 'peaks',
        sky: { top: 0x3a3a58, mid: 0x8a8098, horizon: 0xf0c8a0, fog: 0x9a8a94, sunLight: 0xffe0c0, hemiSky: 0xd0c4d4, hemiGround: 0x5a4a50 },
        along: [{ from: 0.05, to: 0.2, props: ['basaltRow', 'glassShards'], every: 60 }, { from: 0.45, to: 0.6, props: ['steamVent', 'basaltRow', 'charTrunks'], every: 60 }],
        over: [{ at: 0.32, kind: 'basaltArch' }, { at: 0.74, kind: 'ribArch' }],
      },
    },
    {
      id: 'volcano-02', name: 'Inferno Pass', character: 'Up between lava falls, over the saddle with a jump', stars: 3, road: N.INFERNO_PASS, widthM: 15, treeDensity: 0.6, weather: 'clear', night: 0.25,
      scene: {
        marks: ['lavaCliff', 'lavaCliff', 'fireCone', 'basaltSteps'], leaf: 0.2, meadow: 0.3, land: { hillsM: 30, ridgeM: 150, steps: 0.6 }, cloud: ASH, peakAt: 14,
        along: [{ from: 0.05, to: 0.26, props: ['lavaPool', 'basaltRow', 'lavaBomb'], every: 48 }, { from: 0.56, to: 0.74, props: ['lavaCrack', 'charTrunks', 'lavaPool'], every: 50 }],
        over: [{ at: 0.14, kind: 'basaltArch' }, { at: 0.5, kind: 'lavaFall' }, { at: 0.86, kind: 'ribArch' }],
      },
    },
    {
      id: 'volcano-03', name: 'Lava River', character: 'Beside the river of lava, and three times over it', stars: 3, road: N.LAVA_RIVER, widthM: 15, treeDensity: 0.5, weather: 'clear', night: 0.35,
      scene: {
        marks: ['fireCone', 'obsidianCrown', 'lavaCliff', 'outpost'], leaf: 0.1, meadow: 0.4, land: { hillsM: 16, ridgeM: 70 }, cloud: ASH, peakAt: -16, sea: { dir: 90, below: 3.4, at: 19, slope: 6, width: 64 },
        sky: { top: 0x1a0a1e, mid: 0x5a1a2a, horizon: 0xff7a3a, fog: 0x7a3030, sunLight: 0xffa878 },
        along: [{ from: 0.06, to: 0.24, props: ['charTrunks', 'lavaBomb'], every: 60 }, { from: 0.52, to: 0.66, props: ['basaltRow', 'lavaCrack'], every: 60 }],
        over: [{ at: 0.44, kind: 'ribArch' }, { at: 0.8, kind: 'basaltArch' }],
      },
    },
    {
      id: 'volcano-04', name: 'Ashfall', character: 'Grey dust to the axles, and nothing ahead but the next marker', stars: 3, road: N.ASHFALL, widthM: 15.5, ground: 'dirt', treeDensity: 1, weather: 'ashfall',
      scene: {
        marks: ['drillRig', 'obsidianCrown', 'ventField'], leaf: 0.6, meadow: 0.2, land: { hillsM: 12, ridgeM: 60, dunesM: 5, steps: 0 }, skyline: 'peaks',
        sky: { top: 0x5a5660, mid: 0x8a8488, horizon: 0xc8b8ac, fog: 0xa09894, sunLight: 0xe8dcd0, hemiSky: 0xd0c8cc, hemiGround: 0x7a7074 },
        along: [{ from: 0.04, to: 0.36, props: ['charTrunks', 'steamVent', 'charTrunks'], every: 46 }, { from: 0.54, to: 0.86, props: ['charTrunks', 'sensorMast', 'basaltRow'], every: 50 }],
        over: [{ at: 0.36, kind: 'ribArch' }, { at: 0.7, kind: 'pipeGantry' }],
      },
    },
    {
      id: 'volcano-05', name: 'Magma Caverns', character: 'Long caves with a glow at the end, hairpins between them', stars: 4, road: N.MAGMA_CAVERNS, widthM: 14.5, treeDensity: 0.5, weather: 'clear', night: 0.45,
      scene: {
        marks: ['lavaCliff', 'obsidianCrown', 'lavaCliff', 'basaltSteps'], leaf: 0, meadow: 0.5, land: { hillsM: 34, hillScaleM: 80, ridgeM: 160, steps: 0.9, stepM: 12 }, cloud: ASH, peakAt: 150,
        sky: { top: 0x0e0614, mid: 0x3a1024, horizon: 0xc84a2a, fog: 0x5a2430, sunLight: 0xff9a70, hemiSky: 0xc09090 },
        along: [{ from: 0.03, to: 0.12, props: ['lavaPool', 'lavaCrack'], every: 40 }, { from: 0.28, to: 0.46, props: ['basaltRow', 'lavaPool', 'glassShards'], every: 40 }, { from: 0.7, to: 0.8, props: ['lavaBomb', 'lavaCrack'], every: 44 }],
        over: [{ at: 0.32, kind: 'lavaFall' }, { at: 0.72, kind: 'lavaFall' }],
        tube: { inside: 0x3a2226, lamp: 0xff8a3a, frame: 0x5a4a50 },
      },
    },
    {
      id: 'volcano-06', name: 'Crater Edge', character: 'Round the rim with the glow on the inside, 2 laps', stars: 4, road: N.CRATER_EDGE, laps: 2, widthM: 15, treeDensity: 0.4, weather: 'clear', night: 0.4,
      scene: {
        marks: ['obsidianCrown', 'drillRig', 'basaltSteps'], leaf: 0.1, meadow: 0.5, land: { hillsM: 10, ridgeM: 20, steps: 0.3 }, cloud: ASH, skyline: 'peaks', sea: { inside: true, below: 9, at: 19, slope: 12 },
        sky: { top: 0x140a24, mid: 0x4a1a3a, horizon: 0xe8603a, fog: 0x6a3038, sunLight: 0xffa070 },
        along: [{ from: 0.02, to: 0.3, props: ['sensorMast', 'lavaBomb', 'basaltRow'], every: 55 }, { from: 0.5, to: 0.8, props: ['charTrunks', 'steamVent', 'labCrates'], every: 55 }],
        over: [{ at: 0.24, kind: 'basaltArch' }, { at: 0.68, kind: 'glassGate' }],
      },
    },
    {
      id: 'volcano-07', name: 'Obsidian Ridge', character: 'Along a ridge of black glass, up and down like a saw', stars: 4, road: N.OBSIDIAN_RIDGE, widthM: 14.5, treeDensity: 0.8, weather: 'clear', night: 0.2,
      scene: {
        marks: ['obsidianCrown', 'obsidianCrown', 'obsidianCrown', 'basaltSteps'], leaf: 0, meadow: 0.2, land: { hillsM: 18, ridgeM: 60, steps: 0.8, stepM: 13 }, cloud: 0x9a7ab8, skyline: 'peaks',
        sky: { top: 0x1a1440, mid: 0x6a4a9a, horizon: 0xf0a0b0, fog: 0x7a5a8a, sunLight: 0xffd0d8, hemiSky: 0xc8b0e8, hemiGround: 0x4a3a5a },
        along: [{ from: 0.04, to: 0.3, props: ['glassShards'], every: 42 }, { from: 0.4, to: 0.7, props: ['glassShards', 'basaltRow'], every: 48 }],
        over: [{ at: 0.2, kind: 'glassGate' }, { at: 0.52, kind: 'glassGate' }, { at: 0.84, kind: 'glassGate' }],
      },
    },
    {
      id: 'volcano-08', name: 'Abandoned Outpost', character: 'Into the research station, through its yard and out in a hurry', stars: 4, road: N.ABANDONED_OUTPOST, widthM: 14.5, treeDensity: 0.35, weather: 'clear', night: 0.55,
      scene: {
        marks: ['outpost', 'drillRig', 'outpost', 'ventField'], leaf: 0.2, meadow: 0.6, land: { hillsM: 14, ridgeM: 70 }, cloud: 0x4a4a5a, peakAt: 30,
        sky: { top: 0x0a1424, mid: 0x2a3a4a, horizon: 0xd8784a, fog: 0x4a4a54, sunLight: 0xe0b0a0, hemiSky: 0xa0b4c8 },
        along: [{ from: 0.04, to: 0.16, props: ['sensorMast', 'labCrates'], every: 44 }, { from: 0.22, to: 0.5, props: ['labHut', 'labCrates', 'sensorMast', 'steamVent'], every: 34 }, { from: 0.7, to: 0.86, props: ['labCrates', 'charTrunks', 'sensorMast'], every: 50 }],
        over: [{ at: 0.19, kind: 'pipeGantry' }, { at: 0.46, kind: 'pipeGantry' }, { at: 0.8, kind: 'ribArch' }],
        tube: { inside: 0x5a5a64, frame: 0xe0703a, lamp: 0xffd090 },
      },
    },
    {
      id: 'volcano-09', name: 'Fire Mountain', character: 'Hairpins to the shoulder of the volcano, then straight down', stars: 5, road: N.FIRE_MOUNTAIN, widthM: 14.5, treeDensity: 0.6, weather: 'clear', night: 0.15,
      scene: {
        marks: ['fireCone', 'fireCone', 'lavaCliff', 'ventField'], leaf: 0.3, meadow: 0.3, land: { hillsM: 26, ridgeM: 170, steps: 0.5, stepM: 14 }, cloud: 0x7a5a60, peakAt: 6,
        sky: { top: 0x2a1a3a, mid: 0xa04a4a, horizon: 0xffb060, fog: 0xa86050, sunLight: 0xffc090 },
        along: [{ from: 0.04, to: 0.4, props: ['basaltRow', 'lavaBomb', 'charTrunks'], every: 60 }, { from: 0.56, to: 0.8, props: ['sulfurPool', 'steamVent', 'lavaCrack'], every: 55 }],
        over: [{ at: 0.5, kind: 'basaltArch' }, { at: 0.84, kind: 'ribArch' }],
      },
    },
    {
      id: 'volcano-10', name: 'Eruption Rally', character: 'The mountain is awake: everything this land has', stars: 5, road: N.ERUPTION_RALLY, widthM: 14.5, treeDensity: 0.55, weather: 'clear', night: 0.5,
      scene: {
        marks: ['fireCone', 'lavaCliff', 'outpost', 'lavaCliff', 'obsidianCrown'], leaf: 0.1, meadow: 0.3, land: { hillsM: 24, ridgeM: 120 }, cloud: 0x3a2a30, peakAt: -10, sea: { dir: 330, below: 5, at: 21, slope: 8, islands: 0.8 },
        sky: { top: 0x0a0408, mid: 0x4a0e14, horizon: 0xff5a1e, fog: 0x6a2420, sunLight: 0xff8a58 },
        along: [{ from: 0.03, to: 0.2, props: ['lavaCrack', 'lavaBomb', 'charTrunks'], every: 42 }, { from: 0.4, to: 0.56, props: ['lavaPool', 'labCrates', 'lavaBomb'], every: 46 }, { from: 0.74, to: 0.92, props: ['lavaCrack', 'basaltRow', 'lavaPool'], every: 44 }],
        over: [{ at: 0.12, kind: 'lavaFall' }, { at: 0.48, kind: 'basaltArch' }, { at: 0.72, kind: 'lavaFall' }, { at: 0.92, kind: 'pipeGantry' }],
      },
    },
  ],
};
