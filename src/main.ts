// Phase 4: driving prototype + game feel + damage (hanging/detached parts, debris, smoke).
import './ui/base.css';
import { CONFIG } from './config';
import { FixedLoop } from './core/loop';
import { InputManager } from './core/input';
import { createPhysicsWorld, initRapier } from './core/physics';
import { defaultSetup } from './car/setup';
import { buildTestGround } from './stage/testGround';
import { buildTestGroundVisual } from './stage/testGroundVisual';
import { createRenderContext } from './render/renderer';
import { CameraRig } from './camera/cameras';
import { AudioEngine } from './fx/audio';
import { DamageSystem } from './car/damage';
import { RaceSession } from './game/session';
import { defaultSettings } from './game/settings';
import { track, useDefaultSink } from './game/analytics';

const noop = (): void => {};

async function boot(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app missing');
  useDefaultSink(import.meta.env.DEV);
  const settings = defaultSettings(false);
  const params = new URLSearchParams(location.search);
  if (params.has('reduceMotion')) settings.reduceMotion = true;

  await initRapier(); // MUST finish before any RAPIER.* call
  const rc = createRenderContext(app, settings.quality, () => {
    const msg = document.createElement('div');
    msg.className = 'fatal';
    msg.textContent = 'Graphics context lost. Please reload the page.';
    document.body.appendChild(msg);
  });
  const pw = createPhysicsWorld();
  const ground = buildTestGround(pw);
  buildTestGroundVisual(rc.scene, ground);

  const audio = new AudioEngine();
  audio.installUnlock(window);
  audio.setVolume(settings.volume);
  const input = new InputManager();
  input.attach(window);
  const rig = new CameraRig(rc.camera);
  const damage = new DamageSystem();
  const session = new RaceSession(
    { rc, pw, rig, audio, settings, damage, uiRoot: document.body },
    { stageId: 'test-ground', spawn: ground.spawn, biome: 'forest', dispose: () => ground.dispose() },
    defaultSetup('comet'),
  );

  const hud = document.createElement('div');
  hud.className = 'dev-hud';
  document.body.appendChild(hud);
  let lastHud = '';

  const loop = new FixedLoop({
    savePrevTransforms: () => session.savePrev(),
    pollInput: () => {
      input.poll(CONFIG.physics.step);
    },
    fixedUpdate: (step) => session.fixedUpdate(input.state, step),
    stepPhysics: () => pw.world.step(pw.eventQueue),
    drainEvents: () => {
      damage.drain(pw.eventQueue); // collect first, act after the drain (pitfall 17)
      pw.eventQueue.drainCollisionEvents(noop);
    },
    postPhysics: () => session.postPhysics(),
    render: (dt, alpha) => {
      loop.timeScale = session.render(dt, alpha);
      const v = session.vehicle;
      const d = session.damage;
      let parts = '';
      for (const p of d.list) parts += p.state === 'ok' ? 'o' : p.state === 'hanging' ? 'h' : 'd';
      const text = `${Math.round(Math.abs(v.speed) * 3.6)} km/h  G${v.gear}  air ${v.airTime.toFixed(1)}  skid ${session.skidQuads}  dmg ${parts} eng ${Math.round(d.engineHealth)} debris ${damage.debris.count}`;
      if (text !== lastHud) {
        hud.textContent = text;
        lastHud = text;
      }
      rc.renderer.render(rc.scene, rc.camera);
    },
  });

  window.addEventListener('resize', () => rc.resize());
  document.addEventListener('visibilitychange', () => {
    loop.paused = document.hidden;
    audio.setMuted('hidden', document.hidden);
    if (!document.hidden) loop.resetAccumulator();
    input.clear();
  });
  document.getElementById('boot')?.classList.add('hide');
  track('session_start', { firstSession: true, device: 'desktop', quality: settings.quality });
  // Expose a tiny debug handle for automated browser checks (no gameplay effect).
  (window as unknown as { __gd?: unknown }).__gd = { session, loop, rc, damage, pw };
  loop.start();
}

boot().catch((e: unknown) => {
  console.error(e);
  const msg = document.querySelector('#boot .msg');
  if (msg) msg.textContent = 'FAILED TO START — PLEASE RELOAD';
});
