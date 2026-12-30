// Dust, snow, lamps: point sprites have their size in screen pixels. This shared uniform follows the height of the
// picture, so a cloud covers the same part of it on a phone, on a big screen and after QUALITY: AUTO took pixels away.
import { CONFIG } from '../config';

const P = CONFIG.particles;

/** gl_PointSize = size in metres * this / depth. */
export const POINT_SCALE = { value: P.pointScale as number };

/** `height`: of the drawing buffer, in pixels. */
export function fitPoints(height: number): void {
  POINT_SCALE.value = (P.pointScale * Math.max(1, height)) / P.pointScaleAt;
}
