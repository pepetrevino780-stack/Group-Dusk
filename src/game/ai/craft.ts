// Racecraft of a rival: when to burn nitro (pure numbers). The rules a good player follows: off the line, out of
// slow corners, to pass, to hold a place, and everything that is left on the last stretch.
import { CONFIG } from '../../config';

const K = CONFIG.craft;

export interface NitroView {
  /** Tank 0..1, and whether it is burning now. */
  tank: number;
  burning: boolean;
  speed: number;
  /** His car's top speed without nitro. */
  vmax: number;
  /** Seconds since GO. */
  t: number;
  /** Seconds at this speed until he has to be slower again. */
  freeS: number;
  /** Metres to the next car in front and behind (Infinity: nobody). */
  ahead: number;
  behind: number;
  /** Metres behind the leader (0 = leading). */
  toLeader: number;
  toFinishM: number;
  /** Stuck behind somebody. */
  blocked: boolean;
  /** 0..1. */
  aggression: number;
  /** Greta: keeps it for the end. Juno: goes now. */
  saving: boolean;
  burst: boolean;
}

export function wantsNitro(v: NitroView): boolean {
  if (v.blocked || v.tank <= CONFIG.nitro.minToStart * 0.5) return false;
  if (v.burning) return v.freeS > K.keepS;
  if (v.tank < K.leastTank || v.freeS < K.needS) return false;
  if (v.burst || v.toFinishM < K.lastM) return true;
  // How full it has to be: the better the reason, the less
  let need: number = K.full;
  if (v.t > K.launchS[0] && v.t < K.launchS[1]) need = 0.3;
  if (v.speed < v.vmax * K.exitBelow && v.freeS > K.exitFreeS) need = Math.min(need, K.exit);
  if (v.ahead < K.attackM) need = Math.min(need, K.attack);
  if (v.behind < K.defendM) need = Math.min(need, K.defend);
  if (v.toLeader > K.chaseM) need = Math.min(need, K.chase);
  if (v.saving) need = Math.max(need, K.saving);
  return v.tank > need - (v.aggression - 0.5) * K.eager;
}
