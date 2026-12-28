// Achievements (CLAUDE.md section 13.8). Pure: no Three.js / DOM.
// Defined in data: id, name, description, hidden, rare, reward and a check function. The App
// calls evaluateAchievements() on game events (stage finish, menu / garage / shop changes,
// photo saved, replay watched); never while a stage is being driven. Unlocks are permanent
// (ids in SaveData.achievements) and pay their coin reward once. happytime() is reserved for
// rare ones (the App calls it when evaluate reports a rare unlock).
import { CONFIG } from '../config';
import type { SaveData } from '../core/save';
import { CAR_IDS, PART_IDS, type Biome, type CarId, type Medal } from '../types';
import { BIOMES, CAREER_IDS, LOOP_IDS, careerStages } from '../stage/stages';
import { addCoins } from './economy';
import { MEDAL_RANK } from './medals';
import { medalPoints } from './progression';
import { ladderComplete } from './challenge';
import { LEGEND_REWARD, winCount } from './career';
import type { AppliedResult, GameMode } from './results';
import type { RunStats } from './runStats';

const A = CONFIG.achievements;

export type AchEvent = 'finish' | 'menu' | 'photo' | 'replay';

/** What a finished run reports (only for the 'finish' event). */
export interface FinishInfo {
  mode: GameMode;
  stageId: string;
  biome: Biome;
  tier: number;
  tutorial: boolean;
  testDrive: boolean;
  carId: CarId;
  medal: Medal;
  /** Restarts of this stage before the finish. */
  restarts: number;
  run: RunStats;
  /** What the finish did to the save (null for a test drive). */
  result: AppliedResult | null;
}

export interface AchContext {
  event: AchEvent;
  save: SaveData;
  finish: FinishInfo | null;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  /** Shown as "???" until unlocked. */
  hidden: boolean;
  /** Rare: the unlock calls platform.happytime(). */
  rare: boolean;
  reward: number;
  check: (c: AchContext) => boolean;
}

// ---------------------------------------------------------------- helpers

const rank = (m: Medal | undefined): number => MEDAL_RANK[m ?? 'none'];
const hasMedal = (s: SaveData, id: string, min: Medal): boolean => rank(s.medals[id]) >= MEDAL_RANK[min];
const anyMedal = (s: SaveData, min: Medal): boolean => [...CAREER_IDS, ...LOOP_IDS].some((id) => hasMedal(s, id, min));
const biomeGold = (s: SaveData, b: Biome): boolean => careerStages(b).every((p) => hasMedal(s, p.def.id, 'gold'));
const setups = (s: SaveData) => CAR_IDS.map((c) => s.setups[c]);
const maxPart = (s: SaveData): number => Math.max(0, ...setups(s).flatMap((st) => PART_IDS.map((p) => st.upgrades[p])));

/** A finished run that counts (not a garage test drive). */
const fin = (c: AchContext): FinishInfo | null => (c.event === 'finish' && c.finish && !c.finish.testDrive ? c.finish : null);
const run = (c: AchContext): RunStats | null => fin(c)?.run ?? null;

// ---------------------------------------------------------------- the list

const def = (
  id: string,
  name: string,
  desc: string,
  reward: number,
  check: (c: AchContext) => boolean,
  opts: { hidden?: boolean; rare?: boolean } = {},
): AchievementDef => ({ id, name, desc, reward, check, hidden: opts.hidden ?? false, rare: opts.rare ?? false });

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // --- progress and medals
  def('first_finish', 'Off the Line', 'Finish any stage.', 50, (c) => fin(c) !== null),
  def('tutorial', 'Lesson Learned', 'Finish Pinewood Sprint.', 50, (c) => fin(c)?.stageId === 'forest-01'),
  def('first_silver', 'Second Best', 'Earn a silver medal.', 75, (c) => anyMedal(c.save, 'silver')),
  def('first_gold', 'Golden Hour', 'Earn a gold medal.', 150, (c) => anyMedal(c.save, 'gold')),
  def('first_author', 'Dusk Master', 'Win a crowned gold medal.', 500, (c) => anyMedal(c.save, 'author'), { rare: true }),
  def('medals_20', 'Medal Rack', 'Collect 20 medals.', 150, (c) => medalPoints(c.save.medals) >= A.medalsSome),
  def('medals_40', 'Trophy Wall', 'Collect 40 medals.', 300, (c) => medalPoints(c.save.medals) >= A.medalsMany),
  def('forest_gold', 'Forest Ranger', 'Gold or better on every forest stage.', 250, (c) => biomeGold(c.save, 'forest')),
  def('desert_gold', 'Sand Sovereign', 'Gold or better on every desert stage.', 250, (c) => biomeGold(c.save, 'desert')),
  def('snow_gold', 'Ice Crown', 'Gold or better on every snow stage.', 250, (c) => biomeGold(c.save, 'snow')),
  def('career_all', 'Full Itinerary', `Earn a medal on all ${CAREER_IDS.length} career stages.`, 400, (c) => CAREER_IDS.every((id) => hasMedal(c.save, id, 'bronze'))),
  def('career_gold', 'Golden Season', `Gold or better on all ${CAREER_IDS.length} career stages.`, 1000, (c) => BIOMES.every((b) => biomeGold(c.save, b)), { rare: true }),
  def('hard_1', 'No Mercy', 'Win a Career race on Hard.', 150, (c) => winCount(c.save.career, 'hard') >= 1),
  def('legend', 'Legend of the Rally', 'Win every Career race on Hard.', 2000, (c) => c.save.career.claimed.includes(LEGEND_REWARD), { rare: true }),
  def('summit', 'Night Shift', 'Finish Summit Night.', 200, (c) => fin(c)?.stageId === 'snow-04' || hasMedal(c.save, 'snow-04', 'bronze')),
  def('loops_all', 'Ring Collector', 'Earn a medal on every circuit.', 300, (c) => LOOP_IDS.every((id) => hasMedal(c.save, id, 'bronze'))),
  def('lap_record', 'Lap Record', 'Set a best lap on a circuit.', 75, (c) => fin(c)?.result?.lapImproved === true),
  def('persistence', 'Never Give Up', `Finish a stage after ${A.restarts}+ restarts.`, 100, (c) => (fin(c)?.restarts ?? 0) >= A.restarts),

  // --- cars, upgrades, looks, coins
  def('car_2', 'Second Set of Keys', 'Own two cars.', 100, (c) => c.save.ownedCars.length >= 2),
  def('car_all', 'Full Garage', 'Own every car.', 1000, (c) => CAR_IDS.every((id) => c.save.ownedCars.includes(id)), { rare: true }),
  def('upgrade_1', 'Spanner Work', 'Buy an upgrade.', 50, (c) => maxPart(c.save) >= 1),
  def('upgrade_max', 'Maxed Out', 'Take one part to level 5.', 200, (c) => maxPart(c.save) >= 5),
  def('upgrade_full', 'Fully Built', 'All six parts at level 5 on one car.', 750, (c) => setups(c.save).some((st) => PART_IDS.every((p) => st.upgrades[p] >= 5)), {
    rare: true,
  }),
  def('shop_1', 'First Purchase', 'Get an item from the shop.', 50, (c) => c.save.shop.owned.length >= 1),
  def('shop_10', 'Collector', 'Own 10 shop items.', 250, (c) => c.save.shop.owned.length >= A.shopItems),
  def('livery', 'Poster Car', 'Put a livery on a car.', 75, (c) => setups(c.save).some((st) => st.look.liveryId !== null)),
  def('decals', 'Sticker Bomb', 'Fill every decal slot on one car.', 75, (c) => setups(c.save).some((st) => st.look.decalIds.length >= CONFIG.shop.maxDecals)),
  def('coins_10k', 'Rainy Day Fund', `Hold ${A.coinsHeld.toLocaleString('en-US')} coins.`, 200, (c) => c.save.coins >= A.coinsHeld),

  // --- daily
  def('daily_record', 'Daily Driver', 'Finish a Daily Record.', 75, (c) => fin(c)?.mode === 'dailyRecord'),
  def('daily_rally', 'Three-Stage Day', 'Complete a Daily Rally.', 150, (c) => fin(c)?.result?.rallyDone === true),
  def('streak_3', 'Regular', 'Play the Daily Record on 3 days.', 100, (c) => c.save.daily.streak >= 3),
  def('streak_7', 'Creature of Habit', 'Play the Daily Record on 7 days.', 600, (c) => c.save.daily.streak >= 7, { rare: true }),

  // --- challenge
  def('challenge_win', 'Rival Beaten', 'Win a Challenge race.', 75, (c) => c.save.challenge.won.length >= 1),
  def('tier_1', 'Club Champion', 'Complete Challenge tier 1.', 150, (c) => c.save.challenge.tier >= 2),
  def('tier_3', 'Halfway Up', 'Complete Challenge tier 3.', 300, (c) => c.save.challenge.tier >= 4),
  def('tier_5', 'Ladder Legend', 'Complete the whole Challenge ladder.', 1000, (c) => ladderComplete(c.save.challenge), { rare: true }),

  // --- driving (one finished run)
  def('big_air', 'Big Air', `Fly for ${A.bigAirS} s in one jump.`, 100, (c) => (run(c)?.longestAirS ?? 0) >= A.bigAirS),
  def('frequent_flyer', 'Frequent Flyer', `${A.flyerJumps} big jumps in one stage.`, 100, (c) => (run(c)?.bigJumps ?? 0) >= A.flyerJumps),
  def('ton', 'Ton Up', `Reach ${A.tonKmh} km/h.`, 75, (c) => (run(c)?.topSpeedKmh ?? 0) >= A.tonKmh),
  def('vmax', 'Terminal Velocity', `Reach ${A.vmaxKmh} km/h.`, 200, (c) => (run(c)?.topSpeedKmh ?? 0) >= A.vmaxKmh),
  def('showroom', 'Showroom Fresh', 'Finish a ★★★ stage without a damaging hit.', 150, (c) => {
    const f = fin(c);
    return f !== null && f.tier >= 3 && f.run.damagingHits === 0;
  }),
  def('handbrake', 'Handbrake Artist', `Pull the handbrake ${A.handbrakeUses} times in one stage.`, 75, (c) => (run(c)?.handbrakeUses ?? 0) >= A.handbrakeUses),
  def('bonnet', 'Bonnet Optional', 'Finish a stage without your hood.', 100, (c) => run(c)?.hood === 'detached', { hidden: true }),
  def('scrapyard', 'Scrapyard Special', `Finish with ${A.scrapParts} parts missing.`, 150, (c) => (run(c)?.partsDetached ?? 0) >= A.scrapParts, { hidden: true }),
  def('topsy', 'Topsy-Turvy', 'Finish a stage after landing on your roof.', 75, (c) => (run(c)?.autoRights ?? 0) > 0, { hidden: true }),

  // --- sponsors
  def('contract_1', 'Sponsored', 'Complete a sponsor contract.', 50, (c) => (fin(c)?.result?.contracts ?? []).some((k) => k.met)),
  def('contract_2', 'Double Deal', 'Complete two contracts on one stage.', 150, (c) => (fin(c)?.result?.contracts ?? []).filter((k) => k.met).length >= 2),

  // --- extras
  def('test_drive', 'Test Pilot', 'Finish a garage test drive.', 50, (c) => c.event === 'finish' && c.finish?.testDrive === true),
  def('replay', "Director's Cut", 'Watch a replay.', 50, (c) => c.event === 'replay'),
  def('photo', 'Say Cheese', 'Save a photo.', 50, (c) => c.event === 'photo'),
];

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievement(id: string): AchievementDef | undefined {
  return BY_ID.get(id);
}

/** Unlocked ids that still exist (old saves may hold removed ones). */
export function unlockedCount(s: SaveData): number {
  return s.achievements.filter((id) => BY_ID.has(id)).length;
}

/** Check every locked achievement; unlock and pay the ones met. Returns the new unlocks. */
export function evaluateAchievements(c: AchContext): AchievementDef[] {
  const got = new Set(c.save.achievements);
  const out: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (got.has(a.id) || !a.check(c)) continue;
    c.save.achievements.push(a.id);
    c.save.coins = addCoins(c.save.coins, a.reward);
    out.push(a);
  }
  return out;
}
