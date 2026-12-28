// From DRIVE to the countdown: the loading screen, then the opening shots over the finished track, then the
// driving camera. Any key goes straight to the countdown.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { getCarDef } from '../car/carDefs';
import { Flyby } from '../camera/flyby';
import { hashString } from '../core/rng';
import { carShot } from '../render/carShot';
import { EGGS } from '../stage/eggs';
import { skyOf } from '../stage/scenery';
import { terrainHeightAt } from '../stage/terrain';
import { screenSky } from '../ui/loadingArt';
import { LoadingScreen, type LoadingRival } from '../ui/loadingScreen';
import type { Ground, Surface } from '../types';
import type { App, DrivePlan } from './app';
import { challengeRace } from './challenge';
import { contractText } from './contracts';
import { MOOD_TEXT, RIVALS, moodOf, portrait, type RivalId } from './grudge';
import type { RaceSession } from './session';
import { pickTip } from './tips';
import { DIFFICULTY_LABEL, PROFILE_LABEL } from './difficulty';

const F = CONFIG.flyby;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const KICKER: Record<DrivePlan['mode'], string> = { career: 'CAREER', timeAttack: 'TIME ATTACK', dailyRecord: 'DAILY RECORD', dailyRally: 'DAILY RALLY', challenge: 'CHALLENGE' };

/** Tips shown since the game was opened: the next one is always another. */
let shown = 0;

export class RaceIntro {
  readonly screen: LoadingScreen;
  private readonly app: App;
  private readonly wantShots: boolean;
  private session: RaceSession | null = null;
  private flyby: Flyby | null = null;
  private shot = -1;
  private over = false;
  private readonly focus = new THREE.Vector3();

  constructor(app: App, plan: DrivePlan) {
    this.app = app;
    const p = plan.params;
    const s = app.save.data;
    const st = app.settings;
    const biome = p.def.biome;
    const sky = screenSky(biome, skyOf(p.def.id));
    this.wantShots = st.intro && !plan.tutorial && !plan.testDrive;
    const ids: readonly RivalId[] = plan.duel ? [plan.duel] : plan.mode === 'career' && !plan.tutorial && st.rivals ? app.rivalsHere() : [];
    const cr = plan.challenge ? challengeRace(plan.challenge.tier, plan.challenge.race) : null;
    const rivals: LoadingRival[] = cr
      ? cr.rivals.map((r) => ({ name: r.name, sub: app.carName(r.carId), color: '#ffd166' }))
      : ids.map((id) => ({ name: RIVALS[id].name, sub: `${MOOD_TEXT[moodOf(s.grudges[id].heat)]}${plan.difficulty ? ` · ${PROFILE_LABEL[RIVALS[id].profile]}` : ''}`, color: RIVALS[id].color, face: portrait(id, moodOf(s.grudges[id].heat)) }));
    const grounds = [...new Set((p.course?.marks.grounds ?? p.surfaces).map((x: { surface: Surface; ground?: Ground }): Ground => x.ground ?? (biome === 'snow' && x.surface !== 'tarmac' ? 'snow' : x.surface)))];
    const tip = pickTip(
      {
        biome, grounds, drive: getCarDef(plan.setup.carId).cfg.drive, jumps: p.jumps.length > 0, sides: app.sidePathsOf(p), laps: p.def.laps, night: (p.night ?? 0) > 0.4,
        weather: p.weather ?? 'clear', zones: (p.course?.marks.zones ?? []).map((z) => z.kind), fast: !p.course,
        nitro: s.nitro, rivals: ids, duel: plan.duel !== undefined, egg: EGGS[p.def.id] !== undefined && !s.eggs.includes(p.def.id), touch: app.mobile,
        easy: st.handling === 'easy', line: st.raceLine === 'on' || (st.raceLine === 'auto' && (CONFIG.raceLine.autoStages as readonly string[]).includes(p.def.id)), races: s.races, level: plan.difficulty,
      },
      shown++,
    );
    this.screen = new LoadingScreen(document.body, {
      biome,
      sky: skyOf(p.def.id),
      seed: hashString(p.def.id),
      kicker: plan.duel ? `DUEL WITH ${RIVALS[plan.duel].name.toUpperCase()}` : plan.testDrive ? `TEST DRIVE: ${app.carName(plan.setup.carId).toUpperCase()}` : `${KICKER[plan.mode]}${plan.difficulty ? ` · ${DIFFICULTY_LABEL[plan.difficulty]}` : ''}`,
      name: p.name,
      facts: [p.surfaceLabel.toUpperCase(), `${(p.def.lengthM / 1000).toFixed(1)} KM${p.def.laps > 1 ? ` × ${p.def.laps} LAPS` : ''}`, ...((p.night ?? 0) > 0.4 ? ['NIGHT'] : [])],
      deals: plan.contracts.map((c) => `${c.sponsor.toUpperCase()}: ${contractText(c)}  +${Math.round(CONFIG.contracts.bonusFrac * 100)}% COINS`),
      cut: plan.direct === true,
      tip,
      rivals,
      rivalsTitle: plan.duel ? 'ONE AGAINST ONE' : 'WATCH OUT FOR',
      car: carShot(app.rc.renderer, plan.setup.carId, plan.setup.look, biome, app.mobile ? 512 : 800, app.mobile ? 204 : 320),
      colors: { top: hex(sky.top), mid: hex(sky.mid), horizon: hex(sky.horizon), sun: hex(sky.sun), ground: hex(sky.ground) },
      touch: app.mobile,
      calm: st.reduceMotion,
      shots: this.wantShots,
    });
    this.screen.onSkip = () => {
      if (this.session) this.end();
    };
    app.router.blocked = true;
  }

  get started(): boolean {
    return this.session !== null;
  }

  progress(v: number): void {
    this.screen.progress(v);
  }

  /** Everything is built. The race waits on the grid until the shots are over. */
  start(session: RaceSession): void {
    this.session = session;
    this.screen.progress(1);
    if (this.over) return;
    if (this.screen.skipped || !this.wantShots) {
      this.end();
      return;
    }
    session.setIntro(true);
    const st = session.stage.physics;
    const front = session.gridFront();
    this.flyby = new Flyby({ data: st.data, ground: (x, z) => terrainHeightAt(st.terrain, x, z), front, player: session.vehicle.currPos.clone(), calm: this.app.settings.reduceMotion });
  }

  /** After the session drew its frame: moves the camera. */
  render(dt: number): void {
    const fly = this.flyby;
    if (!fly || this.over) return;
    this.screen.poll();
    if (this.over) return;
    const live = performance.now() - this.screen.openedAt >= F.artMinS * 1000;
    if (live && this.shot < 0) this.screen.reveal();
    fly.update(live ? Math.min(dt, 0.05) : 0, this.app.rc.camera, this.focus);
    const rc = this.app.rc;
    rc.followShadow(this.focus.x, this.focus.y, this.focus.z);
    rc.sky.mesh.position.set(rc.camera.position.x, 0, rc.camera.position.z); // the lens is far from what it looks at
    const { name, k } = fly.now();
    if (live && k !== this.shot) {
      this.shot = k;
      if (name === 'grid') this.screen.showCards();
      if (name === 'run') this.app.audio.whoosh(0.9);
      else if (k > 0) this.app.audio.whoosh(0.45);
    }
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
    this.session?.setIntro(false);
    if (skipped) this.app.rig.snap();
    this.screen.close();
    this.app.router.blocked = false;
    this.app.introOver(this);
  }
}
