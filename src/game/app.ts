// The game controller: screen flow (section 19), drive plans per mode, results -> save, ads
// (section 13.10), pause, music, garage preview and the picture behind the menus. main.ts boots the core
// objects (section 4) and hands them over.
import * as THREE from 'three';
import type { LineSource } from '../stage/raceLine';
import { Bloom } from '../render/post';
import { HeatHaze } from '../render/heatHaze';
import { AutoQuality, realLadder } from '../render/autoQuality';
import { SpeedBlur } from '../render/speedBlur';
import { CONFIG } from '../config';
import type { FixedLoop } from '../core/loop';
import type { InputManager } from '../core/input';
import type { PhysicsWorld } from '../core/physics';
import type { SaveStore } from '../core/saveStore';
import { isLowEndDevice, type Platform } from '../platform/platform';
import { defaultSettings } from './settings';
import type { RenderContext } from '../render/renderer';
import type { CameraRig } from '../camera/cameras';
import type { AudioEngine } from '../fx/audio';
import { Music } from '../fx/music';
import type { DamageSystem } from '../car/damage';
import { defaultSetup } from '../car/setup';
import { getCarDef } from '../car/carDefs';
import type { CarId, CarSetup, Difficulty, StageDef } from '../types';
import { buildStagePhysics } from '../stage/stagePhysics';
import { buildStageVisual } from '../stage/stageVisual';
import { RealLook } from '../real/look';
import { skylineOf } from '../stage/scenery';
import { findStage, getStage, type StageParams } from '../stage/stages';
import { SIDE_ROADS } from '../stage/sideRoadTable';
import { HomeView, type FreeArea } from '../home/homeView';
import { ParkedCar } from '../home/parked';
import { curtain } from '../home/curtain';
import { Router } from '../ui/router';
import { BannerManager } from '../ui/banner';
import { TouchPad } from '../ui/touch';
import { AchToasts } from '../ui/achToast';
import type { Screen } from '../ui/router';
import { OrbitCam } from '../camera/orbitCam';
import { PhotoCapture, downloadBlob } from '../render/photo';
import type { GaragePreview } from '../ui/garagePreview';
import { RaceSession, type GhostChoice, type LoadedStage, type OpponentSpec, type RaceResult } from './session';
import { track } from './analytics';
import { canShowMidgame, newAdClock, noteMidgame, type AdClock } from './adPolicy';
import { countRace } from './rewards';
import { nextRace, stageUnlockedById } from './progression';
import { RIVALS, afterDuel, afterRace, lineUp, type RivalId } from './grudge';
import { Talk, skyFor, type Scene } from './talk';
import { applyCareerWin, applyChallenge, applyContracts, applyDailyRallyStage, applyDailyRecord, applyRunBonuses, applyStageResult, type AppliedResult, type GameMode, applyEgg, payDuel, progressView, settleRewards } from './results';
import { hasWon, type CareerReward } from './career';
import { pickContracts, type Contract } from './contracts';
import { careerPace, tuneField } from './difficulty';
import { hashCombine } from '../core/rng';
import { challengeRace } from './challenge';
import { dailyCar, dailyParamsFor, dailyRallyId, dailyRecordId, dailyTyre, newRally, touchStreak, utcDay } from './daily';
import { medalFor } from './medals';
import { sanitizeLook } from './shop';
import { evaluateAchievements, type AchEvent, type FinishInfo } from './achievements';
import { Replay, type ReplayCam } from './replay';
import type { AutoDriver } from './ai/driver';
import type { Opponent } from './ai/opponent';
import { RaceIntro } from './intro';
import type * as PodiumModule from '../podium/show';
import { firstRun, mainMenu } from '../ui/home';
import * as menus from '../ui/menus';
import * as race from '../ui/raceScreens';
import { careerLand } from '../ui/career';
import { openReveal } from '../ui/reveal';

export interface AppCore {
  platform: Platform;
  save: SaveStore;
  rc: RenderContext;
  pw: PhysicsWorld;
  audio: AudioEngine;
  input: InputManager;
  rig: CameraRig;
  damage: DamageSystem;
  loop: FixedLoop;
  isDev: boolean;
  params: URLSearchParams;
}

export interface ChallengeRef {
  tier: number;
  race: number;
  easier: boolean;
}

/** Everything needed to start a drive. */
export interface DrivePlan {
  mode: GameMode;
  params: StageParams;
  setup: CarSetup;
  ghost: GhostChoice;
  tutorial: boolean;
  challenge: ChallengeRef | null;
  /** Garage test drive of a locked car (rewarded): no results saved. */
  testDrive: boolean;
  /** Car fixed by the mode (Daily Record, Daily Rally after stage 1). */
  carLocked: boolean;
  /** Tyre fixed by the mode (Daily Record). */
  tyreLocked: boolean;
  /** Where "Menu" / back goes. */
  back: () => void;
  /** Started in one click, without the race card: the best tyres are fitted. */
  direct?: boolean;
  /** Sponsor contracts for this stage (rolled on the pre-stage screen; kept on Retry). */
  contracts: Contract[];
  /** The one rewarded re-roll was used. */
  contractsRerolled: boolean;
  /** A duel with one of the two rivals who remember you. */
  duel?: RivalId;
  /** Career races against a grid: how good the rivals' cars are. Fixed for the whole race, retries included. */
  difficulty?: Difficulty;
}

type View = 'menu' | 'garage' | 'drive';

/** Two steps on: the browser has drawn what was just put on the page. */
const paint = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export interface MenuScene {
  update(dt: number, aspect: number): void;
  render(r: THREE.WebGLRenderer): void;
}

export class App {
  readonly platform: Platform;
  readonly save: SaveStore;
  readonly rc: RenderContext;
  readonly pw: PhysicsWorld;
  readonly audio: AudioEngine;
  readonly input: InputManager;
  readonly rig: CameraRig;
  readonly damage: DamageSystem;
  readonly loop: FixedLoop;
  readonly isDev: boolean;
  readonly params: URLSearchParams;
  readonly router: Router;
  readonly music: Music;
  readonly banners: BannerManager;
  readonly uiRoot: HTMLElement;
  /** Phone / tablet (platform device info): touch controls, mobile HUD, landscape only. */
  readonly mobile: boolean;
  /** On-screen driving buttons (mobile only). */
  readonly touchPad: TouchPad | null;
  private readonly speedBlur = new SpeedBlur();
  private readonly heat = new HeatHaze();
  private heatTime = 0;
  private readonly bloom = new Bloom();
  /** The rivals' voices. */
  readonly talk = new Talk(() => this.save.data.said);
  session: RaceSession | null = null;
  plan: DrivePlan | null = null;
  stage: LoadedStage | null = null;
  private preview: GaragePreview | null = null;
  private view: View = 'menu';
  private readonly adClock: AdClock;
  private reviveUsed = false;
  private contractRoll = 0;
  private adBusy = false;
  private adWasPaused = false;
  private adWaitEl: HTMLDivElement | null = null;
  private toastEl: HTMLDivElement | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  /** The picture behind the menus: the player's car on the road of the next race. */
  private home: HomeView | null = null;
  /** The map being built for it, and a number that goes up when that is no longer wanted. */
  private homeFor = '';
  private homeRun = 0;
  private homeArea: FreeArea | null = null;
  private loading: Promise<unknown> | null = null;
  private autodrive: AutoDriver | null = null;
  private auto: AutoQuality | null = null;
  /** The same for maps in the realistic look. */
  private autoReal: AutoQuality | null = null;
  private readonly autoInput = { steer: 0, throttle: 0, brake: 0, handbrake: false, resetPressed: false, cameraPressed: false };
  private readonly kin = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, slip: 0 };
  private readonly walletEls = new Set<HTMLElement>();
  /** Loading screen + opening shots of the race that is starting. */
  private intro: RaceIntro | null = null;
  /** Podium after the race; its code is loaded while the race is built. */
  private podium: PodiumModule.PodiumShow | null = null;
  private podiumCode: typeof PodiumModule | null = null;
  /** A menu screen with its own 3D scene instead of the stage (mystery box). */
  private menuScene: MenuScene | null = null;
  private readonly achToasts: AchToasts;
  /** Finish screen of the current run (re-opened after the replay; keeps its 2x state). */
  private finishModal: Screen | null = null;
  /** Replay of the finished run (finish screen [Watch replay]). */
  replay: Replay | null = null;
  /** Photo mode from the pause menu: orbit around the live car. */
  private photoOrbit: OrbitCam | null = null;
  /** Seconds the world moves on in this frame (wind, water). */
  private worldDt = 0;
  private photoFrom: 'pause' | 'replay' | null = null;
  private photoPrevCam: ReplayCam = 'chase';
  private photoCap: PhotoCapture | null = null;
  private readonly photoFocus = new THREE.Vector3();

  constructor(core: AppCore) {
    this.platform = core.platform;
    this.save = core.save;
    this.rc = core.rc;
    this.pw = core.pw;
    this.audio = core.audio;
    this.input = core.input;
    this.rig = core.rig;
    this.damage = core.damage;
    this.loop = core.loop;
    this.isDev = core.isDev;
    this.params = core.params;
    this.uiRoot = document.body;
    this.mobile = this.platform.isMobile();
    this.touchPad = this.mobile ? new TouchPad(document.body, this.input.touch) : null;
    if (this.mobile) this.installRotateGuard();
    const host = document.createElement('div');
    host.className = 'gd-screens';
    document.body.appendChild(host);
    this.router = new Router(host);
    this.router.onMove = () => this.audio.uiHover();
    this.router.onBackSound = () => this.audio.uiBack();
    this.music = new Music(this.audio);
    this.achToasts = new AchToasts(document.body);
    this.banners = new BannerManager(this.platform, this.isDev && this.params.has('banners'));
    this.adClock = newAdClock(performance.now() / 1000);
    this.input.onPause = () => this.pause();
    // Ads (CrazyGames docs): mute and pause only once an ad really starts; restore after.
    this.platform.setAdHooks({
      started: () => {
        this.adWasPaused = this.loop.paused;
        this.loop.paused = true;
        this.audio.setMuted('ad', true);
      },
      ended: () => {
        this.audio.setMuted('ad', false);
        this.loop.paused = this.adWasPaused;
        this.loop.resetAccumulator();
      },
    });
    // The platform's muteAudio setting wins over the in-game audio settings.
    this.audio.setMuted('platform', this.platform.muted);
    this.platform.onMutedChange((m) => this.audio.setMuted('platform', m));
    // UI click sound for every menu button (delegated).
    host.addEventListener('click', (e) => {
      if (e.target instanceof HTMLButtonElement) this.audio.uiClick();
    });
    this.applySettings();
  }

  get settings(): SaveStore['data']['settings'] {
    return this.save.data.settings;
  }

  /** UTC day (daily seeds, featured shop items). */
  get day(): string {
    return utcDay();
  }

  // ---------------------------------------------------------------- settings / wallet

  applySettings(): void {
    const s = this.settings;
    this.audio.setVolume(s.volume);
    this.music.setEnabled(s.music);
    this.syncAutoAccel();
    this.input.quick = CONFIG[s.handling].keys;
    this.touchPad?.setLayout({ size: s.buttonSize, leftHanded: s.leftHanded, tilt: s.tilt });
    this.session?.applySettings(s);
    const root = document.documentElement;
    root.classList.toggle('cb', s.colorBlind);
    root.style.setProperty('--ui-scale', String(s.textSize / 100));
    this.tuneQuality();
    if (this.rc.real) this.takeRealLevel();
    else this.rc.setQuality(s.quality, s.pixels);
  }

  /** The preset this device starts on. */
  get firstQuality(): 'low' | 'high' {
    return defaultSettings(this.mobile, isLowEndDevice()).quality;
  }

  /** QUALITY: AUTO keeps its level in the settings; picking LOW or HIGH ends it. */
  private tuneQuality(): void {
    const s = this.settings;
    if (!s.autoQuality) {
      this.auto = null;
      s.pixels = 0;
      return;
    }
    if (this.auto) return;
    this.auto = new AutoQuality(s.quality, window.devicePixelRatio || 1, s.pixels);
    s.pixels = this.auto.level.pixels;
  }

  private takeLevel(): void {
    if (!this.auto) return;
    const s = this.settings;
    const l = this.auto.level;
    s.quality = l.quality;
    s.pixels = l.pixels;
    this.rc.setQuality(l.quality, l.pixels);
    this.save.save();
  }

  /** Every picture: is the race smooth enough? Only what the player drives counts. */
  private watchQuality(dt: number): void {
    const s = this.session;
    const auto = this.rc.real ? this.autoReal : this.auto;
    if (!auto) return;
    if (!s || !s.race.running || s.finished || this.loop.paused || this.intro || this.podium || this.replay || this.photoOrbit) auto.rest();
    else if (auto.note(dt)) {
      if (this.rc.real) this.takeRealLevel();
      else this.takeLevel();
    }
  }

  /** Auto-accelerate: the setting, and always during the tutorial on mobile (section 20). */
  private syncAutoAccel(): void {
    this.input.autoAccel = this.settings.autoAccel || (this.mobile && this.session !== null && this.plan?.tutorial === true);
  }

  /** Section 23: portrait shows a full-screen "rotate" message and pauses a running stage. */
  private installRotateGuard(): void {
    const el = document.createElement('div');
    el.className = 'gd-rotate';
    el.setAttribute('role', 'alert');
    el.innerHTML = '<div class="phone"></div><div>ROTATE YOUR DEVICE</div><div style="font-size:14px;opacity:.8">Group Dusk is played in landscape.</div>';
    document.body.appendChild(el);
    const mq = window.matchMedia('(orientation: portrait)');
    const update = (): void => {
      el.classList.toggle('on', mq.matches);
      if (mq.matches) this.pause();
    };
    mq.addEventListener('change', update);
    update();
  }

  /** Called when the coin displays refresh (finish screen goal). */
  onWallet: (() => void) | null = null;

  /** Register a coin display; refreshed by coinsChanged(). */
  wallet(el: HTMLElement): void {
    for (const e of this.walletEls) if (!e.isConnected) this.walletEls.delete(e);
    this.walletEls.add(el);
    el.textContent = `◆ ${this.save.data.coins.toLocaleString('en-US')}`;
  }

  unwallet(el: HTMLElement): void {
    this.walletEls.delete(el);
  }

  coinsChanged(): void {
    this.refreshWallets();
    this.save.save();
    this.checkAchievements('menu');
  }

  private refreshWallets(): void {
    for (const el of this.walletEls) if (!el.isConnected) this.walletEls.delete(el);
    for (const el of this.walletEls) el.textContent = `◆ ${this.save.data.coins.toLocaleString('en-US')}`;
    this.onWallet?.();
  }

  /** True while a stage is running and not paused (no achievement toasts, no ads). */
  get driving(): boolean {
    const s = this.session;
    return s !== null && !s.finished && !this.loop.paused;
  }

  /** Evaluate achievements on a game event (never while driving). Rewards are paid into the
   *  save; a rare unlock calls happytime() (the only happytime in the game). */
  checkAchievements(event: AchEvent, finish: FinishInfo | null = null): void {
    if (this.driving) return;
    const got = evaluateAchievements({ event, save: this.save.data, finish });
    if (got.length === 0) return;
    for (const a of got) track('achievement', { id: a.id });
    this.refreshWallets();
    this.save.save();
    this.achToasts.push(got);
    if (got.some((a) => a.rare)) this.platform.happytime();
  }

  // ---------------------------------------------------------------- views

  /** Garage / shop: render the turntable preview instead of the stage. */
  /** Garage turntable; `make` comes from the lazily loaded garage chunk. */
  showGarageView(carId: CarId, setup: CarSetup, make: () => GaragePreview, secret = false): void {
    if (!this.preview) this.preview = make();
    this.preview.setCar(carId, setup.look);
    this.preview.setSecret(secret);
    this.preview.attach(this.rc.renderer.domElement);
    this.view = 'garage';
  }

  /** Draw this scene while a menu screen is up; null = back to the stage. */
  showMenuScene(v: MenuScene | null): void {
    this.menuScene = v;
  }

  hideGarageView(): void {
    this.preview?.detach();
    this.view = this.session ? 'drive' : 'menu';
  }

  private disposePreview(): void {
    this.preview?.dispose();
    this.preview = null;
  }

  // ---------------------------------------------------------------- navigation

  /** Nitro is ready to be fitted: every way out of a race leads to the garage first. */
  get nitroDue(): boolean {
    const s = this.save.data;
    return !s.nitro && s.races >= CONFIG.nitro.unlockRaces;
  }

  showNitro(): void {
    this.music.play('menu');
    void menus.openNitro(this);
  }

  showMain(): void {
    if (this.nitroDue) {
      this.showNitro();
      return;
    }
    this.leaveDriveView();
    this.syncHome();
    this.music.play('menu');
    if (settleRewards(this.save.data).length > 0) this.save.save(); // rewards for races won before there were any
    this.checkAchievements('menu'); // before the menu is built (it shows the count)
    if (this.showReveals(() => this.showMain(), () => this.session === null)) return;
    this.router.show(mainMenu(this));
  }

  /** First launch: one Drive button straight into the tutorial stage. */
  showFirstRun(): void {
    this.music.play('menu');
    this.router.show(firstRun(this, this.careerPlan('forest-01')));
  }

  /** Unlocked, but not shown yet: one screen after another, then `done`. False when there is nothing to show. */
  showReveals(done: () => void, wanted: () => boolean = () => true): boolean {
    if (this.save.data.career.unseen.length === 0) return false;
    void openReveal(this, done, wanted);
    return true;
  }

  /** An unlock screen is up: achievement notes wait. */
  holdToasts(on: boolean): void {
    this.achToasts.hold(on);
  }

  private leaveDriveView(): void {
    if (this.view === 'garage' && !this.router.screen?.id.startsWith('garage') && !this.router.screen?.id.startsWith('shop')) this.hideGarageView();
  }

  // ---------------------------------------------------------------- plans

  /** The player's setup for a car, with only owned cosmetics. */
  setupFor(carId: CarId): CarSetup {
    const s = this.save.data;
    const st = s.setups[carId] ?? defaultSetup(carId);
    return { ...st, look: sanitizeLook(st.look, s.shop, defaultSetup(carId).look) };
  }

  careerPlan(stageId: string): DrivePlan {
    const p = getStage(stageId);
    const tutorial = p.tutorial && !this.save.data.tutorialDone && !this.params.has('noTutorial');
    return {
      mode: 'career',
      params: p,
      setup: this.setupFor(this.save.data.selectedCar),
      ghost: 'pb',
      tutorial,
      challenge: null,
      testDrive: false,
      carLocked: false,
      tyreLocked: false,
      back: () => (tutorial || !this.save.data.tutorialDone ? this.showMain() : this.router.show(careerLand(this, p.def.biome))),
      contracts: [],
      contractsRerolled: false,
      ...(tutorial || !this.settings.rivals ? {} : { difficulty: this.save.data.career.difficulty }),
    };
  }

  /** Which of the rivals who remember you are on the next Career grid. */
  rivalsHere(): RivalId[] {
    const s = this.save.data;
    return this.settings.rivals ? lineUp(s.grudges, s.races, CONFIG.grudge[this.settings.quality === 'low' ? 'gridLow' : 'gridHigh']) : [];
  }

  /** What the rivals can talk about before, during and after this race. */
  talkScene(plan: DrivePlan): Scene {
    const s = this.save.data;
    const p = plan.params;
    return {
      key: `${s.races}|${p.def.id}|${plan.duel ?? ''}`,
      biome: p.def.biome, sky: skyFor(p.weather ?? 'clear', (p.night ?? 0) > 0.4), stageId: p.def.id,
      carId: plan.setup.carId, car: this.carName(plan.setup.carId).split(' ').pop() ?? '',
      name: s.driver.name, difficulty: plan.difficulty, duel: plan.duel !== undefined,
      here: plan.duel ? [plan.duel] : this.rivalsHere(),
    };
  }

  /** One on one, on their home stage (or the last one you raced while that is locked). */
  duelPlan(id: RivalId): DrivePlan {
    const s = this.save.data;
    const home = RIVALS[id].home;
    const stage = stageUnlockedById(home, progressView(s)) ? home : 'forest-05';
    const { difficulty: _no, ...plan } = this.careerPlan(stage);
    return { ...plan, duel: id, tutorial: false, back: () => this.showMain() };
  }

  timeAttackPlan(stageId: string, ghost: GhostChoice): DrivePlan {
    const p = getStage(stageId);
    return { mode: 'timeAttack', params: p, setup: this.setupFor(this.save.data.selectedCar), ghost, tutorial: false, challenge: null, testDrive: false, carLocked: false, tyreLocked: false, back: () => this.router.show(menus.timeAttack(this)), contracts: [], contractsRerolled: false };
  }

  dailyRecordPlan(): DrivePlan | null {
    const day = this.day;
    const p = dailyParamsFor(dailyRecordId(day));
    if (!p) return null;
    const car = dailyCar(day);
    const mine = this.setupFor(car);
    const setup: CarSetup = { ...defaultSetup(car), look: mine.look, tyre: dailyTyre(day) };
    return { mode: 'dailyRecord', params: p, setup, ghost: 'none', tutorial: false, challenge: null, testDrive: false, carLocked: true, tyreLocked: true, back: () => this.router.show(menus.daily(this)), contracts: [], contractsRerolled: false };
  }

  /** Next Daily Rally stage (a new rally starts with the car picked in pre-stage). */
  dailyRallyPlan(): DrivePlan | null {
    const day = this.day;
    const r = this.save.data.dailyRally;
    const active = r && r.day === day ? r : null;
    const k = active ? active.stage : 0;
    if (k >= CONFIG.daily.rallyStages) return null;
    const p = dailyParamsFor(dailyRallyId(day, k));
    if (!p) return null;
    const car = active ? active.carId : this.save.data.selectedCar;
    return { mode: 'dailyRally', params: p, setup: this.setupFor(car), ghost: 'none', tutorial: false, challenge: null, testDrive: false, carLocked: active !== null && k > 0, tyreLocked: false, back: () => this.router.show(menus.daily(this)), contracts: [], contractsRerolled: false };
  }

  challengePlan(tier: number, raceNo: number, easier: boolean): DrivePlan | null {
    const cr = challengeRace(tier, raceNo);
    if (!cr) return null;
    return {
      mode: 'challenge',
      params: getStage(cr.stageId),
      setup: this.setupFor(this.save.data.selectedCar),
      ghost: 'none',
      tutorial: false,
      challenge: { tier, race: raceNo, easier },
      testDrive: false,
      carLocked: false,
      tyreLocked: false,
      back: () => this.router.show(menus.challengeLadder(this)),
      contracts: [],
      contractsRerolled: false,
    };
  }

  testDrivePlan(carId: CarId): DrivePlan {
    const last = findStage(this.save.data.lastStage);
    const id = last?.def.id ?? 'forest-01';
    const p = getStage(id);
    return { mode: 'career', params: p, setup: { ...defaultSetup(carId), look: defaultSetup(carId).look }, ghost: 'none', tutorial: false, challenge: null, testDrive: true, carLocked: true, tyreLocked: false, back: () => void menus.openGarage(this, 'cars'), contracts: [], contractsRerolled: false };
  }

  /** SETTINGS > GRAPHICS > TRY IT: the realistic map with your own car, no rewards, also while it is still locked. */
  tryRealPlan(): DrivePlan {
    const s = this.settings;
    s.realSnow = true;
    s.realPixels = 0;
    if (s.quality !== 'high') {
      // It needs the high preset; AUTO takes it back down where that is too much
      s.quality = 'high';
      s.autoQuality = true;
      s.pixels = 0;
      this.auto = null;
    }
    this.applySettings();
    return { ...this.testDrivePlan(this.save.data.selectedCar), params: getStage(CONFIG.real.stages[0] ?? 'snow-01'), setup: this.setupFor(this.save.data.selectedCar), back: () => this.showMain() };
  }

  /** Main menu "Next race": the first one still to finish, in one click. */
  nextPlan(): DrivePlan {
    const id = this.save.data.lastStage;
    return this.careerPlan(this.nextCareer(id && findStage(id) ? id : 'forest-01'));
  }

  /** The next race to finish, then the next one not won yet on the chosen difficulty. */
  nextCareer(from: string): string {
    const c = this.save.data.career;
    return nextRace(progressView(this.save.data), from, (id) => hasWon(c, id, c.difficulty));
  }

  /** Straight into a Career race, no race card: best tyres, and the contracts show while it loads. */
  direct(plan: DrivePlan): DrivePlan {
    plan.direct = true;
    if (!plan.tutorial) plan.contracts = this.rollContracts(plan);
    return plan;
  }

  /** From the results to another Career race: straight into it, or to its race card. */
  goTo(id: string, card = false): void {
    this.leaveRace(false);
    const plan = this.careerPlan(id);
    if (card) this.preStage(plan);
    else void this.drive(this.direct(plan));
  }

  preStage(plan: DrivePlan): void {
    if (!plan.testDrive && !plan.tutorial) plan.contracts = this.rollContracts(plan);
    this.router.show(race.preStage(this, plan));
  }

  /** 1–2 sponsor contracts; a new roll per pre-stage visit and per re-roll. */
  rollContracts(plan: DrivePlan): Contract[] {
    const p = plan.params;
    this.contractRoll++;
    const roll = hashCombine(this.save.data.playCounter, this.contractRoll);
    return pickContracts({ id: p.def.id, tier: p.def.tier, jumpSpots: p.jumps.length * p.def.laps, technical: p.course !== undefined }, roll);
  }

  /** Pre-stage "New contracts" (rewarded, once per stage). */
  async rerollContracts(plan: DrivePlan): Promise<boolean> {
    if (plan.contractsRerolled) return false;
    if (!(await this.rewarded('contract_reroll'))) return false;
    plan.contractsRerolled = true;
    plan.contracts = this.rollContracts(plan);
    return true;
  }

  // ---------------------------------------------------------------- stages

  /** One map at a time. null: `wanted` said no on the way (someone went off to race). */
  private async loadStage(p: StageParams, wanted: () => boolean = () => true): Promise<LoadedStage | null> {
    while (this.loading) await this.loading;
    if (!wanted()) return null;
    if (this.stage && this.stage.params.def.id === p.def.id && this.isReal(p) === (this.rc.real !== null)) return this.stage;
    const job = this.buildStage(p, wanted);
    this.loading = job.catch(() => null);
    try {
      return await job;
    } finally {
      this.loading = null;
    }
  }

  private async buildStage(p: StageParams, wanted: () => boolean): Promise<LoadedStage | null> {
    await paint(); // let the loading screen or the curtain paint
    if (!wanted()) return null;
    this.closeHome();
    this.stage?.dispose();
    this.stage = null;
    const physics = buildStagePhysics(this.pw, p);
    this.intro?.step('land');
    await paint();
    if (!wanted()) {
      physics.dispose();
      return null;
    }
    const q = CONFIG.quality[this.settings.quality];
    this.wearReal(p);
    const visual = buildStageVisual(this.rc.scene, physics, q.treeDensity, q.treeShadows, this.rc.real);
    const sea = physics.scenery.sea;
    this.rc.backdrop.build(skylineOf(p.def.id, p.def.biome), p.def.biome, p.def.seed, sea?.dir !== undefined ? Math.atan2(sea.dz, sea.dx) : null, sea?.round === true, ((physics.scenery.scene.peakAt ?? 0) * Math.PI) / 180);
    this.stage = {
      params: p,
      physics,
      visual,
      dispose() {
        visual.dispose();
        physics.dispose();
      },
    };
    return this.stage;
  }

  /** Is this map to be drawn in the realistic look now? */
  private isReal(p: StageParams): boolean {
    return this.settings.quality === 'high' && this.settings.realSnow && (CONFIG.real.stages as readonly string[]).includes(p.def.id);
  }

  /** The realistic look comes and goes with the maps that have it. */
  private wearReal(p: StageParams): void {
    const rc = this.rc;
    const on = this.isReal(p);
    if (on ? rc.real?.id === p.def.id : !rc.real) return;
    rc.real?.dispose();
    rc.real = on ? new RealLook(rc.renderer, rc.scene, p.def.id, p.def.seed) : null;
    this.autoReal = on && this.settings.autoQuality ? new AutoQuality('high', window.devicePixelRatio || 1, this.settings.realPixels || CONFIG.real.startPixels, realLadder(window.devicePixelRatio || 1)) : null;
    if (on) this.takeRealLevel();
    else rc.setQuality(this.settings.quality, this.settings.pixels);
  }

  /** This look costs more than the others and has steps of its own; the level of the low-poly maps stays what it was. */
  private takeRealLevel(): void {
    const rc = this.rc;
    if (!rc.real) return;
    const s = this.settings;
    const l = this.autoReal?.level ?? { quality: 'high', pixels: CONFIG.real.pixels[0] };
    rc.real.post.fine = !this.autoReal && s.quality === 'high';
    if (this.autoReal && l.quality === 'high') s.realPixels = l.pixels;
    rc.real.post.lite = s.quality === 'low' || l.quality === 'low' || l.pixels <= CONFIG.real.litePixels;
    rc.setQuality(s.quality, s.quality === 'low' ? s.pixels : l.pixels);
    if (l.quality === 'high') return;
    // Too much for this device: low-poly from the next race on (the setting shows it)
    s.realSnow = false;
    this.save.save();
  }

  // ---------------------------------------------------------------- the picture behind the menus

  /** The map behind the menus is the one raced next. */
  private get homeKey(): string {
    return `${this.nextPlan().params.def.id} ${this.settings.quality} ${this.settings.reduceMotion} ${this.settings.realSnow}`;
  }

  /** Before the first screen: the menu's picture, ready to be drawn. */
  async loadMenuStage(): Promise<void> {
    await this.openHome();
  }

  /** The next race and the player's car, as they are now. Quick when nothing changed; another map is built behind a
   *  curtain while the menu can already be used. */
  private syncHome(): void {
    if (this.session || this.intro) return;
    if (this.homeFor === this.homeKey) this.home?.setCar(this.setupFor(this.save.data.selectedCar));
    else void this.openHome().catch((e: unknown) => console.error(e));
  }

  private async openHome(): Promise<void> {
    const p = this.nextPlan().params;
    this.homeFor = this.homeKey;
    const run = ++this.homeRun;
    const wanted = (): boolean => run === this.homeRun;
    const other = this.stage?.params.def.id !== p.def.id;
    if (other) curtain(true);
    const st = await this.loadStage(p, wanted);
    if (!st || !wanted()) return;
    this.closeHome();
    const v = new HomeView(this.rc, st, this.settings.reduceMotion);
    this.home = v;
    v.setCar(this.setupFor(this.save.data.selectedCar));
    v.setArea(this.homeArea);
    v.update(0);
    // Shaders first, so that it does not appear in pieces
    await this.warm();
    if (wanted()) curtain(false);
  }

  /** Compile the shaders of the scene in the background. The realistic look draws to a picture of its own, which needs its own
   *  versions of them: compiled for the screen they would all be made again in the first second of the race. */
  private async warm(): Promise<void> {
    const { renderer, scene, camera, real } = this.rc;
    renderer.setRenderTarget(real ? real.post.target(renderer) : null);
    const done = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await Promise.race([done, new Promise((r) => setTimeout(r, real ? 6000 : 1500))]).catch(() => {});
  }

  /** Off to a race (or to another map): the menu's car, dust and weather go. */
  private closeHome(): void {
    this.home?.dispose();
    this.home = null;
  }

  /** The part of the screen the main menu leaves free for the car; null: another screen lies over it. */
  setHomeArea(a: FreeArea | null): void {
    if (a) this.homeArea = a;
    this.home?.setArea(a);
  }

  // ---------------------------------------------------------------- driving

  /** Start a drive: load the stage (if needed), build the session, show the driving screen. */
  async drive(plan: DrivePlan): Promise<void> {
    if (this.intro) return; // already on the way
    if (this.rc.real) {
      if (this.autoReal?.climb()) this.takeRealLevel();
    } else if (this.auto?.climb()) this.takeLevel();
    this.disposeSession();
    this.homeRun++; // a map still being built for the menu is not needed any more
    this.homeFor = '';
    // From the menu the next race's road is already there, with your car on it: it stays while the race is put together
    const live = !plan.tutorial && this.home !== null && this.loading === null && this.stage?.params.def.id === plan.params.def.id && this.isReal(plan.params) === (this.rc.real !== null);
    if (!live) this.closeHome();
    curtain(false);
    this.hideGarageView();
    this.disposePreview();
    const intro = new RaceIntro(this, plan, live);
    this.intro = intro;
    if (live && this.home) {
      this.home.setCar(plan.setup);
      this.home.setArea(intro.screen.freeArea());
    }
    try {
      await this.build(plan, intro);
    } catch (e) {
      intro.end();
      throw e;
    }
  }

  /** The opening shots are over (or were skipped). */
  introOver(i: RaceIntro): void {
    if (this.intro !== i) return;
    this.intro = null;
    this.input.clear();
    this.loop.resetAccumulator();
  }

  /** Alternative paths of a stage, for the tips. */
  sidePathsOf(p: StageParams): number {
    return (p.sideRoads ?? SIDE_ROADS[p.def.id] ?? []).length;
  }

  private async build(plan: DrivePlan, intro: RaceIntro): Promise<void> {
    intro.step('track');
    const st = await this.loadStage(plan.params);
    if (!st) throw new Error('stage not built');
    intro.step('rivals');
    await paint();
    const s = this.save.data;
    if (plan.direct && !plan.tyreLocked) plan.setup = { ...plan.setup, tyre: (await import('./ai/aiSetup')).bestTyre(st.physics.data) };
    if (plan.mode === 'dailyRally') {
      const day = this.day;
      if (!s.dailyRally || s.dailyRally.day !== day) s.dailyRally = newRally(day, plan.setup.carId);
    }
    if (plan.mode === 'dailyRecord' || (plan.mode === 'dailyRally' && s.dailyRally?.stage === 0)) {
      const kind = plan.mode === 'dailyRecord' ? 'record' : 'rally';
      touchStreak(s.daily, this.day);
      track('daily_play', { mode: kind, streak: s.daily.streak });
    }
    if (!plan.testDrive && !plan.carLocked) s.selectedCar = plan.setup.carId;
    const opponents: OpponentSpec[] = [];
    let opponentClass: typeof Opponent | null = null;
    if (plan.challenge) {
      const cr = challengeRace(plan.challenge.tier, plan.challenge.race);
      if (cr) {
        // The AI is a separate chunk, loaded on demand.
        const [{ bestTyre }, ai, { buildField, matchCars }] = await Promise.all([import('./ai/aiSetup'), import('./ai/opponent'), import('./field')]);
        opponentClass = ai.Opponent;
        const tyre = bestTyre(st.physics.data);
        const grip = cr.gripUse * (plan.challenge.easier ? 1 - CONFIG.challenge.easierGripDrop : 1);
        const named = cr.rivals.map((rv, i) => ({ rival: rv, setup: { ...defaultSetup(rv.carId), tyre }, gripUse: grip, seed: (cr.seed + i * 7919) >>> 0, rubber: false }));
        // The rest of the grid: a bit slower than the named rivals, and they stay in touch.
        const cars = Math.min(cr.gridCars, this.settings.quality === 'low' ? CONFIG.field.challengeLowMax : cr.gridCars);
        const [a, b] = CONFIG.field.fillerPace;
        const field = buildField({ key: cr.id, count: Math.max(0, cars - 1 - cr.rivals.length), pace: [grip * a, grip * b], tyre, taken: cr.rivals.map((r) => r.name) });
        for (const f of matchCars([...named, ...field], plan.setup)) opponents.push({ ...f, tier: cr.tier, ghost: false });
      }
    }
    // Career: a pack of rivals to chase. Medals still go by time.
    const rivals = CONFIG.field.career[this.settings.quality];
    if (plan.mode === 'career' && !plan.tutorial && (this.settings.rivals || plan.duel) && rivals > 0) {
      const [{ bestTyre }, ai, { addGrudges, buildField, grudgeEntry, matchCars }] = await Promise.all([import('./ai/aiSetup'), import('./ai/opponent'), import('./field')]);
      opponentClass = ai.Opponent;
      const o = { key: plan.params.def.id, pace: careerPace(plan.difficulty ?? 'normal', plan.params.def.tier, plan.params.def.id), tyre: bestTyre(st.physics.data) };
      let field = buildField({ ...o, count: rivals });
      if (plan.duel) field = [grudgeEntry(plan.duel, s.grudges[plan.duel].heat, o, CONFIG.grudge.duelPace)];
      else {
        const g = s.grudges;
        field = addGrudges(field, this.rivalsHere(), { roxy: g.roxy.heat, silas: g.silas.heat, wren: g.wren.heat, juno: g.juno.heat, greta: g.greta.heat }, o);
        for (const f of field) f.explore ??= CONFIG.rivalPaths.others;
      }
      // Same engine, tyres and upgrades as yours, as much better or worse as the difficulty says, and nobody eases off or
      // speeds up for you on the way. A duel is one against one, a touch above.
      for (const f of plan.duel ? matchCars(field, plan.setup) : tuneField(field, plan.setup, plan.difficulty ?? 'normal', plan.params.def.id)) opponents.push({ ...f, rubber: plan.duel !== undefined, tier: plan.params.def.tier, ghost: false });
    }
    // Racing line: the way round for this car, with its braking points.
    let raceLine: LineSource | null = null;
    const RL = CONFIG.raceLine;
    if (this.settings.raceLine === 'on' || (this.settings.raceLine === 'auto' && (RL.autoStages as readonly string[]).includes(plan.params.def.id))) {
      const { planDriver } = await import('./ai/aiSetup');
      const p = planDriver(st.physics.data, plan.setup, { gripUse: RL.gripUse, topMs: 200 });
      raceLine = { offset: p.line.offset, speed: p.profile };
    }
    const damageStart = plan.mode === 'dailyRally' ? (s.dailyRally?.damage ?? null) : null;
    this.plan = plan;
    intro.step('cars');
    await paint();
    this.loop.paused = true; // until the opening shots or the countdown begin
    // The menu's car goes into the film; its weather makes room for the race's
    const parked = intro.film ? (this.home?.release() ?? null) : null;
    if (parked) this.home = null;
    else this.closeHome();
    this.session = new RaceSession(
      { rc: this.rc, pw: this.pw, rig: this.rig, audio: this.audio, settings: this.settings, damage: this.damage, uiRoot: this.uiRoot, save: this.save, platform: this.platform },
      st,
      {
        mode: plan.mode,
        setup: plan.setup,
        tutorial: plan.tutorial,
        ghost: plan.ghost,
        recordGhosts: (plan.mode === 'career' || plan.mode === 'timeAttack') && !plan.testDrive,
        opponents,
        raceLine,
        nitro: s.nitro || plan.testDrive,
        damageStart,
        autoRightPenaltyS: plan.mode === 'challenge' ? CONFIG.challenge.autoRightPenaltyS : 0,
        opponentClass,
        egg: !plan.testDrive && !s.eggs.includes(plan.params.def.id),
        grudges: s.grudges,
        talk: { talk: this.talk, scene: this.talkScene(plan) },
      },
      {
        onFinish: (r) => this.onRaceFinish(plan, r),
        onPause: () => this.pause(),
        onWreck: () => this.onWreck(),
      },
    );
    this.view = 'drive';
    this.syncAutoAccel();
    this.autodrive = null;
    if (this.params.has('autodrive')) this.setAutodrive(true);
    this.save.save();
    this.router.show(race.driving(this));
    this.music.play(this.settings.musicWhileDriving ? 'drive' : null);
    this.audio.duckMusic(CONFIG.audio.duckDrivingDb);
    this.input.clear();
    if (intro.film) {
      const car = parked ?? new ParkedCar(this.rc, st, this.settings.reduceMotion, this.session.weather.wet > 0.5);
      if (!parked) car.setCar(plan.setup);
      intro.park(car);
    }
    intro.step('lights');
    if (!this.podiumCode && opponents.length > 0) void import('../podium/show').then((m) => (this.podiumCode = m)).catch(() => {}); // without it: straight to the results
    // Shaders ready before the first frame, so nothing stutters at the start.
    await this.warm();
    if (!this.session) return;
    intro.start(this.session);
    this.loop.resetAccumulator();
    this.loop.paused = false;
  }

  private disposeSession(): void {
    this.intro?.end();
    this.endPodium();
    this.endCinematic();
    this.finishModal = null;
    this.session?.dispose();
    this.session = null;
    this.autodrive = null;
    this.loop.paused = false;
    this.loop.timeScale = 1;
  }

  /** Esc / pause button / tab hidden. */
  /** Opens the pause menu while driving. Returns false when there is nothing to pause.
   *  `report` = send gameplayStop (false when the tab was hidden: the platform tracks focus). */
  pause(report = true): boolean {
    const s = this.session;
    if (!s || this.router.modalScreen || this.router.top?.passive !== true) return false;
    if (this.intro && !this.intro.started) return false; // still building
    this.intro?.end();
    this.loop.paused = true;
    s.setPaused(true, report);
    this.input.clear();
    this.router.openModal(race.pauseMenu(this));
    return true;
  }

  resume(): void {
    const s = this.session;
    this.router.closeModal();
    if (!s) return;
    this.input.clear();
    this.loop.resetAccumulator();
    this.loop.paused = false;
    s.setPaused(false);
  }

  restart(): void {
    const s = this.session;
    if (!s) return;
    if (s.finished && this.nitroDue) {
      this.leaveRace(true);
      return;
    }
    this.endCinematic();
    this.endPodium();
    this.finishModal = null;
    this.router.closeModal();
    this.input.clear();
    s.restart();
    this.loop.resetAccumulator();
    this.loop.paused = false;
    s.setPaused(false);
    this.music.play(this.settings.musicWhileDriving ? 'drive' : null);
    this.audio.duckMusic(CONFIG.audio.duckDrivingDb);
    this.autodrive?.relocate(s.vehicle.currPos.x, s.vehicle.currPos.z);
  }

  /** Quit / Menu: dispose the drive and go to the mode's menu. Midgame ad only from Finish. */
  leaveRace(fromFinish: boolean): void {
    const s = this.session;
    const plan = this.plan;
    if (s && !s.finished) track('stage_quit', { stageId: s.stageId, atPercent: s.progressPercent });
    this.disposeSession();
    this.plan = null;
    this.audio.duckMusic(0);
    this.view = 'menu';
    this.syncHome();
    this.music.play('menu');
    if (this.nitroDue) this.showNitro();
    else (plan?.back ?? (() => this.showMain()))();
    if (fromFinish) void this.midgame();
  }

  private onWreck(): boolean {
    if (this.plan?.mode !== 'challenge' || this.reviveUsed || !this.adsOn) return false;
    const s = this.session;
    if (!s) return false;
    this.loop.paused = true;
    s.setPaused(true);
    this.input.clear();
    this.router.openModal(race.crashDialog(this));
    return true;
  }

  /** Crash dialog: Revive (rewarded). Without a completed ad the normal penalty applies. */
  async revive(): Promise<void> {
    const ok = await this.rewarded('revive');
    const s = this.session;
    if (!s) return;
    if (ok) {
      this.reviveUsed = true;
      s.revive();
    } else s.applyPenalty();
    this.resume();
  }

  private onRaceFinish(plan: DrivePlan, r: RaceResult): void {
    const s = this.save.data;
    const def: StageDef = plan.params.def;
    let applied: AppliedResult | null = null;
    if (!plan.testDrive) {
      s.races++;
      switch (plan.mode) {
        case 'career':
        case 'timeAttack':
          applied = applyStageResult(s, def, r.timeMs, r.lapMs, r.rivals.length > 0 ? 1 + r.rivals.filter((v) => v.finishMs >= 0 && v.finishMs < r.timeMs).length : 0);
          s.lastStage = def.id;
          break;
        case 'dailyRecord':
          applied = applyDailyRecord(s, def, r.timeMs);
          break;
        case 'dailyRally':
          applied = applyDailyRallyStage(s, def, r.timeMs, r.damage);
          break;
        case 'challenge':
          if (plan.challenge) {
            applied = applyChallenge(s, plan.challenge.tier, plan.challenge.race, r.won === true);
            track('challenge_result', { tier: plan.challenge.tier, race: plan.challenge.race, won: r.won === true });
          }
          break;
      }
    }
    if (applied && r.rivals.length > 0) applyRunBonuses(s, applied, r.run, def);
    const place = 1 + r.rivals.filter((v) => v.finishMs >= 0 && v.finishMs < r.timeMs).length;
    if (applied) for (const e of r.grudges) if (!plan.duel) s.grudges[e.id] = afterRace(s.grudges[e.id], e);
    if (applied && plan.duel) {
      const won = place === 1;
      s.grudges[plan.duel] = afterDuel(s.grudges[plan.duel], won);
      if (won) payDuel(s, applied, RIVALS[plan.duel].prize);
      track('duel', { rival: plan.duel, won });
    }
    if (applied && r.egg) applyEgg(s, applied, def.id);
    const goals = applied
      ? countRace(s, this.day, {
          run: r.run,
          rivals: r.rivals.length,
          place,
          gold: medalFor(r.timeMs, def.medalTimesMs) === 'gold' || medalFor(r.timeMs, def.medalTimesMs) === 'author',
        })
      : [];
    if (applied && plan.contracts.length > 0) applyContracts(s, applied, plan.contracts, r.run, def);
    let rewards: CareerReward[] = [];
    if (applied) {
      if (plan.mode === 'career' && plan.difficulty && r.rivals.length > 0) {
        const times = r.rivals.filter((v) => v.finishMs >= 0).map((v) => v.finishMs);
        const best = times.length > 0 ? Math.min(...times) : r.timeMs;
        applyCareerWin(s, applied, def.id, plan.difficulty, place, Math.abs(best - r.timeMs) / 1000);
        track('career_race', { stageId: def.id, difficulty: plan.difficulty, place });
      }
      rewards = settleRewards(s, applied);
    }
    const medal = applied?.medal ?? medalFor(r.timeMs, def.medalTimesMs);
    track('stage_finish', { stageId: def.id, timeMs: r.timeMs, medal, improved: applied?.improved ?? false, restartsBeforeFinish: r.restarts });
    this.music.play('finish');
    this.audio.duckMusic(0);
    this.finishModal = race.finishScreen(this, plan, r, applied, goals, rewards);
    const results = this.finishModal;
    const toResults = (): void => {
      const here = (): boolean => this.finishModal === results; // not restarted or left meanwhile
      if (here() && !this.showReveals(() => here() && this.router.openModal(results), here)) this.router.openModal(results);
    };
    if (this.podiumCode?.hasPodium(this, plan, r)) {
      this.podium = new this.podiumCode.PodiumShow(this, plan, r, applied?.career ?? null, toResults);
      this.session?.setPodium(true);
      document.documentElement.classList.add('podium-on');
      this.router.openModal(this.podium.screen());
    } else toResults();
    // The session is finished here, so toasts may show over the finish screen.
    this.checkAchievements('finish', {
      mode: plan.mode,
      stageId: def.id,
      biome: def.biome,
      tier: def.tier,
      tutorial: plan.tutorial,
      testDrive: plan.testDrive,
      carId: plan.setup.carId,
      medal,
      restarts: r.restarts,
      run: r.run,
      result: applied,
    });
    this.refreshWallets();
    this.save.saveNow(); // always save on stage finish
  }

  /** Back from the podium to the race view (retry, replay, leaving). */
  private endPodium(): void {
    const p = this.podium;
    if (!p) return;
    this.podium = null;
    p.dispose();
    document.documentElement.classList.remove('podium-on');
    this.session?.setPodium(false);
    this.rig.snap();
  }

  /** Cheering at the podium, 0..1. */
  crowdNoise(level: number): void {
    this.session?.cheer(level);
  }

  // ---------------------------------------------------------------- replay / photo

  /** Finish screen [Watch replay]: this run's ghost recording with chase / trackside / free
   *  cameras. The physics loop is paused meanwhile; the stage is not reloaded. */
  watchReplay(): void {
    const s = this.session;
    if (!s || !s.finished || this.replay) return;
    const g = s.replayGhost();
    if (!g) {
      this.toast('No replay for this run.');
      return;
    }
    this.endPodium();
    this.loop.paused = true;
    s.setPaused(true, false);
    s.setReplayView(true);
    this.replay = new Replay(g, this.rc.scene, this.rc.camera, s.stage.physics.data, this.pw.world);
    track('replay_watch', { stageId: s.stageId });
    this.router.openModal(race.replayControls(this));
    this.checkAchievements('replay');
  }

  /** Back from the replay to the finish screen. */
  exitReplay(): void {
    if (!this.replay) return;
    this.endCinematic();
    if (this.finishModal) this.router.openModal(this.finishModal);
    else this.router.closeModal();
  }

  /** Photo mode (section 13.8): free orbit camera, HUD hidden. From the pause menu it orbits
   *  the live car; from the replay, the replay car at the paused moment. */
  openPhoto(from: 'pause' | 'replay'): void {
    const s = this.session;
    if (!s) return;
    if (from === 'replay') {
      const r = this.replay;
      if (!r) return;
      r.playing = false;
      this.photoPrevCam = r.cam;
      r.setCam('free');
    } else {
      if (!this.loop.paused) return;
      s.photoMode = true;
      this.photoOrbit = new OrbitCam();
      this.photoOrbit.fromCamera(this.rc.camera, this.liveFocus(s));
    }
    this.photoFrom = from;
    document.body.classList.add('gd-photo');
    this.router.openModal(race.photoMode(this));
  }

  /** The orbit camera photo mode drives (for the screen's pointer / key listeners). */
  get photoOrbitCam(): OrbitCam | null {
    return this.photoFrom === 'replay' ? (this.replay?.orbit ?? null) : this.photoOrbit;
  }

  /** Back from photo mode to where it was opened. */
  closePhoto(): void {
    const from = this.photoFrom;
    this.endPhoto();
    if (from === 'replay' && this.replay) {
      this.replay.setCam(this.photoPrevCam);
      this.router.openModal(race.replayControls(this));
    } else if (from === 'pause' && this.session) {
      this.rig.snap();
      this.router.openModal(race.pauseMenu(this));
    } else this.router.closeModal();
  }

  /** Render a frame with the watermark and download it as PNG. */
  async savePhoto(): Promise<void> {
    if (!this.photoFrom) return;
    this.photoCap ??= new PhotoCapture();
    const blob = await this.photoCap.capture(this.rc.renderer, this.rc.scene, this.rc.camera);
    if (!blob) {
      this.toast('Could not save the photo.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
    downloadBlob(blob, `group-dusk-${this.session?.stageId ?? 'photo'}-${stamp}.png`);
    track('photo_save', { from: this.photoFrom });
    this.toast('Photo download started.'); // the browser decides where (or whether) it is saved
    this.checkAchievements('photo');
  }

  private liveFocus(s: RaceSession): THREE.Vector3 {
    const p = s.visual.root.position;
    return this.photoFocus.set(p.x, p.y + CONFIG.replay.lookHeightM, p.z);
  }

  private endPhoto(): void {
    if (this.session) this.session.photoMode = false;
    this.photoOrbit?.detach();
    this.photoOrbit = null;
    this.photoFrom = null;
    document.body.classList.remove('gd-photo');
  }

  /** Leave replay and photo mode (exit, restart, quit). Restores the live view. */
  private endCinematic(): void {
    this.endPhoto();
    const r = this.replay;
    if (!r) return;
    r.dispose();
    this.replay = null;
    const s = this.session;
    if (s) {
      s.setReplayView(false);
      s.setPaused(false, false);
      this.rig.snap();
    }
    this.loop.resetAccumulator();
    this.loop.paused = false;
  }

  // ---------------------------------------------------------------- ads

  /** Rewarded ads can be offered: false once the platform reports ads unavailable (ad
   *  blocker, ads disabled, no SDK in production). Ad buttons are hidden then. */
  get adsOn(): boolean {
    return this.platform.adsAvailable;
  }

  /** Rewarded ad: true only if fully watched. Never while a stage is running. The UI is
   *  blocked from the request until the ad finished or failed (ad requirements). */
  async rewarded(placement: string): Promise<boolean> {
    if (this.adBusy) return false;
    const s = this.session;
    if (s && !s.finished && !this.loop.paused) {
      if (this.isDev) throw new Error('ad requested while driving');
      return false;
    }
    if (!this.platform.adsAvailable) {
      this.toast('Ads are not available right now.');
      return false;
    }
    this.adBusy = true;
    track('ad_offer', { type: 'rewarded', placement });
    this.setAdWait(true);
    let ok = false;
    try {
      ok = await this.platform.rewardedAd();
    } finally {
      this.setAdWait(false);
      this.adBusy = false;
    }
    track('ad_result', { type: 'rewarded', placement, result: ok ? 'watched' : 'error' });
    if (!ok) this.toast(this.platform.adsAvailable ? 'No ad available right now. Please try again later.' : 'Ads are not available right now.');
    return ok;
  }

  /** Midgame ad when leaving the finish screen to the menu (policy: 2 min in, 3 min apart;
   *  the SDK enforces its own spacing too and answers adCooldown). */
  private async midgame(): Promise<void> {
    const now = performance.now() / 1000;
    if (this.adBusy || this.session || !this.platform.adsAvailable || !canShowMidgame(this.adClock, now)) return;
    this.adBusy = true;
    noteMidgame(this.adClock, now);
    track('ad_offer', { type: 'midgame', placement: 'finish_to_menu' });
    this.setAdWait(true);
    try {
      await this.platform.midgameAd();
    } finally {
      this.setAdWait(false);
      this.adBusy = false;
    }
    track('ad_result', { type: 'midgame', placement: 'finish_to_menu', result: 'done' });
  }

  /** Blocks every input (pointer, keys, pad) while an ad is requested or playing. */
  private setAdWait(on: boolean): void {
    this.router.blocked = on;
    if (on && !this.adWaitEl) {
      const el = document.createElement('div');
      el.className = 'gd-adwait';
      el.setAttribute('role', 'status');
      el.innerHTML = '<div class="spin"></div><div>ADVERTISEMENT</div>';
      document.body.appendChild(el);
      this.adWaitEl = el;
    } else if (!on && this.adWaitEl) {
      this.adWaitEl.remove();
      this.adWaitEl = null;
    }
  }

  /** Short message at the bottom of the screen (never blocks input). */
  toast(text: string): void {
    if (!this.toastEl) {
      const el = document.createElement('div');
      el.className = 'gd-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
      this.toastEl = el;
    }
    const el = this.toastEl;
    el.textContent = text;
    el.classList.add('on');
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('on'), CONFIG.ui.toastS * 1000);
  }

  // ---------------------------------------------------------------- loop hooks

  fixedUpdate(step: number): void {
    const s = this.session;
    if (!s) return;
    let inp = this.input.state;
    const ad = this.autodrive;
    if (ad) {
      const v = s.vehicle;
      const q = v.currQuat;
      const k = this.kin;
      k.x = v.currPos.x;
      k.z = v.currPos.z;
      const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
      const fz = 2 * (q.x * q.z - q.w * q.y);
      const l = Math.hypot(fx, fz) || 1;
      k.fx = fx / l;
      k.fz = fz / l;
      k.speed = v.speed;
      k.slip = Math.max(v.wheelSlip[2] ?? 0, v.wheelSlip[3] ?? 0);
      ad.update(k, step, this.autoInput);
      this.autoInput.resetPressed = inp.resetPressed;
      this.autoInput.cameraPressed = inp.cameraPressed;
      inp = this.autoInput;
    }
    if (inp.resetPressed) {
      // R / pad Y / retry: instant restart (closes the finish screen too). A finished Daily
      // Rally stage is already counted, so it cannot be retried.
      if (!(this.plan?.mode === 'dailyRally' && s.finished)) this.restart();
      return;
    }
    s.fixedUpdate(inp, step);
  }

  postPhysics(): void {
    const s = this.session;
    if (!s) return;
    s.postPhysics();
    if (this.autodrive && s.race.events.respawned) this.autodrive.relocate(s.vehicle.currPos.x, s.vehicle.currPos.z);
  }

  render(dt: number, alpha: number): void {
    this.worldDt = Math.min(0.1, dt) * (this.loop.paused ? 0 : this.loop.timeScale);
    this.router.pollGamepad(performance.now() / 1000);
    this.music.sync();
    this.watchQuality(dt);
    const rc = this.rc;
    // An unlock or a mystery box plays over everything, the garage too
    if (this.menuScene) {
      this.menuScene.update(Math.min(dt, 0.05), rc.camera.aspect);
      this.menuScene.render(rc.renderer);
      return;
    }
    if (this.view === 'garage' && this.preview) {
      this.preview.update(dt, rc.camera.aspect);
      this.preview.render(rc.renderer);
      return;
    }
    const s = this.session;
    this.touchPad?.setVisible(s !== null && !s.finished && !this.loop.paused && !this.intro && this.router.modalScreen === null);
    if (s && this.podium) {
      this.loop.timeScale = 1;
      this.podium.frame(dt);
      return;
    }
    if (s && this.replay) {
      this.loop.timeScale = 1;
      this.replay.update(dt);
      const p = this.replay.car.root.position;
      rc.followShadow(p.x, p.y, p.z);
    } else if (s) {
      this.loop.timeScale = s.render(dt, alpha);
      this.intro?.render(dt);
      if (this.photoOrbit) this.photoOrbit.apply(rc.camera, this.liveFocus(s), dt, this.pw.world);
      if (this.intro && !this.intro.visible) return; // the last picture stays until the film begins
    } else {
      if (!this.home) return; // behind the curtain
      this.home.update(Math.min(dt, 0.05));
    }
    this.drawWorld();
  }

  /** One picture of the race: the scene, then (high quality) the rushing edges and the glow of lights. */
  drawWorld(): void {
    const rc = this.rc;
    const s = this.session;
    const fine = rc.quality === 'high';
    rc.camera.updateMatrixWorld();
    rc.sky.mesh.position.copy(rc.camera.position);
    const dt = this.worldDt;
    this.stage?.visual.update(dt, rc.camera);
    this.worldDt = 0;
    const weather = s?.weather ?? this.home?.weather;
    if (rc.real && weather) {
      const still = this.settings.reduceMotion || this.photoOrbit !== null;
      rc.real.post.blur = still ? 0 : 1;
      const rush = s && !this.replay && !still ? Math.max(s.speedFeel, this.intro?.rush ?? 0) : 0;
      rc.real.draw(rc.scene, rc.camera, weather.cars, dt, rush, 1 - weather.tunnel);
      return;
    }
    weather?.mirror(fine ? this.speedBlur.picture : null);
    rc.renderer.render(rc.scene, rc.camera);
    if (!weather || !fine) return;
    const frame = this.speedBlur.grab(rc.renderer);
    const P = this.stage?.params;
    if (P?.def.biome === 'desert' && (P.weather ?? 'clear') === 'clear' && !this.settings.reduceMotion && s && s.weather.tunnel < 0.2) {
      this.heatTime = (this.heatTime + 1 / 60) % 600;
      this.heat.render(rc.renderer, frame, rc.camera, this.heatTime);
    }
    if (s && !this.replay && !this.photoOrbit) this.speedBlur.render(rc.renderer, Math.max(s.speedFeel, this.intro?.rush ?? 0) * CONFIG.speedFx.blur.max);
    const B = CONFIG.weatherFx.bloom;
    this.bloom.render(rc.renderer, frame, frame.image.width, frame.image.height, B.base + (B.dark - B.base) * weather.dark);
  }

  /** Debug autopilot (?autodrive): the AI driver drives the player car. */
  /** Dev / test autopilot (`?autodrive`); the AI chunk is loaded on demand. */
  setAutodrive(on: boolean): void {
    this.autodrive = null;
    const s = this.session;
    if (!on || !s) return;
    void import('./ai/aiSetup').then(({ makeAutoDriver, planDriver }) => {
      if (this.session !== s) return;
      const plan = planDriver(s.stageData, s.vehicle.setup, { gripUse: CONFIG.ai.gripUse[4] ?? 0.985 });
      const d = makeAutoDriver(plan, s.vehicle.setup);
      d.relocate(s.vehicle.currPos.x, s.vehicle.currPos.z);
      this.autodrive = d;
    });
  }

  carName(id: CarId): string {
    return getCarDef(id).name;
  }
}
