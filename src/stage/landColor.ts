// The colour of the ground from its shape: grass, forest floor, bare rock on the steep, bands in canyon walls,
// snow that slides off cliffs, mud and ice by the water. Pure; used for the fine ground, the outer land and
// anything that has to match them.
import * as THREE from 'three';
import { fbm2, smoothstep, valueNoise2 } from '../core/noise';
import type { Biome } from '../types';
import { woodsAt } from './flora';

const c = (h: number): THREE.Color => new THREE.Color(h);
const P = {
  grass: c(0x6f9440), grassWarm: c(0xa39a48), grassDeep: c(0x4d7a3e), floor: c(0x4a5a38), litter: c(0x8a6238), meadow: c(0x92a84c),
  rock: c(0x837684), rockDark: c(0x5a5066), moss: c(0x66793f), bank: c(0x8a6e52), pebble: c(0xa69a94), path: c(0x8a6242),
  sand: c(0xe2b488), sandPale: c(0xf2d6ac), earth: c(0xc98a62), earthDark: c(0xa8604a), green: c(0x98a062), crack: c(0xe0bc94),
  bands: [c(0xa04c3a), c(0xc2684a), c(0xdc9468), c(0xb25a44), c(0xcf7c56), c(0x8e443a), c(0xe6b088)],
  snow: c(0xeef2ff), snowShade: c(0xc2ccf0), snowBlue: c(0xaabbe8), cliff: c(0x666c94), cliffDark: c(0x474c74), cliffWarm: c(0x7c7494), ice: c(0xa4c8ee), track: c(0x9c9cbc),
  jungle: c(0x3f7a34), jungleDeep: c(0x2c5c30), redEarth: c(0x9a5a3a),
  pave: c(0x8c8a9c), paveDark: c(0x716f82), lawn: c(0x5a8a48), kerb: c(0x8a889a),
  cave: c(0x7c6e88), caveDark: c(0x584c66), caveWarm: c(0x96807e), caveWet: c(0x4a6480),
  beach: c(0xf4dca8), beachWet: c(0xc8a878), turf: c(0x86b04a), turfDeep: c(0x4f8a44), chalk: c(0xd8c4a4), chalkDark: c(0xa89078),
  ash: c(0x4e444c), ashPale: c(0x74686e), basalt: c(0x322b34), rust: c(0x7a3e30), glow: c(0xff6a20),
  gold: c(0xdcae4a), goldPale: c(0xf0cc74), goldDeep: c(0xb8843a), red: c(0xb4583a), redDark: c(0x8a3e2c), redPale: c(0xd88a5c), green2: c(0x9aa850),
};

export class GroundPaint {
  private readonly biome: Biome;
  private readonly seed: number;
  private readonly meadow: number;
  private readonly jungle: number;
  private readonly tones: readonly [THREE.Color, THREE.Color] | null;

  constructor(biome: Biome, seed: number, meadow: number, jungle = 0, tones?: readonly [number, number]) {
    this.tones = tones ? [new THREE.Color(tones[0]), new THREE.Color(tones[1])] : null;
    this.jungle = jungle;
    this.biome = biome;
    this.seed = seed;
    this.meadow = meadow;
  }

  /** @param slope rise per metre; `verge` 0..1 beside the road; `edge` metres from the road; `rand` 0..1 grain. */
  at(out: THREE.Color, x: number, y: number, z: number, slope: number, wet: number, verge: number, edge: number, rand: number): THREE.Color {
    const s = this.seed;
    const big = 0.5 + 0.5 * fbm2(x / 88, z / 88, s + 401, 2, 0.5);
    const small = 0.5 + 0.5 * valueNoise2(x / 19, z / 19, s + 403);
    const grain = (rand - 0.5) * 0.5;
    if (this.biome === 'forest') {
      out.copy(P.grass).lerp(P.grassWarm, smoothstep(0.5, 0.85, big + grain * 0.6) * 0.75).lerp(P.grassDeep, smoothstep(0.42, 0.1, big) * 0.8);
      const woods = edge > 9 ? woodsAt('forest', this.meadow, s, x, z, slope) : 0;
      out.lerp(small + grain > 0.62 ? P.litter : P.floor, woods * 0.55 * smoothstep(7, 18, edge));
      out.lerp(P.meadow, (1 - woods) * 0.35 * small);
      if (this.jungle > 0) out.lerp(small > 0.5 ? P.jungle : P.jungleDeep, this.jungle * 0.75).lerp(P.redEarth, this.jungle * smoothstep(0.66, 0.9, small + grain) * 0.4);
      out.lerp(P.bank, smoothstep(0.35, 0.8, wet)).lerp(P.pebble, smoothstep(0.86, 1, wet) * 0.6);
      const rock = smoothstep(0.66, 1.02, slope + grain * 0.35);
      out.lerp(small > 0.5 ? P.rock : P.rockDark, rock).lerp(P.moss, rock * smoothstep(0.62, 0.8, small) * 0.5);
      // Worn earth right beside the road, grass again a few steps out
      out.lerp(P.path, verge * (0.34 + 0.4 * small) * (1 - 0.6 * smoothstep(3, 11, edge)));
    } else if (this.biome === 'desert') {
      out.copy(P.sand).lerp(P.sandPale, smoothstep(0.55, 0.85, big + grain * 0.5) * 0.8).lerp(P.earth, smoothstep(0.5, 0.18, big + grain * 0.4) * 0.75);
      out.lerp(P.earthDark, smoothstep(0.75, 0.95, small) * 0.25);
      out.lerp(P.green, smoothstep(0.25, 0.7, wet) * 0.8);
      const rock = smoothstep(0.42, 0.72, slope + grain * 0.2);
      if (rock > 0) out.lerp(strata(y + 2.2 * valueNoise2(x / 60, z / 60, s + 405) + grain * 0.8), rock);
      out.lerp(P.crack, verge * 0.45);
    } else if (this.biome === 'city') {
      out.copy(P.pave).lerp(P.paveDark, smoothstep(0.35, 0.75, small + grain * 0.4) * 0.7);
      out.lerp(P.lawn, smoothstep(0.6, 0.72, big) * 0.85 * smoothstep(16, 26, edge)).lerp(P.bank, smoothstep(0.4, 0.9, wet) * 0.6);
      out.lerp(P.kerb, verge * 0.6);
    } else if (this.biome === 'tunnel') {
      // The rock of the roof, on the ground too
      const [dark, light] = this.tones ?? [P.caveDark, P.cave];
      out.copy(light).lerp(dark, smoothstep(0.4, 0.8, big + grain * 0.5) * 0.75).lerp(P.caveWarm, smoothstep(0.55, 0.85, small + grain * 0.4) * (this.tones ? 0.18 : 0.5));
      out.lerp(P.caveWet, smoothstep(0.3, 0.8, wet)).lerp(P.caveWarm, verge * 0.4);
    } else if (this.biome === 'coast') {
      out.copy(P.turf).lerp(P.turfDeep, smoothstep(0.5, 0.15, big) * 0.8).lerp(P.grassWarm, smoothstep(0.55, 0.85, big + grain * 0.6) * 0.45);
      const rock = smoothstep(0.6, 0.95, slope + grain * 0.35);
      out.lerp(small > 0.5 ? P.chalk : P.chalkDark, rock);
      // Sand where the sea reaches
      out.lerp(P.beach, smoothstep(0.12, 0.4, wet) * (1 - rock * 0.8)).lerp(P.beachWet, smoothstep(0.72, 0.95, wet) * (1 - rock));
      out.lerp(P.beach, verge * 0.4);
    } else if (this.biome === 'volcano') {
      out.copy(P.ash).lerp(P.ashPale, smoothstep(0.55, 0.85, big + grain * 0.6) * 0.65).lerp(P.basalt, smoothstep(0.5, 0.2, big + grain * 0.5) * 0.8);
      out.lerp(P.rust, smoothstep(0.66, 0.9, small) * 0.45);
      out.lerp(small > 0.5 ? P.basalt : P.ash, smoothstep(0.5, 0.9, slope + grain * 0.3) * 0.8);
      out.lerp(P.glow, smoothstep(0.62, 1, wet) * 0.75).lerp(P.ashPale, verge * 0.35);
    } else if (this.biome === 'savanna') {
      out.copy(P.gold).lerp(P.goldPale, smoothstep(0.55, 0.85, big + grain * 0.6) * 0.7).lerp(P.goldDeep, smoothstep(0.45, 0.15, big + grain * 0.4) * 0.7);
      out.lerp(P.red, smoothstep(0.6, 0.85, small + grain * 0.4) * 0.5).lerp(P.green2, smoothstep(0.3, 0.8, wet) * 0.8);
      const rock = smoothstep(0.46, 0.8, slope + grain * 0.2);
      out.lerp(small > 0.6 ? P.redPale : small > 0.32 ? P.red : P.redDark, rock);
      out.lerp(P.red, verge * 0.6);
    } else {
      out.copy(P.snow).lerp(P.snowShade, smoothstep(0.4, 0.85, big + grain * 0.6) * 0.7).lerp(P.snowBlue, smoothstep(0.2, 0.55, slope) * 0.55);
      out.lerp(P.ice, smoothstep(0.4, 0.9, wet) * 0.7);
      const rock = smoothstep(0.78, 1.15, slope + grain * 0.4);
      out.lerp(small > 0.62 ? P.cliffWarm : small > 0.34 ? P.cliff : P.cliffDark, rock);
      out.lerp(P.track, verge * 0.55);
    }
    return out.multiplyScalar(0.95 + 0.1 * rand);
  }
}

/** Colour of the desert's layered rock at a height. */
export function strata(y: number): THREE.Color {
  const q = y / 3.1;
  const i = Math.floor(q);
  const n = P.bands.length;
  return P.bands[((i % n) + n) % n] ?? P.earth;
}
export const ROCK = { rock: P.rock, rockDark: P.rockDark, moss: P.moss, cliff: P.cliff, cliffDark: P.cliffDark, cliffWarm: P.cliffWarm, snow: P.snow, snowShade: P.snowShade };
