// Phase 2: driving prototype on the test ground.
import './ui/base.css';
import { CONFIG } from './config';
import { FixedLoop } from './core/loop';
import { InputManager } from './core/input';
import { createPhysicsWorld, initRapier } from './core/physics';
import { Vehicle } from './car/vehicle';
import { CarVisual } from './car/carVisual';
import { defaultSetup } from './car/setup';
import { buildTestGround } from './stage/testGround';
import { buildTestGroundVisual } from './stage/testGroundVisual';
import { createRenderContext } from './render/renderer';
import { CameraRig } from './camera/cameras';
import { track, useDefaultSink } from './game/analytics';

async function boot(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app missing');
  useDefaultSink(import.meta.env.DEV);

  await initRapier(); // MUST finish before any RAPIER.* call
  const rc = createRenderContext(app, 'high', () => {
    const msg = document.createElement('div');
    msg.className = 'fatal';
    msg.textContent = 'Graphics context lost. Please reload the page.';
    document.body.appendChild(msg);
  });
  const pw = createPhysicsWorld();
  const ground = buildTestGround(pw);
  buildTestGroundVisual(rc.scene, ground);

  const setup = defaultSetup('comet');
  const vehicle = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: ground.spawn });
  const visual = new CarVisual(setup.carId, setup.look);
  rc.scene.add(visual.root);

  const input = new InputManager();
  input.attach(window);
  const rig = new CameraRig(rc.camera);
  rig.setWorld(pw.world);
  const camTarget = { object: visual.root, eye: visual.node('seat_eye'), speed: 0 };

  const hud = document.createElement('div');
  hud.className = 'dev-hud';
  document.body.appendChild(hud);
  let lastHud = '';

  const loop = new FixedLoop({
    savePrevTransforms: () => vehicle.savePrev(),
    pollInput: () => {
      input.poll(CONFIG.physics.step);
    },
    fixedUpdate: (step) => {
      const s = input.state;
      if (s.resetPressed) {
        vehicle.reset(ground.spawn);
        rig.snap();
        track('stage_restart', { stageId: 'test-ground', atPercent: 0 });
      }
      if (s.cameraPressed) rig.cycleMode();
      vehicle.fixedUpdate(s, step);
      if (vehicle.events.autoRight) {
        vehicle.respawn(ground.spawn);
        rig.snap();
      }
      if (vehicle.events.landingImpact > 0) {
        const fx = CONFIG.cameraFx;
        rig.addTrauma(Math.min(fx.landingTraumaMax, vehicle.events.landingImpact / fx.landingTraumaDiv));
      }
    },
    stepPhysics: () => pw.world.step(pw.eventQueue),
    drainEvents: () => {
      pw.eventQueue.drainContactForceEvents(() => {});
      pw.eventQueue.drainCollisionEvents(() => {});
    },
    postPhysics: () => vehicle.captureCurrent(),
    render: (dt, alpha) => {
      visual.updateFromVehicle(vehicle, alpha);
      camTarget.speed = Math.abs(vehicle.speed);
      rig.update(dt, camTarget);
      rc.followShadow(visual.root.position.x, visual.root.position.y, visual.root.position.z);
      const text = `${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h  G${vehicle.gear}  [W/S/A/D, Space, R restart, C camera]`;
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
    if (!document.hidden) loop.resetAccumulator();
    input.clear();
  });
  document.getElementById('boot')?.classList.add('hide');
  track('session_start', { firstSession: true, device: 'desktop', quality: 'high' });
  loop.start();
}

boot().catch((e: unknown) => {
  console.error(e);
  const msg = document.querySelector('#boot .msg');
  if (msg) msg.textContent = 'FAILED TO START — PLEASE RELOAD';
});
