// Hidden finds: nine odd little scenes, each beside an alternative path. Drive up to one to collect
// it. They are never on the map. Pure data and placement.
import { CONFIG } from '../config';
import type { SideRoad } from './sideRoads';

export type EggKind = 'ufo' | 'bear' | 'duck' | 'cactus' | 'dino' | 'rocket' | 'snowman' | 'yeti' | 'penguins';

export interface EggDef {
  kind: EggKind;
  name: string;
  /** Which alternative path of the stage, and how far along it (0..1). */
  path: number;
  at: number;
}

export const EGGS: Readonly<Record<string, EggDef>> = {
  'forest-02': { kind: 'ufo', name: 'THE MOO-F-O', path: 1, at: 0.7 },
  'forest-03': { kind: 'bear', name: 'CO-DRIVER BEAR', path: 1, at: 0.66 },
  'forest-04': { kind: 'duck', name: 'THE BIG DUCK', path: 2, at: 0.7 },
  'desert-01': { kind: 'cactus', name: 'SPIKE UNPLUGGED', path: 1, at: 0.66 },
  'desert-02': { kind: 'dino', name: 'OLD BONES', path: 1, at: 0.68 },
  'desert-04': { kind: 'rocket', name: 'WRONG PLANET', path: 2, at: 0.66 },
  'snow-01': { kind: 'snowman', name: 'SNOW DRIVER', path: 1, at: 0.66 },
  'snow-03': { kind: 'yeti', name: 'YETI ON A BREAK', path: 1, at: 0.68 },
  'snow-04': { kind: 'penguins', name: 'PENGUIN DISCO', path: 1, at: 0.66 },
};

export const EGG_COUNT = Object.keys(EGGS).length;

export interface EggSpot {
  def: EggDef;
  x: number;
  z: number;
  /** Direction toward the path (radians about +Y, 0 = +X). */
  yaw: number;
}

export function eggSpot(stageId: string, sides: readonly SideRoad[]): EggSpot | null {
  const def = EGGS[stageId];
  const s = def ? sides[Math.min(def.path, sides.length - 1)] : undefined;
  if (!def || !s) return null;
  const l = s.line;
  const i = Math.round(def.at * (l.count - 1));
  // Beyond the path as seen from the main road; short cuts: on their right.
  const side = s.def.kind === 'loop' ? Math.sign(s.def.bulge ?? 1) : 1;
  const off = side * ((l.width[i] ?? 7) / 2 + CONFIG.eggs.offM);
  const rx = l.right[i * 3] ?? 0;
  const rz = l.right[i * 3 + 2] ?? 1;
  return { def, x: (l.pos[i * 3] ?? 0) + rx * off, z: (l.pos[i * 3 + 2] ?? 0) + rz * off, yaw: Math.atan2(rz * side, -rx * side) };
}

export interface EggState {
  eggs: string[];
}

/** Marks a find. Returns the coins it pays (0 = already found). */
export function collectEgg(s: EggState, stageId: string): number {
  if (!EGGS[stageId] || s.eggs.includes(stageId)) return 0;
  s.eggs.push(stageId);
  return CONFIG.eggs.coins + (s.eggs.length >= EGG_COUNT ? CONFIG.eggs.allCoins : 0);
}
