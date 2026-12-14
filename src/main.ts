// Boot (CLAUDE.md section 4) + the phase-5 stage loop: first-time players go straight into the
// tutorial stage (forest-01) with one "Drive" button; returning players pick a stage.
import './ui/base.css';
import { CONFIG } from './config';
import { FixedLoop } from './core/loop';
import { InputManager } from './core/input';
import { createPhysicsWorld, initRapier } from './core/physics';
import { SaveStore } from './core/saveStore';
import { LocalPlatform } from './platform/platform';
import { defaultSetup } from './car/setup';
import { getCarDef } from './car/carDefs';
import { createRenderContext } from './render/renderer';
import { CameraRig } from './camera/cameras';
import { AudioEngine } from './fx/audio';
import { DamageSystem } from './car/damage';
import { RaceSession, type LoadedStage } from './game/session';
import { track, useDefaultSink } from './game/analytics';
import { buildStagePhysics } from './stage/stagePhysics';
import { buildStageVisual } from './stage/stageVisual';
import { STAGES, getStage } from './stage/stages';
import { poseAtSample } from './stage/stageGen';
import { buildRacingLine } from './game/ai/racingLine';
import { speedProfile } from './game/ai/speedProfile';
import { AutoDriver } from './game/ai/driver';
import { loadFonts } from './ui/fonts';
import { StartCard, type StartChoice } from './ui/startCard';
import type { CarId, InputState } from './types';

const noop = (): void => {};

async function boot(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app missing');
  const isDev = import.meta.env.DEV;
  useDefaultSink(isDev);
  const params = new URLSearchParams(location.search);

  // 2-3. Platform (never throws), loading start.
  const platform = new LocalPlatform(isDev);
  await platform.init();
  platform.loadingStart();

  // 4. Physics + renderer.
  await initRapier(); // MUST finish before any RAPIER.* call
  const returning = SaveStore.exists(platform);
  // 5. Save + settings.
  const save = new SaveStore(platform);
  const settings = save.data.settings;
  if (params.has('reduceMotion')) settings.reduceMotion = true;
  const rc = createRenderContext(app, settings.quality, () => {
    const msg = document.createElement('div');
    msg.className = 'fatal';
    msg.textContent = 'Graphics context lost. Please reload the page.';
    document.body.appendChild(msg);
  });
  const pw = createPhysicsWorld();
  const audio = new AudioEngine();
  audio.installUnlock(window);
  audio.setVolume(settings.volume);
  const input = new InputManager();
  input.attach(window);
  const rig = new CameraRig(rc.camera);
  const damage = new DamageSystem();

  // 6. Only what the first drive needs: UI fonts + one stage.
  await loadFonts();
  const loadStage = (id: string): LoadedStage => {
    const p = getStage(id);
    const physics = buildStagePhysics(pw, p);
    const visual = buildStageVisual(rc.scene, physics, CONFIG.quality[settings.quality].treeDensity);
    return {
      params: p,
      physics,
      visual,
      dispose() {
        visual.dispose();
        physics.dispose();
      },
    };
  };
  /** Stage i is open once the tutorial is done or the previous stage has a medal. */
  const unlocked = (): string[] =>
    STAGES.filter((_s, i) => i === 0 || (i === 1 && save.data.tutorialDone) || (save.data.medals[STAGES[i - 1]?.def.id ?? ''] ?? 'none') !== 'none').map((s) => s.def.id);
  const requested = params.get('stage');
  const firstId = requested && STAGES.some((s) => s.def.id === requested) ? requested : !save.data.tutorialDone ? 'forest-01' : (unlocked().at(-1) ?? 'forest-01');
  let stage = loadStage(firstId);

  // 7. Loading done.
  platform.loadingStop();
  document.getElementById('boot')?.classList.add('hide');
  track('session_start', { firstSession: !returning, device: platform.isMobile() ? 'mobile' : 'desktop', quality: settings.quality });

  let session: RaceSession | null = null;
  let autodrive: AutoDriver | null = null;
  const autoInput: InputState = { steer: 0, throttle: 0, brake: 0, handbrake: false, resetPressed: false, cameraPressed: false };
  const kin = { x: 0, z: 0, fx: 1, fz: 0, speed: 0 };
  const debugHud = params.has('debug') ? document.createElement('div') : null;
  if (debugHud) {
    debugHud.className = 'dev-hud';
    document.body.appendChild(debugHud);
  }
  let lastDebug = '';

  /** Debug autopilot (?autodrive): the AI driver from game/ai drives the player car. */
  const makeAutodrive = (s: LoadedStage, carId: CarId): AutoDriver => {
    const A = CONFIG.ai;
    const H = CONFIG.handling;
    const def = getCarDef(carId);
    const line = buildRacingLine(s.physics.data, { insideFrac: A.insideFrac, fullAtCurv: A.fullInsideCurv, smoothSamples: Math.round(A.lineSmoothM / CONFIG.stage.sampleM / 2) });
    const prof = speedProfile(line.curvature, line.s, line.count, line.closed, line.lengthM, { mu: A.profileMu * (A.gripUse[4] ?? 1), g: A.gravity, accel: A.accelLimit, vmax: def.cfg.vmax });
    const d = new AutoDriver(line, prof, {
      wheelbase: def.wheels[0].pos.x - def.wheels[2].pos.x,
      maxSteerAt: (v) => H.maxSteerLow + (H.maxSteerHigh - H.maxSteerLow) * Math.min(1, v / def.cfg.vmax),
    });
    d.relocate(s.physics.spawn.pos.x, s.physics.spawn.pos.z);
    return d;
  };

  const nextOf = (id: string): string | null => {
    const i = STAGES.findIndex((s) => s.def.id === id);
    return STAGES[i + 1]?.def.id ?? null;
  };

  const startSession = (id: string): void => {
    session?.dispose();
    session = null;
    if (stage.params.def.id !== id) {
      stage.dispose();
      stage = loadStage(id);
    }
    const setup = save.data.setups[save.data.ownedCars[0] ?? 'comet'] ?? defaultSetup('comet');
    const next = nextOf(id);
    session = new RaceSession({ rc, pw, rig, audio, settings, damage, uiRoot: document.body, save, platform }, stage, setup, {
      tutorial: stage.params.tutorial && !save.data.tutorialDone && !params.has('noTutorial'),
      nextLabel: next ? getStage(next).name : null,
      onNext: () => {
        if (next) startSession(next);
      },
    });
    autodrive = params.has('autodrive') ? makeAutodrive(stage, setup.carId) : null;
    loop.resetAccumulator();
  };

  const relocateAutodrive = (): void => {
    if (autodrive && session?.race.events.respawned) autodrive.relocate(session.vehicle.currPos.x, session.vehicle.currPos.z);
  };

  const loop = new FixedLoop({
    savePrevTransforms: () => session?.savePrev(),
    pollInput: () => {
      input.poll(CONFIG.physics.step);
    },
    fixedUpdate: (step) => {
      const s = session;
      if (!s) return;
      let inp = input.state;
      if (autodrive) {
        const v = s.vehicle;
        const q = v.currQuat;
        kin.x = v.currPos.x;
        kin.z = v.currPos.z;
        const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
        const fz = 2 * (q.x * q.z - q.w * q.y);
        const l = Math.hypot(fx, fz) || 1;
        kin.fx = fx / l;
        kin.fz = fz / l;
        kin.speed = v.speed;
        autodrive.update(kin, step, autoInput);
        autoInput.resetPressed = input.state.resetPressed;
        autoInput.cameraPressed = input.state.cameraPressed;
        inp = autoInput;
      }
      s.fixedUpdate(inp, step);
    },
    stepPhysics: () => pw.world.step(pw.eventQueue),
    drainEvents: () => {
      damage.drain(pw.eventQueue); // collect first, act after the drain (pitfall 17)
      pw.eventQueue.drainCollisionEvents(session ? session.onCollision : noop);
    },
    postPhysics: () => {
      session?.postPhysics();
      relocateAutodrive();
    },
    render: (dt, alpha) => {
      const s = session;
      if (s) {
        loop.timeScale = s.render(dt, alpha);
        if (debugHud) {
          const v = s.vehicle;
          const m = rc.renderer.info.memory;
          const t = `${Math.round(Math.abs(v.speed) * 3.6)} km/h  s ${Math.round(s.race.progress.s)}  edge ${s.race.progress.edge.toFixed(1)}  debris ${damage.debris.count}  geo ${m.geometries}  tex ${m.textures}`;
          if (t !== lastDebug) debugHud.textContent = lastDebug = t;
        }
      }
      rc.renderer.render(rc.scene, rc.camera);
    },
  });

  window.addEventListener('resize', () => rc.resize());
  document.addEventListener('visibilitychange', () => {
    loop.paused = document.hidden;
    audio.setMuted('hidden', document.hidden);
    if (document.hidden) platform.gameplayStop();
    else {
      loop.resetAccumulator();
      if (session && session.race.phase !== 'finished') platform.gameplayStart();
    }
    input.clear();
  });
  window.addEventListener('pagehide', () => save.saveNow());

  // Expose a tiny debug handle for automated browser checks (no gameplay effect).
  (window as unknown as { __gd?: unknown }).__gd = {
    get session() {
      return session;
    },
    get stage() {
      return stage;
    },
    loop,
    rc,
    damage,
    pw,
    save,
    startSession,
    /** Debug: toggle the autopilot (browser checks of ghost playback). */
    setAutodrive(on: boolean) {
      autodrive = on && session ? makeAutodrive(stage, session.vehicle.setup.carId) : null;
    },
  };

  // 8. Behind the card: a view down the start straight.
  const d0 = stage.physics.data;
  const sp = poseAtSample(d0, Math.max(0, d0.spawnIndex - 6), 3, { pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 } });
  const k = Math.min(d0.count - 1, d0.spawnIndex + 25) * 3;
  rc.camera.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
  rc.camera.lookAt(d0.pos[k] ?? 0, (d0.pos[k + 1] ?? 0) + 1, d0.pos[k + 2] ?? 0);
  rc.followShadow(sp.pos.x, sp.pos.y, sp.pos.z);
  rc.renderer.render(rc.scene, rc.camera);
  // First-time player: one Drive button into the tutorial. Returning: choose an open stage.
  const ids = returning && save.data.tutorialDone ? unlocked() : [firstId];
  const choices: StartChoice[] = ids.map((id) => {
    const p = getStage(id);
    return { id, name: p.name, bestMs: save.data.bestMs[id] ?? null, medal: save.data.medals[id] ?? 'none', goldMs: p.def.medalTimesMs.gold };
  });
  const go = (id: string): void => {
    card.dispose();
    startSession(id);
    loop.start();
  };
  const card = new StartCard(document.body, 'GROUP DUSK', save.data.tutorialDone ? 'Choose a stage' : `Stage 1: ${getStage(firstId).name}`, choices, go);
  if (params.has('autostart')) go(firstId);
}

boot().catch((e: unknown) => {
  console.error(e);
  const msg = document.querySelector('#boot .msg');
  if (msg) msg.textContent = 'FAILED TO START — PLEASE RELOAD';
});
