// What makes a road a street: lamps along it, traffic lights and zebra crossings, bins, planters and bollards on the pavement.
// All of it can be knocked over and none of it stops a car. Pure, seeded; streetsVisual.ts draws it.
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import { makeRoadHit } from './roadIndex';
import { sideEdge } from './sideRoads';
import type { StagePhysics } from './stagePhysics';
import { chunkAt, zoneAt } from './stageGen';
import { terrainHeightAt } from './terrain';

const S = CONFIG.streets;

export const STREET_THINGS = ['lamp', 'signal', 'bin', 'planter', 'bollard', 'bench'] as const;
export type StreetThing = (typeof STREET_THINGS)[number];

export interface StreetItem {
  kind: StreetThing;
  x: number;
  y: number;
  z: number;
  /** Local +Z looks at the road. */
  yaw: number;
  /** Stage sample it stands beside. */
  sample: number;
  seed: number;
}

export interface Streets {
  items: StreetItem[];
  /** Stage samples where a zebra crossing begins. */
  zebras: number[];
}

/** How a town dresses its streets. */
export interface StreetSpec {
  lampEvery: number;
  /** Light of the lamps. */
  lamp: number;
  zebras: number;
  /** Share of the places with a bin, a planter, a bench. */
  bits: number;
}

export function buildStreets(st: Pick<StagePhysics, 'data' | 'index' | 'sides' | 'terrain' | 'scenery'>): Streets {
  const spec = st.scenery.scene.street;
  const out: Streets = { items: [], zebras: [] };
  if (!spec) return out;
  const d = st.data;
  const rng = new Rng((d.params.def.seed ^ 0x57ee7) >>> 0);
  const hit = makeRoadHit();
  const ds = CONFIG.stage.sampleM;
  const open = (i: number, side: number): boolean => {
    const s = d.dist[i] ?? 0;
    return !zoneAt(d, s, 7) && !d.params.barriers.some((b) => s > b.from - 4 && s < b.to + 4 && (b.side === 'R' ? 1 : -1) === side);
  };
  const put = (kind: StreetThing, i: number, side: number, off: number, turn = 0): boolean => {
    if (!open(i, side)) return false;
    const k = i * 3;
    const h = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
    const [rx, rz] = [((d.right[k] ?? 0) / h) * side, ((d.right[k + 2] ?? 1) / h) * side];
    const o = (d.width[i] ?? 10) / 2 + off;
    const [x, z] = [(d.pos[k] ?? 0) + rx * o, (d.pos[k + 2] ?? 0) + rz * o];
    if (!st.index.nearest(x, z, 40, hit) || hit.dist - hit.width / 2 < off - 0.35 || sideEdge(st.sides, x, z, 20) < 2.2) return false;
    if (out.items.some((q) => Math.hypot(q.x - x, q.z - z) < (kind === q.kind && kind === 'bollard' ? 1.2 : 2.4))) return false;
    out.items.push({ kind, x, y: terrainHeightAt(st.terrain, x, z), z, yaw: Math.atan2(-rx, -rz) + turn, sample: i, seed: rng.float() });
    return true;
  };
  const start = d.startLineIndex;
  // Crossings on the straighter pieces, evenly spread
  const room = d.count / Math.max(1, spec.zebras);
  for (let q = 0; q < spec.zebras; q++) {
    for (let e = 0; e < 24; e++) {
      const i = Math.round(room * (q + 0.5) + (e % 2 ? -1 : 1) * Math.ceil(e / 2) * 7);
      if (i < 50 || i > d.count - 40 || Math.abs(i - start) * ds < 60) continue;
      const s = d.dist[i] ?? 0;
      const bend = Math.max(...[-6, 0, 6, 12].map((o) => Math.abs(d.curvature[Math.max(0, Math.min(d.count - 1, i + o))] ?? 0)));
      if (bend > 1 / 70 || d.chunkGround[chunkAt(d, s)] !== 'tarmac' || zoneAt(d, s, 20) || d.params.jumps.some((j) => Math.abs(s - j) < 45) || out.zebras.some((z) => Math.abs(z - i) * ds < 110)) continue;
      out.zebras.push(i);
      // (before the stripes, for the cars that come)
      for (const side of [-1, 1]) put('signal', i - 4, side, S.signalM);
      for (const side of [-1, 1]) for (const o of [-3, 5]) put('bollard', i + o, side, 1.1);
      break;
    }
  }
  const every = Math.max(4, Math.round(spec.lampEvery / ds));
  for (let i = 8, n = 0; i < d.count - 8; i += every, n++) put('lamp', i, n % 2 ? 1 : -1, S.lampM);
  for (let i = 12; i < d.count - 8; i += 9) for (const side of [-1, 1]) {
    if (!rng.chance(spec.bits)) continue;
    const r = rng.float();
    put(r < 0.36 ? 'bin' : r < 0.74 ? 'planter' : 'bench', i + rng.int(-3, 3), side, rng.range(...S.bitsM));
  }
  return out;
}
