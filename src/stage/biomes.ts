// The eight lands: names, order, colours for the menus, and which of the first three lands their small things follow.
// Everything big has its own table per land: skies (CONFIG.sky), ground colours (landColor.ts), plants (flora.ts),
// land shapes and landmarks (scenery.ts), models (marks*.ts). A new land needs an entry in each; the types say where.
import type { Biome, OldLand } from '../types';

export interface BiomeInfo {
  /** On buttons and in titles. */
  name: string;
  base: OldLand;
  /** One line for the land's card. */
  line: string;
  /** Career tier: coins, medals and the base pace of the rivals. */
  tier: 1 | 2 | 3;
  /** Card colours, dark to light. */
  card: readonly [string, string, string];
  /** The map whose picture stands for the land. */
  face: string;
}

export const BIOME_INFO: Readonly<Record<Biome, BiomeInfo>> = {
  forest: { name: 'FOREST', base: 'forest', line: 'Old temples under tall trees', tier: 1, card: ['#1c3a2a', '#3f7a3e', '#e09a4a'], face: 'forest-07' },
  desert: { name: 'DESERT', base: 'desert', line: 'Pyramids, saloons and open sand', tier: 2, card: ['#5a1a2a', '#c4603a', '#f4c078'], face: 'loop-mesa' },
  snow: { name: 'SNOW', base: 'snow', line: 'Ice, igloos and stone bears', tier: 3, card: ['#101a4a', '#3a5ab8', '#cfe4ff'], face: 'snow-09' },
  city: { name: 'CITY', base: 'forest', line: 'Neon streets and tower blocks', tier: 2, card: ['#170f3a', '#6a2a9a', '#ff5ab0'], face: 'city-02' },
  tunnel: { name: 'TUNNELS', base: 'forest', line: 'Mines, crystals and lost railways', tier: 3, card: ['#0c0a1a', '#3a2a6a', '#3ad8e0'], face: 'tunnel-02' },
  coast: { name: 'COASTAL', base: 'forest', line: 'Cliffs, beaches and blue water', tier: 1, card: ['#0a3a5a', '#1f9ab0', '#ffe0a0'], face: 'coast-03' },
  volcano: { name: 'VOLCANIC', base: 'desert', line: 'Black rock and rivers of lava', tier: 3, card: ['#140a10', '#6a1a1a', '#ff7a2a'], face: 'volcano-03' },
  savanna: { name: 'SAVANNA', base: 'desert', line: 'Golden grass and giant trees', tier: 2, card: ['#4a2a1a', '#c87a2a', '#ffe08a'], face: 'savanna-02' },
};

/** In the order they stand in Career. */
export const ALL_BIOMES: readonly Biome[] = ['forest', 'desert', 'snow', 'city', 'tunnel', 'coast', 'volcano', 'savanna'];

export const baseOf = (b: Biome): OldLand => BIOME_INFO[b].base;
/** 1st letter big: "Forest". */
export const landWord = (b: Biome): string => BIOME_INFO[b].name.charAt(0) + BIOME_INFO[b].name.slice(1).toLowerCase();
