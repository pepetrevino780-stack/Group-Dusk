// One entry per map: who it is, its road, what the sky does and what stands there. Everything else (length, medal
// times, rivals' pace) is measured and kept in tables; see NOTES "Maps" for how to add one.
import type { Biome, Ground } from '../../types';
import type { Leg } from '../course';
import type { Scene } from '../scenery';
import type { WeatherId } from '../weather';

export interface MapDef {
  /** Never changes: best times are kept under it. */
  id: string;
  name: string;
  /** One line for its card. */
  character: string;
  stars: 1 | 2 | 3 | 4 | 5;
  /** The road, leg by leg. Without it: one of the drawn flat-out roads (stages.ts FAST). */
  road?: readonly Leg[];
  /** Laps of a circuit. */
  laps?: number;
  /** What most of it is made of (default: by land). */
  ground?: Ground;
  widthM?: number;
  weather: WeatherId;
  /** Grip of the whole map; default: by its weather. (Set where the sky changed after times were driven.) */
  grip?: number;
  /** 0 dusk .. 1 darkest night. */
  night?: number;
  treeDensity?: number;
  /** Trees stand this close to the road edge (m). */
  treeClearM?: number;
  scene: Scene;
}

export interface LandMaps {
  biome: Biome;
  /** In Career order. */
  maps: readonly MapDef[];
}
