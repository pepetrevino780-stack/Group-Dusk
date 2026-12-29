// From DRIVE to the countdown: the loading screen, then a short film over the finished track (the land, the route, your car
// at the map's best sight, the grid), then the driving camera. Nothing here waits for the film: a key press goes straight to
// the countdown, and it starts the moment everything is built.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { getCarDef } from '../car/carDefs';
import { Flyby } from '../camera/flyby';
import { hashString } from '../core/rng';
import { ParkedCar } from '../home/parked';
import { portrait } from '../people/portraits';
import { carShot } from '../render/carShot';
import { BIOME_INFO } from '../stage/biomes';
import { EGGS } from '../stage/eggs';
import { skyOf } from '../stage/scenery';
import { careerStages } from '../stage/stages';
import { terrainHeightAt } from '../stage/terrain';
import { WEATHER_LABEL } from '../stage/weather';
import { LAND_ICON, LOAD_ICON, WEATHER_ICON } from '../ui/loadIcons';
import { screenSky } from '../ui/loadingArt';
import { LoadingScreen, type LoadingFact, type LoadingRival } from '../ui/loadingScreen';
import { mapPic } from '../ui/mapPics';
import type { Ground, Surface } from '../types';
import type { App, DrivePlan } from './app';
import { LEGEND_REWARD } from './career';
import { challengeRace } from './challenge';
import { contractText } from './contracts';
import { DIFFICULTY_LABEL, PROFILE_LABEL } from './difficulty';
import { MOOD_TEXT, RIVALS, moodOf, type Mood, type RivalId } from './grudge';
import { STEPS, type Step } from './loadSteps';
import type { RaceSession } from './session';
import { pickTip, SECRET_HINT } from './tips';

const F = CONFIG.flyby;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const KICKER: Record<DrivePlan['mode'], string> = { career: 'CAREER', timeAttack: 'TIME ATTACK', dailyRecord: 'DAILY RECORD', dailyRally: 'DAILY RALLY', challenge: 'CHALLENGE' };
const TONE: Record<Mood, LoadingRival['tone']> = { respect: 'good', neutral: 'cool', angry: 'angry', revenge: 'revenge' };

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
/** Races of the day are called by their date: "29 DECEMBER". */
const title = (name: string): string => {
  const m = /\d{4}-(\d\d)-(\d\d)/.exec(name);
  return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? ''}` : name;
};

/** Tips shown since the game was opened: the next one is always another. */
let shown = 0;

export class RaceIntro {
  readonly screen: LoadingScreen;
  /** The film will run (settings, no first lesson, no test drive). */
  readonly film: boolean;
  private readonly app: App;
  private session: RaceSession | null = null;
  private flyby: Flyby | null = null;
  private parked: ParkedCar | null = null;
  private shot = -1;
  /** When the wipe hides the picture, and frames drawn behind it (the first ones are slow). */
  private openAt = 0;
  private warm = 0;
  private over = false;
  private readonly focus = new THREE.Vector3();

  /** `live`: this very place is already on the screen behind the page. */
  constructor(app: App, plan: DrivePlan, live: boolean) {
    this.app = app;
    const p = plan.params;
    const s = app.save.data;
    const st = app.settings;
    const biome = p.def.biome;
    const sky = screenSky(biome, skyOf(p.def.id));
    this.film = st.intro && !plan.tutorial && !plan.testDrive;
    const ids: readonly RivalId[] = plan.duel ? [plan.duel] : plan.mode === 'career' && !plan.tutorial && st.rivals ? app.rivalsHere() : [];
    const cr = plan.challenge ? challengeRace(plan.challenge.tier, plan.challenge.race) : null;
    const scene = app.talkScene(plan);
    const rivals: LoadingRival[] = cr
      ? cr.rivals.map((r) => ({ name: r.name, status: '', tone: 'cool', trait: app.carName(r.carId).toUpperCase(), color: '#ffd166' }))
      : ids.map((id) => {
          const g = s.grudges[id];
          const mood = moodOf(g.heat);
          return {
            name: RIVALS[id].name, color: RIVALS[id].color, face: portrait(id, mood), status: g.met ? MOOD_TEXT[mood] : 'NEW RIVAL', tone: TONE[mood],
            trait: plan.difficulty ? PROFILE_LABEL[RIVALS[id].profile] : RIVALS[id].nick, quote: app.talk.before(id, 'load', g, scene), heat: Math.round(Math.max(-5, Math.min(5, g.heat))),
          };
        });
    const night = (p.night ?? 0) > 0.4;
    const weather = p.weather ?? 'clear';
    const drive = getCarDef(plan.setup.carId).cfg.drive;
    const grounds = [...new Set((p.course?.marks.grounds ?? p.surfaces).map((x: { surface: Surface; ground?: Ground }): Ground => x.ground ?? (biome === 'snow' && x.surface !== 'tarmac' ? 'snow' : x.surface)))];
    const tip = pickTip(
      {
        biome, grounds, drive, jumps: p.jumps.length > 0, sides: app.sidePathsOf(p), laps: p.def.laps, night,
        weather, zones: (p.course?.marks.zones ?? []).map((z) => z.kind), fast: !p.course,
        nitro: s.nitro, rivals: ids, duel: plan.duel !== undefined, egg: EGGS[p.def.id] !== undefined && !s.eggs.includes(p.def.id), touch: app.mobile,
        easy: st.handling === 'easy', line: st.raceLine === 'on' || (st.raceLine === 'auto' && (CONFIG.raceLine.autoStages as readonly string[]).includes(p.def.id)), races: s.races, level: plan.difficulty,
      },
      shown++,
    );
    const facts: LoadingFact[] = [
      { icon: LAND_ICON[biome], text: BIOME_INFO[biome].name, cls: 'land' },
      { icon: WEATHER_ICON[weather], text: WEATHER_LABEL[weather].toUpperCase() },
      ...(night && weather !== 'night' ? [{ icon: LOAD_ICON.night, text: 'NIGHT' }] : []),
      { icon: LOAD_ICON.surface, text: p.surfaceLabel.toUpperCase() },
      { icon: LOAD_ICON.distance, text: `${(p.def.lengthM / 1000).toFixed(1)} KM` },
      ...(p.def.laps > 1 ? [{ icon: LOAD_ICON.laps, text: `${p.def.laps} LAPS` }] : []),
    ];
    const land = plan.mode === 'career' ? careerStages(biome) : [];
    const at = land.findIndex((x) => x.def.id === p.def.id);
    const look = plan.setup.look;
    this.screen = new LoadingScreen(document.body, {
      biome,
      picture: mapPic(p.def.id),
      sky: skyOf(p.def.id),
      seed: hashString(p.def.id),
      level: plan.difficulty,
      kicker: plan.duel ? `DUEL WITH ${RIVALS[plan.duel].name.toUpperCase()}` : plan.testDrive ? 'TEST DRIVE' : `${KICKER[plan.mode]}${plan.difficulty ? ` · ${DIFFICULTY_LABEL[plan.difficulty]}` : ''}`,
      event: at >= 0 && !plan.duel && !plan.testDrive ? `RACE ${at + 1} OF ${land.length}` : plan.mode === 'dailyRally' ? `STAGE ${(s.dailyRally?.day === app.day ? s.dailyRally.stage : 0) + 1} OF ${CONFIG.daily.rallyStages}` : '',
      name: title(p.name),
      line: p.character ?? '',
      facts,
      deals: plan.contracts.map((c) => ({ who: c.sponsor.toUpperCase(), text: contractText(c), bonus: `+${Math.round(CONFIG.contracts.bonusFrac * 100)}% COINS` })),
      cut: plan.direct === true,
      live,
      tip,
      secret: plan.difficulty === 'hard' && plan.mode === 'career' && !s.career.claimed.includes(LEGEND_REWARD) ? SECRET_HINT : null,
      rivals,
      rivalsTitle: plan.duel ? 'ONE AGAINST ONE' : 'WATCH OUT FOR',
      car: { who: app.save.data.driver.name.toUpperCase(), name: app.carName(plan.setup.carId), tag: drive, number: look.raceNumber, color: look.primary, shot: live ? null : carShot(app.rc.renderer, plan.setup.carId, look, biome, app.mobile ? 512 : 896, app.mobile ? 256 : 448, true) },
      colors: { top: hex(sky.top), mid: hex(sky.mid), horizon: hex(sky.horizon), sun: hex(sky.sun), ground: hex(sky.ground) },
      touch: app.mobile,
      calm: st.reduceMotion,
    });
    this.screen.onSkip = () => {
      if (this.session) this.end();
    };
    app.router.blocked = true;
  }

  get started(): boolean {
    return this.session !== null;
  }

  /** The world may be drawn: not while the race is put together, nor before the wipe hides the change. */
  get visible(): boolean {
    return this.over || (this.flyby !== null && performance.now() >= this.openAt);
  }

  step(s: Step): void {
    const [v, what] = STEPS[s];
    this.screen.step(v, what);
  }

  /** Your car for the film. It goes when the film is over. */
  park(car: ParkedCar): void {
    this.parked = car;
    car.fill = F.carFill;
    car.highest = F.carHighest;
    car.mid = 0.5;
    car.setArea(this.screen.freeArea());
  }

  /** Everything is built. The race waits on the grid until the shots are over. */
  start(session: RaceSession): void {
    this.session = session;
    if (this.over) return;
    if (this.screen.skipped || !this.film) {
      this.end();
      return;
    }
    session.setIntro(true);
    const st = session.stage.physics;
    const car = this.parked;
    this.flyby = new Flyby({
      data: st.data, ground: (x, z) => terrainHeightAt(st.terrain, x, z), front: session.gridFront(), player: session.vehicle.currPos.clone(),
      car: car ? { s: car.s, at: car.at, view: car.view } : null, cave: st.scenery.cave !== null, calm: this.app.settings.reduceMotion,
    });
    this.openAt = performance.now() + this.screen.wipe();
  }

  /** After the session drew its frame: moves the camera. */
  render(dt: number): void {
    const { flyby: fly, session } = this;
    if (!fly || !session || this.over) return;
    this.screen.poll();
    if (this.over || !this.visible) return;
    const rc = this.app.rc;
    // The first pictures take their time: the film starts after them
    const run = this.warm >= 2 ? Math.min(dt, 0.05) : 0;
    if (this.warm++ === 2) this.screen.reveal();
    fly.update(run, rc.camera, this.focus);
    const { name, u, k } = fly.now();
    const car = this.parked;
    if (k !== this.shot) {
      this.shot = k;
      const grid = name === 'grid';
      session.showGrid(grid);
      car?.show(!grid);
      if (name === 'car') {
        car?.setArea(this.screen.freeArea());
        car?.snap();
        car?.enter();
      } else car?.leave();
      if (grid) this.screen.onGrid();
      if (this.warm > 2) this.app.audio.whoosh(name === 'run' ? 0.9 : 0.45);
    }
    if (car && name === 'car') {
      const in_ = this.app.settings.reduceMotion ? 0 : (1 - u) ** 2;
      Object.assign(car.dolly, { side: -F.dollySide * in_, back: F.dollyBack * in_, up: F.dollyUp * in_ });
    }
    if (name !== 'grid') car?.update(run);
    rc.followShadow(this.focus.x, this.focus.y, this.focus.z);
    rc.sky.mesh.position.set(rc.camera.position.x, 0, rc.camera.position.z); // the lens is far from what it looks at
    rc.camera.updateMatrixWorld();
    const dark = session.drawFilm(run, fly.place, name === 'grid' ? null : (car?.lit ?? null));
    if (name === 'car') car?.light(dark);
    if (fly.done) this.end();
  }

  /** Speed blur of the running shot, 0..1. */
  get rush(): number {
    return this.flyby && this.shot >= 0 && !this.app.settings.reduceMotion ? this.flyby.rush : 0;
  }

  /** On to the countdown (also called when the race is left). */
  end(): void {
    if (this.over) return;
    this.over = true;
    const skipped = this.flyby !== null && !this.flyby.done;
    this.flyby = null;
    this.parked?.dispose();
    this.parked = null;
    this.session?.setIntro(false);
    if (skipped) this.app.rig.snap();
    this.screen.close();
    this.app.router.blocked = false;
    this.app.introOver(this);
  }
}
