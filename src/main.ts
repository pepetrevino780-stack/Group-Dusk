// Boot (CLAUDE.md section 4): loading screen -> platform -> Rapier + renderer -> save/settings ->
// first stage -> loading done -> first-time player straight into the tutorial with one "Drive"
// button, returning player to the main menu. The App (game/app.ts) owns the screen flow.
import './ui/base.css';
import './ui/screens.css';
import { CONFIG } from './config';
import { FixedLoop } from './core/loop';
import { InputManager } from './core/input';
import { createPhysicsWorld, initRapier } from './core/physics';
import { SaveStore } from './core/saveStore';
import { createPlatform } from './platform/crazy';
import { createRenderContext } from './render/renderer';
import { CameraRig } from './camera/cameras';
import { AudioEngine } from './fx/audio';
import { DamageSystem } from './car/damage';
import { App } from './game/app';
import { track, useDefaultSink } from './game/analytics';
import { findStage } from './stage/stages';
import { loadFonts } from './ui/fonts';

const noop = (): void => {};

async function boot(): Promise<void> {
  const host = document.getElementById('app');
  if (!host) throw new Error('#app missing');
  const isDev = import.meta.env.DEV;
  useDefaultSink(isDev);
  const params = new URLSearchParams(location.search);

  // 2-3. Platform (never throws): CrazyGames SDK v3 when usable, else the local fallback.
  const platform = await createPlatform(isDev, params);
  await platform.init();
  platform.loadingStart();
  document.documentElement.classList.toggle('mobile', platform.isMobile());
  // No browser context menu on the game (section 13.2).
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // 4. Physics + renderer.
  await initRapier(); // MUST finish before any RAPIER.* call
  const returning = SaveStore.exists(platform);
  // 5. Save + settings.
  const save = new SaveStore(platform);
  const settings = save.data.settings;
  if (params.has('reduceMotion')) settings.reduceMotion = true;
  const rc = createRenderContext(host, settings.quality, () => {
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
  const debugHud = params.has('debug') ? document.createElement('div') : null;
  if (debugHud) {
    debugHud.className = 'dev-hud';
    document.body.appendChild(debugHud);
  }
  let lastDebug = '';

  let app: App | null = null;
  const loop = new FixedLoop({
    savePrevTransforms: () => app?.session?.savePrev(),
    pollInput: () => {
      input.poll(CONFIG.physics.step); // ONLY here, never in render
    },
    fixedUpdate: (step) => app?.fixedUpdate(step),
    stepPhysics: () => {
      if (app?.session) pw.world.step(pw.eventQueue);
    },
    drainEvents: () => {
      damage.drain(pw.eventQueue); // collect first, act after the drain (pitfall 17)
      const s = app?.session;
      pw.eventQueue.drainCollisionEvents(s ? s.onCollision : noop);
    },
    postPhysics: () => app?.postPhysics(),
    render: (dt, alpha) => {
      app?.render(dt, alpha);
      const s = app?.session;
      if (debugHud && s) {
        const v = s.vehicle;
        const m = rc.renderer.info.memory;
        const t = `${Math.round(Math.abs(v.speed) * 3.6)} km/h  s ${Math.round(s.race.progress.s)}  edge ${s.race.progress.edge.toFixed(1)}  debris ${damage.debris.count}  geo ${m.geometries}  tex ${m.textures}`;
        if (t !== lastDebug) debugHud.textContent = lastDebug = t;
      }
    },
  });

  // 6. Only what the first screen needs: UI fonts + one stage (the menu backdrop / stage 1).
  await loadFonts();
  const a = new App({ platform, save, rc, pw, audio, input, rig, damage, loop, isDev, params });
  app = a;
  await a.loadMenuStage();

  // 7. Loading done.
  platform.loadingStop();
  document.getElementById('boot')?.classList.add('hide');
  track('session_start', { firstSession: !returning, device: platform.isMobile() ? 'mobile' : 'desktop', quality: settings.quality });

  window.addEventListener('resize', () => rc.resize());
  document.addEventListener('visibilitychange', () => {
    audio.setMuted('hidden', document.hidden);
    input.clear();
    if (document.hidden) {
      // Pause and mute, but send no gameplayStop: the CrazyGames docs say not to report focus
      // changes (the platform tracks them). Resuming from the pause menu sends gameplayStart,
      // which the wrapper ignores while gameplay is still marked as running. NOTES phase 7.
      if (a.session && !a.session.finished) a.pause(false); // shows the pause menu
      loop.paused = true;
    } else {
      loop.resetAccumulator();
      // Stay paused while the pause menu (or any modal over a drive) is up.
      if (!(a.session && a.router.modalScreen)) loop.paused = false;
    }
  });
  window.addEventListener('pagehide', () => save.saveNow());

  // Handle for automated browser checks: development, or ?gd in the address.
  if (isDev || params.has('gd')) (window as unknown as { __gd?: unknown }).__gd = {
    app: a,
    platform,
    get session() {
      return a.session;
    },
    get stage() {
      return a.stage;
    },
    loop,
    rc,
    damage,
    pw,
    save,
    setAutodrive(on: boolean) {
      a.setAutodrive(on);
    },
  };

  // 8. First-time player: one Drive button into the tutorial. Returning: main menu.
  loop.start();
  const requested = params.get('stage');
  if (params.has('autostart')) {
    void a.drive(a.careerPlan(requested && findStage(requested) ? requested : 'forest-01'));
  } else if (!save.data.tutorialDone) {
    a.showFirstRun();
  } else {
    a.showMain();
  }
}

function hasWebGL(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

boot().catch((e: unknown) => {
  console.error(e);
  const msg = document.querySelector('#boot .msg');
  if (msg) msg.textContent = hasWebGL() ? 'FAILED TO START — PLEASE RELOAD' : 'THIS GAME NEEDS 3D GRAPHICS (WEBGL). PLEASE SWITCH ON HARDWARE ACCELERATION OR TRY ANOTHER BROWSER.';
  document.getElementById('boot')?.classList.add('failed');
});
