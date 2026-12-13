# CLAUDE.md — Group Dusk (rally game) technical spec

You are building Group Dusk, an original low-poly 3D rally game for CrazyGames (desktop + mobile web).
Look: 80s poster at dusk (sunset gradients, two-tone low-poly, long shadows), retro stage-board
HUD (chunky timing-board numbers, boxy panels), synthwave soundtrack (commercial licence only).
Read this whole file before writing code. Follow it exactly. When this file and your own
idea disagree, this file wins; if something here is impossible or wrong, stop and say so.

---

## 0. How to work (rules for Claude Code)

1. Build ONE phase at a time (section 14). Do not start a phase until the previous phase's
   acceptance tests pass. After each phase: run `npm run typecheck && npm test && npm run build`,
   fix every error and warning, then commit with message `phase N: <summary>`.
2. Never guess an API. Before using any Rapier, Three.js or CrazyGames SDK function, check it
   against the installed package's `.d.ts` files in `node_modules` (e.g.
   `node_modules/@dimforge/rapier3d-compat/*.d.ts`, `node_modules/three/src/...`). If a name in
   this file does not exist in the installed version, find the correct one in the `.d.ts`, use it,
   and add a note to `NOTES.md`.
3. All tuning numbers live in `src/config.ts`. No magic numbers elsewhere.
4. TypeScript `strict: true`. No `any` (use `unknown` + narrowing). No `@ts-ignore`.
5. Pure logic (economy, RNG, pace notes, ghost encoding, AI speed profile, save migration) goes in
   modules with no Three.js/DOM imports, so Vitest can test it in Node.
6. Every object that owns GPU or physics resources has a `dispose()` that frees them. Stage
   unload must call it. Check `renderer.info.memory` does not grow between stage loads.
7. Never allocate in the per-frame / per-tick hot path (no `new Vector3()` inside loops). Reuse
   module-level scratch objects.
8. Keep `NOTES.md` with decisions, deviations and open questions.

## 1. Hard rules (never break)

- NO real car makers, model names, logos, model numbers (037, 205, S1, WRX, Evo, Quattro,
  Stratos, Impreza) or real sponsor liveries (Martini, 555, Marlboro, Rothmans) anywhere: code,
  assets, UI, file names, store text. Use only the invented names in section 8.
- Do not copy the look or UI of other rally games (growblocks' game, Hardpack Rally, art of rally).
- Never show an ad while the car is driving. Ads only through the CrazyGames SDK.
- Physics must behave identically at 30, 60, 144 and 165 Hz display refresh (fixed timestep).
- Initial download (everything loaded before `gameplayStart`) < 20 MB. Time to gameplay < 10 s
  on desktop broadband. Must run at 30+ fps on a 4 GB Chromebook.
- Guests can always play. No custom login. No external links except allowed ones.
- All asset URLs are relative (Vite `base: './'`). No absolute `/assets/...` paths.
- Content suitable for PEGI 12: no gore, drivers never shown hurt.
- Cosmetics never change car performance.

## 2. Stack and setup

```bash
npm create vite@latest rally -- --template vanilla-ts
cd rally
npm i three@0.187.0 @dimforge/rapier3d-compat
npm i -D @types/three vitest @gltf-transform/cli typescript
```

- Pin exact versions in `package.json` (no `^`). Record them in `NOTES.md`.
- `vite.config.ts`: `base: './'`, `build.target: 'es2020'`, `build.assetsInlineLimit: 0`,
  `build.chunkSizeWarningLimit: 2000`.
- `tsconfig.json`: `"strict": true, "noUncheckedIndexedAccess": true, "noImplicitOverride": true`.
- Scripts: `dev`, `build`, `preview`, `test` (vitest run), `typecheck` (tsc --noEmit),
  `assets` (gltf-transform pipeline, section 12).
- Renderer: `THREE.WebGLRenderer` (not WebGPU) with `antialias: true` on desktop, `false` on
  low preset; `powerPreference: 'high-performance'`.
- Import addons from `three/addons/...` (e.g. `three/addons/loaders/GLTFLoader.js`).

### Rapier init (common bug: using RAPIER before init resolves)

```ts
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();            // MUST finish before any RAPIER.* call
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = CONFIG.physics.step; // 1/60
const eventQueue = new RAPIER.EventQueue(true);
```

## 3. Folder layout

```
src/
  main.ts                 boot order (section 4)
  config.ts               ALL tuning values (section 15)
  types.ts                shared types (section 5)
  core/loop.ts            fixed-step loop + interpolation
  core/input.ts           keyboard, gamepad, touch -> InputState
  core/rng.ts             seeded RNG (mulberry32) + hash
  core/events.ts          tiny typed event bus
  core/save.ts            SaveData load/save/migrate (via platform)
  car/vehicle.ts          Rapier raycast vehicle + arcade assists
  car/damage.ts           contact forces -> part states
  car/carDefs.ts          the 6 cars (section 8)
  car/upgrades.ts         upgrade math (pure)
  car/customization.ts    paint zones, rims, decals
  stage/stageGen.ts       spline + road + terrain + decoration from a seed
  stage/road.ts           ribbon mesh, banking, surface types
  stage/terrain.ts        heightfield mesh + collider
  stage/paceNotes.ts      curvature -> notes (pure)
  stage/checkpoints.ts    gates, splits
  camera/cameras.ts       chase, in-car, bumper, replay
  fx/                     dust, rain, sparks, skidmarks, shake, audio
  game/modes/             career, timeAttack, daily, challenge
  game/medals.ts          medal times + rewards (pure)
  game/economy.ts         coins, prices (pure)
  game/ghost.ts           record/encode/decode/playback
  game/ai/                racing line, speed profile, driver, personalities
  game/contracts.ts       sponsor contracts
  game/achievements.ts
  game/shop.ts            items, ad-unlock progress
  platform/crazy.ts       SDK wrapper with local fallback
  ui/                     HTML/CSS HUD + menus
tests/                    vitest specs for pure modules
public/assets/            compressed glb, ktx2, audio (ogg + m4a)
```

## 4. Boot order (exact)

1. Show HTML loading screen (CSS only, no JS framework).
2. `await platform.init()` (SDK init; never throws, see 11).
3. `platform.loadingStart()`.
4. `await RAPIER.init()`; create renderer, world.
5. Load save (`save.load()`), apply settings (quality preset, audio volume).
6. Load ONLY: UI, the player's current car, stage 1 assets. Everything else lazy-loads later.
7. `platform.loadingStop()`.
8. First-time player: go straight into stage 1 (tutorial stage) with one "Drive" button.
   Returning player: main menu.
9. On stage start: `platform.gameplayStart()`. On pause/finish/menu: `platform.gameplayStop()`.
10. Audio: create `AudioContext` only after the first user gesture (iOS/Chrome autoplay rules);
    call `ctx.resume()` on first `pointerdown`/`keydown`.

## 5. Shared types (src/types.ts)

```ts
export type CarId = 'comet' | 'lucciola' | 'ferro' | 'blitz' | 'zero' | 'kaze';
export type PartId = 'engine' | 'turbo' | 'suspension' | 'tyres' | 'brakes' | 'chassis';
export type Surface = 'gravel' | 'tarmac' | 'snow';
export type TyreType = Surface;
export type Biome = 'forest' | 'desert' | 'snow';
export type Medal = 'none' | 'bronze' | 'silver' | 'gold' | 'author';
export type CameraMode = 'chase' | 'incar' | 'bumper';
export type DamagePart = 'hood' | 'doorL' | 'doorR' | 'bumperF' | 'bumperR';
export type PartState = 'ok' | 'hanging' | 'detached';
export type ChassisChoice = 'armour' | 'light';

export interface InputState {
  steer: number;      // -1 (left) .. 1 (right), already smoothed
  throttle: number;   // 0..1
  brake: number;      // 0..1
  handbrake: boolean;
  resetPressed: boolean; // edge-triggered (true for one tick)
  cameraPressed: boolean;
}

export interface UpgradeLevels { engine: number; turbo: number; suspension: number;
  tyres: number; brakes: number; chassis: number; } // each 0..5 (0 = stock)

export interface CarSetup {
  carId: CarId;
  upgrades: UpgradeLevels;
  chassisChoice: ChassisChoice;
  tyre: TyreType;
  look: CarLook;
}

export interface CarLook {
  primary: string;    // '#rrggbb'
  secondary: string;  // '#rrggbb'
  finish: 'gloss' | 'matte' | 'metallic' | 'pearl' | 'chrome';
  rimId: string; rimColor: string; rimScale: 0.95 | 1 | 1.05;
  tint: 0 | 1 | 2 | 3;
  decalIds: string[]; raceNumber: number; // 0..99
  liveryId: string | null;
}

export interface StageDef {
  id: string;            // 'forest-01' | 'daily-20261213' | ...
  seed: number;          // uint32
  biome: Biome;
  kind: 'point' | 'loop';
  laps: number;          // 1 for point stages
  lengthM: number;
  tier: 1 | 2 | 3;
  medalTimesMs: { bronze: number; silver: number; gold: number; author: number };
}

export interface PaceNote {
  distanceM: number;     // along centerline where the corner starts
  dir: 'L' | 'R' | 'S';  // S = straight / crest / jump only
  severity: 1 | 2 | 3 | 4 | 5 | 6; // 1 hairpin .. 6 flat out
  extras: Array<'crest' | 'jump' | 'narrows' | 'dontCut' | 'long'>;
}
```

## 6. Core loop (src/core/loop.ts)

```ts
const STEP = CONFIG.physics.step;          // 1/60
const MAX_FRAME = 0.25;                    // clamp after tab switch
let acc = 0, last = performance.now() / 1000, tick = 0;

function frame(nowMs: number) {
  const now = nowMs / 1000;
  let dt = now - last; last = now;
  if (dt > MAX_FRAME) dt = MAX_FRAME;      // prevents spiral of death
  if (!paused) acc += dt * timeScale;      // timeScale for slow-mo (0.3..1)
  while (acc >= STEP) {
    savePrevTransforms();                  // for interpolation
    input.poll(); // ONLY here, never in render
    game.fixedUpdate(STEP, tick);          // vehicle, AI, ghost record, timers (integer ticks)
    world.step(eventQueue);
    damage.drain(eventQueue);
    game.postPhysics(tick);                // checkpoints, contracts
    acc -= STEP; tick++;
  }
  const alpha = acc / STEP;
  interpolateVisuals(alpha);               // lerp/slerp prev->current
  cameras.update(dt); fx.update(dt); hud.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
```

Rules:
- The stage timer counts physics ticks: `timeMs = Math.round(ticks * STEP * 1000)`. Never use
  `performance.now()` for race time.
- Slow-mo (big air) changes `timeScale`, not `STEP`. The race timer still counts ticks, so
  slow-mo does not change the player's time. (Visual only.)
- On `visibilitychange` hidden: pause game, call `gameplayStop()`, mute audio.
- Restart stage: reset bodies (`setTranslation`, `setRotation`, `setLinvel(0)`, `setAngvel(0)`,
  all with `wakeUp=true`), reset tick counter, reset damage, clear skidmarks. Must take < 1 s;
  do not reload assets or rebuild the stage.

## 7. Vehicle (src/car/vehicle.ts)

Coordinate frame (chassis local): +X forward, +Y up, Z = axle. This matches Rapier's default
`indexForwardAxis = 0`, `indexUpAxis = 1`. Verify in the `.d.ts`; if defaults differ, call the
setters. Rotate the glTF car model on import so its nose points +X.

```ts
const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
  .setTranslation(x, y, z)
  .setCanSleep(false)
  .setAdditionalMass(0);
const chassis = world.createRigidBody(bodyDesc);
const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
  .setMass(car.massKg)
  .setTranslation(0, car.comOffsetY, 0)            // low center of mass
  .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
  .setContactForceEventThreshold(CONFIG.damage.eventThresholdN);
const chassisCollider = world.createCollider(colDesc, chassis);

const vc = world.createVehicleController(chassis);
for (const w of car.wheels) {           // FL, FR, RL, RR in this order, always
  vc.addWheel(w.pos, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: -1 }, w.restLength, w.radius);
}
for (let i = 0; i < 4; i++) {
  vc.setWheelSuspensionStiffness(i, s.stiffness);
  vc.setWheelSuspensionCompression(i, s.compression);
  vc.setWheelSuspensionRelaxation(i, s.relaxation);
  vc.setWheelMaxSuspensionTravel(i, s.maxTravel);
  vc.setWheelFrictionSlip(i, grip(i));               // see surface/tyre below
  vc.setWheelSideFrictionStiffness(i, s.sideFriction);
}
```

Each fixed tick, in this order:
1. Read input. Compute `speed = vc.currentVehicleSpeed()` (m/s, signed).
2. Steering: `maxSteer = lerp(0.6, 0.15, clamp(|speed| / car.vmax, 0, 1))` rad;
   `target = input.steer * maxSteer`; move `steerAngle` toward target at
   `CONFIG.handling.steerRate` rad/s. `vc.setWheelSteering(0, a); vc.setWheelSteering(1, a);`
   ACCEPTANCE: pressing left turns the car left. If it turns right, negate the angle ONCE in
   one place and note it.
3. Engine: `force = input.throttle * car.engineForce * upgradeMul.engine * turboLagFactor`.
   Apply to driven wheels by drivetrain split (RWD: wheels 2,3; AWD: front share 0.4 split
   on 0,1 and rear 0.6 on 2,3). Cut engine force when `speed >= car.vmax * upgradeMul.topSpeed`.
4. Brake/reverse: if `speed > 0.5` and brake pressed -> `setWheelBrake(i, brake * car.brakeForce)`
   on all wheels. If `speed <= 0.5` and brake held -> negative engine force (reverse, max 30% force).
5. Handbrake: rear wheels brake = `car.handbrakeForce`, rear friction slip *= 0.5.
6. `vc.updateVehicle(STEP)`. Make sure the wheel raycasts ignore the car's own colliders, debris
   parts and ghosts (use collision groups or the filter arguments of `updateVehicle`; check
   `.d.ts` for the exact signature).
7. Arcade assists (apply with `chassis.addForce` / `addTorque`, `wakeUp=true`, reset each tick
   is automatic only if you call `resetForces`/`resetTorques` — do it at tick start):
   - Downforce: `F = CONFIG.handling.downforceK * speed * speed` along chassis -Y.
   - Air control: if no wheel in contact (`!vc.wheelIsInContact(i)` for all 4), apply pitch torque
     from throttle/brake and roll/yaw torque from steer, scaled by `CONFIG.handling.airControl`.
   - Anti-flip assist: if roll angle > 60° and grounded wheels ≤ 1, apply small corrective torque.
   - Auto-right: if `up.dot(worldUp) < 0.3` and `|speed| < 2` for 1.5 s -> respawn at last
     checkpoint (pose stored when crossing it), +0 s penalty in Career, +5 s in Challenge.
8. Turbo lag (turbo cars only): `turboLagFactor` rises from `CONFIG.cars[id].lagMin` (e.g. 0.4)
   to 1.0 over `lagSeconds` while throttle > 0.5; drops back when throttle released.

Surface + tyre grip: each wheel reads `vc.wheelGroundObject(i)` (collider). Store surface type in
a `Map<number /*collider handle*/, Surface>` when building the stage. Friction slip =
`car.baseGrip * upgradeMul.grip * CONFIG.tyreGrip[tyre][surface]`. Off-road (terrain collider)
counts as gravel with extra 0.8 multiplier.

Rendering wheels: wheel world position = chassis transform * `wheelChassisConnectionPointCs(i)`
minus up * `wheelSuspensionLength(i)`; rotation from `wheelSteering(i)` and `wheelRotation(i)`.
Verify these getter names in `.d.ts`.

## 8. Cars (src/car/carDefs.ts)

Invented names only. Numbers are starting values; tune by playtesting, keep them in config.

| id | Name | Layout | massKg | engineForce | vmax m/s | Personality |
|---|---|---|---|---|---|---|
| comet | Hartwell Comet | FR, RWD | 1000 | 2600 | 46 | Forgiving, throttle slides. Starter. |
| lucciola | Vesper Lucciola | MR, RWD, short wheelbase (2.2 m) | 950 | 3000 | 50 | Twitchy, snap oversteer |
| ferro | Vesper Ferro | MR, RWD, supercharged (no lag) | 1000 | 3300 | 53 | Instant power, loose on gravel |
| blitz | Kessler Blitz | FR, AWD, turbo (lag 0.8 s, lagMin 0.4) | 1150 | 3600 | 55 | Huge grip, understeer |
| zero | Marceau Zero | MR, AWD, turbo (lag 0.5 s) | 950 | 3600 | 56 | Agile all-rounder |
| kaze | Hoshi Kaze | FR, AWD, turbo (lag 0.4 s) | 1200 | 3700 | 57 | Stable, fast everywhere |

- MR cars: `comOffsetY` lower and COM shifted 0.2 m rearward (collider translation x = -0.2).
- Short wheelbase = wheel x positions ±1.1 m; others ±1.3 m.
- Unlock by gold medals: comet 0, lucciola 6, ferro 12, blitz 18, zero 24, kaze 30.

## 9. Damage (src/car/damage.ts)

```ts
eventQueue.drainContactForceEvents((e) => {
  const h1 = e.collider1(), h2 = e.collider2();
  if (h1 !== chassisCollider.handle && h2 !== chassisCollider.handle) return;
  const f = e.totalForceMagnitude();
  const dirWorld = e.maxForceDirection();            // verify name in .d.ts
  // convert dirWorld into chassis-local using inverse chassis rotation (reuse scratch quat)
  // pick part: local x > 0.6 -> hood/bumperF ; x < -0.6 -> bumperR ; else z sign -> doorL/doorR
  damage.applyHit(part, f);
});
```

- Each DamagePart has `health` (100). `applyHit` subtracts `(f - threshold) * CONFIG.damage.k`
  divided by the chassis armour multiplier.
- health < 50 and state 'ok' -> 'hanging': replace the fixed visual with a small dynamic body
  (cuboid, mass 8 kg) attached by `RAPIER.JointData.revolute(anchorChassis, anchorPart, axis)`
  via `world.createImpulseJoint(params, chassis, partBody, true)`. Hood axis = chassis Z at the
  windscreen edge; doors axis = chassis Y at the front edge.
- health <= 0 and state 'hanging' -> 'detached': `world.removeImpulseJoint(joint, true)`, apply
  impulse `dirWorld * CONFIG.damage.detachImpulse + up * 2`, add random spin (seeded RNG).
- Debris parts: collision group that collides with world but NOT with the player's chassis or
  wheel rays. Keep at most `CONFIG.damage.maxDebris` (20); remove oldest. All debris removed
  on stage restart (remove collider + body + mesh, dispose geometry only if not shared).
- Gameplay effects: hood hanging -> in-car view partly blocked (overlay); hood detached -> top
  speed -2%. Front damage total > 60% -> steering pull (add 0.05 rad offset). Engine damage
  (from all hits) -> up to -10% engine force and smoke particles. Wheels never detach.
- Hit-stop: on f > CONFIG.fx.hitStopForce, set timeScale = 0 for 60 ms real time (visual only).
- Must not crash when two events hit the same part in one tick, or when a part is already
  detached (guard every state transition).

## 10. Stages (src/stage/*)

Generation is deterministic from `StageDef.seed` using `core/rng.ts`:

```ts
export function mulberry32(seed: number) { return () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashString(s: string): number { let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0; }
```
Never use `Math.random()` anywhere in stage generation, AI or ghosts.

1. Centerline: generate 12–30 control points by a random walk (heading change ±35°/segment,
   segment 40–90 m, height change ±6 m, max grade 12%). Reject and retry (next seed step) if the
   path self-intersects within road width + 20 m. Build `THREE.CatmullRomCurve3(points, closed,
   'centripetal')` (`closed = true` for loop circuits). Centripetal avoids cusps.
2. Sample every 1.5 m using `getSpacedPoints` (equal arc length, NOT `getPoints`).
   For each sample store: position, tangent, normal, binormal (use `computeFrenetFrames`
   carefully, or build a parallel-transport frame to avoid sudden flips), curvature, distance.
3. Road ribbon: width 6–9 m (narrow stages 5 m). Bank angle = clamp(curvature * K, ±8°).
   Build an indexed BufferGeometry; UV.v = distance / 10. Collider: `ColliderDesc.trimesh(vertices,
   indices)` split into chunks of ≤ 200 m (many small trimeshes are fine).
4. Terrain: heightfield (verify `ColliderDesc.heightfield(nrows, ncols, heights, scale)` signature
   and that `heights` is column-major with (nrows+1)*(ncols+1) values). Generate heights with
   noise, then blend toward road height: `h = mix(roadY - 0.15, noiseH, smoothstep(w/2+2, w/2+12,
   distToRoad))`. Use the SAME height array for mesh and collider (no mismatch). Test that the car
   cannot fall through the seam: road collider sits 0.05 m above terrain everywhere.
5. Decoration: Poisson-disk scatter, reject within road half-width + 4 m. One `InstancedMesh` per
   tree type per 200 m chunk (so frustum culling works). Call `computeBoundingSphere()` on each
   chunk after setting matrices. Trees near road (< 12 m) get static cylinder colliders.
6. Checkpoints: gates every ~250 m (min 3, max 10), trigger = sensor collider
   (`ColliderDesc.cuboid(...).setSensor(true)`) with `ActiveEvents.COLLISION_EVENTS`, read via
   `eventQueue.drainCollisionEvents`. Gates must be passed in order; skipping -> not counted.
   Loop stages: start/finish line counts laps; lap valid only if all gates passed.
7. Jumps: at crests where vertical curvature > threshold, flag as jump; ensure a landing zone of
   ≥ 30 m with grade < 8%.
8. Surfaces: per chunk surface type (gravel/tarmac/snow) from biome + seed; register collider
   handle -> surface in the map used by vehicle.ts.
9. `stage.dispose()`: remove all colliders/bodies from world, dispose geometries, materials,
   textures created for this stage, remove meshes from scene.

Pace notes (pure, tested): walk samples; group consecutive samples where |curvature| > 0.004 into
corners; radius r = 1/maxCurvature; severity by r: <15 m→1, <30→2, <50→3, <80→4, <130→5,
else 6; dir from sign of curvature (verify L/R with a test track). Extras: 'crest'/'jump' from
vertical curvature, 'narrows' where width drops, 'long' if corner > 60 m. Display a note when the
car is 2.5 s away (distance / speed), keep max 2 visible.

Daily stage: `seed = hashString('daily-' + yyyymmddUTC)`; car = rotating fixed car by day
(`cars[dayIndex % 6]`) with stock upgrades and the day's tyre. Date from
`new Date().toISOString().slice(0,10)` (UTC).

## 11. Platform wrapper (src/platform/crazy.ts)

Load the SDK in `index.html`: `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`.
The rest of the game must work if the script fails to load (local dev, ad blockers).

```ts
interface Platform {
  init(): Promise<void>;            // never throws
  loadingStart(): void; loadingStop(): void;
  gameplayStart(): void; gameplayStop(): void;
  happytime(): void;
  midgameAd(): Promise<void>;       // resolves when done or failed; never rejects
  rewardedAd(): Promise<boolean>;   // true only if fully watched
  getItem(key: string): string | null; setItem(key: string, value: string): void;
  isMobile(): boolean;
}
```

- Implementation: `const SDK = window.CrazyGames?.SDK;` wrap every call in try/catch. If SDK is
  missing or `SDK.environment === 'disabled'`, use a fallback: ads resolve immediately
  (`rewardedAd` returns true in dev only, false in prod), storage uses `localStorage` in
  try/catch.
- Ads: `SDK.ad.requestAd('midgame' | 'rewarded', { adStarted, adFinished, adError })`. On
  `adStarted`: mute all audio, pause loop, `gameplayStop()`. On finished/error: unmute, resume
  menu state. Guard against double callbacks (resolve once).
- Data: `SDK.data.getItem / setItem` (1 MB total per user). Debounce saves to max 1 per 2 s and
  always save on stage finish and `pagehide`.
- Device: use SDK system info for mobile detection (not touch detection).
- Verify every SDK name above against the current docs at docs.crazygames.com/sdk before use;
  record differences in NOTES.md.
- Never call `gameplayStart` twice in a row or `gameplayStop` twice in a row (track a boolean).

## 12. Assets

- Blender -> glTF (+Y up, apply transforms, car nose = +X). One palette texture for low-poly color.
  Name car nodes exactly: `body`, `secondary`, `glass`, `hood`, `doorL`, `doorR`, `bumperF`,
  `bumperR`, `wheel_FL`, `wheel_FR`, `wheel_RL`, `wheel_RR`, `seat_eye` (in-car camera anchor).
  Code must throw a clear error if a required node is missing.
- Pipeline: `gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress ktx2`
  (check `--help` for current flags).
- Loader: `GLTFLoader` + `setMeshoptDecoder(MeshoptDecoder)` + `KTX2Loader`
  (`setTranscoderPath('./basis/')`, copy basis files from `three/examples/jsm/libs/basis/` to
  `public/basis/`, call `ktx2.detectSupport(renderer)`).
- Budgets: car ≤ 8k tris, rims ≤ 2k, tree ≤ 400, textures ≤ 1024 px (2048 max). Audio: ogg + m4a
  (Safari), mono, ≤ 96 kbps.
- Placeholder art first (boxes/cylinders) so gameplay never waits for art.

### 12.1 Asset sources (licences checked 13 Dec 2026)

Allowed licences ONLY: CC0, SIL OFL 1.1, Sonniss GDC bundle licence, Pixabay licence.
Forbidden: NC, SA, GPL, "personal use only", anything unclear. CC-BY only with in-game credit.
Every downloaded file gets a row in `ASSET_LICENSES.md` (file, source URL, author, licence, date).

- Cars (base shapes, then remodel into original rally cars): Kenney Car Kit (CC0, glTF)
  https://www.kenney.nl/assets/car-kit ; Quaternius LowPoly Cars (CC0)
  https://opengameart.org/content/lowpoly-cars
- Nature: Kenney Nature Kit (CC0) https://kenney.nl/assets/nature-kit ; Quaternius CC0 packs.
- Textures (1K): ambientCG and Poly Haven (CC0). Sky = gradient shader, not an HDRI.
- Fonts: DSEG7 (`npm i dseg`, OFL) for timer digits; one OFL display font for menus.
- Music (CC0, OpenGameArt): Synthwave House Loop, Space City, Vintage Menu, Synth Wave
  (Pro Sensory), cynicmusic CC0 tracks (Hyper Ultra-Racing, Hyperflight Racing).
  Convert to ogg + m4a, mono or stereo 96–128 kbps, loop points trimmed. Lazy-load music
  after gameplay starts (never part of the initial download).
- SFX: Sonniss GDC bundles (royalty-free, no credit); Kenney audio (CC0); OpenGameArt
  "racing car engine sound loops" (CC0) and "Car engine start 01" (CC0); Freesound CC0 only.
- Engine fallback: synthesise with Web Audio (oscillators + noise, pitch by RPM) if no loop
  sounds right. Co-driver voice: `speechSynthesis` (optional, off by default) + icon notes.

## 13. Systems

### 13.1 Cameras
- Chase: target = car pos - forward * 6 + up * 2.2; smoothing `pos.lerp(target, 1 - Math.exp(-6 * dt))`,
  look-at smoothing k = 10. FOV = damp(fov, lerp(60, 80, clamp(speed/40,0,1)), 3, dt); call
  `updateProjectionMatrix()` only if change > 0.01. Raycast (Rapier `castRay`, excluding car/debris)
  from car to camera; if hit, move camera to hit point + 0.3 m.
- In-car: parented to `seat_eye`; head sway spring on lateral acceleration (max 0.05 m).
- Bumper: front of car, no sway.
- Camera shake: trauma model (`trauma` 0..1, shake = trauma²), decays 1.5/s; landing adds
  `clamp(impact/30000,0,0.6)`. Setting "reduce motion" multiplies shake by 0.2 and disables FOV kick.
- Camera updates use real `dt` (render), never the physics step.

### 13.2 Input
- Keyboard: use `e.code` (layout independent): KeyW/ArrowUp throttle, KeyS/ArrowDown brake,
  KeyA/ArrowLeft, KeyD/ArrowRight steer, Space handbrake, KeyR restart, KeyC camera, Escape pause.
  `preventDefault` for arrows and Space (stop page scroll). Clear all keys on `blur`.
- Digital steer smoothing: ramp to ±1 at 4/s, return to 0 at 6/s.
- Gamepad: poll `navigator.getGamepads()` each tick; standard mapping: axes[0] steer,
  buttons[7].value throttle, buttons[6].value brake, buttons[0] handbrake, buttons[3] restart.
  Deadzone 0.15, curve `sign(x)*x*x`.
- Touch: Pointer Events on overlay buttons, `touch-action: none` on canvas and overlay, track by
  `pointerId`, handle `pointercancel`. Buttons ≥ 64 CSS px inside `env(safe-area-inset-*)`.
  Optional auto-accelerate. Disable text selection and context menu on game UI.

### 13.3 HUD (our own design)
- Top centre: stage timer `m:ss.mmm` + checkpoint counter `CP 3/8` (or `LAP 2/3`).
- Top bar: road-ahead strip (next 300 m of centerline drawn on a small canvas, updated at 10 Hz)
  with pace-note icons on it.
- Bottom right: tacho arc with gear inside + large speed number (km/h default, mph option).
- Split delta at each checkpoint vs PB (green −, red +), shown 2 s.
- Persistent skidmarks: one ring-buffer mesh (max 4,000 quads), alpha by slip; cleared on restart.
- HUD is HTML/CSS; update DOM text only when the value changes (avoid layout thrash).

### 13.4 Medals and economy (pure: game/medals.ts, game/economy.ts)
- Medal from time vs `medalTimesMs` (≤ author → author, etc.). Author times set by the dev; others
  default to author × 1.05 / 1.15 / 1.30 (gold/silver/bronze).
- Coins per stage: finish 50 + medal bonus (bronze 25, silver 50, gold 100, author 150), × tier
  (1, 2, 3). Medal bonus paid only for an improved medal (no farming the same gold).
- Upgrade cost(level L in 1..5) = round(250 × 1.45^(L−1)) × (1.5 for engine/turbo) ×
  carEraMul (comet 1, lucciola/ferro 1.5, blitz/zero 2.25, kaze 3.0).
- Upgrade multipliers at level L (linear): engine force +5%/L, top speed +3%/L, suspension
  stiffness/damping +6%/L, grip +4%/L, brakes +6%/L, chassis: armour +8%/L OR mass −2%/L.
- Performance rating = round(100 × (power × grip × topSpeed multipliers product)) → class
  D <110, C <125, B <140, A <155, S ≥155. Leaderboards split by class.
- Unit tests: cost table, cap at level 5, coins never negative, rating monotonic.

### 13.5 Ghosts (game/ghost.ts)
- Record every 3rd tick (20 Hz): position (Float32 ×3), rotation quaternion (Float32 ×4),
  steer (Int8), wheel spin is derived from speed on playback.
- Binary format (little endian): header JSON (UTF-8, length-prefixed Uint16) then sample block.
  Header: `{ v: 1, physicsVersion, stageId, totalMs, splitsMs: number[], setup: CarSetup,
  name, sampleHz: 20 }`. Encode to base64 for storage.
- Playback: find samples by `t * sampleHz`, lerp position, `Quaternion.slerpQuaternions`.
  Translucent material (opacity 0.4, `depthWrite: false`) after an invisible depth pre-pass to
  stop self see-through. No colliders. Uses the recorded CarLook.
- If `physicsVersion` differs, still play back (transform track), but mark the time "legacy".
- Storage: PB ghost per stage in platform storage; total budget check: keep ≤ 700 KB of ghosts,
  evict least-recently-played. Unit test encode→decode round trip (max error < 1 mm).

### 13.6 AI (game/ai/*) — Challenge ladder
- Racing line: centerline offset toward corner inside by up to 40% of half-width (smooth with a
  moving average); precompute per stage.
- Speed profile (pure, tested): `vMax_i = sqrt(mu * g * r_i)` with mu = car grip × tier gripUse
  (0.80/0.86/0.91/0.95/0.985); backward pass: `v_i = min(v_i, sqrt(v_{i+1}^2 + 2*mu*g*ds))`;
  forward pass for acceleration limit.
- Steering: pure pursuit, look-ahead `Ld = 0.6 * speed + 6` m, angle `atan(2L sinα / Ld)`,
  clamped to car max steer. Throttle/brake: PID on speed error (kp 0.5, ki 0.05, kd 0.02,
  integral clamped ±1).
- Personality: `{ lineNoiseM, mistakeChancePerCorner, reactionDelayS, aggression }`; mistakes =
  brake 15 m late or run 1 m wide; seeded RNG per race so results repeat.
- Biorhythm: gripUse × (1 + 0.01 × sin(2π t / 100)).
- Stuck/off-track > 2 s → respawn at last checkpoint.
- Simulation bubble: AI within 150 m of player = full Rapier vehicle; farther = kinematic along
  racing line at profile speed (same mistake model). Switch without visible pop (match pose/speed).
  Low preset: max 2 full-physics AI.
- No visible rubber banding. Tier 1–2 only: if AI > 10 s ahead, gripUse −2% (hidden).
- After 3 losses on one race: offer "easier attempt" (gripUse −3%) or rewarded skip.

### 13.7 Modes
- Career: 12 stages (3 biomes × 4), tutorial = forest-01. Medal grid UI.
- Time Attack: any unlocked stage + 4–6 loop circuits (40–60 s laps); best-lap ghost per circuit.
- Daily Rally: 3 seeded stages, damage carries over, 1 free repair, 2nd repair via rewarded ad.
- Daily Record: 1 seeded stage, fixed car/setup/tyre, unlimited retries, best time saved; gentle
  streak (missing a day freezes it).
- Challenge: 5 tiers × 4 races (simulated times + ghost rival for tiers 1–2, duel for 3–4,
  3-car heat for 5), named rival per tier.

### 13.8 Launch extras
- Sponsor contracts: 1–2 per stage from a pool (hood intact, no hits > threshold, 3 jumps with
  airtime > 0.6 s, top speed > X). +50% coins. Rewarded ad re-roll once per stage.
- Tyres: gravel/tarmac/snow grip table in config (100/85/80, 80/100/70, 85/75/100 %).
- Achievements: 30–50 defined in data (id, name, hidden, reward, check function on events).
  `happytime()` only for rare ones.
- Replay: reuse ghost recording; cameras chase/trackside/free. Photo mode: free cam, hide HUD,
  save PNG via `renderer.domElement.toBlob()` (render a frame first; set
  `preserveDrawingBuffer` only while capturing, or capture right after render), add watermark.

### 13.9 Shop and customization
- Items are data (`id, category, priceCoins, adsRequired`) with adsRequired = 1 (≤400), 2 (≤800),
  3 (≤1500). Ad progress saved per item. Cosmetic only.
- 4 featured items rotate daily (seed = UTC date) with 20% discount; catalogue always open.
- Customization: paint zones are separate materials (`body`, `secondary`); finish sets
  metalness/roughness (gloss 0.1/0.3, matte 0/0.9, metallic 0.8/0.35, pearl 0.5/0.2,
  chrome 1/0.05). Clone materials per car instance (never mutate a shared material).
  Rims = swappable meshes on wheel nodes. Decals via `DecalGeometry` or a livery texture.
- Garage preview: orbit camera, 360° turntable, banner ad slot.

### 13.10 Ads (exact placement)
- Midgame: only when leaving finish screen to the menu (not on Retry). Never in first 2 minutes
  of a session. SDK enforces 3-minute spacing; also track it locally.
- Rewarded: 2× coins (finish screen), repair (daily rally), test drive (garage), crash revive
  (Challenge, once per session), skip race (after 3 losses), contract re-roll, shop item unlock,
  free featured item (once/day). Skip button same size as watch button.
- Banners: only garage, upgrade and shop screens.

## 14. Phases and acceptance tests

1. **Setup**: Vite+TS project, lint/typecheck/test scripts, empty scene with a lit cube, loop
   running. ✅ `npm run build` OK; `dist/index.html` uses relative paths; 60 fps.
2. **Driving prototype**: Rapier init, flat ground + ramps, one box car (comet values), input
   (keyboard/gamepad), chase camera, assists, restart. ✅ left turns left; car can't flip
   permanently; restart < 1 s; Vitest: running the same inputs for 600 ticks twice gives identical
   final position (determinism within one machine); simulated at 30/60/144 Hz display rates
   (call the loop with fake timestamps) → identical tick count and final position.
3. **Game feel**: FOV kick, shake, slow-mo on air > 0.6 s, dust, skidmarks, engine audio (pitch by
   RPM), reduce-motion setting. ✅ no allocations in hot path (check with DevTools memory profile).
4. **Damage**: part splitting, hanging/detached, debris cap, effects. ✅ head-on at full speed
   detaches hood; 30 crashes in a row: no errors, debris ≤ 20, fps stable.
5. **First stage**: stage generator, road, terrain, trees, gates, timer, medals, pace notes, PB
   ghost, HUD. ✅ same seed → identical stage (hash of vertex buffer equal); car never falls
   through world in 50 laps (log any y < terrain − 5); pace notes unit-tested on a hand-made
   curve; ghost round-trip test passes.
6. **Content + progression**: 12 stages, loops, 6 cars, upgrades, economy, shop, customization,
   save/load with versioned SaveData + migration test, Daily Rally/Record, Challenge AI.
   ✅ economy unit tests; AI finishes all 12 stages at every tier without getting stuck; save
   survives reload and version bump.
7. **Platform + performance**: SDK wrapper, ads, touch controls, quality presets, asset
   compression, lazy loading. ✅ initial download < 20 MB (measure `dist` + first-load requests);
   gameplay < 10 s; 30+ fps on low-end; works with SDK blocked; works in Safari; no ads during
   driving (assert in code: `requestAd` throws in dev if a stage is running).
8. **Launch prep**: achievements, contracts, replay/photo, tyre choice, polish, thumbnail.
   ✅ full checklist in section 17.

## 15. config.ts (starting values)

```ts
export const CONFIG = {
  physics: { step: 1 / 60, gravity: -9.81 },
  handling: { steerRate: 6, downforceK: 1.2, airControl: 900, antiFlipTorque: 1500,
              autoRightAfterS: 1.5 },
  suspension: { stiffness: 30, compression: 4.4, relaxation: 2.3, maxTravel: 0.3,
                restLength: 0.35, radius: 0.36, sideFriction: 1.0 },
  // NOTE: tune suspension per car; Rapier docs example uses stiffness 100 / 10 / 10 —
  // try both and keep what feels best; document in NOTES.md.
  tyreGrip: { gravel: { gravel: 1, tarmac: 0.85, snow: 0.8 },
              tarmac: { gravel: 0.8, tarmac: 1, snow: 0.7 },
              snow:   { gravel: 0.85, tarmac: 0.75, snow: 1 } },
  damage: { eventThresholdN: 15000, k: 0.002, detachImpulse: 40, maxDebris: 20 },
  fx: { hitStopForce: 60000, slowMoScale: 0.4, slowMoAirS: 0.6, slowMoDurS: 0.45 },
  camera: { chaseDist: 6, chaseHeight: 2.2, fovMin: 60, fovMax: 80 },
  ghost: { sampleHz: 20, storageBudgetBytes: 700_000 },
  ads: { firstAdAfterS: 120, midgameSpacingS: 180 },
  quality: {
    low:  { pixelRatioCap: 1, shadowMap: 512, antialias: false, maxFullAI: 2, treeDensity: 0.5 },
    high: { pixelRatioCap: 2, shadowMap: 1024, antialias: true, maxFullAI: 4, treeDensity: 1 },
  },
} as const;
```

## 16. SaveData (versioned)

```ts
interface SaveData {
  v: 1;
  coins: number;
  ownedCars: CarId[];
  setups: Record<CarId, CarSetup>;
  medals: Record<string /*stageId*/, Medal>;
  bestMs: Record<string, number>;
  ghosts: Record<string, string>;      // base64, budgeted
  shop: { owned: string[]; adProgress: Record<string, number>; lastFreeDay: string };
  daily: { lastDay: string; streak: number; bestMs: Record<string, number> };
  challenge: { tier: number; race: number; losses: Record<string, number> };
  achievements: string[];
  settings: { quality: 'low' | 'high'; units: 'kmh' | 'mph'; reduceMotion: boolean;
              volume: number; camera: CameraMode; autoAccel: boolean };
}
```
- `migrate(raw: unknown): SaveData` validates every field (bad/missing → default). Corrupt JSON
  must never crash the game. Unit-test with garbage input.

## 17. Known pitfalls (check each)

- Using RAPIER before `await RAPIER.init()`.
- Physics in `requestAnimationFrame` with variable dt (breaks 144 Hz rule and ghosts).
- Reading input in render instead of fixed tick (missed key taps → use edge flags).
- Wheel raycasts hitting the car's own collider, debris or ghosts → car floats or jitters.
- Removing a rigid body while iterating events → collect first, act after the drain.
- Forgetting `wakeUp = true` when teleporting bodies.
- `getPoints` instead of `getSpacedPoints` → uneven road segments.
- Frenet frame flips on straight sections → twisted road; use parallel transport.
- Terrain mesh and heightfield collider built from different arrays or wrong row/column order.
- One huge InstancedMesh for all trees → never culled; missing `computeBoundingSphere`.
- Shared materials mutated by customization → every car changes color.
- Not disposing geometries/materials/textures on stage unload → memory grows, mobile crash.
- AudioContext created before user gesture → silent on iOS.
- Absolute asset paths → 404 on CrazyGames.
- `localStorage` throwing in private mode / iframe → wrap in try/catch.
- SDK missing (ad blocker) → game must still run.
- Ad callbacks firing twice, or game not paused/muted during ads.
- `gameplayStart` called twice / not called after returning from an ad.
- Arrow keys / Space scrolling the page; keys stuck after alt-tab (clear on `blur`).
- Device pixel ratio 3 on phones → cap it.
- WebGL context lost → listen for `webglcontextlost`, show "Reload" message.
- Timer measured with wall clock → slow-mo or lag changes race times.

## 18. Final submission checklist

- [ ] Physics identical at 60/144/165 Hz (automated test from phase 2 passes)
- [ ] 30+ fps on a 4 GB Chromebook / low-end laptop with low preset
- [ ] Keyboard, gamepad and touch all work; nothing scrolls the page
- [ ] Gameplay starts in one click; first-time player lands in the tutorial stage
- [ ] Restart < 1 s; no ad on Retry; no ad during driving; no ad in first 2 minutes
- [ ] Rewarded ads optional, equal-size skip button, rewards granted only on completion
- [ ] Progress survives reload, logged-out guest play, corrupt save
- [ ] Initial download < 20 MB, all paths relative, works with SDK blocked
- [ ] No real brands, model numbers or copied UI anywhere (grep the repo and assets)
- [ ] `npm run typecheck`, `npm test`, `npm run build` all pass with zero warnings

---

# PART 2 — Screens, tutorial, stages, sound, mobile, analytics, accessibility

When to build each part: analytics sink (24) from Phase 2; sound map (22) engine/surface in
Phase 3, the rest in Phase 6; tutorial (20) and first stage of the list (21) in Phase 5; full
stage list, screen flow (19) and accessibility (25) in Phase 6; mobile layout (23) in Phase 7.

## 19. Screen flow

All screens are HTML/CSS overlays on one canvas. One `ui/router.ts` owns the current screen;
every screen has `enter()`, `exit()` and a `back()` target. Esc (desktop) and the on-screen back
button both call `back()`. Never stack more than one modal.

```
Boot/Loading
  ├─ first launch ──> Tutorial stage (forest-01) ──> Finish ──> Main Menu
  └─ returning ─────> Main Menu

Main Menu
  ├─ Career ─────> Biome select ──> Stage grid (medals) ──> Pre-stage ──> Countdown ──> Driving
  ├─ Daily ──────> Daily Record | Daily Rally (3 stages, Service screen between stages)
  ├─ Challenge ──> Tier ladder ──> Race card (rival, format) ──> Pre-stage ──> Driving
  ├─ Time Attack > Stage/Loop select ──> Ghost picker ──> Pre-stage ──> Driving
  ├─ Garage ─────> Car select | Upgrades | Customization (paint, rims, decals)
  ├─ Shop ───────> Featured (4) | Catalogue | Earned
  └─ Settings ───> Controls | Graphics (Low/High) | Audio | Accessibility | Units

Pre-stage:  car, tyre choice, sponsor contract (1–2), "Drive" button. Daily Record skips car/tyre.
Driving ⇄ Pause: Resume | Restart | Camera | Settings | Quit to menu
Finish:     time, splits vs PB, medal, coins, contract result,
            [2× coins (rewarded)] [Retry] [Next] [Watch replay] [Menu]
            -> Menu = only place a midgame ad may be requested (section 13.10)
Service (Daily Rally only): damage per part, [Repair free (1)] [Repair (rewarded)] [Continue]
Crash dialog (Challenge only, once/session): [Revive (rewarded)] [Restart]
```

Rules:
- Max 1 click from Main Menu to driving for returning players ("Continue" button = last stage).
- "Retry" must restart in < 1 s with no ad, no loading screen.
- Locked items show what unlocks them ("8 medals to unlock Red Mesa").
- Every screen works with mouse, keyboard (arrows + Enter + Esc), gamepad (D-pad, A, B) and touch.

## 20. Tutorial (stage forest-01, ~45 s)

Teach by doing. A prompt appears at a trigger distance, stays until the action is done, then
fades. Prompts never pause the game or block input. A "Skip tutorial" button sits top-right.
On mobile, the car auto-accelerates during the tutorial.

| Step | Trigger (distance along stage) | Prompt | Done when |
|---|---|---|---|
| 1 | Start | "Hold W / ▲ / GAS to drive" | speed > 10 km/h |
| 2 | First gentle bend (~120 m) | "Steer with A D / ◀ ▶" | steer used for 0.5 s |
| 3 | 2.5 s before first note | "This is a pace note: 4 = medium bend" (highlight icon) | corner passed |
| 4 | Medium jump (~400 m) | "In the air: steer to land straight" | landed |
| 5 | Hairpin (~550 m) | "Tap SPACE / HANDBRAKE to slide round" | handbrake used or corner passed |
| 6 | Soft barrier zone (~650 m) | none — hood is weakened here so a light hit flaps it | (optional) |
| 7 | Finish | "Press R / ↻ to retry instantly and beat your time" | shown on finish screen |

- Medal times are generous; bronze is guaranteed on finish (endowed progress).
- After the tutorial: unlock forest-02 and show the medal grid once with an arrow.
- Store `tutorialDone` in SaveData; never show it again unless chosen in Settings.

## 21. Stage list

Stages are generated from fixed seeds (section 10) plus per-stage parameters. Author times are set
by the developer after playing. Pick seeds that produce good flow; record them here in `stages.ts`.

| id | Name | Biome | Kind | Target time | Surface | Character | Difficulty | Unlock |
|---|---|---|---|---|---|---|---|---|
| forest-01 | Pinewood Sprint | forest | point | 45 s | gravel | wide, gentle, tutorial | ★ | start |
| forest-02 | Lumber Line | forest | point | 60 s | gravel | narrow sections | ★★ | forest-01 |
| forest-03 | Fern Crest | forest | point | 70 s | gravel | crests and 3 jumps | ★★ | forest-02 |
| forest-04 | Old Mill Run | forest | point | 80 s | gravel → tarmac | village section, tyre choice matters | ★★★ | forest-03 |
| desert-01 | Mesa Dash | desert | point | 55 s | sand-gravel | wide and fast | ★★ | 8 medals |
| desert-02 | Dry Wash | desert | point | 65 s | sand-gravel | dips and jumps | ★★★ | desert-01 |
| desert-03 | Canyon Echo | desert | point | 75 s | gravel | narrow rock walls | ★★★ | desert-02 |
| desert-04 | Sundown Plateau | desert | point | 90 s | gravel → tarmac | long, fast, big jumps | ★★★★ | desert-03 |
| snow-01 | Pine Frost | snow | point | 60 s | snow | gentle, low grip | ★★★ | 16 medals |
| snow-02 | Ice Ladder | snow | point | 70 s | snow | hairpin series | ★★★★ | snow-01 |
| snow-03 | Avalanche Gully | snow | point | 80 s | snow | narrow, banked | ★★★★ | snow-02 |
| snow-04 | Summit Night | snow | point | 90 s | snow → tarmac | finale, darkest sky | ★★★★★ | snow-03 |
| loop-quarry | Quarry Ring | forest | loop ×3 | 45 s/lap | gravel | Time Attack | ★★ | forest-02 |
| loop-mesa | Mesa Oval | desert | loop ×3 | 40 s/lap | sand-gravel | fast, flowing | ★★★ | desert-01 |
| loop-lake | Frozen Lake | snow | loop ×3 | 50 s/lap | ice | drifting | ★★★★ | snow-01 |
| loop-stadium | Stadium Superspecial | forest | 2 parallel loops | 45 s | tarmac + gravel | Challenge duels | ★★★ | Challenge tier 3 |

Sky per biome (all dusk): forest = orange to purple; desert = deep red to pink; snow = blue to
magenta (darkest). Sun low and behind the camera on most straights for long shadows.

## 22. Sound map

All sounds go through one `fx/audio.ts` (Web Audio, one AudioContext). Buses: master, music, sfx,
ui. Ducking: music −6 dB while driving, −12 dB during co-driver voice. All sounds pooled.

| Event | Sound | Behaviour |
|---|---|---|
| Engine | loop per car (or synth) | playbackRate = 0.6 + 1.4 × rpmNorm; gain by throttle; low-pass when off-throttle |
| Turbo cars | whistle layer | gain rises with boost (turboLagFactor) |
| Gear shift | short cut + pop | engine gain dips 80 ms |
| Backfire | pop one-shots | random on lift-off at high rpm (seeded), upgraded engines pop more |
| Surface rolling | gravel / tarmac / snow loops | crossfade by wheel surface; gain by speed |
| Skid | slide loop | gain by side-slip; pitch by speed |
| Landing | thump | gain by impact force |
| Crash | metal hit (3 sizes) | pick by contact force; max 1 per 100 ms |
| Part detached | metal clatter | once per part |
| Checkpoint | short chime | pitch up if ahead of PB, down if behind |
| Pace note | optional voice (speechSynthesis) | off by default; text icons always shown |
| Countdown | 3 beeps + go tone | |
| Finish | stinger: medal-specific | |
| UI | hover / click / back / purchase | from Kenney UI packs |
| Music | Menu: calm synthwave; Driving: upbeat synthwave (optional, setting); Finish: short loop | lazy-loaded, crossfade 1 s |

Ads: mute master on adStarted, restore on finish (section 11).

## 23. Mobile layout (landscape only)

- Portrait shows a full-screen "Rotate your device" overlay; game paused.
- Touch zones (inside safe-area insets, all ≥ 64 CSS px, semi-transparent, never over the car):
  - Bottom-left: ◀ and ▶ steer buttons side by side (88 × 88 px each).
  - Bottom-right: GAS (large, 104 px), BRAKE left of it (88 px), HANDBRAKE above GAS (72 px).
  - Top-right: PAUSE and CAMERA (56 px).
  - Retry lives in the pause menu and on the finish screen.
- Options in Settings: auto-accelerate (default ON on mobile), tilt steering (asks permission on
  iOS), button size (S/M/L), left-handed swap.
- HUD on mobile: timer + checkpoint top-centre (smaller), pace-note strip under it, speed number
  top-right next to pause (tacho hidden), split delta under the timer.
- Use CrazyGames device info to decide mobile vs desktop (not touch detection).

## 24. Analytics and playtesting

`game/analytics.ts` exposes `track(event, props)` with a pluggable sink: console in dev, no-op in
production until a backend exists. Never send personal data. Keep payloads small and anonymous.

| Event | Props |
|---|---|
| session_start | firstSession, device (mobile/desktop), quality |
| tutorial_step | step, secondsSinceStart |
| tutorial_skip / tutorial_done | — |
| stage_start | stageId, mode, carId, tyre |
| stage_finish | stageId, timeMs, medal, improved, restartsBeforeFinish |
| stage_restart | stageId, atPercent |
| stage_quit | stageId, atPercent |
| crash | stageId, part, force bucket |
| ad_offer / ad_result | type, placement, result (watched/skipped/error) |
| upgrade_buy | carId, part, level |
| shop_buy | itemId, payMethod (coins/ads) |
| daily_play | mode, streak |
| challenge_result | tier, race, won |

Playtest plan (from Phase 2 onward, every phase):
- 3–5 testers who have not seen the game. Give no instructions; watch silently.
- Record: seconds until first restart, tutorial completion, where they quit, handling rating 1–5,
  "would you play again?" yes/no, any bug (steps to reproduce).
- Keep results in `PLAYTESTS.md` with date and build hash. Fix the top 3 issues before moving on.

## 25. Accessibility (colour-blind and readability)

- Never use colour alone: split delta shows sign and arrow ("▲ +0.42" behind, "▼ −0.31" ahead).
- Colour-blind palette option: ahead = blue, behind = orange (replaces green/red everywhere).
- Medals differ by shape and label, not just colour (bronze circle, silver hexagon, gold star,
  author diamond).
- Pace-note icons are shape-based (arrow + number), readable in greyscale.
- HUD text contrast ≥ 4.5:1 against its panel; text size option (100% / 125%).
- Reduce-motion setting (section 13.1) also disables slow-mo and hit-stop.
- All UI reachable by keyboard and gamepad; focus outline always visible.
