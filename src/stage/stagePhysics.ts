// Stage = generated data + every collider it needs, on one fixed body (Node-safe: no Three/DOM).
// stageVisual.ts builds the meshes from the same arrays.
import { COLLISION, CONFIG } from '../config';
import { RAPIER, type PhysicsWorld } from '../core/physics';
import { hashArrays } from '../core/rng';
import type { Pose } from '../car/vehicle';
import type { Ground } from '../types';
import { createGateSensors, type GateSensor } from './checkpoints';
import { placeBales, placeRocks, scatterTrees, treeHasCollider, type Box, type TreeSet } from './decoration';
import { buildRoadChunks, createRoadColliders, type RoadChunk } from './road';
import { makeRoadHit, RoadIndex } from './roadIndex';
import { generateStage, poseAtSample, type StageData } from './stageGen';
import type { StageParams } from './stages';
import { blendEdges, buildTerrain, createTerrainCollider, terrainHeightAt, type TerrainData } from './terrain';
import { eggSpot } from './eggs';
import { placeFar, placeLow, type Plants } from './flora';
import { placeEvents, type Events } from './events';
import { LandBase } from './land';
import { buildScenery, type Scenery } from './scenery';
import { sideEdge, buildSideRoad, stampSideRoads, type SideRoad } from './sideRoads';
import { buildGuard } from './guards';
import { buildFeatures, carveZones, type Features, inWater, zoneBlocks } from './features';
import { SIDE_ROADS } from './sideRoadTable';

export interface StagePhysics {
  data: StageData;
  index: RoadIndex;
  terrain: TerrainData;
  road: RoadChunk[];
  /** Alternative paths. */
  sides: SideRoad[];
  trees: TreeSet;
  /** Bushes, ferns, stones: soft or out of reach. */
  lowPlants: Plants;
  /** Woods on the hills. */
  farPlants: Plants;
  bales: Box[];
  rocks: Box[];
  /** Bridges, tunnels, water, boulders, villages. */
  features: Features;
  /** Hills, rivers, lakes and landmarks beyond the limit. */
  scenery: Scenery;
  /** Stands, flags, fences past the limit. */
  events: Events;
  gateSensors: GateSensor[];
  /** sensor collider handle -> gate index */
  gateByHandle: Map<number, number>;
  spawn: Pose;
  terrainHandle: number;
  /** Alternative paths. */
  sideHandles: number[];
  roadHandles: number[];
  /** Car pose on the road at gate g (respawn point after passing it). */
  respawnAtGate(g: number, out: Pose): Pose;
  /** Depth of water (0..1) for a car at this point: wades only. */
  waterAt(x: number, y: number, z: number): number;
  /** Down in the river bed under a bridge. */
  sunk(x: number, y: number, z: number): boolean;
  /** Hash of every generated buffer (determinism test). */
  hash(): number;
  dispose(): void;
}

/** Generate the stage data (no world needed). */
export function generateStageGeometry(params: StageParams): Omit<StagePhysics, 'gateSensors' | 'gateByHandle' | 'terrainHandle' | 'roadHandles' | 'sideHandles' | 'dispose'> {
  const data = generateStage(params);
  const index = new RoadIndex(data);
  const seed = params.def.seed;
  const land = new LandBase(data);
  const terrain = buildTerrain(data, index, seed, land);
  const { near, far } = blendEdges(terrain.cell);
  const sides = (params.sideRoads ?? SIDE_ROADS[params.def.id] ?? []).map((s) => buildSideRoad(data, index, s, near));
  stampSideRoads(terrain, index, sides, near, far);
  carveZones(terrain, data, index);
  const features = buildFeatures(data, index, terrain);
  const egg = eggSpot(params.def.id, sides);
  const scenery = buildScenery(terrain, data, index, sides, land, features, egg ? [egg] : []);
  const events = placeEvents({ data, terrain, features, scenery, index, sides });
  // Trees make room for stands, tents and flags
  for (const e of events.props) if (e.kind !== 'gantry') scenery.clear.push({ x: e.x, z: e.z, r: e.kind === 'stand' ? e.size / 2 + 5 : e.kind === 'feather' ? 3 : 6, soft: e.kind === 'feather' });
  // ... and do not stand in the way of those who watch
  for (const g of events.groups) {
    const yaw = g.people[0]?.yaw ?? 0;
    scenery.clear.push({ x: g.x, z: g.z, r: g.r + 1.5, soft: false });
    for (const ahead of [7, 12]) scenery.clear.push({ x: g.x + Math.sin(yaw) * ahead, z: g.z + Math.cos(yaw) * ahead, r: Math.max(4, g.r * 0.8), soft: true });
  }
  const road = buildRoadChunks(data);
  const trees = scatterTrees(data, index, terrain, seed, sides, features, scenery);
  const hit = makeRoadHit();
  // Houses, water, bridges, tunnels, landmarks and secrets keep their ground
  const taken = (trees: boolean) => (x: number, z: number): boolean => (scenery.sea !== null && terrainHeightAt(terrain, x, z) < scenery.sea.y + 0.7) || scenery.plots?.near(x, z, 1) || scenery.clear.some((c) => !c.house && (trees || !c.soft) && Math.abs(c.x - x) < c.r && Math.hypot(c.x - x, c.z - z) < c.r) || (index.nearest(x, z, 60, hit) ? zoneBlocks(features, hit.s, hit.dist - hit.width / 2, x, z) : features.houses.some((h) => Math.hypot(h.x - x, h.z - z) < Math.max(h.hx, h.hz) + 1.5));
  const clearOf = (x: number, z: number, m: number): boolean => (index.nearest(x, z, 60, hit) ? hit.dist - hit.width / 2 : 60) > m && sideEdge(sides, x, z, 20) > m;
  const lowPlants = placeLow(terrain, data, scenery, taken(false), clearOf);
  const farPlants = placeFar(terrain, data, scenery, taken(true), clearOf);
  const bales = placeBales(data, index);
  const rocks = placeRocks(data, index);
  const lift = CONFIG.gates.respawnLift;
  const spawn = poseAtSample(data, data.spawnIndex, CONFIG.stage.spawnLift, makePose());
  return {
    data,
    index,
    terrain,
    road,
    sides,
    trees,
    lowPlants,
    farPlants,
    bales,
    rocks,
    features,
    scenery,
    events,
    spawn,
    waterAt: (x, y, z) => {
      for (const w of features.waters) if (w.zone.kind === 'wade' && inWater(w, x, z, 0) && y < w.y + 1.1) return 1;
      return 0;
    },
    sunk: (x, y, z) => features.waters.some((w) => w.zone.kind === 'bridge' && inWater(w, x, z, 0) && y < w.y + 1.6),
    respawnAtGate: (g, out) => poseAtSample(data, data.gates[g] ?? data.spawnIndex, lift, out),
    hash: () =>
      hashArrays(
        data.pos,
        data.right,
        data.up,
        terrain.heights,
        ...road.map((r) => r.positions),
        ...road.map((r) => r.indices),
        ...sides.map((s) => s.chunk.positions),
        trees.pos,
        trees.scale,
      ),
  };
}

export function makePose(): Pose {
  return { pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 } };
}

export function buildStagePhysics(pw: PhysicsWorld, params: StageParams): StagePhysics {
  const g = generateStageGeometry(params);
  const world = pw.world;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const surface0 = params.surfaces[0]?.surface ?? 'gravel';
  const terrainCol = createTerrainCollider(world, g.terrain, body, COLLISION.world);
  // Beside the road: earth in the forest, sand in the desert, snow in the mountains.
  const wild: Ground = params.def.biome === 'desert' ? 'sand' : params.def.biome === 'snow' ? 'snow' : 'dirt';
  pw.surfaces.set(terrainCol.handle, CONFIG.grounds[wild].base, true, wild);
  const roadCols = createRoadColliders(world, g.road, body, COLLISION.world);
  roadCols.forEach((c, i) => pw.surfaces.set(c.handle, g.road[i]?.surface ?? surface0, false, g.road[i]?.ground));
  const sideCols = createRoadColliders(world, g.sides.map((s) => s.chunk), body, COLLISION.world);
  sideCols.forEach((c, i) => pw.surfaces.set(c.handle, g.sides[i]?.chunk.surface ?? surface0, false, g.sides[i]?.chunk.ground));
  // Tree trunks near the road: static cylinders.
  const T = CONFIG.trees;
  for (let i = 0; i < g.trees.count; i++) {
    if (!treeHasCollider(g.trees, i)) continue;
    const s = g.trees.scale[i] ?? 1;
    const hh = (T.trunkHeight * s) / 2;
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(hh, T.trunkRadius * s)
        .setTranslation(g.trees.pos[i * 3] ?? 0, (g.trees.pos[i * 3 + 1] ?? 0) + hh, g.trees.pos[i * 3 + 2] ?? 0)
        .setCollisionGroups(COLLISION.world),
      body,
    );
  }
  const X = g.features;
  // Rows first: their smooth face takes the car, the boxes stand just behind it
  const rows = [g.bales, g.rocks, X.rails, X.walls];
  const guard = buildGuard(rows, g.index);
  if (guard.indices.length) {
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(guard.positions, guard.indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.05).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(COLLISION.world),
      body,
    );
  }
  const boxes = [...rows.flat(), ...X.boulders, ...X.houses];
  for (const [i, b] of boxes.entries()) {
    const h = b.yaw / 2;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz)
        .setTranslation(b.x + (guard.shift[i * 2] ?? 0), b.y, b.z + (guard.shift[i * 2 + 1] ?? 0))
        .setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) })
        .setCollisionGroups(COLLISION.world),
      body,
    );
  }
  for (const l of X.lamps) {
    world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.12).setTranslation(l.x, l.y + 2, l.z).setCollisionGroups(COLLISION.world), body);
  }
  const gateSensors = createGateSensors(world, g.data, body);
  const gateByHandle = new Map<number, number>();
  for (const s of gateSensors) gateByHandle.set(s.handle, s.gate);
  const handles = [terrainCol.handle, ...roadCols.map((c) => c.handle), ...sideCols.map((c) => c.handle)];
  return {
    ...g,
    gateSensors,
    gateByHandle,
    terrainHandle: terrainCol.handle,
    sideHandles: sideCols.map((c) => c.handle),
    roadHandles: roadCols.map((c) => c.handle),
    dispose: () => {
      for (const h of handles) pw.surfaces.delete(h);
      world.removeRigidBody(body); // removes every collider attached to it
    },
  };
}
