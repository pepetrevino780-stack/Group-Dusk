import type { Kit } from '../kit';
import type { GroundAt } from '../marks';

/** Returns false when the kind is not one of its own. */
export function coastProp(_k: Kit, _kind: string, _r: number, _gy: GroundAt): boolean {
  return false;
}
export function coastOver(_k: Kit, _kind: string, _half: number, _feet: readonly [number, number]): boolean {
  return false;
}
