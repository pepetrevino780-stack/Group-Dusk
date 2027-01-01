// The second and third level of a place, after its landmarks: groups of old stones, wagons, igloos beside the
// road, and things that reach right over it (gates, natural arches, bridges). A map says in which part of its
// road what stands; the parts it leaves out stay wild. Pure, seeded; models/wayside.ts builds them.
// Nothing here can be touched: feet and groups stand past the track limit.
import { CONFIG } from '../config';
import type { Rng } from '../core/rng';
import { freeFrom, stampPad, type Lake } from './land';
import { lakeRadius } from './land';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { Clear } from './scenery';
import { sideEdge, type SideRoad } from './sideRoads';
import { sampleAtDist, zoneAt, type StageData } from './stageGen';
import { hIndex, terrainHeightAt, type TerrainData } from './terrain';

/** Radius of the ground each group needs (m). */
export const PROPS = {
  // old stones in the jungle
  stela: 2.6, idol: 3, stairs: 5.5, wallRuin: 6, columns: 5, brazierPair: 3, archRuin: 6, headSmall: 4.6, dig: 6, bigRoot: 5, fallenLog: 6, mossRock: 5, hutLeaf: 5, flowersBig: 4,
  // the desert
  obelisk: 3, colRow: 6.5, sandWall: 6, pots: 2.6, statueSit: 4.6, camel: 4, westHouse: 6, wagonBit: 4, barrelBit: 2.6, windmill: 4.6, tankTower: 4, corral: 6.5, skull: 3.4, minecart: 4.6, poles: 6, tentRow: 5.5, redRock: 6, cactusPatch: 5,
  // the far north
  iceShards: 5, iglooBit: 5, cabinSnow: 6, sledBit: 3.4, snowman: 2.4, flagLine: 6, lanternPost: 2, bearSmall: 4.6, iceBlockWall: 6, snowDriftRock: 5, baseBox: 5.5, fishRack: 3.6, frozenTree: 3.6,
  // streets
  lampPair: 4, lampNeon: 1.6, carsParked: 7, busStop: 6, billboard: 4.8, vendRow: 3.4, neonShop: 6.4, containers: 6.8, forklift: 3.8, pipeRack: 7, silos: 5.6, smokeStack: 5.6, oldHouse: 6, marketStalls: 6, statueCity: 2.6, treeTubs: 5, palmPlanter: 2.4, subway: 4, scaffold: 6, digger: 5.4, roadWorks: 5, mixer: 4.4, towerRest: 6.4, cityBlock: 7.2, hallSmall: 7.6, truck: 6,
  // under the ground
  crystalsBlue: 4.6, crystalsPink: 4.6, shrooms: 5, dripPair: 4, poolGlow: 4.4, mineProps: 5.4, cartTrack: 5.4, drill: 5, crates: 3.4, metroWagon: 7.4, tilePanel: 6, signalRed: 1.4, brickNiche: 5.4, lavaPool: 4.6, basaltRow: 5, lockers: 5, generator: 4.4, fanWall: 4, pipeStack: 5, grate: 4.4, valves: 3.4, tankBright: 2.6, consoles: 4.6, labWall: 6, caveRocks: 5, caveLamp: 1.6, torchRing: 3.4,
  // fire
  lavaCrack: 4.6, steamVent: 4.4, sulfurPool: 4, glassShards: 3.6, charTrunks: 5, lavaBomb: 4, sensorMast: 2.4, labCrates: 4, labHut: 4.4,
  // savanna
  termites: 4, boulderPile: 4, hutPair: 6.4, thornFence: 5, clayPots: 3.8, jeepStop: 3.2, lookoutPost: 3.2, grazers: 6, giraffePair: 5, elephantPair: 5.6, aloes: 5, marketStall: 5, baobabOne: 5, rockFin: 5, dryLogs: 4,
  // by the sea
  palmTrio: 5, parasols: 5, boatShore: 4.6, surfRack: 3.4, beachHut: 6.4, netRack: 3.4, crabPots: 3, whiteHouse: 6.4, iceCream: 3.2, seaRocks: 5, lifeguard: 3.4, anchorBit: 2.4, buoys: 3, hedgeFlowers: 5, watchTower: 3.4,
} as const;
export type PropKind = keyof typeof PROPS;

/** Things that reach over the road. Height of the opening over its middle (m). */
export const OVERS = {
  templeGate: 11, rootArch: 12, ropeBridge: 13, ruinArch: 11, logGantry: 10,
  rockArch: 13, trestle: 12, sandGate: 12, bones: 12, wireLine: 10,
  iceSpan: 12, snowPines: 11, cableLine: 13, lampString: 9.5,
  flyover: 11, skybridge: 13, monorail: 11.4, signGantry: 9.6, neonArch: 12, pipeBridge: 10.6, oldBridge: 10.5, craneBeam: 11, scaffoldGate: 10,
  timberFrame: 11, concreteRing: 11.6, brickArch: 11.4, crystalArch: 12, dripArch: 11.6, chainBridge: 11.8, pipeCross: 11, steelFrame: 10.4, labRing: 11.8, lavaFall: 12,
  cliffArch: 12, palmGate: 12, sailRope: 10, coastViaduct: 11.6, dockCrane: 11,
  basaltArch: 12, glassGate: 9, ribArch: 11, pipeGantry: 11, branchGate: 11, redArch: 12, clothLine: 9, driftArch: 11, hangBridge: 12, treeRoof: 11.4,
} as const;
export type OverKind = keyof typeof OVERS;

/** A part of the road (shares of its length) and what stands along it. */
export interface Section {
  from: number;
  to: number;
  props: readonly PropKind[];
  /** Metres between two groups (default 60). */
  every?: number;
  side?: 'L' | 'R';
}

export interface Over {
  /** Share of the road's length. */
  at: number;
  kind: OverKind;
}

export interface PlacedProp {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  /** Local +Z looks at the road. */
  yaw: number;
  r: number;
  seed: number;
  /** Metre of the road it stands beside, for drawing neighbours as one. */
  s: number;
}

export interface PlacedOver {
  kind: OverKind;
  x: number;
  y: number;
  z: number;
  /** Local +Z runs along the road, +X to its left. */
  yaw: number;
  /** Middle of the road to a foot (m). */
  half: number;
  /** Ground at the feet, left (+X) and right (-X), against y. */
  feet: readonly [number, number];
  seed: number;
}

interface Ground {
  t: TerrainData;
  d: StageData;
  index: RoadIndex;
  sides: readonly SideRoad[];
  clear: Clear[];
  lakes: readonly Lake[];
  /** Level with the road, cut into the rock where needed (caves). */
  flat?: boolean;
  /** By the sea: nothing below this height. */
  dryFrom?: number;
}

const hit = makeRoadHit();
const edgeAt = (g: Ground, x: number, z: number): number => Math.min(g.index.nearest(x, z, 70, hit) ? hit.dist - hit.width / 2 : 70, sideEdge(g.sides, x, z, 60));
const wetOrLake = (g: Ground, x: number, z: number, r: number): boolean => {
  const i = hIndex(g.t, Math.round((z - g.t.minZ) / g.t.cell), Math.round((x - g.t.minX) / g.t.cell));
  if (g.dryFrom !== undefined && (g.t.heights[i] ?? 0) < g.dryFrom) return true;
  return (g.dryFrom === undefined && (g.t.wet[i] ?? 0) > 0.35) || g.lakes.some((l) => Math.hypot(x - l.x, z - l.z) < lakeRadius(l, Math.atan2(z - l.z, x - l.x)) + r);
};

/** Point `off` metres beyond the edge of the road at s, seen from the road. */
function beside(d: StageData, s: number, side: number, off: number): { x: number; z: number; y: number; yaw: number } {
  const i = sampleAtDist(d, s) * 3;
  const l = Math.hypot(d.right[i] ?? 0, d.right[i + 2] ?? 1) || 1;
  const [rx, rz] = [((d.right[i] ?? 0) / l) * side, ((d.right[i + 2] ?? 1) / l) * side];
  const o = (d.width[i / 3] ?? 10) / 2 + off;
  return { x: (d.pos[i] ?? 0) + rx * o, z: (d.pos[i + 2] ?? 0) + rz * o, y: d.pos[i + 1] ?? 0, yaw: Math.atan2(-rx, -rz) };
}

export function placeOvers(g: Ground, rng: Rng, list: readonly Over[]): PlacedOver[] {
  const { d, t } = g;
  const out: PlacedOver[] = [];
  const off = freeFrom(t.cell) + 2.2;
  for (const o of list) {
    const seed = rng.int(1, 1e6);
    // The nearest place to the wish where the road is straight enough and both feet find ground
    for (let q = 0; q < 60; q++) {
      const s = o.at * d.lengthM + (q % 2 ? -1 : 1) * Math.ceil(q / 2) * 7;
      if (s < 110 || s > d.lengthM - 80) continue;
      const i = sampleAtDist(d, s);
      const z = zoneAt(d, s, 16);
      if (z && z.kind !== 'dust') continue;
      if (Math.abs(d.curvature[i] ?? 0) > 1 / 75 || d.params.jumps.some((j) => s > j - 12 && s < j + 60)) continue;
      const [a, b] = [beside(d, s, -1, off), beside(d, s, 1, off)];
      if ([a, b].some((p) => edgeAt(g, p.x, p.z) < off - 1 || g.clear.some((c) => !c.soft && Math.hypot(c.x - p.x, c.z - p.z) < c.r + 3) || wetOrLake(g, p.x, p.z, 4))) continue;
      const [ya, yb] = [terrainHeightAt(t, a.x, a.z), terrainHeightAt(t, b.x, b.z)];
      if (Math.max(Math.abs(ya - a.y), Math.abs(yb - b.y)) > 7) continue;
      if (out.some((p) => Math.hypot(p.x - (a.x + b.x) / 2, p.z - (a.z + b.z) / 2) < 90)) continue;
      out.push({ kind: o.kind, x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2, yaw: Math.atan2(d.tan[i * 3] ?? 1, d.tan[i * 3 + 2] ?? 0), half: Math.hypot(a.x - b.x, a.z - b.z) / 2, feet: [ya - a.y, yb - a.y], seed });
      for (const p of [a, b]) g.clear.push({ x: p.x, z: p.z, r: 4.5 });
      break;
    }
  }
  return out;
}

export function placeProps(g: Ground, rng: Rng, sections: readonly Section[]): PlacedProp[] {
  const { d, t } = g;
  const out: PlacedProp[] = [];
  const from = g.flat ? CONFIG.boundary.resetM + 1.2 : freeFrom(t.cell);
  let last: PropKind | undefined;
  let side = rng.chance(0.5) ? 1 : -1;
  for (const c of sections) {
    const every = c.every ?? 60;
    for (let s = c.from * d.lengthM + every * rng.range(0.1, 0.6); s < c.to * d.lengthM; s += every * rng.range(0.62, 1.3)) {
      const pick = c.props.filter((k) => k !== last);
      const kind = rng.pick(pick.length ? pick : c.props);
      const r = PROPS[kind];
      const seed = rng.int(1, 1e6);
      const tries = g.flat ? [rng.range(0, 0.8), rng.range(0, 2), rng.range(0, 4)] : [rng.range(0.5, 7), rng.range(0.5, 12), rng.range(6, 16)];
      side = c.side ? (c.side === 'L' ? -1 : 1) : rng.chance(0.72) ? -side : side;
      if (s < 90 || s > d.lengthM - 70) continue;
      const z = zoneAt(d, s, 8);
      if (z && z.kind !== 'dust') continue;
      for (const e of tries) {
        const p = beside(d, s, side, from + r + e);
        if (edgeAt(g, p.x, p.z) < from + r - 0.5 || p.x < t.minX + r + 8 || p.z < t.minZ + r + 8 || p.x > t.minX + t.ncols * t.cell - r - 8 || p.z > t.minZ + t.nrows * t.cell - r - 8) continue;
        if (g.clear.some((q) => !q.soft && Math.hypot(q.x - p.x, q.z - p.z) < q.r + r) || wetOrLake(g, p.x, p.z, r)) continue;
        let [lo, hi, sum] = [Infinity, -Infinity, 0];
        for (let a = 0; a < 8; a++) {
          const h = terrainHeightAt(t, p.x + Math.cos(a * 0.785) * r, p.z + Math.sin(a * 0.785) * r);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
          sum += h / 8;
        }
        if (g.flat) sum = p.y;
        else if (hi - lo > r * 1.15) continue;
        // A little ledge of its own
        if (!g.flat) stampPad(t, { x: p.x, z: p.z, r: r * 0.85, blend: r * 0.7 + 2, y: sum });
        out.push({ kind, x: p.x, y: terrainHeightAt(t, p.x, p.z), z: p.z, yaw: p.yaw + rng.signed() * 0.35, r, seed, s });
        g.clear.push({ x: p.x, z: p.z, r: r + 0.6 });
        // Nothing big between it and the road
        const n = beside(d, s, side, from + 1);
        g.clear.push({ x: (p.x + n.x) / 2, z: (p.z + n.z) / 2, r: r * 0.8 + 2, soft: true });
        last = kind;
        break;
      }
    }
  }
  return out;
}
