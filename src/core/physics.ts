// Rapier bootstrap. RAPIER.init() MUST resolve before any other RAPIER.* call.
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config';
import type { Ground, Surface } from '../types';

let initPromise: Promise<void> | null = null;

export function initRapier(): Promise<void> {
  if (!initPromise) initPromise = RAPIER.init();
  return initPromise;
}

export interface PhysicsWorld {
  world: RAPIER.World;
  eventQueue: RAPIER.EventQueue;
  surfaces: SurfaceRegistry;
}

export function createPhysicsWorld(): PhysicsWorld {
  const world = new RAPIER.World({ x: 0, y: CONFIG.physics.gravity, z: 0 });
  world.timestep = CONFIG.physics.step;
  const eventQueue = new RAPIER.EventQueue(true);
  return { world, eventQueue, surfaces: new SurfaceRegistry() };
}

export interface SurfaceInfo {
  surface: Surface;
  ground: Ground;
  /** Extra grip multiplier (off-road terrain = CONFIG.handling.offroadGripMul). */
  mul: number;
  offroad: boolean;
}

const DEFAULT_SURFACE: SurfaceInfo = { surface: 'gravel', ground: 'gravel', mul: 1, offroad: false };

/** collider handle -> surface, filled by the stage builder, read by the vehicle. */
export class SurfaceRegistry {
  private readonly map = new Map<number, SurfaceInfo>();

  set(handle: number, surface: Surface, offroad = false, ground: Ground = surface): void {
    this.map.set(handle, { surface, ground, offroad, mul: offroad ? CONFIG.handling.offroadGripMul : 1 });
  }
  get(handle: number): SurfaceInfo {
    return this.map.get(handle) ?? DEFAULT_SURFACE;
  }
  delete(handle: number): void {
    this.map.delete(handle);
  }
  clear(): void {
    this.map.clear();
  }
}

export { RAPIER };
