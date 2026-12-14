# NOTES — decisions, deviations, open questions

## Pinned versions (package.json, exact)

| Package | Version | Notes |
|---|---|---|
| three | 0.187.0 | as specified |
| @types/three | 0.187.0 | |
| @dimforge/rapier3d-compat | 0.21.0 | latest at setup time |
| vite | 8.4.2 | scaffold default (create-vite) |
| typescript | 7.0.2 | the native (Go) compiler; `tsc` works as before |
| vitest | 5.1.2 | |
| @gltf-transform/cli | 4.5.1 | dev-only; `npm audit` reports moderate advisories in its transitive `glob`/`minimatch` deps (CLI only, never shipped) |
| dseg | 0.46.0 | DSEG7 timer font (OFL) |
| @fontsource/russo-one | 5.3.1 | display font (OFL) |
| @types/node | (see package.json) | for vitest / scripts typing |

## Phase 1

- Project directory / package name is `group-dusk` (spec example used `rally`).
- TypeScript 7's scaffold enables `erasableSyntaxOnly`; kept it, so no constructor
  parameter properties or enums anywhere (use `as const` objects instead).
- Loop accumulator uses a tiny epsilon (`CONFIG.loop.accEpsilonS = 1e-7`) so summing many
  1/144 s frames cannot lose a tick to float error. Test: 10 s at 30/60/144/165 Hz = 600 ticks.
- `npm run lint` = typecheck + `scripts/check.mjs` (hard-rule grep: brand names, absolute asset
  paths, `any`, `@ts-ignore`, unseeded RNG in deterministic code, absolute paths in dist).
- Headless Chromium (SwiftShader software GL) measures ~43 fps for the phase-1 scene; this is a
  CPU-rendered sandbox number, not representative. Real-GPU 60 fps needs a human check.

## Open questions

- GitHub repo creation is not possible from the build session (integration lacks repo-create
  permission); the user must create the empty `group-dusk` repo, then it can be pushed.

## Phase 2 — driving prototype

### Rapier API differences found (verified against `node_modules/@dimforge/rapier3d-compat/dist/*.d.ts` and by probe)
- Default `indexUpAxis = 1`, `indexForwardAxis = 0` as the spec says. The setter for the forward
  axis is named `setIndexForwardAxis` (a property setter); not needed since defaults match.
- **Axle direction**: with the spec's axle `(0,0,-1)`, a positive engine force drives the car
  toward **-X** and `currentVehicleSpeed()` reads negative. With axle `(0,0,+1)` positive force
  drives +X and speed is positive forward. The vehicle uses axle `+Z`.
- **Steering sign**: a positive wheel steering angle turns the car LEFT (rotation about +Y). Input
  +1 = right, so the angle is negated ONCE in `vehicle.ts` (`wheelAngle = -(steerAngle + offset)`).
  Covered by the test "pressing left turns the car left".
- `wheelGroundObject(i)` returns a `Collider | null` (not a handle); we read `.handle`.
- Rapier's brake value is an **impulse per step per wheel**, and a wheel's brake is ignored while
  its engine force is non-zero. Car `brakeForce` / `handbrakeForce` are therefore stored in
  Newtons and converted: `impulse = force * dt / wheelsSharing`; braking zeroes engine force.
- With no engine force and no brake, Rapier vehicles coast forever, so a light rolling
  resistance (`rollingResistanceN`, as brake) and aerodynamic drag (`dragK`) were added.
- `updateVehicle(dt, filterFlags, filterGroups, predicate)` — wheel rays use
  `EXCLUDE_SENSORS` + groups `COLLISION.worldQuery`, so they hit only WORLD colliders (never the
  car itself, debris, ghosts, AI cars or sensors). No JS predicate (faster).
- Heightfield layout verified by probe: `heights[col * (nrows + 1) + row]`, rows run along **Z**
  (row 0 at z = -scale.z/2), columns along **X**. (A regression test is added in phase 5.)
- Getters accept an optional `target` (`translation(target)`, `rotation(target)`, ...), used to
  avoid allocation in the hot path.

### Collision groups
`membership << 16 | filter` — WORLD 1, CAR 2, DEBRIS 4, AI 8, SENSOR 16. Car collides with
WORLD|AI|SENSOR (not debris); debris with WORLD|DEBRIS; sensors only with CAR. Wheel and camera
rays use membership CAR / filter WORLD.

### Chassis
- `setMassProperties(mass, com, inertia, frame)` is used instead of `setMass` so the principal
  inertia can be scaled (`handling.inertiaScale`: roll 2.2x, yaw 1.15x, pitch 1.6x) — keeps the
  car from flipping too easily. The collider is still translated by `(comShiftX, comOffsetY, 0)`
  as specified (MR cars: -0.2 m rearward and lower).
- A massless cabin collider so a rolled car rests on its roof instead of sinking.
- CCD enabled on the chassis (57 m/s = ~1 m per tick).
- `maxSuspensionForce` raised to `mass * 45` (Rapier default 6000 N bottoms out on landings).

### Handling (tuned with `npm run probe`; needs human playtests)
- Spec engine forces gave 0–100 km/h in ~12 s; `handling.engineForceScale = 2.4` gives
  3.6–5.1 s across the six cars. Car table values themselves are unchanged.
- Rapier's tyre model is grip-then-slide (zero slip until the friction circle saturates). With the
  spec's steering angles (0.36 rad at 25 m/s, ~8x what a corner needs) the FRONT tyres saturate
  first, so the car can never rotate: pure understeer, body slip angle 0–2° in every car.
  Added (all in `CONFIG.handling` / per car):
  1. a yaw-rate assist: target yaw rate = `steer * min(yawRateMaxLow, yawLatAcc / v) * car.rotation`,
     P-controlled with `yawAssistGain`;
  2. a drift limiter: restoring yaw torque beyond the car's `driftMaxDeg`;
  3. power oversteer: rear lateral grip x `(1 - throttleRearLoss * throttle)` on driven rear axles;
  4. per-car front/rear grip bias and a per-surface base grip (`surfaceGrip`).
  Probe results (full lock, full throttle, 25 m/s): comet ~37° drift, lucciola ~50°, ferro ~44°,
  zero ~30°, blitz/kaze grip (understeer); no spins; handbrake turns 10–55°.
- Downforce is applied only while at least one wheel is grounded (otherwise it would push an
  upside-down car upward). Air control: throttle = nose down, brake = nose up, steer = yaw + roll.
- The spec's steering formula `lerp(0.6, 0.15, |v|/vmax)` is kept (values in config).

### Build
- `rapier3d-compat` inlines its 3 MB wasm as base64: its chunk is ~4.3 MB by design, so it
  always exceeds the spec's 2000 kB `chunkSizeWarningLimit`. Rapier and three.js are split into
  vendor chunks; Vite's own limit is raised to 4600 kB and a small plugin (`chunkBudget` in
  `vite.config.ts`) enforces 2000 kB on every chunk except `rapier`. Build has zero warnings.

### Probes
`npm run probe` runs `tests/probe/*.probe.test.ts` (prints handling metrics; not part of `npm test`).

## Phase 3 — game feel

- FOV kick (60→80° by speed, damped), trauma shake (landing adds `impact/30000`, capped 0.6,
  decays 1.5/s), slow-mo once per jump after 0.6 s airtime (`timeScale 0.4` for 0.45 s real
  time), hit-stop helper (used by damage in phase 4). Reduce motion: shake x0.2, no FOV kick,
  no slow-mo, no hit-stop (`?reduceMotion` URL flag for testing until Settings UI exists).
- `landingImpact` is momentum-based (`mass * max(0, -vy)` at touchdown, kg·m/s), so a 2 m drop
  of a 1000 kg car is ~6300 → trauma 0.21.
- Dust: pooled point sprites (700 max, scaled by quality `treeDensity`), colour by surface/biome;
  tarmac only smokes while sliding. Skidmarks: one 4000-quad ring buffer, alpha by slip, partial
  GPU uploads via `addUpdateRange`, fed from the fixed tick.
- Audio is 100% synthesised with Web Audio (no downloaded files): engine = saw + sub-square
  through a low-pass (cutoff opens with throttle), pitch `baseHz * (0.6 + 1.4 * rpmNorm)`,
  shift dip 80 ms, turbo whistle + blow-off, supercharger whine (Ferro), seeded backfires on
  lift-off; gravel/tarmac/snow rolling layers crossfaded per wheel; skid noise by slip; landing
  thump. The AudioContext is created on the first pointerdown/keydown/touchend.
  Sound "recipes" (frequencies/envelopes inside `fx/audio.ts`) are treated like asset data;
  gains and thresholds are in `CONFIG.audio`.
- Allocation check (acceptance): Chrome sampling heap profiler during 6 s of driving/drifting on
  the dev build, with JIT inlining disabled for precise attribution. JS allocation ≈ 7 KB/s in
  total, none from game logic: the rest is the browser's rAF callback (boxed timestamp), Rapier's
  wasm boundary (boxed doubles) and three.js uniform internals. The per-tick `() => {}` drain
  callbacks were replaced with a shared `noop`.

## Phase 4 — damage

### Rapier API findings (probes in `tests/probe/crash|hinge|door|revolute.probe.test.ts`)
- `TempContactForceEvent.maxForceDirection()` exists as named in the spec. It points **from
  collider1 toward collider2** (the force collider1 puts on collider2). `DamageSystem` flips it
  when the car is collider2, so `dir` always means "from the car toward the hit".
- `JointData.revolute(anchor1, anchor2, axis)` exists, but **its `limitsEnabled` / `limits` fields
  are ignored for revolute joints** in 0.21 (`intoRaw` reads them only for prismatic joints). The
  limits are set on the created joint instead: `world.createImpulseJoint` returns a
  `RevoluteImpulseJoint` (narrowed with `instanceof`), then `setLimits(lo, hi)` and
  `configureMotor(0, 0, stiffness, damping)` for the hinge spring / damping. Limits follow the
  right-hand rule on every axis (probe).
- `world.removeRigidBody(body)` also removes the body's colliders and impulse joints;
  `world.bodies.len()`, `colliders.len()` and `impulseJoints.len()` are used by the tests to
  prove there is no leak.
- `RigidBodyDesc.setLinvel(x, y, z)` takes numbers, while `setAngvel(vec)` takes a vector.

### Tuning (deviations from the spec's starting values; all in `CONFIG.damage` / `CONFIG.fx`)
- Rapier reports contact force as impulse / step, so a rigid stop gives ~16 kN per km/h
  (30 km/h head-on ≈ 480 kN; 165 km/h ≈ 2.9 MN + 2.3 MN over two ticks). With the spec's
  `k = 0.002`, even a 10 km/h tap would detach every panel. The formula is unchanged
  (`(f - threshold) * k / armour`), with a separate `damageThresholdN = 120 kN` (≈ 7 km/h rigid
  stop; the spec's 15 kN stays as the event threshold) and `k = 0.00004`. Result for the Comet
  head-on into a wall: ≤ 60 km/h dents, 70–110 km/h hood + front bumper hanging, ≥ 120 km/h
  detached; full-speed head-on detaches the hood on every car (test).
- `fx.hitStopForce` 60 kN → 1.2 MN (≈ 75 km/h head-on), for the same reason; crash-sound sizes
  and analytics force buckets were moved to the same scale.
- Detach impulse: `dir * 40 + up * 26` (spec `up * 2`). With the spec value, a hood torn off
  by a front hit flew straight back through the cabin (debris does not collide with the car).
- Front hits (local x > 0.6) damage **both** hood and front bumper. The spec says
  "hood/bumperF"; with the bumper alone, a head-on hit could never detach the hood, which
  phase 4's acceptance test requires.
- Roof / underbody hits (|local y| > 0.7, e.g. rollovers, bottoming out on a landing) only
  damage the engine (x0.3). The spec's x/z rule would pick a door from the sign of a tiny z.
- Every damaging hit also costs engine health (35% share). Engine damage → up to −10% engine
  force and smoke above 20% damage. Steering pull of 0.05 rad toward the side that took the
  front hits, once (hood + bumperF damage) / 2 > 60%.

### Behaviour
- `DamageSystem.drain(eventQueue)` runs right after `world.step` (loop `drainEvents` hook). It
  only copies events into a per-car hit buffer, then `processHits()` changes the world after
  the drain (pitfall: no body removal while Rapier iterates). The callback is created once.
- ok → hanging (health < 50): an 8 kg cuboid body (DEBRIS group: collides with world and debris,
  never cars, wheel rays or camera rays) on a revolute hinge, with chassis contacts disabled.
  Hood: windscreen edge, axis Z, opens up to 1.35 rad, and wind lifts it with a flutter so it
  flaps at speed. Doors: front edge, axis Y, open outward up to 1.2 rad with a weak spring.
  Bumpers: hinged at the end away from the impact, axis X, so the struck end drops and drags.
- hanging → detached (health ≤ 0): the joint is removed, then an impulse and a seeded spin
  (RNG re-seeded on restart). A hit that takes a part from ok straight to ≤ 0 does both steps
  in the same tick. Every transition is guarded (`state` checked), so several hits on one part
  in a tick, or hits on a detached part, are safe (test).
- Debris cap: one `DebrisPool` per world (shared by future AI cars). At most 20 detached parts;
  the oldest is removed (body + collider) and its mesh hidden (geometry is owned by the car's
  visual, so it is not disposed). Restart removes every part body and re-attaches every node.
- Respawn with damage kept (`autoRight`, later checkpoints): `snapHanging()` puts hanging parts
  back in their closed pose on the teleported car. Otherwise the hinge would drag them across
  the map.
- Part layout (`car/layout.ts`) is shared by the model builder (node pivots) and the part bodies
  (body origin = node pivot), so meshes and physics never disagree.
- Hood hanging + in-car view: HTML overlay (`ui/hoodOverlay.ts`, transform-only updates) rises
  with the hood's open angle; the 3D hood also flaps in front of the windscreen.
- Tutorial hook: `CarDamage.setPartHealth('hood', 55)` pre-weakens the hood (section 20, step 6).

### Acceptance
- `tests/damage.test.ts`:
  - every car's full-speed head-on detaches the hood;
  - a light tap only dents, and a medium hit leaves the hood hanging with its hinge holding;
  - direction mapping is checked with the car yawed;
  - two hits on one part in a tick are safe;
  - steering pull and engine loss apply;
  - restart leaves no body, collider or joint behind;
  - 30 crashes in a row (6 cars sharing one pool): no throw, debris peaked at 20, never above;
  - crashes are deterministic;
  - the visual reattaches every node.
- Browser (headless Chromium + SwiftShader, `vite preview`):
  - hanging hood and bumper, a hanging door, a flapping hood + overlay in-car, debris, engine
    smoke and restart were all checked visually, with no console errors;
  - 30 scripted crashes in a row with a restart every 10: frame rate flat (15–18 fps under
    software GL, same as without crashes) and `renderer.info.memory` stable;
  - real-GPU fps still needs a human check.
