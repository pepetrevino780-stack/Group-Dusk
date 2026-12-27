// How hard Career rivals race, following the player's results (pure).
import { CONFIG } from '../config';

const F = CONFIG.field;

/** The player's form after a Career race: a win makes the rivals a step faster (an easy win two), a place in
 *  the lower half a step slower. wonBy: seconds to the next car home. */
export function nextForm(form: number, place: number, cars: number, wonBy = 0): number {
  const step = cars < 2 ? 0 : place === 1 ? (wonBy >= F.form.easyWinS ? 2 : 1) : place > Math.max(2, cars / 2) ? -1 : 0;
  return Math.max(F.form.min, Math.min(F.form.max, form + step));
}
