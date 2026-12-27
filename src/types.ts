// Shared types (CLAUDE.md section 5). Keep this file free of runtime imports.

export type CarId = 'comet' | 'vagn' | 'lucciola' | 'mule' | 'ferro' | 'blitz' | 'zero' | 'kaze';
export type PartId = 'engine' | 'turbo' | 'suspension' | 'tyres' | 'brakes' | 'chassis';
export type Surface = 'gravel' | 'tarmac' | 'snow';
export type TyreType = Surface;
/** What the wheels are really on. Tyres only know the three kinds in Surface; each of these belongs to one. */
export type Ground = 'tarmac' | 'gravel' | 'loose' | 'dirt' | 'sand' | 'mud' | 'snow' | 'ice';
export type Biome = 'forest' | 'desert' | 'snow';
export type Medal = 'none' | 'bronze' | 'silver' | 'gold' | 'author';
export type CameraMode = 'chase' | 'incar' | 'bumper';
export type DamagePart = 'hood' | 'doorL' | 'doorR' | 'bumperF' | 'bumperR';
export type PartState = 'ok' | 'hanging' | 'detached';
export type ChassisChoice = 'armour' | 'light';

export interface InputState {
  steer: number; // -1 (left) .. 1 (right), already smoothed
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  /** Nitro held. */
  boost?: boolean;
  resetPressed: boolean; // edge-triggered (true for one tick)
  cameraPressed: boolean;
}

export interface UpgradeLevels {
  engine: number;
  turbo: number;
  suspension: number;
  tyres: number;
  brakes: number;
  chassis: number;
} // each 0..5 (0 = stock)

export interface CarSetup {
  carId: CarId;
  upgrades: UpgradeLevels;
  chassisChoice: ChassisChoice;
  tyre: TyreType;
  look: CarLook;
  /** A rival: this body, but the numbers of the player's car (its model and upgrades) x `level`. */
  like?: { carId: CarId; upgrades: UpgradeLevels; chassisChoice: ChassisChoice; level: number };
}

export type KitSlot = 'flares' | 'front' | 'skirts' | 'rear' | 'wing' | 'hood' | 'lights' | 'roof';
/** Bolt-on body parts (car/kit.ts); a missing slot is stock. */
export type CarKit = Partial<Record<KitSlot, string>>;

export interface CarLook {
  primary: string; // '#rrggbb'
  secondary: string; // '#rrggbb'
  finish: 'gloss' | 'matte' | 'metallic' | 'pearl' | 'chrome';
  rimId: string;
  rimColor: string;
  rimScale: 0.95 | 1 | 1.05;
  tint: 0 | 1 | 2 | 3;
  decalIds: string[];
  raceNumber: number; // 0..99
  liveryId: string | null;
  kit?: CarKit;
}

export interface StageDef {
  id: string; // 'forest-01' | 'daily-20261213' | ...
  seed: number; // uint32
  biome: Biome;
  kind: 'point' | 'loop';
  laps: number; // 1 for point stages
  lengthM: number;
  tier: 1 | 2 | 3;
  medalTimesMs: { bronze: number; silver: number; gold: number; author: number };
}

export type PaceExtra = 'crest' | 'jump' | 'narrows' | 'dontCut' | 'long' | 'tightens' | 'opens' | 'bridge' | 'tunnel' | 'water';

export interface PaceNote {
  distanceM: number; // along centerline where the corner starts
  dir: 'L' | 'R' | 'S'; // S = straight / crest / jump only
  severity: 1 | 2 | 3 | 4 | 5 | 6; // 1 hairpin .. 6 flat out
  extras: PaceExtra[];
}

export const CAR_IDS: readonly CarId[] = ['comet', 'vagn', 'lucciola', 'mule', 'ferro', 'blitz', 'zero', 'kaze'];
export const PART_IDS: readonly PartId[] = ['engine', 'turbo', 'suspension', 'tyres', 'brakes', 'chassis'];
export const SURFACES: readonly Surface[] = ['gravel', 'tarmac', 'snow'];
export const DAMAGE_PARTS: readonly DamagePart[] = ['hood', 'doorL', 'doorR', 'bumperF', 'bumperR'];
export const MEDALS: readonly Medal[] = ['none', 'bronze', 'silver', 'gold', 'author'];
export const CAMERA_MODES: readonly CameraMode[] = ['chase', 'incar', 'bumper'];
