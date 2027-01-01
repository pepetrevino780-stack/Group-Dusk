// Which place every stage is: the shape of its land, what grows there, its landmarks and hamlets, and
// where they stand. Landmarks are put where the driver looks: at the end of straights and on the outside of
// bends. Pure, seeded; sceneryVisual.ts draws it. Nothing here can be touched by a car.
import type { CONFIG } from '../config';
import { Rng, hashString } from '../core/rng';
import { findMap } from './maps';
import { caveRoof, placeHangs, type CaveRoof, type CaveSpec, type Hang, type Room } from './cave';
import { placeTowers, type Plots, type Tower, type TownSpec } from './towers';
import type { StreetSpec } from './streets';
import { placeOvers, placeProps, type Over, type PlacedOver, type PlacedProp, type Section } from './wayside';
import type { Biome } from '../types';
import type { Features } from './features';
import { buildOuter, carveRivers, digLake, freeFrom, hasShore, lakeRadius, makeSea, seaward, shapeLand, stampPad, type Lake, type Land, type LandBase, type OuterLand, type River, type Sea, type SeaSpec } from './land';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import { sightM } from './sight';
import type { SideRoad } from './sideRoads';
import { sampleAtDist, type StageData } from './stageGen';
import { hIndex, terrainHeightAt, type TerrainData } from './terrain';

export type MarkKind =
  | 'falls' | 'cabins' | 'sawmill' | 'lookout' | 'castle' | 'observatory' | 'watermill' | 'camp' | 'farm' | 'quarry' | 'church' | 'town'
  | 'arch' | 'butte' | 'gasStop' | 'ghostTown' | 'oasis' | 'pumpjacks' | 'windpumps' | 'dish' | 'hoodoos' | 'pueblo'
  | 'temple' | 'templeSmall' | 'face' | 'faces' | 'gate' | 'plaza' | 'arches' | 'kapok' | 'ruins' | 'lostCity'
  | 'pyramid' | 'pyramids' | 'sphinx' | 'pylon' | 'hall' | 'buried' | 'sunkHall' | 'westTown' | 'station' | 'mine'
  | 'bearUp' | 'bearWalk' | 'iceArch' | 'iceCastle' | 'cathedral' | 'polarBase' | 'rescue' | 'arcticVillage' | 'shards'
  | 'skyTower' | 'plazaCity' | 'wheelBig' | 'factory' | 'gasWorks' | 'site' | 'docks' | 'theatre' | 'parkingDeck' | 'oldSquare' | 'carLot'
  | 'crystalGiant' | 'crystalPinkGiant' | 'shroomGrove' | 'hoist' | 'platform' | 'deadStation' | 'blastDoor' | 'dripstone' | 'outfall' | 'abyssPillar' | 'labDome' | 'reactor'
  | 'lighthouse' | 'fishTown' | 'stiltHuts' | 'resort' | 'seaArch' | 'wreck' | 'beachClub' | 'seaFort' | 'sailBoats'
  | 'fireCone' | 'lavaCliff' | 'obsidianCrown' | 'outpost' | 'basaltSteps' | 'ventField' | 'drillRig'
  | 'baobabGiant' | 'hutVillage' | 'elephantRock' | 'waterhole' | 'elephants' | 'giraffes' | 'safariCamp' | 'greatArch' | 'kopjeCrown' | 'balloons' | 'marketPlace'
  | 'lodge' | 'alpine' | 'icefall' | 'igloos' | 'chapel' | 'glacier' | 'beacon' | 'ship' | 'huts' | 'skijump' | 'gondola' | 'lake';

interface MarkSpec {
  /** Footprint: flat ground of this radius, blended into the slope. */
  r: number;
  blend: number;
  /** Distance of its edge from the road (m): at least, and what it likes best. */
  far: number;
  /** Pad raised (+) or sunk above/below the ground found there. */
  lift?: number;
  /** On the ice or water of a lake. */
  lake?: number;
  /** Only at the sea: on the shore, or standing in the water. */
  sea?: 'shore' | 'in';
  /** Takes the ground as it is. */
  free?: boolean;
  /** By the sea only the front half stands on land; the rest is water. */
  quay?: boolean;
  /** A rock in the sea that may be as tall as the cliff beside it. */
  grow?: boolean;
}

export const MARKS: Readonly<Record<MarkKind, MarkSpec>> = {
  falls: { r: 20, blend: 12, far: 40 },
  cabins: { r: 17, blend: 14, far: 24 },
  sawmill: { r: 24, blend: 14, far: 28 },
  lookout: { r: 7, blend: 12, far: 30, lift: 6 },
  castle: { r: 24, blend: 30, far: 55, lift: 20 },
  observatory: { r: 17, blend: 30, far: 60, lift: 24 },
  watermill: { r: 15, blend: 12, far: 22 },
  camp: { r: 13, blend: 12, far: 20 },
  farm: { r: 24, blend: 16, far: 28 },
  quarry: { r: 32, blend: 16, far: 40, lift: -4 },
  church: { r: 12, blend: 16, far: 34, lift: 5 },
  town: { r: 34, blend: 14, far: 28 },
  arch: { r: 15, blend: 14, far: 26 },
  butte: { r: 34, blend: 26, far: 70 },
  gasStop: { r: 17, blend: 12, far: 20 },
  ghostTown: { r: 28, blend: 14, far: 26 },
  oasis: { r: 26, blend: 16, far: 30, lake: 17 },
  pumpjacks: { r: 19, blend: 12, far: 26 },
  windpumps: { r: 9, blend: 10, far: 22 },
  dish: { r: 17, blend: 16, far: 40, lift: 3 },
  hoodoos: { r: 20, blend: 14, far: 26 },
  pueblo: { r: 24, blend: 14, far: 30, lift: 3 },
  temple: { r: 40, blend: 22, far: 34, lift: 6 },
  templeSmall: { r: 19, blend: 14, far: 20, lift: 3 },
  face: { r: 9, blend: 10, far: 22 },
  faces: { r: 16, blend: 12, far: 22 },
  gate: { r: 13, blend: 10, far: 22 },
  plaza: { r: 21, blend: 14, far: 24 },
  arches: { r: 26, blend: 14, far: 26 },
  kapok: { r: 13, blend: 12, far: 26 },
  ruins: { r: 18, blend: 12, far: 22 },
  lostCity: { r: 54, blend: 26, far: 34, lift: 6 },
  pyramid: { r: 42, blend: 24, far: 44 },
  pyramids: { r: 60, blend: 30, far: 50 },
  sphinx: { r: 22, blend: 14, far: 22, lift: 2 },
  pylon: { r: 21, blend: 14, far: 28 },
  hall: { r: 18, blend: 14, far: 24 },
  buried: { r: 16, blend: 14, far: 24 },
  sunkHall: { r: 30, blend: 14, far: 30, lake: 34 },
  westTown: { r: 34, blend: 14, far: 8 },
  station: { r: 26, blend: 14, far: 10 },
  mine: { r: 24, blend: 16, far: 28 },
  bearUp: { r: 13, blend: 22, far: 36, lift: 7 },
  bearWalk: { r: 14, blend: 22, far: 34, lift: 6 },
  iceArch: { r: 19, blend: 12, far: 26 },
  iceCastle: { r: 46, blend: 26, far: 38, lift: 10 },
  cathedral: { r: 34, blend: 20, far: 28, lift: 3 },
  polarBase: { r: 24, blend: 14, far: 28 },
  rescue: { r: 22, blend: 16, far: 28, lift: 3 },
  arcticVillage: { r: 34, blend: 16, far: 10 },
  shards: { r: 14, blend: 12, far: 22 },
  skyTower: { r: 15, blend: 8, far: 18 },
  plazaCity: { r: 24, blend: 8, far: 8 },
  wheelBig: { r: 22, blend: 8, far: 14 },
  factory: { r: 34, blend: 10, far: 12 },
  gasWorks: { r: 28, blend: 10, far: 14 },
  site: { r: 28, blend: 8, far: 10 },
  docks: { r: 38, blend: 10, far: 10, sea: 'shore', lift: 2.2, quay: true },
  theatre: { r: 16, blend: 8, far: 8 },
  parkingDeck: { r: 18, blend: 8, far: 8 },
  oldSquare: { r: 28, blend: 10, far: 8 },
  carLot: { r: 14, blend: 8, far: 8 },
  crystalGiant: { r: 16, blend: 8, far: 8 },
  crystalPinkGiant: { r: 16, blend: 8, far: 8 },
  shroomGrove: { r: 16, blend: 8, far: 8 },
  hoist: { r: 20, blend: 8, far: 8 },
  platform: { r: 24, blend: 6, far: 6 },
  deadStation: { r: 26, blend: 6, far: 6 },
  blastDoor: { r: 20, blend: 6, far: 8 },
  dripstone: { r: 20, blend: 8, far: 8 },
  outfall: { r: 20, blend: 6, far: 8 },
  abyssPillar: { r: 14, blend: 4, far: 26, free: true },
  labDome: { r: 20, blend: 6, far: 8 },
  reactor: { r: 17, blend: 6, far: 8 },
  fireCone: { r: 34, blend: 14, far: 24 },
  lavaCliff: { r: 22, blend: 10, far: 12 },
  obsidianCrown: { r: 15, blend: 8, far: 10 },
  outpost: { r: 27, blend: 10, far: 10 },
  basaltSteps: { r: 21, blend: 9, far: 10 },
  ventField: { r: 20, blend: 9, far: 8 },
  drillRig: { r: 15, blend: 8, far: 10 },
  baobabGiant: { r: 11, blend: 8, far: 6 },
  hutVillage: { r: 23, blend: 9, far: 7 },
  elephantRock: { r: 21, blend: 9, far: 12 },
  waterhole: { r: 23, blend: 10, far: 8, lake: 13 },
  elephants: { r: 15, blend: 8, far: 8 },
  giraffes: { r: 14, blend: 8, far: 7 },
  safariCamp: { r: 19, blend: 9, far: 7 },
  greatArch: { r: 24, blend: 9, far: 18 },
  kopjeCrown: { r: 18, blend: 8, far: 9 },
  balloons: { r: 20, blend: 9, far: 26 },
  marketPlace: { r: 21, blend: 9, far: 6 },
  lighthouse: { r: 13, blend: 6, far: 20, sea: 'shore', lift: 3 },
  fishTown: { r: 27, blend: 5, far: 14, sea: 'shore', lift: 1.7 },
  stiltHuts: { r: 22, blend: 6, far: 34, sea: 'in' },
  resort: { r: 30, blend: 14, far: 14 },
  seaArch: { r: 18, blend: 6, far: 34, sea: 'in', grow: true },
  wreck: { r: 17, blend: 6, far: 34, sea: 'in' },
  beachClub: { r: 20, blend: 10, far: 12, sea: 'shore', lift: 1.4 },
  seaFort: { r: 20, blend: 6, far: 44, sea: 'in', grow: true },
  sailBoats: { r: 26, blend: 6, far: 50, sea: 'in' },
  lodge: { r: 21, blend: 16, far: 28, lift: 2 },
  alpine: { r: 30, blend: 16, far: 30 },
  icefall: { r: 20, blend: 12, far: 38 },
  igloos: { r: 16, blend: 12, far: 22 },
  chapel: { r: 10, blend: 16, far: 30, lift: 6 },
  glacier: { r: 36, blend: 20, far: 46 },
  beacon: { r: 12, blend: 24, far: 44, lift: 16 },
  ship: { r: 34, blend: 14, far: 34, lake: 40 },
  huts: { r: 32, blend: 14, far: 26, lake: 38 },
  skijump: { r: 24, blend: 20, far: 48 },
  gondola: { r: 9, blend: 12, far: 40 },
  lake: { r: 36, blend: 14, far: 24, lake: 40 },
};

const LAND: Readonly<Record<Biome, Land>> = {
  forest: { hillsM: 25, hillScaleM: 130, ridgeM: 105, ridgeScaleM: 250, steps: 0.22, stepM: 12, dunesM: 0, wallM: 0, wallAtM: 0 },
  desert: { hillsM: 12, hillScaleM: 150, ridgeM: 52, ridgeScaleM: 210, steps: 0.7, stepM: 11, dunesM: 5, wallM: 0, wallAtM: 0 },
  snow: { hillsM: 28, hillScaleM: 120, ridgeM: 170, ridgeScaleM: 230, steps: 0.2, stepM: 14, dunesM: 0, wallM: 0, wallAtM: 0 },
  city: { hillsM: 3, hillScaleM: 180, ridgeM: 8, ridgeScaleM: 260, steps: 0, stepM: 8, dunesM: 0, wallM: 0, wallAtM: 0 },
  tunnel: { hillsM: 6, hillScaleM: 60, ridgeM: 0, ridgeScaleM: 200, steps: 0.4, stepM: 5, dunesM: 0, wallM: 30, wallAtM: 24 },
  coast: { hillsM: 24, hillScaleM: 125, ridgeM: 90, ridgeScaleM: 240, steps: 0.3, stepM: 12, dunesM: 0, wallM: 0, wallAtM: 0 },
  volcano: { hillsM: 22, hillScaleM: 110, ridgeM: 130, ridgeScaleM: 220, steps: 0.35, stepM: 10, dunesM: 0, wallM: 0, wallAtM: 0 },
  savanna: { hillsM: 9, hillScaleM: 170, ridgeM: 34, ridgeScaleM: 260, steps: 0.6, stepM: 10, dunesM: 0, wallM: 0, wallAtM: 0 },
};

export interface Scene {
  land?: Partial<Land>;
  /** Most important first: it gets the best view. */
  marks: readonly MarkKind[];
  /** Broad-leaved share of the forest (0..1), and how open the woods are (0 dense .. 1 meadows). */
  leaf?: number;
  meadow?: number;
  /** Share of jungle in it: big leaves, palms, umbrella trees (cave: mushrooms). */
  jungle?: number;
  /** What stands on the horizon. */
  skyline?: Skyline;
  /** Direction of its great mountain (degrees; the roads start toward 0). */
  peakAt?: number;
  /** Colours of its own for the sky and the light; the rest is the land's. */
  sky?: Partial<SkyColors>;
  /** Colour of its clouds in clear weather. */
  cloud?: number;
  /** What stands beside which part of the road. The parts left out stay wild. */
  along?: readonly Section[];
  /** What reaches over the road. */
  over?: readonly Over[];
  /** Blocks of houses along the whole road. */
  town?: TownSpec;
  /** Lamps, crossings and the like right beside the road (streets.ts). */
  street?: StreetSpec;
  /** Open water beside the whole road. */
  sea?: SeaSpec;
  /** A roof of rock over everything. */
  cave?: CaveSpec;
  /** What runs in its rivers and lakes. */
  fluid?: Fluid;
  /** Colours of its bridges and tight tunnels, where they differ from the land's. */
  tube?: Partial<TubeLook>;
  /** Its villages look like those of another land. */
  houses?: Biome;
}
export type Fluid = 'water' | 'lava' | 'slime' | 'glow';
/** Colours of bridges, rock walls and tunnels (featuresVisual.ts). */
export interface TubeLook {
  deck: number;
  deck2: number;
  rail: number;
  post: number;
  rock: number;
  top: number;
  inside: number;
  frame: number;
  /** Light of the lamps in a tunnel. */
  lamp?: number;
}
/** The colours of a land's sky and light (CONFIG.sky). */
export type SkyColors = Record<keyof (typeof CONFIG.sky)['forest'], number>;
export type Skyline = 'range' | 'mesas' | 'peaks' | 'city' | 'volcano' | 'plains' | 'peak';

/** What the daily stages choose from. */
const POOL: Readonly<Record<Biome, readonly MarkKind[]>> = {
  forest: ['falls', 'castle', 'sawmill', 'farm', 'lookout', 'cabins', 'church', 'observatory', 'lake', 'camp'],
  desert: ['arch', 'butte', 'gasStop', 'ghostTown', 'oasis', 'pumpjacks', 'windpumps', 'dish', 'hoodoos', 'pueblo'],
  snow: ['lodge', 'alpine', 'icefall', 'igloos', 'chapel', 'glacier', 'beacon', 'huts', 'skijump', 'gondola'],
  city: ['town'], tunnel: ['shards'], coast: ['lake'], volcano: ['butte'], savanna: ['butte'],
};

export function sceneOf(id: string, biome: Biome): Scene {
  const own = findMap(id)?.scene;
  if (own) return own;
  const rng = new Rng(hashString(id) ^ 0x5cee);
  const left = [...POOL[biome]];
  const marks: MarkKind[] = [];
  for (let k = 0; k < 5; k++) marks.push(...left.splice(rng.int(0, left.length - 1), 1));
  return { marks, leaf: rng.range(0.1, 0.6), meadow: rng.range(0.15, 0.55) };
}

const SKYLINE: Readonly<Record<Biome, Skyline>> = { forest: 'range', desert: 'mesas', snow: 'peaks', city: 'city', tunnel: 'range', coast: 'range', volcano: 'volcano', savanna: 'plains' };
export const skylineOf = (id: string, biome: Biome): Skyline => findMap(id)?.scene.skyline ?? SKYLINE[biome];
export const skyOf = (id: string): Partial<SkyColors> | undefined => findMap(id)?.scene.sky;

export interface Placed {
  kind: MarkKind;
  x: number;
  y: number;
  z: number;
  /** Local +Z looks at the road. */
  yaw: number;
  r: number;
  seed: number;
  /** Rocks in the sea grow by this much, so that they reach over the edge of a cliff (m). */
  up?: number;
}

/** A house behind a village's front row. */
export interface BackHouse {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  floors: number;
}

/** A place free of trees and other things. */
export interface Clear {
  x: number;
  z: number;
  r: number;
  /** Only trees keep out: low plants and other landmarks may stand here. */
  soft?: boolean;
  /** A house of the town: its outline is known better (Scenery.plots). */
  house?: boolean;
}

export interface Scenery {
  scene: Scene;
  outer: OuterLand;
  rivers: River[];
  lakes: Lake[];
  marks: Placed[];
  props: PlacedProp[];
  overs: PlacedOver[];
  towers: Tower[];
  /** Where its houses stand. */
  plots: Plots | null;
  cave: { roof: CaveRoof; hangs: Hang[] } | null;
  sea: Sea | null;
  back: BackHouse[];
  clear: Clear[];
}

const near = makeRoadHit();

interface View {
  x: number;
  z: number;
  dx: number;
  dz: number;
  y: number;
}

/** How well a point is seen from the road: more when it stands ahead of the car, near the line of sight. */
export function viewsOf(d: StageData): View[] {
  const out: View[] = [];
  for (let i = 0; i < d.count; i += 8) {
    const l = Math.hypot(d.tan[i * 3] ?? 1, d.tan[i * 3 + 2] ?? 0) || 1;
    out.push({ x: d.pos[i * 3] ?? 0, z: d.pos[i * 3 + 2] ?? 0, dx: (d.tan[i * 3] ?? 1) / l, dz: (d.tan[i * 3 + 2] ?? 0) / l, y: d.pos[i * 3 + 1] ?? 0 });
  }
  return out;
}

function seen(views: readonly View[], x: number, z: number): { score: number; lx: number; lz: number } {
  let score = 0;
  let lx = 0;
  let lz = 0;
  for (const v of views) {
    const dx = x - v.x;
    const dz = z - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 28 || d > 300) continue;
    const c = (dx * v.dx + dz * v.dz) / d;
    if (c < 0.86) continue;
    const w = (c - 0.86) / 0.14;
    const k = w * Math.min(1, (d - 28) / 50) * Math.min(1, (300 - d) / 160);
    score += k;
    lx += v.x * k;
    lz += v.z * k;
  }
  return score > 0 ? { score, lx: lx / score, lz: lz / score } : { score: 0, lx: x, lz: z };
}

/** The nearest point of the road. */
function floorAt(d: StageData, index: RoadIndex, x: number, z: number): { x: number; y: number; z: number } | null {
  if (!index.nearest(x, z, 160, near)) return null;
  const i = near.i * 3;
  return { x: d.pos[i] ?? 0, y: d.pos[i + 1] ?? 0, z: d.pos[i + 2] ?? 0 };
}

/** Clears lines of sight through the trees: from the landmark to the places along the road it is best seen from. */
function glades(t: TerrainData, clear: Clear[], views: readonly View[], x: number, z: number, r: number, top: number): void {
  const reach = r + 170;
  const good: Array<{ v: View; k: number }> = [];
  for (const v of views) {
    const [dx, dz] = [x - v.x, z - v.z];
    const d = Math.hypot(dx, dz);
    if (d < r + 25 || d > reach) continue;
    const c = (dx * v.dx + dz * v.dz) / d;
    if (c < 0.8) continue;
    // A hill in between: no use cutting trees there
    let open = true;
    for (let q = 0.2; q < 0.95; q += 0.15) if (terrainHeightAt(t, v.x + dx * q, v.z + dz * q) > v.y + 2 + (top + r * 0.5 - v.y) * q) open = false;
    if (open) good.push({ v, k: c - 0.0012 * Math.abs(d - r - 70) });
  }
  good.sort((a, b) => b.k - a.k);
  const taken: View[] = [];
  for (const { v } of good) {
    if (taken.length >= (r >= 26 ? 6 : 3)) break;
    if (taken.some((q) => Math.hypot(q.x - v.x, q.z - v.z) < 26)) continue;
    taken.push(v);
    const d = Math.hypot(v.x - x, v.z - z) || 1;
    for (let q = r + 3; q < d - 8; q += 6) clear.push({ x: x + ((v.x - x) / d) * q, z: z + ((v.z - z) / d) * q, r: 4.5 + Math.max(0, d - q) * 0.03 + r * 0.12 * (1 - q / d), soft: true });
  }
}

export function buildScenery(t: TerrainData, d: StageData, index: RoadIndex, sides: readonly SideRoad[], base: LandBase, features: Pick<Features, 'waters' | 'houses'>, eggs: ReadonlyArray<{ x: number; z: number }>): Scenery {
  const id = d.params.def.id;
  const biome = d.params.def.biome;
  const seed = d.params.def.seed;
  const scene = sceneOf(id, biome);
  const land: Land = { ...LAND[biome], ...scene.land };
  const rng = new Rng((seed ^ 0x5ce2) >>> 0);
  let lowest = Infinity;
  for (let i = 0; i < d.count; i++) lowest = Math.min(lowest, d.pos[i * 3 + 1] ?? Infinity);
  const sea = scene.sea ? makeSea(scene.sea, lowest, t.minX + (t.ncols * t.cell) / 2, t.minZ + (t.nrows * t.cell) / 2, Array.from({ length: Math.floor(d.count / 5) }, (_, i) => [d.pos[i * 15] ?? 0, d.pos[i * 15 + 2] ?? 0] as const)) : null;
  shapeLand(t, base, sides, land, seed, sea);
  const { rivers, lakes } = carveRivers(t, index, sides, features.waters, biome, seed, sea);
  const clear: Clear[] = [];
  for (const r of rivers) for (let k = 0; k < r.x.length; k++) clear.push({ x: r.x[k] ?? 0, z: r.z[k] ?? 0, r: (r.half[k] ?? 8) + 3 });
  for (const l of lakes) clear.push({ x: l.x, z: l.z, r: l.r * 1.25 });
  for (const e of eggs) clear.push({ x: e.x, z: e.z, r: 10 });

  // Villages go on behind their front row: two more streets on terraces
  const back: BackHouse[] = [];
  for (const z of d.zones) {
    if (z.kind !== 'village') continue;
    for (const side of [-1, 1]) for (const [row, off] of [31, 47].entries()) {
      for (let s = z.from + 2; s < z.to; s += rng.range(13, 19)) {
        const i = sampleAtDist(d, s) * 3;
        const l = Math.hypot(d.right[i] ?? 0, d.right[i + 2] ?? 1) || 1;
        const o = side * (off + rng.signed() * 3 + (d.width[i / 3] ?? 10) / 2);
        const [x, zz] = [(d.pos[i] ?? 0) + ((d.right[i] ?? 0) / l) * o, (d.pos[i + 2] ?? 0) + ((d.right[i + 2] ?? 0) / l) * o];
        const [w, dd] = [rng.range(8, 11), rng.range(7, 9)];
        const floors = rng.int(2, 3) + (biome === 'forest' && rng.chance(0.4) ? rng.int(1, 3) : 0);
        const c = Math.round((x - t.minX) / t.cell);
        const r = Math.round((zz - t.minZ) / t.cell);
        if (c < 4 || r < 4 || c > t.ncols - 4 || r > t.nrows - 4 || (t.edge[hIndex(t, r, c)] ?? 0) < freeFrom(t.cell) + 6) continue;
        if (clear.some((q) => Math.hypot(q.x - x, q.z - zz) < q.r + 7) || back.some((q) => Math.hypot(q.x - x, q.z - zz) < 12)) continue;
        const y = (d.pos[i + 1] ?? 0) + 0.4 + row * 1.6;
        stampPad(t, { x, z: zz, r: 8, blend: 8, y });
        back.push({ x, y, z: zz, yaw: Math.atan2(-((d.right[i] ?? 0) / l) * side, -((d.right[i + 2] ?? 0) / l) * side), w, d: dd, floors });
      }
    }
  }
  for (const b of back) {
    // Neighbours' terraces overlap: stand on what came out
    b.y = Math.min(b.y, terrainHeightAt(t, b.x, b.z) + 0.4);
    clear.push({ x: b.x, z: b.z, r: 7.5 });
  }

  // Candidate places on a grid, scored once for how the road sees them
  const views = viewsOf(d);
  const from = freeFrom(t.cell);
  const step = Math.max(3, Math.round(15 / t.cell));
  const spots: Array<{ x: number; z: number; e: number; h: number; rough: number; score: number; lx: number; lz: number; sea: number }> = [];
  for (let c = step; c < t.ncols - step; c += step) for (let r = step; r < t.nrows - step; r += step) {
    const i = hIndex(t, r, c);
    const e = t.edge[i] ?? 0;
    if (e < from + 8) continue;
    const x = t.minX + c * t.cell;
    const z = t.minZ + r * t.cell;
    const v = seen(views, x, z);
    if (v.score <= 0.5) continue;
    const h = t.heights[i] ?? 0;
    let rough = 0;
    for (const [a, b] of [[-step, 0], [step, 0], [0, -step], [0, step]] as const) rough = Math.max(rough, Math.abs((t.heights[hIndex(t, r + a, c + b)] ?? h) - h));
    let out = 0;
    if (sea) {
      base.at(x, z);
      out = seaward(sea, x, z, base.outX, base.outZ, base.open);
    }
    spots.push({ x, z, e, h, rough, score: v.score, lx: v.lx, lz: v.lz, sea: out });
  }
  const marks: Placed[] = [];
  const width = t.ncols * t.cell;
  const depth = t.nrows * t.cell;
  for (const [n, kind] of scene.marks.entries()) {
    const M = MARKS[kind];
    const good: Array<{ s: (typeof spots)[number]; k: number }> = [];
    for (const s of spots) {
      if (s.e < from + M.r + 1) continue;
      // Whole footprint inside the fine ground
      const pad = M.r + M.blend * 0.6;
      if (s.x < t.minX + pad || s.z < t.minZ + pad || s.x > t.minX + width - pad || s.z > t.minZ + depth - pad) continue;
      if (clear.some((q) => !q.soft && Math.hypot(q.x - s.x, q.z - s.z) < q.r + M.r + 3)) continue;
      // What belongs in the water goes there, everything else stays dry
      if (sea && hasShore(sea) && (M.sea === 'in' ? s.h > sea.y - 1.4 || s.sea < 0.7 : M.sea === 'shore' ? s.sea < 0.55 || s.h > sea.y + 14 : s.h < sea.y + 1.2)) continue;
      let k = Math.min(s.score, 9) / 9;
      const gap = s.e - M.r;
      k *= gap < M.far ? 0.35 + 0.65 * Math.max(0, gap - from) / Math.max(1, M.far - from) : Math.max(0.15, 1 - (gap - M.far) / 95);
      // (in a cave the hall for it is cut into the rock)
      if (!scene.cave && !M.sea) k *= 1 / (1 + s.rough / (M.lift ? 22 : 11));
      // Spread along the stage
      for (const m of marks) k *= Math.min(1, 0.12 + Math.hypot(m.x - s.x, m.z - s.z) / 260);
      good.push({ s, k });
    }
    good.sort((a, b) => b.k - a.k);
    // The best place from which the land does not hide it
    let best: (typeof spots)[number] | null = null;
    const upAt = (x: number, z: number): number => {
      if (!M.grow || !sea) return 0;
      base.at(x, z);
      return Math.min(26, Math.max(0, base.h - sea.y - 3));
    };
    let most = -1;
    if (scene.cave) best = good[0]?.s ?? null;
    else for (const g of good.slice(0, 14)) {
      const m = sightM({ data: d, terrain: t }, { x: g.s.x, y: (M.sea === 'in' && sea ? sea.y : g.s.h) + (M.lift ?? 0), z: g.s.z, r: M.r, up: upAt(g.s.x, g.s.z) }, 260);
      if (m > most) [most, best] = [m, g.s];
      if (m >= 130) break;
    }
    if (!best) continue;
    const floor = scene.cave ? floorAt(d, index, best.x, best.z) : null;
    const y = (floor?.y ?? (sea && M.sea ? sea.y + (M.lift ?? 0) : best.h + (M.lift ?? 0))) - (M.lake ? 1.2 : 0);
    if (floor) for (let f = M.free ? 1 : 0.2; f < 0.95; f += 0.16) stampPad(t, { x: best.x + (floor.x - best.x) * f, z: best.z + (floor.z - best.z) * f, r: M.r * 0.86, blend: 9, y: floor.y });
    const quay = M.quay && sea && hasShore(sea);
    if (quay) {
      const l = Math.hypot(best.lx - best.x, best.lz - best.z) || 1;
      const [fx, fz] = [(best.lx - best.x) / l, (best.lz - best.z) / l];
      for (const a of [-0.72, -0.36, 0, 0.36, 0.72]) stampPad(t, { x: best.x + (fx * 0.42 + fz * a) * M.r, z: best.z + (fz * 0.42 - fx * a) * M.r, r: M.r * 0.42, blend: 5, y });
    } else if (!M.free && M.sea !== 'in') stampPad(t, { x: best.x, z: best.z, r: M.r, blend: M.blend, y });
    if (M.lake) {
      const l: Lake = { x: best.x, z: best.z, y: y - 0.2, r: M.lake * 0.82, k: seed % 7 + n };
      digLake(t, l);
      lakes.push(l);
    }
    marks.push({ kind, x: best.x, y: M.sea === 'in' && sea ? sea.y : M.free || quay ? y : terrainHeightAt(t, best.x, best.z), z: best.z, yaw: Math.atan2(best.lx - best.x, best.lz - best.z), r: M.r, seed: rng.int(1, 1e6), ...(M.grow && sea ? { up: upAt(best.x, best.z) } : {}) });
    clear.push({ x: best.x, z: best.z, r: M.r + 2 });
    glades(t, clear, views, best.x, best.z, M.r, y + (M.lift ?? 0) + 6);
  }
  const g = { t, d, index, sides, clear, lakes, flat: scene.cave !== undefined, ...(sea && hasShore(sea) ? { dryFrom: sea.y + 0.9 } : {}) };
  const overs = placeOvers(g, new Rng((seed ^ 0x0e12) >>> 0), scene.over ?? []);
  const props = placeProps(g, new Rng((seed ^ 0x9a0b) >>> 0), scene.along ?? []);
  const { towers, plots } = scene.town ? placeTowers(g, new Rng((seed ^ 0x70e4) >>> 0), scene.town) : { towers: [], plots: null };
  let cave: Scenery['cave'] = null;
  if (scene.cave) {
    const C = scene.cave;
    const road = makeRoadHit();
    const rooms: Room[] = marks.map((m) => {
      // Open toward the road, as high as what stands in it needs
      const far = index.nearest(m.x, m.z, 160, road) ? road.dist - road.width / 2 : m.r + 20;
      return { x: m.x, y: d.pos[road.i * 3 + 1] ?? m.y, z: m.z, r: Math.max(m.r + 7, far - 5), high: C.hall ?? C.high * 1.7 };
    });
    for (const p of props) rooms.push({ x: p.x, y: p.y, z: p.z, r: p.r + 3.4, high: Math.min(C.high, 5.4 + p.r * 1.15) });
    const roof = caveRoof(C, d, index, sides, rooms, seed);
    cave = { roof, hangs: placeHangs(scene.cave, roof, d, t, new Rng((seed ^ 0xca7e) >>> 0)) };
  }
  // Nobody sees the land outside a cave
  const outer: OuterLand = scene.cave ? { positions: new Float32Array(0), indices: new Uint32Array(0), edge: new Float32Array(0), rings: 0, around: 0 } : buildOuter(t, base, land, seed, sea);
  t.minH = Infinity;
  t.maxH = -Infinity;
  for (const h of t.heights) {
    if (h < t.minH) t.minH = h;
    if (h > t.maxH) t.maxH = h;
  }
  return { scene, outer, rivers, lakes, marks, props, overs, towers, plots, cave, sea, back, clear };
}

/** Inside a lake (with `pad` metres of shore)? */
export function inLake(lakes: readonly Lake[], x: number, z: number, pad: number): boolean {
  return lakes.some((l) => {
    const dx = x - l.x;
    const dz = z - l.z;
    return Math.hypot(dx, dz) < lakeRadius(l, Math.atan2(dz, dx)) + pad;
  });
}
