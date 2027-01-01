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

- Resolved: GitHub repo creation was not possible from the build session, so the user created
  the repo; every phase is merged (`--no-ff`) into `main` there.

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

## Phase 5 — first stage

### Structure
- `stage/stageGen.ts` (pure): centerline from a hand-made script (forest-01, the tutorial) or the
  spec random walk, centripetal `CatmullRomCurve3`, sampled every 1.5 m with `getSpacedPoints`.
  Per sample it stores pos, tangent, banked right/up, distance, curvature, vertical curvature,
  grade, bank and width. It also produces pace notes, gates, spawn and bounds.
- `stage/roadIndex.ts` (pure): spatial hash over the samples. Gives the nearest road point, the
  signed lateral offset and the height of the banked road plane at any (x, z).
- `stage/road.ts`: 4 vertices per sample (outer shoulder, edge, edge, outer shoulder) in chunks of
  ≤ 200 m. The same arrays feed the mesh and the trimesh collider.
- `stage/terrain.ts`: heightfield data, `terrainHeightAt()` and the collider.
- `stage/decoration.ts`: Poisson-disk trees, straw bales and gate posts.
- `stage/checkpoints.ts`: gate sensors and the pure in-order `GateTracker`.
- `stage/stagePhysics.ts` puts every collider on one fixed body (Node-safe, used by the tests).
  `stage/stageVisual.ts` builds the meshes from the same data.
- `game/race.ts` (Node-safe, shared by the game and the headless tests):
  - countdown, then a race timer that counts ticks;
  - gates counted only in order; respawn at the last passed gate;
  - fall-through safety net; off-track (> 40 m from the edge) respawn;
  - the stuck rule (AI only).
- `game/session.ts` adds HUD, PB ghost, tutorial, finish panel and saving on top.
- `game/ai/` (pure): `racingLine.ts` (inside offset up to 40%, smoothed), `speedProfile.ts`
  (spec formula, backward and forward passes), `driver.ts` (pure pursuit + PID). Phase 6 will add
  personalities and the simulation bubble. For now it drives the tests, the provisional author
  times and the `?autodrive` debug flag.

### API findings (checked against the installed .d.ts)
- `TriMeshFlags.FIX_INTERNAL_EDGES = 144` (it includes MERGE_DUPLICATE_VERTICES). Road triangles
  are wound counter-clockwise seen from above, so their normals point along road-up.
- `HeightFieldFlags.FIX_INTERNAL_EDGES = 1`. Layout: `heights[col * (nrows + 1) + row]`, rows
  along Z and columns along X, centred on the collider.
  - Each cell is split along the (r, c+1)–(r+1, c) diagonal: triangles (v00, v10, v01) and
    (v01, v10, v11). The terrain mesh and `terrainHeightAt()` use exactly this split.
  - Probe: `tests/probe/heightfield.probe.test.ts`. Regression test: `tests/stage.test.ts`
    compares Rapier raycasts with `terrainHeightAt` at 400 random points, error < 1 mm.
- `castRay(ray, maxToi, solid, flags?, groups?, excludeCollider?, excludeBody?, predicate?)`: the
  predicate isolates the road or terrain collider in the tests.
- Sensors on the fixed body plus a dynamic chassis: collision events fire with the default
  active collision types. Only the sensor has `COLLISION_EVENTS`.
- `CodeSplittingGroup.debugName` (rolldown): set it to silence the "name is a function" build
  warning.

### Deviations (and why)
- **Frames.** The spec suggests Frenet or parallel-transport frames. We use a world-up frame (the
  lateral axis stays horizontal), then bank it about the tangent. Grades are ≤ 12% (kicker lips
  ~14%), so the tangent is never near vertical: no flips or twists, and the road never rolls on
  a straight.
- **Terrain blend.** Spec: `h = mix(roadY − 0.15, noise, smoothstep(w/2 + 2, w/2 + 12, d))`.
  - `roadY` is the height of the banked road plane at the vertex, not the centreline height.
    On an 8° bank the low edge is ~0.6 m below the centre, so stamping with the centreline
    height would poke through the road.
  - The flat zone runs to `w/2 + max(2, shoulder + cell diagonal)` ≈ w/2 + 6.7 m. Every
    heightfield triangle that reaches under the road then has all three corners stamped. The
    blend still covers 10 m beyond that.
  - Where two separate stretches of road are close, the farther one is blended in first and the
    nearer one last, so the terrain stays continuous.
  - Result: in the test, the road collider is ≥ 0.05 m above the terrain collider at every
    sample × 0.5 m across the width, on both stages.
- **Noise amplitude** near the road is 25% of the full value, ramping to 100% over 60 m, so the
  verge rises gently instead of forming walls. The far field uses an IDW base from sparse road
  samples plus fBm, with +3 m of "valley" bias.
- **Grade limiting.** The spline can overshoot the walk's 12% between control points, so the
  sampled heights are clamped to 11.4% per sample (two passes), which keeps the shape.
- **Jumps** are scripted per stage (`jumps: [m]`). Each one flattens the base road (≤ 3%), adds a
  quadratic kicker (1 m over 14 m) and a 26 m landing slope, with 40 m of flat road after (more
  than the spec's 30 m at < 8%). Pace notes still find crests and jumps from vertical curvature.
- **Gate sensors** extend 10 m beyond each road edge, past the gate posts, so a gate can't be
  missed by driving round a post. Skipped gates still never count.
- **Respawns.** Off-track respawn (> 40 m from the road edge) was added because nothing else
  stops a car from leaving the terrain. The AI also respawns after 2.5 s stuck (spec 13.6). The
  player has auto-right; restart stays on R.
- **Countdown and finish.** The car is held on the handbrake during the countdown. After the
  finish it brakes, then holds the handbrake once slow. Holding the brake at a standstill would
  select reverse (section 7).
- **Ghost slerp** is a pure copy of `Quaternion.slerp` (`game/ghost.ts`), so playback math stays
  testable. The spec names `slerpQuaternions`; the result is the same.
- **Trees.** Colliders are created for every tree within 12 m of the road edge whatever the
  quality preset. Low-preset thinning only hides trees that have no collider, so physics never
  depends on graphics settings.
- **Tutorial.**
  - A later prompt's trigger replaces an unfinished one, so prompts never block each other.
  - Step 3 explains the first note after the steering bend (forest-01: R4 at ~253 m). The bend
    at 130 m is a gentle "5".
  - Step 6 sets hood health to 58 (≤ 50 means hanging), so a light bale hit flaps it.
- **forest-02** is 1500 m (the target table says 60 s; at 1350 m the autopilot needed only 46 s).
- **Pre-stage.** A start card stands in for the main menu until phase 6. First launch shows one
  DRIVE button into the tutorial. Returning players pick an open stage. After a finish, Next
  loads the next stage.

### Author times (PROVISIONAL)
- Taken from the autopilot (comet, top tier, centre line), rounded up to 0.5 s:
  - forest-01: 36.5 s;
  - forest-02: 50.5 s.
- Measured with `tests/probe/author.probe.test.ts`. The developer must replace them after
  playtesting (section 21).
- forest-01 keeps guaranteed bronze.

### Acceptance
- `tests/stage.test.ts`:
  - same seed → identical hash over the centerline, frames, terrain heights, road
    vertices/indices and trees; a different seed gives a different hash;
  - gate count 3–10, in order;
  - gate tracker counts only in-order gates (incl. loops);
  - heightfield orientation regression;
  - road ≥ 0.05 m above terrain (both stages);
  - stage dispose leaves 0 colliders.
- `tests/laps.test.ts`: 54 autopilot laps (6 cars × 2 stages, varied grip use and line offset):
  - **0 fall-throughs**, and the chassis is never below the terrain;
  - ≥ 85% of laps finish (the probe run: 50/54).
  - The DNFs are the ferro (RWD, supercharged) losing traction under the simple AI. That is a
    phase-6 item (AI throttle control).
- `tests/pure.test.ts`:
  - pace notes on a hand-made curve: L/R verified, severities, long/narrows/jump/crest, S
    notes;
  - visible-note window;
  - medals, formats;
  - ghost round trip < 1 mm, plus legacy and garbage input;
  - save migration with garbage input;
  - ghost LRU budget.
- `tests/tutorial.test.ts`: step distances, done conditions, superseding, one-shot hood
  weakening.
- Browser (headless Chromium, SwiftShader, `vite preview`), with no console errors:
  - start card; countdown hold (car stays at x = 6.00);
  - HUD: timer, CP, strip with pace-note icons, note cards, tacho;
  - tutorial prompts appear and fade; skip button;
  - autopilot finish (forest-01, 36.0–37.5 s);
  - finish panel with splits, gold star and PB;
  - save written (best, medal, tutorialDone, 29.6 KB ghost);
  - retry → translucent PB ghost ahead of the car;
  - bale zone visible and hood weakened to 58.
- Stage reload: 4 cycles of forest-02 ↔ forest-01, with `renderer.info.memory` (88/5 and
  110/6), collider count and body count identical every cycle. No leaks.
- Build: initial JS 144 kB + three 574 kB + rapier 4.3 MB (wasm inlined) + 2 fonts (12 kB).

### Open / for a human
- Real-GPU fps on the stage. Under SwiftShader it renders ~200 draw calls and ~280k triangles
  including the shadow pass, mostly terrain and trees. Phase 7 quality work: a terrain LOD or
  bigger far cells.
- Playtest the tutorial wording and timings, the handling on the road edge (the 0.45 m shoulder
  drop), and the author times.

## Phase 6 — content + progression

### Structure
- **Pure, tested modules** (no Three/DOM):
  - `game/economy.ts`: coins, upgrade costs, rating/class;
  - `game/shop.ts`: catalogue, daily featured, ad progress;
  - `game/progression.ts`: unlocks, medal points, car golds;
  - `game/daily.ts`: daily seeds, car of the day, streak, rally state, repairs;
  - `game/challenge.ts`: 5 tiers × 4 races, rivals, results;
  - `game/adPolicy.ts`: midgame spacing, first 2 minutes;
  - `game/results.ts`: applies a race result per mode to SaveData.
- **Save v2** (`core/save.ts`):
  - adds selectedCar, lastStage, lapBestMs, dailyRally, hints and challenge.won;
  - `migrate` keeps every v1 field and validates every v2 field;
  - a newer `v` is still validated, never discarded.
- **Stages** (`stage/stages.ts`):
  - all 12 career stages plus 4 loops, from fixed seeds (section 21);
  - daily stages come from `daily.ts`.
- **AI** (`game/ai/*`):
  - `opponent.ts`: full Rapier vehicle inside the 150 m bubble, kinematic along the racing line
    outside it, switching without a pop (pose, speed and wheel spin matched);
  - `aiSetup.ts`: builds a rival from its tier (grip use, personality, seeded mistakes,
    biorhythm, hidden −2% when far ahead in tiers 1–2);
  - ghost rivals (tiers 1–2) use `TranslucentCar` and have no colliders.
- **UI** (section 19):
  - `ui/router.ts`: one screen plus at most one modal, `back()` on Esc / B / Start, spatial
    arrow and D-pad navigation, Enter / A, focus outline always visible;
  - screens live in `ui/menus.ts`, `ui/garage.ts` and `ui/raceScreens.ts`;
  - `game/app.ts` owns the flow: a `DrivePlan` per mode, then `session.ts` runs the race.
- **Garage**: own preview scene (`ui/garagePreview.ts`) with drag orbit and turntable.
- **Customization** (`car/carDecor.ts`):
  - livery, decals and race number drawn into one 512² canvas atlas per car;
  - mapped on quads over the sides, doors (parented to the door nodes, so they swing and
    detach with them) and hood;
  - cloned materials per car; cosmetics touch no physics value.
- **Sound map, rest of section 22**:
  - `fx/music.ts`: menu, drive and finish loops with a 1 s crossfade;
  - `fx/voice.ts`: optional co-driver (`speechSynthesis`, off by default), ducking music −12 dB
    while speaking (−6 dB while driving otherwise).
- **Accessibility** (section 25):
  - colour-blind palette (ahead blue, behind orange; `html.cb` for menus, `.hud.cb` for the
    HUD) replaces green/red in the HUD split and finish tables;
  - medal shapes (circle, hexagon, star, diamond) plus labels;
  - text size 100/125% (`--ui-scale`, `--hud-scale`);
  - reduce motion also disables slow-mo and hit-stop.

### Deviations (and why)
- **Car unlocks count gold medals across career and challenge.**
  - Section 8 unlocks cars by golds (kaze at 30), but the career has only 12 stages.
  - So "golds" = gold/author medals on any of the 16 stages (12 career + 4 loops) + challenge
    race wins: max 16 + 20 = 36, which is ≥ 30.
  - Land unlocks ("8 medals", or every race of the land before: see "Race to race") use medal points (bronze 1, silver 2, gold 3, author 4). The
    biome screen explains this.
- **Surfaces.**
  - Section 21's "sand-gravel" maps to the gravel surface: there is no 4th surface type, and
    `types.ts` fixes Surface to 3 values.
  - "ice" (Frozen Lake) = snow surface with `gripMul` 0.85.
- **Loop-stadium.** It is one loop, not "2 parallel loops".
  - Duels start side by side on a 2-wide grid. With 3 cars, the front row moves forward by
    `gridBackM`, because the spawn is only 6 m from the line.
- **Medal bonus.** An improved medal pays the difference to the previous medal's bonus, so
  bronze then gold pays exactly the gold bonus in total (no farming, no loss).
- **Tyre choice** is in the pre-stage now (the spec lists tyres under Phase 8; section 19 wants
  it on the pre-stage screen).
  - Daily Record shows the day's fixed car and tyre, locked.
  - Daily Rally locks the car after stage 1, because damage carries over.
- **Music is procedural** (Web Audio synthwave in `fx/music.ts`), 0 bytes to download.
  - The OpenGameArt tracks in section 12.1 can't be fetched from this environment: the host is
    not allowed by the network policy.
  - Swap in CC0 files later if wanted; record them in ASSET_LICENSES.md.
  - The scheduler skips missed steps after a stall (background tab) instead of firing them all
    at once.
- **Revive.** Without a completed rewarded ad, the crash dialog's "Restart" is the same size;
  Esc applies the normal +5 s auto-right penalty and resumes.
- **Rewarded skip** (after 3 losses) counts as a win and pays the race's coins.
- **Challenge** races do not change PBs, medals or ghosts: the rival grip changes are not a fair
  time trial.
- **Daily Rally** stages can't be retried once finished: the time is already counted. R does
  nothing on that finish screen.
- **Quality.** Changing antialias needs a reload (WebGL context attribute); tree density applies
  on the next stage load. The settings screen says so.
- **Music timer.** The music scheduler creates audio nodes on a 50 ms timer. That is outside
  the render/physics hot path, so the no-allocation rule does not cover it.
- **Escape vs. the router.**
  - `InputManager.onPause` returns true when it opened the pause menu and marks the key event
    handled.
  - The router ignores a handled Esc. Without this, one press opened and closed the menu.

### Author times (PROVISIONAL)
- Taken from the autopilot (comet, top tier) with `tests/probe/author.probe.test.ts`, rounded up
  to 0.5 s. All 16 values are in `AUTHOR_MS` in `stage/stages.ts`.
- The developer must replace them after playtesting (section 21).

### Acceptance
- **`tests/progression.test.ts`** (economy unit tests and more):
  - upgrade cost table, cap at level 5, coins never negative, rating monotonic;
  - medal-bonus deltas, shop ad-tiers and featured rotation;
  - unlock rules, daily seeds, streak freeze, rally repairs;
  - challenge results and losses offer;
  - **save v1 → v2 migration, garbage input, future version**.
- **`tests/aiLadder.test.ts`**: every tier's rival (car, personality, grip use, seeded mistakes)
  finishes all 12 career stages:
  - 0 fall-throughs;
  - at most 1 stuck-respawn per stage;
  - time limit 3 × author time.
- **`tests/opponent.test.ts`**:
  - a ghost rival finishes on its own (kinematic only, deterministic);
  - a rival leaves the bubble, then wakes into full physics without a pop, and finishes.
- **Browser** (headless Chromium, SwiftShader, dev server), no console errors in any flow:
  - first run → tutorial → finish → CONTINUE → stage grid with the hint arrow → biomes → main
    menu;
  - garage (cars, upgrades, customize: decals, number and livery visible on the car) and shop
    (featured with try-on, catalogue);
  - Challenge race vs a ghost rival: position/gap HUD, win recorded, coins;
  - Daily Record pre-stage (locked car/tyre);
  - full 3-stage **Daily Rally**: service park between stages, totals, today's best, coins;
  - Time Attack loop: 3 laps, lap table, best-lap ghost (76 m ahead on lap 1);
  - pause (Esc) → settings modal → Esc → Esc resumes; R on the finish screen restarts;
  - **save survives reload** (an upgrade bought, coins and level read back after
    `location.reload()`).
- **Bugs found by these flows and fixed:**
  - the Daily Rally loaded stage k+1 (stage 3 would not load at all);
  - Esc opened and closed the pause menu in one press;
  - selected colour swatches lost their colour;
  - rival-gap label overlapped the pace-note card;
  - lap "record" tag was shown on ties and in the timer font.
- `tests/stage.test.ts`: the "more than 3 pace notes" check now applies to point stages. Mesa
  Oval has 3 corners by design; loops need at least 2.

### Open / for a human
- Playtest economy pacing (coins per stage vs upgrade costs), the rival strength per tier and
  the author times.
- Real-GPU check of the garage preview and of the decor atlas quality at 512².
- Banner slot (garage, upgrades, shop) is a placeholder `div` until the Phase 7 SDK work.

## Phase 7 — platform + performance

### CrazyGames SDK v3 (checked 2026-12-15)
- **Sources:**
  - the docs pages sdk/intro, sdk/game, sdk/video-ads, sdk/banners, sdk/data, sdk/user,
    requirements/technical and requirements/ads on docs.crazygames.com;
  - the live `https://sdk.crazygames.com/crazygames-sdk-v3.js`.
- There is no official npm package or `.d.ts`. `platform/crazy.ts` declares only the subset it
  uses:
  - `SDK.init()` and `SDK.environment` (`'local' | 'crazygames' | 'disabled'`);
  - `game.loadingStart/Stop`, `gameplayStart/Stop`, `happytime`;
  - `game.settings.muteAudio` and `addSettingsChangeListener`;
  - `ad.requestAd(type, { adStarted, adFinished, adError })` and `ad.hasAdblock()`;
  - `banner.requestBanner({ id, width, height })` and `clearBanner`;
  - `data.getItem/setItem`;
  - `user.systemInfo.device.type`.
- **`createPlatform()` never throws.**
  - The SDK is used only when its environment is `local` or `crazygames`.
  - Script blocked, init failure, `disabled` or `?noSdk` all give the `LocalPlatform` fallback.
  - The fallback has no ads in production, so no ad buttons are shown. In dev, rewarded ads
    are granted for testing.
  - Storage is localStorage in try/catch, plus a memory copy.

### Differences from the spec (the platform docs are newer; they win where they disagree)
- **Tab hidden:** the spec says call `gameplayStop()`. The SDK game docs say not to send it when
  the player switches tab or focus, because the platform tracks focus itself. On hidden we
  pause the loop, mute (reason `hidden`) and open the pause menu, without reporting
  gameplayStop.
- **Ads:**
  - Mute and pause only on `adStarted`, not on request.
  - The UI is blocked (`.gd-adwait` + `router.blocked`) from the request until finish or error.
  - An ad that has not started after `CONFIG.ads.startTimeoutS` counts as failed.
- **Rewarded:**
  - Always passes `adError`; without it the SDK reports errors as `adFinished`.
  - `adsDisabled` or `adblock` (and `hasAdblock()`) switch ad buttons off for the session, so
    there are no dead buttons.
  - `unfilled`, `adCooldown` and `other` show "No ad available right now. Please try again
    later."
  - Ad buttons carry a ▶ video icon.
- **Crash dialog (Challenge):** REVIVE (rewarded) now sits next to an equal-size CONTINUE
  (+5 s, the normal penalty) and RESTART. The ad requirements ask for an alternative of the
  same size next to each rewarded offer.
- **Midgame:** kept only on finish → Menu, as the spec says: a level end, never Retry or a
  plain navigation button. The 2-minute and 3-minute rules are tracked locally (`adPolicy.ts`);
  the SDK enforces its own cooldown.
- **Data:**
  - Saves go through `SDK.data`: synced for logged-in players, localStorage for guests.
  - A save that only exists in old plain localStorage is copied in once.
  - If the data module throws (`dataModuleDisabled`, `dataLimitExcedeed`), the game keeps
    working on localStorage. The SDK debounces writes by 1 s; our 2 s debounce stays.
- **Device:**
  - From `user.systemInfo.device.type`; tablets count as mobile.
  - Without the SDK: `navigator.userAgentData.mobile` or the UA string, never touch detection.
  - `?device=mobile|tablet|desktop` forces it for testing.
- **Platform mute:** `game.settings.muteAudio` mutes audio (reason `platform`), and the co-driver
  voice stays silent.
- **Pause key:** P is an extra pause key (toggle), because Esc also leaves fullscreen on
  CrazyGames (technical requirements).
- **No ads while driving:**
  - `BasePlatform.assertNotDriving()` throws in dev if an ad is requested between
    gameplayStart and gameplayStop. In production it refuses quietly.
  - `App.rewarded()` also throws in dev while a stage is running.
- **Banners:**
  - Only on the garage (cars, upgrades, customize) and shop screens.
  - One fixed container at the bottom right: the largest of 300×250, 320×100, 468×60 and
    320×50 that fits beside the side panel, below the top bar, and is at most 36 % of the
    viewport height. Small phones get none.
  - Release is deferred one tick, so tab switches keep the banner (20 s SDK cooldown).
  - `?banners` draws a dev placeholder.

### Touch controls and mobile layout (section 23)
- **`ui/touch.ts`:**
  - Pointer Events with pointer capture, tracked by pointerId. Sliding a finger from ◀ to ▶
    (or BRAKE to GAS) switches control; `pointercancel` / `lostpointercapture` release it.
  - `touch-action: none` and no callout or selection.
  - Shown only while driving: not paused, not finished, no modal.
- **Sizes:**
  - ◀ ▶ 88 px; GAS 104, BRAKE 88, HANDBRAKE 72; CAM next to the HUD's PAUSE.
  - Deviation: PAUSE and CAM are drawn at 56 px (section 23) but their touch target is padded
    to 64 px (section 13.2 requires ≥ 64).
  - Button size S/M/L = ×0.9 / 1 / 1.15, so S keeps the handbrake at 65 px.
- **Settings (mobile):**
  - auto-accelerate (default ON on mobile);
  - tilt steering, which asks iOS motion permission from the Settings tap and replaces the
    ◀ ▶ buttons;
  - button size;
  - left-handed, which mirrors the two sides.
- **Tilt:** in landscape the device's beta axis runs along the screen width. The sign flips
  between the two landscape orientations (`screen.orientation.angle`, or `window.orientation`
  on older iOS). Full lock at 28°, deadzone 2.5°.
- **Portrait:** a full-screen "Rotate your device" overlay; a running stage pauses.
- **Compact HUD (mobile):**
  - smaller timer and CP;
  - the split delta under the timer;
  - the speed number top right next to CAM and PAUSE;
  - the tacho is hidden and not drawn.
- **Tutorial:** on mobile it always auto-accelerates (section 20).
- **Short screens (≤ 520 px high, e.g. 800×450):**
  - a two-column main menu;
  - the DRIVE row stays on screen while the pre-stage page scrolls;
  - locked-car rows wrap instead of overlapping.
- Keyboard hints ([R]) are hidden on mobile.
- Audio already unlocks and resumes on `touchend` (iOS).

### Quality presets
- **low:**
  - pixel ratio 1, shadow map 512, no anti-aliasing;
  - 50 % trees, and trees are left out of the shadow pass;
  - view distance 700 m (fog ends at 620 m, so the cut is hidden);
  - at most 2 full-physics AI.
- **high:** pixel ratio ≤ 2, shadow map 1024, anti-aliasing, all trees cast shadows, 1400 m
  view distance (fog ends at 900 m).
- **First-run default:** low on phones and tablets, and on desktops reporting
  `navigator.deviceMemory` ≤ 4 (a 4 GB Chromebook; Chromium only). High otherwise. A stored
  choice always wins.
- **Live changes:** pixel ratio, shadow map and view distance (`rc.setQuality`). Tree density
  and tree shadows apply on the next stage load; anti-aliasing after a reload.
- **Measured (forest-01 start, SwiftShader, including the shadow pass):**
  - high: 202 draw calls, 279k triangles;
  - low: 190 draw calls, 135k triangles.
  - Trees are ~70 % of the scene's triangles.

### Download size, lazy loading, time to gameplay
- **`npm run size` (`scripts/size.mjs`):**
  - follows `dist/index.html`, its scripts, modulepreloads and CSS, static imports, and font
    URLs, and sums them;
  - lists dynamic-import chunks separately;
  - exits 1 at ≥ 20 MB.
  - Now: **4.94 MB uncompressed, 1.80 MB gzip.** Rapier with its inlined wasm is 4.2 MB of
    that.
- **Lazy chunks (loaded on first use):**
  - garage, shop and the turntable preview;
  - the Challenge AI (`opponent`, `aiSetup`), also used by `?autodrive`.
  - A failed chunk load shows a toast instead of breaking the menu.
- **No asset files to compress yet.** Cars, trees, terrain, sky and music are procedural. The
  `npm run assets` gltf-transform pipeline (meshopt + KTX2) is ready for the first `.glb` in
  `assets-src/`.
- **Measured in the browser (production build via `vite preview` on localhost, headless
  Chromium):**
  - boot → start screen: 1.0 s with the SDK (`local`), 1.5 s with the SDK blocked;
  - DRIVE → gameplayStart: 0.3 s;
  - 1.83 MB transferred before gameplayStart (7 requests + the SDK).

### Verification
- **`tests/platform.test.ts`** (17 tests, mock SDK in Node):
  - gameplayStart/Stop never sent twice;
  - dev throws on an ad while driving, production refuses;
  - ad callbacks resolve once; mute hooks only after `adStarted`;
  - `adsDisabled` / `adblock` / `hasAdblock` turn ads off;
  - overlapping requests refused; start timeout;
  - a throwing or rejecting `requestAd` is handled;
  - data-module copy-in and fallback; SDK mute setting; device type;
  - `createPlatform` fallbacks;
  - first-run quality defaults by device.
- **Browser (headless Chromium, the real SDK in its `local` environment):**
  - **Ads:**
    - garage banner (300×250 at 1280×720, 320×100 at tablet and phone sizes);
    - rewarded TEST DRIVE: wait overlay, input blocked, banner cleared, test drive starts;
    - finish → MENU midgame ad: overlay and blocking, then the menu unblocks.
  - **SDK script blocked:** `fallback` platform, the game plays, the only error is the blocked
    script.
  - **Saves:** old localStorage save (8000 coins) carried into the data module.
  - **Touch, at 800×450 and 1080×607 with `?device=mobile|tablet`:**
    - GAS drives; ◀ → ▶ slide; sliding off releases;
    - PAUSE hides the pad;
    - first-run tutorial auto-accelerates with the setting off;
    - portrait overlay pauses the stage;
    - compact HUD, settings, pre-stage, garage, shop and finish screens all fit.
  - **Lazy chunks:** a Challenge race in the production build (lazy AI) finishes with no
    errors.
- **Safari:** WebKit cannot run here.
  - A source scan found none of: `.at()`, `structuredClone`, `Object.hasOwn`, `findLast`,
    `requestIdleCallback`, `OffscreenCanvas`, `:has()`.
  - AudioContext falls back to `webkitAudioContext`.
  - `screen.orientation` falls back to `window.orientation`.
  - `MediaQueryList.addEventListener` needs Safari 14+, and three r187 needs WebGL 2
    (Safari 15+).

### Cloud environment
- A personal "Group-Dusk" cloud environment was created so this session could reach
  docs.crazygames.com and sdk.crazygames.com.
- Its setup script runs `npm ci` in the checkout. It has not been tested yet: it first runs
  when a new session starts on that environment.

### Open / for a human
- **Real devices:**
  - fps on a 4 GB Chromebook and a mid-range phone with the low preset;
  - iOS Safari: audio unlock, the tilt permission prompt, notch safe areas;
  - tilt sign and feel on Android and iOS.
- **Self-hosting:** on a non-CrazyGames host the SDK takes a few seconds before reporting
  `disabled`, which delays boot there. This does not happen on CrazyGames, or when the script
  is blocked.
- **Sandbox noise:** the SDK's local demo banner image comes from images.crazygames.com, which
  this sandbox blocks (a console error during tests only).

## Phase 8 — launch prep

### Structure
- **Sponsor contracts** (section 13.8):
  - `game/runStats.ts` (pure): RunTracker counts top speed, big jumps (air ≥ 0.6 s), damaging
    hits, respawns, auto-rights and handbrake pulls while the race runs; parts at the finish.
  - `game/contracts.ts` (pure): pool of 5 kinds (hood intact, no damaging hit, 3 big jumps,
    top speed by tier, no respawn), 8 invented sponsors, 1 or 2 per stage, seeded roll.
    Jumps are offered only on stages with at least 3 jump spots.
  - Each met contract pays +50% of the stage's coins (`results.applyContracts`).
  - Pre-stage lists them, with one rewarded re-roll per stage; Retry keeps them. The finish
    table marks each ✓ or ✗ with text, never colour alone.
- **Achievements** (`game/achievements.ts`, pure):
  - 48 defined in data: id, name, description, hidden, rare, reward, `check(ctx)`.
  - Events: `finish` (with run stats and the applied result), `menu` (main menu and every
    coin change: garage, shop), `photo`, `replay`.
  - Never evaluated while driving. Unlocks pay coins once and show a queued toast
    (`ui/achToast.ts`, top centre, at most 3 then "+N more").
  - ACHIEVEMENTS screen from the ★ n/48 button on the main menu; hidden ones show as ???.
- **Replay** (`game/replay.ts`, `game/replayPlan.ts` pure):
  - Plays this run's ghost recording (`RaceSession.replayGhost()`, a copy) on an opaque
    CarVisual, from GO to the finish line.
  - Cameras: chase (its own CameraRig), trackside (fixed spots every 140 m beside the road,
    alternating sides, kept 20 m clear of gates, cut to the nearest with 6 m hysteresis, lens
    narrows with distance) and free (orbit).
  - Play/pause, START, speed 1× / 0.5× / 0.25×, a scrub bar, and a loop after a 1.5 s hold.
  - The physics loop is paused meanwhile. The live car, loose panels, rivals, PB ghost and
    HUD are hidden.
  - BACK re-opens the same finish screen object, so a used 2× coins stays used.
- **Photo mode** (`render/photo.ts`, `camera/orbitCam.ts`):
  - Opened from the pause menu (orbit around the live car) or from the replay (paused frame).
  - HUD, touch pad, toasts and tutorial prompts are hidden (`body.gd-photo`); the PB ghost
    hides too.
  - Orbit by drag, W A S D or one finger; zoom by wheel, Q / E or pinch. The same world ray
    as the chase camera keeps it out of hills.
  - SAVE PHOTO renders a frame, then a watermark pass (an orthographic quad, no clear,
    tone mapping off), then calls `renderer.domElement.toBlob()` in the same task. No
    `preserveDrawingBuffer` is needed. The PNG is saved through a download link.
- **Tyres:** the pre-stage tyre choice and the grip table (100/85/80, 80/100/70, 85/75/100 %)
  were already built in phase 6 (`CONFIG.tyreGrip`); unchanged.
- **Store covers** (`scripts/cover.mjs`, output in `store/`, not shipped):
  - CrazyGames needs 3 covers: 1920×1080, 800×1200 and 800×800 (docs
    `requirements/game-covers`, checked 2026-12-16).
  - Rules: title only, no borders, icons or store logos, nothing blurry.
  - Rendered by the engine from our own stage (Sundown Plateau) and car (Hartwell Comet),
    posed toward the sun with a warm fill light, plus the title in Russo One.

### Deviations (and why)
- **happytime():** now called only when a *rare* achievement unlocks (section 13.8). The
  phase 6 calls on a new author medal and on a completed tier were removed; the rare
  achievements "Dusk Master" (first author time) and "Ladder Legend" cover those moments.
- **Pause menu:** gains PHOTO MODE (section 19 lists Resume, Restart, Camera, Settings and
  Quit). Photo mode needs an entry point while driving, and the pause menu is the only place
  that does not cost the run.
- **Replay without rivals:** only the player's run was recorded. Rival paths are not
  recorded, so they are hidden rather than shown frozen.
- **Replay ends at the finish line:** the recorder stops when the race ends, so the PB ghost
  keeps the same samples.
- **Photo watermark:** drawn as a second GL pass, so the PNG still comes from
  `renderer.domElement.toBlob()`, as the spec says, with no 2D-canvas copy.
- **Basis/KTX2:** the spec's `public/basis/` transcoder is not shipped, because there are no
  compressed textures (all art is procedural). The stale row in ASSET_LICENSES.md was removed.
- **Finish screen on short screens** (≤ 520 px tall): compact type and a sticky button row,
  because the contract rows and WATCH REPLAY pushed the buttons off 800×450.

### Section 17 pitfalls (audited for this phase)
| Pitfall | Where it is handled |
|---|---|
| RAPIER before init | `core/physics.ts` caches `RAPIER.init()`; `main.ts` awaits it before the world |
| Physics in rAF with variable dt | `core/loop.ts` fixed step, accumulator, `maxFrameS` clamp; replay and photo cameras use render dt only |
| Input read in render | `main.ts` polls input only in the fixed tick (edge latches) |
| Wheel rays hit own collider / debris / ghosts | `vehicle.ts` `updateVehicle(..., filterGroups)`; collision groups (phase 2/4) |
| Removing bodies while iterating events | `damage.ts` collects in the drain, acts after |
| Teleport without wakeUp | `setTranslation(..., true)` in vehicle reset and debris |
| getPoints | `stageGen.ts` uses `getSpacedPoints` |
| Frenet flips | parallel-transport frames (`stageGen.ts`) |
| Terrain mesh / collider mismatch | one height array for both (`terrain.ts`, test in phase 5) |
| One huge InstancedMesh | per-chunk InstancedMesh + `computeBoundingSphere` (`stageVisual.ts`) |
| Shared materials mutated | per-instance car materials (`carModel.ts`); the replay car is its own CarVisual |
| No disposal | stage, session, replay car, photo overlay and orbit listeners all dispose. Measured `renderer.info.memory.geometries` 118 → 187 in replay → 118 after each of 3 replays |
| AudioContext before gesture | `fx/audio.ts` creates it on the first gesture |
| Absolute asset paths | `scripts/check.mjs` + Vite `base: './'` |
| localStorage throwing | `platform.ts` LocalStore try/catch + memory fallback |
| SDK missing | fallback platform (phase 7, tested with the script blocked) |
| Ad callbacks twice / not paused | resolve-once guard, mute on `adStarted` (tests/platform.test.ts) |
| gameplayStart twice / missing after ad | BasePlatform guard; replay and photo send no gameplay events (stage already finished or paused) |
| Arrow keys / Space scroll; stuck keys | `preventDefault` + clear on blur (`input.ts`); the orbit camera also clears on blur |
| DPR 3 | `pixelRatioCap` per preset (1 low / 2 high) |
| WebGL context lost | `renderer.ts` listens for `webglcontextlost`, shows Reload |
| Wall-clock race timer | race time counts ticks; replay time is visual only and never feeds results |

### Section 18 final checklist (status at the end of phase 8)
- [x] Physics identical at 30/60/144/165 Hz: `tests/loop.test.ts`, `tests/vehicle.test.ts`.
- [ ] 30+ fps on a 4 GB Chromebook with the low preset: needs a real device. In SwiftShader
      the low preset draws 190 calls / 135k triangles (phase 7).
- [x] Keyboard, gamepad and touch work; nothing scrolls the page (phase 7 browser checks).
      Gamepad has no orbit control in photo mode, but SAVE / BACK are reachable with the D-pad.
- [x] Gameplay starts in one click; first-time player lands in the tutorial stage.
- [x] Restart < 1 s; no ad on Retry, during driving, or in the first 2 minutes
      (`adPolicy` tests; dev throws on an ad while driving).
- [x] Rewarded ads optional, equal-size skip buttons, rewards only on completion. Contract
      re-roll uses the same `rewarded()` path.
- [x] Progress survives reload, guest play and corrupt saves (save tests, phase 6/7).
- [x] Initial download 4.97 MB raw / 1.81 MB gzip (< 20 MB), all paths relative, works with
      the SDK blocked.
- [x] No real brands or model numbers: `npm run check` (brand list, 149 files). Sponsors and
      achievement names are invented. "No copied UI" is a design review item: the HUD and
      menus are our own stage-board style.
- [x] `npm run typecheck`, `npm test`, `npm run build` pass with zero warnings.

### Acceptance (this phase)
- **Tests:** `tests/launch.test.ts`, 15 tests:
  - run tracker;
  - contract roll determinism, counts and eligibility;
  - `contractMet` and payout;
  - 30–50 achievements with unique ids, unlock-once-and-pay-once;
  - test drives don't count as finishes; run-based, hidden and progress achievements;
  - photo / replay events;
  - trackside spots (sides, height, clear of gates), hysteresis, lens, loop.
  - Full suite: 14 files, 128 tests.
- **Browser (dev server and production preview):**
  - Fern Crest autopilot run: two contracts met (+88 each).
  - Unlocks on that finish: Off the Line, Dusk Master (rare, happytime), Sponsored and Double
    Deal, with toasts over the finish screen.
  - WATCH REPLAY: chase, trackside and free cameras, scrub, PHOTO → SAVE PHOTO downloads
    `group-dusk-forest-03-<stamp>.png` with the watermark. BACK returns to the finish screen.
  - Pause → PHOTO MODE: HUD hidden, W A S D orbit, Esc back to pause, RESUME restores the HUD.
  - 800×450 phone: replay bar, photo bar and finish screen fit.
  - Production preview: ACHIEVEMENTS lists 48; a replay plays and returns. No console errors.

### Open / for a human
- **Covers:** the engine-rendered covers in `store/` meet the format rules. A designer pass
  (stronger car lighting, livery readability) would still help click-through, and
  CrazyGames supports A/B testing covers after launch.
- **Preview videos** (15–20 s, landscape and portrait 1080p, no sound) are not made yet. The
  replay's trackside and free cameras are a good source: record at 60 fps on a real GPU.
- **Photo download inside the CrazyGames iframe:** depends on the iframe allowing downloads.
  The game can only start the download, so its toast says "Photo download started." Check
  that a file arrives in the platform's preview tool before launch.
- **Achievement balance:** the reward coins (50–1000) are first guesses; check them against
  playtest economy data.


## Racing update (2026-12-23, requested by the owner; overrides CLAUDE.md where they differ)
- **8 cars** (spec: 6). New: Boreal Vagn (AWD wagon) and Calloway Mule (RWD
  pickup). All bodies are rebuilt in `car/bodyShape.ts` + `car/carModel.ts`: lofted shell, real wheel
  openings, pillars, lamps. The owner's two reference models (box-built hatchback and rally coupe)
  set the style; no geometry from them is used. The car of the day now rotates through 8.
- **Visible suspension** (`car/bodyMotion.ts`): the body sits in a `sprung` group on springs (dive,
  squat, lean, landing drop, road bumps); wheels, coils and arms move apart from it. Visual only:
  physics, ghosts and `physics.version` are unchanged. Doors, hood and bumpers hang in `sprung`.
- **Speed feel**: the chase camera used to smooth its WORLD position, so it trailed by v / posK
  (5 m at 108 km/h) and the car shrank as it sped up. It now smooths the offset from the car, and
  drops, closes in and widens with speed. Plus fine speed / gravel shake, air streaks, edge blur
  (`render/speedBlur.ts`, high quality only), wind sound. All of it is off with "reduce motion".
- **Rivals**: Career has 5 rivals (3 on low), Challenge grids are 4/5/6/6/8 cars; the player starts
  last. Challenge ghost rivals (tiers 1-2) are replaced by real cars. Career medals still go by
  time; "Rivals in Career" can be turned off in Settings. The PB ghost is not drawn when rivals are
  on the road (splits still compare). Fillers (`game/field.ts`) have a mild rubber band; the named
  Challenge rivals do not. `game/ai/pack.ts`: passing side, following, giving way in corners.
  `npm run probe -- pack` runs full grids on every stage (off-road time per car 3.2 s without the
  pack logic, 1.8 s with it).
- **Slipstream**: `mods.draft` cuts drag and adds up to 14% shove behind a rival. Player only.
- **Roadside** (`stage/roadside*.ts`): marker posts that fall over, grass, spectators. No colliders;
  spectators step away from cars. Nothing here affects physics.
- Medal times were NOT re-measured with traffic: needs human playtests.

### Handling, nitro, buying cars, dents (2026-12-23, requested by the owner)
- **`physics.version` is 2**: ghosts and best runs recorded before this are not comparable.
- **Easy handling** (`CONFIG.easy`, Settings > HANDLING, default on): more grip, the car lines up with
  its travel by itself, the handbrake still slides. "Sport" was the old handling until 29 Dec (see "Sport handling"). `npm run probe -- easy`
  prints slide and settle times (before: 5 of 8 cars never recovered from full lock at 90 km/h).
- **Nitro** (`CONFIG.nitro`; E / N / Shift, gamepad B or RB, touch button): refills over time, faster
  while sliding or in a slipstream. It cannot burn during the countdown. Rivals use it too.
  `npm run probe -- nitro` prints launches with and without it.
- **Cars are bought with coins** (`price`), no longer unlocked by golds; each has one `perk`.
  Podium places pay `economy.placeCoins`.
- **Dents** (`car/dents.ts`): crashes push the bodywork in and scuff it; visual only, reset by repair.
- **Racing line** (`stage/raceLine.ts`): shown on the first two stages, or always / never in Settings.
- **Ground effects** (`fx/dust.ts`, `fx/ambience.ts`, `CONFIG.groundFx`): clouds and bits per surface,
  leaves / sand / snow in the air. Rivals' clouds are thinner and vanish near the camera.
- Reverse goes to 49-69 km/h by car.
- Medal times were NOT re-measured: nitro and grip make them easier. Needs human playtests.

### Track limits (2026-12-23, requested by the owner)
- Red and white tape runs 11 m beyond the road edge on every stage (`CONFIG.boundary`,
  `stage/boundary.ts` pure, `stage/boundaryVisual.ts`). Past 12 m the player goes back to the last
  checkpoint (reason `offTrack`); from 6 m the HUD says "TURN BACK TO THE ROAD". The limit is
  measured to the nearest road of any part of the stage, so there is never a reset without a line.
- Rivals keep the old 40 m limit (`race.offTrackM`), as does the player after the finish.
- Bent steering after heavy front damage (`damage.steerPullRad`) only applies in Sport handling.
- Garage: changing an option keeps the scroll position; the race number can be typed.

### Body shop, damage view, catch-up, coins (2026-12-23, requested by the owner)
- **Body kit** (`car/kit.ts`): 8 slots of bolt-on parts, sold as shop items (category `body`), saved in
  `CarLook.kit`. Looks only, no colliders. The Comet is now plain (no spots, no lip) so there is
  something to build on. Garage: a press previews, the fixed button buys (see "Buying"). Rivals wear random parts.
- **Damage view** (HUD, bottom left; top left on phones): part colours + what the damage costs.
- **Catch-up** (`CONFIG.catchUp`, `mods.catchUp`): any car behind the leader, player or rival, gets up
  to +30% engine, +10% top speed and faster nitro refill. No car is ever moved. Rivals in front slow
  down less than before (`pack.rubberSlow` 5%, was 12%). Career times are helped by it too.
- **Coins**: first finish of a stage pays 120 x tier; the first new car (800) comes after 2-4 races
  (tested). The finish screen shows the next car and how far away it is.
- Main menu and Achievements page have a progress bar.

### Light gates and earned nitro (2026-12-23, requested by the owner)
- **Checkpoints are light only** (`stage/gateVisual.ts`): the gate posts and banners are gone, and so
  are their colliders (`tests/gates.test.ts`). Next gate glows, passed gates flash green.
- **Nitro is bought**: after `nitro.unlockRaces` (2) finishes the finish screen, R and the menu all
  lead to `nitroShop` (garage chunk); it cannot be skipped and never costs more than the player has.
  Before that the player has no nitro and rivals do not use it either. Engine boost cut 1.75 -> 1.6.
- First finish of a stage now pays 160 x tier, so the first new car still comes after 2-4 races.
- Garage preview: drag to turn, wheel / pinch to zoom, spins by itself again after a pause (the menu
  layer used to swallow the drag). Kit flares are clearly different from stock and push the drawn
  wheels out; parts identical to stock on a car are not offered (`sameAsStock`). Nitro has its own row
  in UPGRADES.
- **Race map** (`ui/minimap.ts`) replaces the road-ahead strip: heading-up road, colour = corner
  tightness, checkpoint bars, rivals in their paint with their place, distance to the next checkpoint
  and a start-to-finish bar.
- **Racing bonuses** (`applyRunBonuses`): 2 coins per second in 1st (max 60) and 40 for no crash / no
  respawn, x tier, in any race with real rivals. Shown live under the timer.

### Real car sound, six maps, goals and boxes (2026-12-23, requested by the owner)
- **Sound**: `src/assets/sound/*.mp3` are built by `tools/sound/make_sounds.py` (own engine model
  `engine.c`, exhaust responses from engine-sim, MIT; a few CC0 recordings; licences in
  `tools/sound/src`). `fx/samples.ts` loads them, `fx/engineVoice.ts` blends 7 engine speeds x
  pulling / lifted per car. Menu blips are still synthesised. `tools/sound/demo.py` mixes a listen.
- **Maps** (`stage/layouts.ts`): every region gained a 2-lap circuit (-05) and a mountain (-06).
  Career is now 18 stages (`isCareer`); the old `loop-` circuits stay in Time Attack / Challenge.
- **Daily goals and mystery box** (`game/rewards.ts`, `ui/mystery.ts`): 3 goals a day, a free box, one
  more for an ad, one for finishing all goals. Never sold; the odds are shown.
- **Car detail pass**: clear glass over a cabin (seats, driver in the car's colours, cage, dashboard),
  lamps with bowls, bulbs and lenses, tail lamps by `sil.lamps`, brake discs and calipers, panel lines,
  flank ridge (`carModel.ridge*`), clear-coat paint (high quality only) and strip lights in the shared
  reflection map (`render/renderer.ts`). The driver and seats (`interior`) hide in the in-car camera.
  Cost, same scenes before/after: +25-47% triangles, +8-10% draw calls, CPU frame time unchanged.
  GPU time on real phones is not measured.

## Cars, third generation (24 Dec)

- Every car has its own body in `car/bodySpec.ts` (profile, plan, flank folds, roof line, posts, arches,
  lamp / tail / bumper kind): original shapes in the style of 80s and 90s rally cars, no real cars or
  logos. `bodyShape.ts` turns it into surfaces (`deckY`, `sideZ`, `topY`, `hoodY`, `warpX` = lean and
  bow of nose and tail), `carCabin.ts` builds the greenhouse, `carFaces.ts` noses, tails and bumpers as
  strips along the outline, `parts.ts` bakes soft shading into the paint. Colliders are unchanged.
- Liveries: 1024 px atlas, left and right drawn apart so text reads both ways; roof number, sun strip,
  door plate, invented sponsors. No livery bought = the car's works colours; `livery-plain` is free.
- Cost against the last version (same scenes): about 30% more triangles.

## Drift

(The physics of this section were replaced on 27 Dec: see "Slides you hold yourself".)

- Easy handling only (`CONFIG.drift`). Handbrake + steering above 34 km/h starts a held slide
  (`Vehicle.updateDrift` / `holdDrift`): steering sets angle (17-40 deg) and radius, the gas keeps the
  entry speed. Opposite lock, hands off, lifting, braking or a jump ends it; 0.7 / 1.3 / 2.1 s earn a kick.
- `game/driftScore.ts` (pure): rating, points, chain (only drifts of 0.7 s or more chain, so wiggling does
  not pay), crash loses it, verge = scrappy. Coins capped per race. Two daily goals use it.
- Physics version 3: older ghosts show as legacy. `npm run probe -- drift` measures every car.

## Competitive rivals (24 Dec)

- Rivals drive with the player's Easy grip and yaw help (`easy: true`), planned at `ai.racePace`; before,
  they had 45% less grip than the player. They use the slipstream (`pack.inTow`), cover their line
  (`pack.defend`, not in corners) and use nitro sooner when fighting the player.
- `save.form` (-3..6): a Career win makes the grid one step (3% grip) faster, the lower half one slower.
- `npm run probe -- rivals` (HEAT = form) races three stand-in drivers on eight stages. Before -> form -2:
  last rival +6.0 -> +2.2 s behind the middling one, someone within 25 m 81 -> 92% of the race.

## Bigger world, side roads, grudges (25 Dec)

- `STAGES = DRAFTS.map(enlarge)`: every draft is 1.4x longer and 1.45x wider (`CONFIG.stageScale`); daily stages
  match. Jump lips are in `JUMPS` (straight landings only). Times and ghosts from the old size are dropped
  once (`save.layoutV`), medals stay. Author times re-measured. `physics.version` 4.
- **Alternative paths**: `stage/sideRoads.ts` (geometry, ground, limits), `sideRoadTable.ts` (62 of them, chosen by
  `npm run probe -- sideroads`), always between two checkpoints. `npm run probe -- poke` looks for ground
  showing through; `SIDES=1 npm run probe -- help` drives every one. Rivals stay on the main road.
- **Steering help** (`game/steerHelp.ts`, Settings > STEERING HELP, Easy handling only): follows the road with the
  keys released, trims while steering with the road, never helps in drifts. Easy cars level themselves
  and can steer in the air. `npm run probe -- help`: a late, keys-only driver over 22 stages.
- **Hidden finds**: `stage/eggs.ts` (9), drawn in `extrasVisual.ts` with the fork signs and sponsor boards.
- **Rivals who remember**: `game/grudge.ts` (heat -3..5, lines, portraits, duels), `field.ts addGrudges`, in the race
  `session.ts watchRivals / lean / greet`, `ui/rivalHud.ts`. Career pace raised for the wider roads.

### After full launch (owner's decision, 25 Dec)
- Online races
- Track editor
- The other three named rivals, if the first two prove fun

## Five rivals (25 Dec, evening)

- `RIVAL_IDS`: roxy (leans), silas (tidy, faster when angry), wren (takes the alternative paths), juno (waits in front, tucks
  into your slipstream, then nitro), greta (starts at 95% pace, ends at 106%). They join after 1, 1, 4, 7, 10 races.
  `lineUp()` picks three per grid (two on low quality): newcomers, strong feelings, and a rotation so all get a turn.
- Rivals on alternative paths: `opponent.ts followPath` (fillers 12% of paths, Wren 85%). Knocked off = back to the main road,
  and that path is not tried again on that lap. `npm run probe -- fox` drives all 62.
- Author times of five stages are lower because the short cuts are so much quicker there.
- `ui/rivalCards.ts`: the RIVALS screen (menu) with prize, mood and duel button.

## Driving overhaul (25 Dec, night)

- `car/engine.ts`: torque curves (six engine kinds), five gears with a short cut at each change, engine braking.
  `vehicle.ts`: brake force and weight transfer, grip per wheel from load and ground, wheel angle from the yaw the tyres can give
  (`steerLimit`, `yawLimit`), nitro as a push on the body that swells and fades (`boostLevel`).
- **Grounds** (`CONFIG.grounds`): tarmac, gravel, dirt, sand, mud, snow, each with its own grip, bite, brakes, drag and slide.
  `Surface` (three kinds) still decides tyres and prices. Stretches are set in `stages.ts` (`surfaces[].ground`).
- **Drifts** follow steering, gas, drivetrain (`CONFIG.drift.drive`) and ground. The Boreal Vagn is front-wheel drive now.
- **Chase camera**: leads into the next bend (`session.bendAhead`), swings out in slides, lifts in jumps, a sprung knock on impacts.
- Rivals plan with the real brakes, grip and steering limits. Author times = 1.05 x a fast rival. `physics.version` 5.
- Probes: `feel` (every car: acceleration, braking, corners, drifts, jumps, walls), `cam` (road in view), `stuck` (one ladder run).
  Comet before -> after: corner grip at 54 / 151 km/h 1.34 / 1.73 g -> 1.45 / 1.11 g; 100-0 km/h 38.9 m on every ground ->
  27.9 m tarmac, 36.6 gravel, 49.4 snow; drift 37 deg for every car -> 27 (Vagn) to 47 (Lucciola).

## Loading screens, podium, mystery box (25 Dec, night)

- **Loading** (first version; replaced on 28 Dec, see "Before the race"; `game/intro.ts`): DRIVE -> `ui/loadingScreen.ts` (drawn dusk strips moved by CSS, so they glide while the track
  is built; the player's own car from `render/carShot.ts`; a tip from `game/tips.ts`) -> opening shots (`camera/flyby.ts`: glide
  over the best stretch, fast low run, grid, into the driving camera). Any key, tap or pad button goes to the countdown; the race
  is held with `RaceState.hold`. Not on retries, in the tutorial or on test drives. Settings > OPENING SHOTS.
- **Podium** (`src/podium/`, its own chunk, loaded while the race is built): `acts.ts` = key poses per rival and place (pure),
  `figure.ts` = jointed low-poly drivers, `cast.ts` = who stands where, `ceremony.ts` = scene and cameras, `show.ts` = captions and
  sounds. The player keeps the helmet on, in the car's colours; fourth and lower applaud beside it. The results open next to it.
  R retries at once. Settings > PODIUM. Only our invented brands are on the wall.
- **Mystery box** (`ui/crateScene.ts`, own chunk): 3D crate, knocks, burst, a model per prize. Rarity names and colours are in
  `CONFIG.crate` (looks only); prizes and odds stay in `CONFIG.rewards`.

## Bends taken too fast (25 Dec, late)

- `steerHelp.ts bendHelp / easeHelp` (Easy handling + STEERING HELP): when the road asks for more turn than the car has, and more so the
  further outside it already is, the tyres hold on harder (`mods.hold`) and the car comes off the gas and slows (`mods.ease`).
  Rivals and SPORT do not get it.
- `CAR=blitz npm run probe -- help`, a late keys-only driver, 22 stages x 8 cars: off the road 250 -> 91 s, resets 50 -> 6, not finished 2 -> 0.
  `npm run probe -- tidy`: a good driver loses 0.1%. Weakest left: Blitz and Kaze on snow.

## More turning at speed (25 Dec, late; the owner found the overhaul too stiff)

- One second of a key at 140 km/h: 21 deg before the overhaul, 9 deg after it, 26 deg now (Comet; `npm run probe -- nudge`).
  Easy handling only: `easy.speedGrip` (tyres hold harder with speed), `easy.maxG`, quicker wheel (`steerRateFast`, `steerRampUp`,
  `yawGainMul`). Steering help no longer cuts steering away from the road (`against` 1) and trims less (`blend` 0.2).
  Drifts, SPORT handling and rival pace unchanged.
- Late keys-only driver, 8 cars x 22 stages: 70 s off the road, 3 resets. `tests/driving.test.ts` guards the movement per key press.
- Same evening, asked for more again: `speedGrip` [6, 36, 2.1], `maxG` 2.95. Comet, one second of a key: 59 / 46 / 33 deg at
  60 / 100 / 140 km/h (was 46 / 35 / 26). Late driver: 113 s off the road, 8 resets (Lucciola, Ferro and Zero most of it).


## Flat out (physics.version 6, layoutV 3)

Wish: complete the tracks at full speed, around 200 mph, and turn comfortably.

- **Tracks** (`stage/openUp.ts`): every bend keeps its place and direction but is stretched to a radius of 220 m or more (Stadium 191 m; before: 13-25 m at the tightest). Circuits are rounded off to a set lap length (`OPEN` in `stages.ts`). Roads are at least 16 m wide (13 m in narrow parts). Hilltops are rounded (`stage.heightSmoothM`) so only the jumps make a car fly. `LENGTH_M` holds the real lengths (checked by `tests/stage.test.ts`; refill from `npm run probe -- flat`). After any change to a layout: `npm run probe -- sideroads` for `JUMPS` and `sideRoadTable.ts`.
- **Cars**: `vmax` x1.35, less drag, grip grows up to 76 m/s (`easy.speedGrip`), cornering limit by speed (`easy.maxG`), more downforce. Real top speed 222-276 km/h stock, 307 with everything upgraded and nitro. The speedometer reads x1.2 (`hud.speedShown`), and so do the garage, goals, contracts and achievements.
- **Steering** (`steerHelp.crossing`, `crossMs`): above ~120 km/h a key that is held takes the car across the road at up to 13 m/s and then along it; a nudge is untouched. Toward an alternative path more is allowed (`forkRoom`). This is what makes the light cars drivable flat out: Zero went from 523 s off the road over 22 tracks to 19 s.
- **Rivals**: pace is top speed now (`ai.flatPace`, `FieldEntry.topMs`, measured against the player's car). They no longer brake for jumps or before the finish line (`aiSetup.crests`).
- **Car against car** (`carHit`, `Vehicle.softenHit`): bodies slide off each other, and a side swipe shoves instead of launching. Not when the car is also against a tree or rock.
- **Wedged** (`race.wedgedS`): gas or reverse held for 3.2 s without getting 5 m: back to the checkpoint.
- Proof: `FLAT=1 CAR=.. npm run probe -- help` holds the gas from start to finish with keys 0.23 s late: 8 cars x 22 tracks = 176 runs, 0 unfinished, 5 resets, 58 s off the road in all. `SIDES=1` does the same for the 62 paths. With SPORT handling or steering help off you still have to slow down.

## Technical stages, weather, wet roads (26 Dec, evening; requested by the owner)

Overrides "flat out" above for all but three stages. **Pinewood Sprint, Mesa Dash and Mesa Oval stay flat out**
(`FAST` in `stage/stages.ts`, still opened up by `openUp.ts`); the other 19 are written by hand.

- **Courses** (`stage/course.ts`, `stage/courses.ts`): a stage is a list of legs, like a co-driver's notes:
  `S(len)`, `L(deg, r)`, `R(deg, r)`, `esses()`, `chicane()`, each with its climb, crest, jump, ground, width,
  bank and what stands there. `compileCourse()` eases bends in and out, closes circuits by changing the `flex`
  straights as little as possible, and returns centre line + marks. Draw them: `npm run probe -- map`.
- **What stands there** (`stage/features.ts` data, `featuresVisual.ts` picture, `stagePhysics.ts` colliders): bridges
  over dug river beds, tunnels, water crossings (`wade`), boulders, villages, arrow boards. `sunk` = down in the
  river bed: back to the checkpoint.
- **Smooth walls** (`stage/guards.ts`): rails, tunnel walls, rocks and bales are one trimesh face per row
  (`FIX_INTERNAL_EDGES`, every triangle facing the road, friction 0.05). Separate boxes stopped a car dead at
  every little step; the boxes stay 16 cm behind the face.
- **Weather** (`stage/weather.ts`, table `CONFIG.weather`): fixed per stage so best times stay comparable; daily
  stages draw it from the date. Grip `WEATHER_GRIP` (rain 0.94 ... storm 0.91), for rivals too. Drawn by
  `render/weatherFx.ts`: rain, snow, sand, clouds, stars, aurora, lightning (one soft pulse, off with reduced
  motion), headlight cones, lamp glow, dark tunnels, dust sections. Sound: `fx/weatherSound.ts`, from noise.
- **Wet road** (`fx/wetRoad.ts`): the road materials mirror the sky, the 8 nearest lamps/signs and the tail lamps of
  3 cars (worked out per pixel, all qualities; 3 lamps on low), and on high also last frame's picture. No
  second render of the scene. `render/post.ts`: glow at quarter size, high only.
- **Rivals**: racing line `flowLine()` (out-in-out, already inside where the road is about to get narrow), look-ahead
  0.25 s (0.6 before: they ran wide in S-bends), pace = how hard they corner and brake (`CONFIG.ai.course`), so the
  form steps spread them from about 78 s to 63 s on Sawmill Circuit.
- **Medals** on written stages: gold x1.07, silver x1.22, bronze x1.6. Author times: 1.045 x the quickest rival
  (`PACE=1.05 npm run probe -- fox`), still PROVISIONAL.
- **Daily stages** (`stage/randomCourse.ts`): short passages in random order, steered so the road never meets itself.
- **Checkpoints** every ~270 m on written stages, moved off side paths, bridges, tunnels and water.
- Probes: `fox` (HITS=1 lists everything a rival drives into, FROM/TO traces, DAYS=n daily stages), `poke` (things
  lying on side paths), `sidejump` (path jumps too near the main road), `marks`, `map`.

Checked by machine, not by a person: rival alone on all 22 stages, all side paths and 32 daily stages: 0 resets;
all 8 cars, keys only, 0.23 s late, braking for 1.3 g: all finish, 5 resets in 176 runs. Not checked: a real phone,
the new sounds by ear.

## The world beside the road (26 Dec, night; requested by the owner)

Brief: a full environment upgrade; the driving, rivals, roads, checkpoints and saves had to stay exactly as they were.

- **Hard rule**: nothing within the track limit (15 m past the road edge) changed. `npm run probe -- keep` writes a fingerprint of everything a car can touch (road, paths, solid boxes, ground heights, trunks) and compares two versions: all 22 stages identical to 66807a8. `freeFrom()` in `stage/land.ts` is the line from which the ground may move. No new collider was added.
- **Land** (`stage/land.ts`, `scenery.ts`): hills, ridges, dunes, canyon walls and terraces past the limit, low inside the bends so the road ahead stays in view; rivers that run on from every bridge and water crossing into lakes; coarse rings of land out to 630 m. `render/backdrop.ts` draws mountains, mesas, ice peaks or a city on the horizon. Colours by slope, height, water and woods: `landColor.ts`.
- **Plants and rocks** (`flora.ts`, `plantModels.ts`, `floraVisual.ts`): about 40 models. Near the camera one instanced mesh per kind, refilled as the camera moves; further out simple shapes, swapped tree by tree in the shader. Trees beside the road keep their old places and sizes; only their look differs.
- **Landmarks** (`SCENES` in `scenery.ts`, models in `marks.ts`, `buildings.ts`, `kit.ts`): 32 kinds, written per stage, placed where the driver looks and where no hill hides them (`sight.ts`; `npm run probe -- sights` prints metres of road each one is seen from). Daily stages draw theirs from the seed.
- **Towns**: the front row stands exactly on the old solid boxes; two more streets behind it.
- **Rally dressing** (`events.ts`): stands, crowds, tents, flags, gantries, fences, crash barriers, power lines, all past the limit.
- **Light**: the sun disc stays at 7 degrees; the light on the ground now comes from 21, or the hills would leave the road dark. Wind, water, flags, smoke, birds, dust devils, blown snow, heat haze (high quality, clear desert days), drifting clouds.
- Cost, starting grid view, high: 520-880k triangles and 430-690 draw calls (before: 415-845k, 369-617); low: 350-390k and 340-370 (before: 285-402k, 273-357). Loading a stage takes about 0.3-0.5 s longer on the test machine.
- Tests: `tests/scenery.test.ts`.

## Fair, sharper rivals (26 Dec, late; requested by the owner)

Wish: rivals with the stats of the player's car (two a little above, some a touch below, the rest level) that use nitro and drift.

- **Same car** (`CarSetup.like`, `carDefs.defFor / mulFor`, `field.matchCars`): a rival keeps its own body, look and wheelbase, but engine, top speed, weight, grip, brakes, drive, perk and **upgrades** are the player's, x `CONFIG.field.levels` (five rivals: 1.03, 1.02, 1, 1, 0.985; the quickest drivers get the better cars). Tyres: the best ones for the stage. Career, duels and Challenges. Before, rivals drove stock cars, so every upgrade widened the gap. Side effect: upgrades no longer beat rivals, they beat medal times.
- **Skill** is separate now: `gripUse` = how much of the car he uses. `careerPace` 0.96-1.06 + form x 0.03; form runs from -6 to 6, starts at -5 for new players, and an easy win (3 s) counts two steps. Speed plans only hold bends and braking points (`ai.noLimitMs`); the car sets the top speed.
- **Nitro** (`ai/craft.ts`): off the line, out of slow corners, to pass, to defend, when far behind, and everything on the last 520 m; never into a bend or a bumper. Greta saves hers, Juno's slingshot fires it. The same tank runs beyond the simulation bubble. Only once the player owns nitro.
- **Drifts** (`ai/driftPilot.ts`): finds bends of 50 degrees and more with a mean radius under 48 m, comes in at 1.2 x the speed a slide holds, flicks with the handbrake, steers by the direction of travel, leaves for the shove. Only where it is about even in time for that driver (`aiDrift.maxCostS`); how often: `drift` per driver.
- **Shown** by `fx/rivalFx.ts`: blue flames, tyre smoke.
- Probes: `slide` (drift against grip, `FAR=1`: near against far-away driving), `rivals` (`UP`, `SKILL`, `HEAT`). 44 full races on all 22 tracks: the stand-in driver ends 0.2-6.7 s behind the winner, someone within 25 m most of the race, 8 resets in 220 rival drives.
- Tests: `tests/fairRivals.test.ts`.

## Race to race: diamonds, medals, next race (26 Dec, late; requested by the owner)

Report: finishing a race did not fill the pink diamond and did not lead to the next race. Causes: the pink diamond was the *author* medal (only for beating the author time, explained nowhere); the "NEXT" arrow was fixed to Sawmill Circuit; CONTINUE restarted the last race; the last race of a land had no next button; a race finished without a medal did not unlock the next one although the text said "Finish X to unlock".

- **Diamond** = finished at least once (`progression.raceDone`: a best time or a medal). **Medal** = best run: bronze (1 star), silver (2), gold (3), crowned gold (crown; still `author` in the save). Both drawn in `ui/medals.ts`; `raceStrip` shows a land's six races on the Career page and the results. Cards and results name the time of the next medal up.
- **Unlocks**: `stage` = that race finished, medal or not. `medals` = enough points *or* every race of the land before finished, so finishing always leads on. Saves, medals and best times unchanged.
- **Next race** (`progression.nextRace`): the first open race still to finish, onward from the last one, then the skipped ones; all done: round again. Used by the results, the menu's NEXT RACE, the Career page and the grid.
- **Straight in**: `app.goTo(id)` / `app.direct(plan)` skip the race card: best tyres for that stage are fitted (not saved), sponsor contracts are rolled and shown on the loading screen. CHANGE CAR on the results opens the race card instead.
- **By itself**: after `CONFIG.autoNextS` (12 s) the next race starts, unless anything is pressed, scrolled or the mouse is moved. Not after the lesson, a duel, a race that made a new car affordable or left a duel open, nor when coming back from the replay. Settings > NEXT RACE STARTS BY ITSELF.
- Tests: `tests/progression.test.ts` (all 18 in a row without a medal). Checked in the browser at computer and phone size with finished races: podium, results, next race by itself, retry, change car, replay and back, duel, time attack.

## Slides you hold yourself (27 Dec; requested by the owner)

Brief: more angle, tighter hairpins, speed kept, no surprise reverse, smooth recovery; inside the existing controller, with maps, cars, nitro, camera, controls and scoring kept. The recording it refers to did not arrive, so everything was measured (`npm run probe -- driftlab`, `griplat`).

**What was wrong**, measured before the change:
- A slide never turned tighter than plain steering (20 m/s on snow: 26 m sliding, 24 m gripping), so there was no reason to slide.
- 30 degrees took 0.42-0.63 s; the front-wheel car never got there on gravel.
- Speed: 20 to 15-16 m/s in one full-lock slide on snow at full gas. The slide followed a scripted speed (`driftV`) on top of the tyre model, so two systems braked the car. The steering help also kept braking (6.5 m/s2, 85% of the gas gone) for 0.4 s after the flick.
- The angle was a fixed table entry x a timer, not something the driver could open and close.
- Reverse: the brake held in a slide became reverse the tick the car stood still, and a car pushed or spun backwards showed R and *accelerated* backwards on the brake.

**Now** (`car/drift.ts` pure formulas, `Vehicle.updateDrift / holdDrift`, `CONFIG.drift`):
- **Angle** (`driftAngle`) is the driver's: steering in opens it (105 deg/s, 185 with the handbrake), opposite lock closes it (70-195), hands off 46, less gas = less angle (`lift`, most on RWD). Largest angle by speed (`angleAt`): 48 deg at 13 m/s, 26 at 42, x car, ground, drive.
- **Forces**, one place only: sliding tyres (`tyrePull`), the driven wheels along the nose (`slideThrust`: the further the car is turned in, the more its own push pulls it round), scrub that rises with the angle and above 23 m/s. The Rapier tyres keep 10% meanwhile, so nothing is counted twice.
- **`loose`** 0..1: the rear lets go over 0.11 s and bites again over 0.34 s (x ground), and everything of the normal handling fades with it.
- Slides beat grip below about 25 m/s (90 km/h) and lose above it.
- **Swing over**: in a slide, steer the other way and tap the handbrake.
- **Help**: in a slide `bendHelp(..., sliding)` judges by what the slide can hold; it only scrubs a little speed, the steering is never touched.
- **Reverse** (`reversing`): only by the brake after 0.22 s at a standstill. The brake brakes also when rolling backwards. R in the display = reverse is in.
- **Grounds**: `loosen`, `regain`, `dig` (sand and mud eat the push far sideways), `wander` (mud: grip changes from metre to metre). **Drives**: `CONFIG.drift.drive`.
- **Points** (`driftScore.ts`): spins earn nothing, a steady angle +20%, a clean exit +20% (shown as CLEAN EXIT), swinging over banks and chains.
- **Rivals** plan with the same formulas. Alone on every stage, sliding against gripping (Comet): quicker by up to 6 s on 17 of 22 stages, 0.1-0.2 s slower on one, no bend worth a slide on four; 0 resets. A player who never slides ends up to 3 s further behind on the twistiest snow stages than before.
- **The corner decides too** (`steerHelp.slideRoom`, only with steering help on): bends wider than about 70 m take 74% of the angle and 80% of the pull, from 28 m on all of it; and the pull never takes the car across the inside edge within 0.7 s, except where a path leaves. Rivals and SPORT are not touched by it.
- Keyboard stand-in (keys only, 0.18-0.23 s late, `DRIFT=1 npm run probe -- help`), four cars on the ten twistiest stages, 40 runs each way: with slides 11 resets and 53 min 9 s, without 9 resets and 54 min 52 s. Before `slideRoom` it was 28 resets, most of them with the rear-driven cars. The ones left happen while gripping, not in the slide.
- Physics version 8: older ghosts show as legacy; times, medals and saves stay.
- Tests A-K of the brief: `tests/slide.test.ts`. SPORT handling got the held slide on 29 Dec.

## The slipstream and the catch-up boost you can see (27 Dec; requested by the owner, second version the same evening)

Looks, camera and sound only: the tow (`CONFIG.draft`, `mods.draft`) and the boost (`CONFIG.catchUp`, `mods.catchUp`) are unchanged. `fx/slipstream.ts`, `CONFIG.draftFx`.
- The first version looked like electricity (short, bright, wobbling ribbons). Now: long streamlines (a fine thread in a soft edge), wide faint veils and motes. They leave the outline of the car ahead, narrow into a stream, part at the player's nose, run along his flanks and close behind the bumper. Hardly any cross his roof or rear window.
- Stages (`fx.stage`): detect (within 46 m and 6.5 m to the side) -> build -> active -> exit. `fx.show` follows the tow at a limited rate and is never above it while building; on the way out the source dries up first and the last air flows past the car. Largest change of any strength per frame: 0.06 (test and three whole races).
- The stream follows both cars and the bend the player drives (sideways acceleration / v^2). Air speed is a share of the car's speed. Farther away = fainter.
- In a pack it stays with one car for 0.3 s, then the source glides over to the next one instead of jumping.
- Catch-up boost: `update()` returns true when it comes on after at least 2.5 s without one (it flickers round its threshold otherwise). Then for 1.5 s: a wave of brighter air runs over the car from nose to tail, all air moves 34 m/s faster, speed streaks turn cyan, the words CATCH-UP BOOST beat once, FOV +4.5 degrees, a fine shake, and a rising rush of air (`AudioEngine.catchUp`). While the boost lasts a faint trace stays.
- Pulling out of a full tow no longer bursts: the burst now always means the boost.
- Sound: loop `air` = the wind recording played slower with a flutter, up with the tow, while the normal wind goes quiet.
- Seen against snow it is deeper and covers more, at night it only adds light (`setScene`).
- One draw call, about 5,000 vertices, nothing allocated per frame. Tools: `/home/claude/airpics.cjs`. Tests: `tests/slipstream.test.ts`.

## Career: difficulties, wins, liveries, secret car (27 Dec, night; requested by the owner)

- **Difficulty** (`game/difficulty.ts`, `CONFIG.difficulty`): every rival's car is the player's own (model and upgrades) times a level: Easy 0.95–0.98, Normal 0.97–1.03, Hard 1.05–1.10 (mean of acceleration, top speed, handling, brakes, traction). On top each has a strong and a weak side (accel, speed, corners, grip, allround; sum 0). Less of the difference goes into top speed (`topShare`), or flat-out races could not be won. The field is made while the race loads and never changes; the old hidden "form" and, in Career, the rubber band are gone. The catch-up boost stays, for everybody.
- **Pace** per race comes from `game/paceTable.ts`, written by `npm run probe -- balance`: it sets the drivers so that the best of them finishes in `target` × author time (Easy 1.13, Normal 1.04, Hard 0.99). Run it after a track or the driving changes. `npm run probe -- beat` lets a stand-in driver of a given skill race the real grids.
- **Wins** (`game/career.ts`, pure): only first place counts, kept per difficulty. Every reward has an id (`hard:<race>`, `milestone:<n>`, `livery:<land>`, `land-hard:<land>`, `legend`) and is handed over once (`save.career.claimed`). `settleRewards()` gives what is due; it also runs in the menu, so old saves get theirs. Their coins stand apart from the race's, so the 2× ad never doubles them.
- **Liveries** (`car/liveries.ts`): six designs per land, drawn by code. Finishing a land gives one by chance, winning it all on Hard a second one; the draw is stored and never repeated. No design left: coins.
- **Secret car** `leggenda` (Vesper Leggenda): `SECRET_CAR`, not in `CAR_IDS` (the cars on sale, also used for rivals and dailies) but in `ALL_CARS`. Owned only while `claimed` holds `legend`; a save that merely lists it is corrected. New races added later do not take it away.
- **Podium**: bronze, silver or gold by difficulty (`CONFIG.podium.levels`): frame, sign over the winner, step frames, beams, confetti, victory banner; Hard adds black-and-gold steps, laurels, a sunburst and gold fountains.
- **Screens**: `ui/career.ts` (lands, overview, difficulty picker, secret car), `ui/cups.ts` (E/N/H cups; medals are for times, cups for winning), `ui/reveal.ts` + `ui/revealScene.ts` (unlocks, after the podium or on the way into the menu; `career.unseen`).
- The private test page (`groupDuskAllOpen`) has two extra buttons in the garage: the unlock scene and a test drive of the secret car. Neither gives it.

## The world: 8 lands, 80 maps (27-28 Dec; requested by the owner)

- **One entry per map** in `src/stage/maps/<land>.ts` (`MapDef`: name, stars, road, laps, width, ground, weather, night, scene). Nothing is built from it before the map is driven; `stages.ts` turns it into `StageParams` and compiles the road when first asked. Length and author time: `maps/table.ts` (`npm run probe -- table`), rival pace: `game/paceTable.ts` (`balance`), side paths: `sideRoadTable.ts` (`sideroads`; six maps have no room for one), picture: `src/assets/maps/<id>.webp`.
- **Roads** are written leg by leg (`course.ts`) and fitted so they never come near themselves (`npm run probe -- fit`): `maps/roads*.ts`.
- **Three sizes of scenery**: `scene.marks` (landmarks, placed where the driver looks at them, sight lines kept free by `glades()`), `scene.along` (groups beside parts of the road, `wayside.ts`) with `scene.over` (arches, bridges), and plants (`flora.ts`). Parts of the road that are not named in `along` stay wild on purpose.
- **Lands**: `stage/biomes.ts` (names, colours, tier) and one branch each in `landColor.ts`, `flora.ts`, `CONFIG.sky`, `CONFIG.ambience`, `CONFIG.stageLook.roadOf`, `CONFIG.groundFx`, `ui/loadingArt.ts`, `car/liveriesLands.ts`.
- **City** (`towers.ts`): blocks along the road, instanced, windows in the shader. **Tunnels** (`cave.ts`): a roof mesh over the whole land, things hanging from it, lamp light baked into the colours (`lightBake.ts`). **Coast** (`land.ts` `SeaSpec`): one water sheet, the land falls to it on one side (or all round an island), deep or shallow; the verge on that side lies up to 3.2 m lower so the water is seen from the car. **Volcano**: the same sea as a river with a far bank, a crater lake or an open side, filled with lava; the great mountain is on the horizon (`render/backdrop.ts`, `skyline: 'volcano'`, `peakAt`). **Savanna**: round huts and mud houses in the villages (`models/hot.ts`).
- **New weather** `ashfall` (volcano): grey flakes and haze; grip like fog.
- **Opening maps**: the first map of a land by medals or by finishing the land before; then each map when the one two places before it is finished. Whatever was open or finished before stays open.
- All old maps keep their ids, roads and times (`LAYOUT_VERSION` 4).
- Tests: `tests/maps.test.ts` (ten per land, own names, own roads, tables, pictures), `tests/scenery.test.ts` runs over all 80.

## Four new cars and real drivetrains (28 Dec; requested by the owner)
- **Habicht Sturm** (AWD; another maker name in the brief, see "Release"), **Kessler Tempest** (AWD), **Vesper Spectra** (RWD), **Calloway Titan** (4WD, the first
  with that drive). For sale between the Mule and the Kaze (2,900 to 7,000), so prices still rise along the list.
  The secret car is not one of them and was not touched.
- **One set of physics, one table.** `CONFIG.drives` holds what each kind of drive does (front share, traction,
  rear hold lost to the gas, nose, power slide); the old hard-coded FWD/RWD/AWD numbers in `vehicle.ts` moved there
  unchanged. `CONFIG.feel` is the neutral handling and a car overrides it in `cars.<id>.feel` (types and meaning:
  `DriveTune` in `carDefs.ts`). New behaviour comes only from these, so a car without `feel` drives as before.
  - AWD Sturm: `lift` < 0 pushes wide when it is turned in fast without gas; strong traction and exits.
  - RWD Spectra: `hang` carries the tail out on the gas (angle follows pedal and wheel, comes back when either is let
    go; `easy.hang`), little traction (`spin`), low `align`/`settle`. No spin-outs with Easy handling.
  - 4WD Titan: `heftS` = the turn follows the wheel a moment later and runs on as long (0.07 s: at 0.2 s nobody could
    drive it with keys, tests/helpers/keyboard.ts); `transfer` moves grip between
    the axles, `gasS` = the pedal takes a moment, `soft` = sand, mud and water hardly slow it.
  - `ground` / `capOn` = grip and hardest cornering per kind of ground: that is what "at home on snow" means.
- **Abilities** are in `perk` (`loose`, `steady`, `nitroRise`, `surge`, `flow`; `carDefs.ts` Perk). They work in Easy
  and Sport and for rivals.
- **The nine cars before them are bit for bit the same.** `tests/helpers/oldCars.json` was recorded before the change
  (11 s of driving on 5 grounds in both handlings, and all model points); `tests/newCars.test.ts` compares. After a
  wanted change: `OUT=tests/helpers/oldCars.json npm run probe -- oldcars`.
- **Wheels per car** (`cars.<id>.wheels`, default `CONFIG.wheels`): tyre radius and width, opening, lift, rim share.
  `wheelRoom()` gives the model builder the hub and arch, `rideHeight()` the height for rivals placed by hand.
- **Rivals** in the new cars keep the drivetrain, handling and ability of the car they sit in (`defFor`), with the
  engine, weight, tyres and brakes of the player as before. Rivals in the first nine cars still copy the player's
  drive. Slides: a car that stays shallow enters slower; the Titan is not slid at all; no Titan on asphalt races.
- **Stat bars** moved to `carStats.ts` and are scaled by the first eight cars, so theirs did not move.
- Tools: `probe -- drives` (same moves on every ground), `probe -- tour` (every car over 16 races, same driver),
  `probe -- npc` (a rival in every body), `probe -- grounds` (what the roads of each land are made of).
- Models: `carExtras.ts` (own wings, lamp pods, hood vents, the truck's armour and bed). Original designs; the
  owner's pictures were a direction, not a template.
- The maker name in the brief for the Sturm is also a real tyre brand that is active in motorsport. For the release (30 Dec) it became
  "Habicht" (German for hawk instead of falcon). One word in `CONFIG.cars.sturm.name` if the owner wants something else.

## Main menu: your car on the next race's road (28 Dec; requested by the owner, with a reference picture)

- **Picture** (`src/home/homeView.ts`, `CONFIG.homeView`): the stage behind the menu is always the next race's
  (`app.nextPlan()`), with its own sky, weather, plants, water and signs, and the player's real car (`CarVisual`
  with his paint and parts) parked on the road. One composition for every map: the lens is worked out from the part
  of the window the panels leave free (`setHomeArea`), so the car is as big and stands in the same place in every
  window. The car breathes, turns its front wheels and blips the throttle; dust in the colour of the ground, lit by
  the scene; the camera drifts 0.3 m. "Reduce motion" stops all of it.
- **Light**: the sun disc is put into the picture, the light on the car comes from beside the camera (not from the
  disc), reflections are 1.5x stronger, and in the dark the headlight lamp lights the car instead. All of that is
  put back when a race starts (`dispose()`).
- **Where it stands** (`src/home/spots.ts`): one place per Career map. `npm run probe -- homeSpots` proposes places
  with a landmark beside the panels (TOP=3, STAGES=...); all 80 were then chosen by eye. `tests/home.test.ts`: open,
  level road and nothing between car and camera. **A map whose road changes needs a new place.**
- **Changing maps**: `syncHome()` in `app.ts`. The menu is there at once; the next map is built behind a dusk curtain
  (`home/curtain.ts`) and START RACE may be pressed meanwhile (`loadStage` builds one map at a time and gives up one
  that is no longer wanted). The race then starts on the map that is loaded already.
- **Page** (`ui/home.ts`, `ui/home.css`, `ui/icons.ts`): everything is read from the save when it opens. There is no
  career level in the game, so the panel shows the Career percentage of the Career screen, medals and achievements.
  "Next reward" is `nextReward()` in `game/career.ts`: whichever of milestone, land livery, land on Hard and secret
  car takes the fewest more races. Phones, small frames and high windows have their own arrangement.
- **Moved, nothing removed**: today's goals are a small panel that opens the mystery box, and in full on the Daily
  Challenge screen; the Challenge ladder is on the Rivals screen; cars owned and secrets found are in the Career
  overview; the next achievement is on the Achievements screen (which the Career panel opens).

## The people: podium figures and portraits (28 Dec, night; requested by the owner, two reference pictures for proportions)
- **One identity per character** (`people/identity.ts`): skin, hair, face, suit, body shape, sponsors. The flat portrait
  (`people/portraits.ts`, 160 x 180 SVG, four moods) and the 3D figure (`people/figure.ts`) are both drawn from it, so they are
  the same person; `tests/podium.test.ts` checks it. **A new rival** = `RIVALS` in `game/grudge.ts` + an entry in `IDENTITY` +
  a head in `people/heads.ts` + a drawing in `portraits.ts` + three acts in `podium/acts.ts`; the types name what is missing.
- **Figures** are cut in code (`sculpt.ts`: rings, locks, curls, bars; `body.ts`: suit, gloves with fingers, knee pads,
  boots; `letters.ts`: the made-up sponsors OKTRA, NOVALUBE, KITE and the start number as strokes): 4,000-6,000 triangles, one
  skinned mesh with 45 bones and one material (roughness and metal per vertex), so one draw call each. A podium went from
  153-312 to 75-99 draw calls. Six mouths, two brows, eyes that blink and look; `live()` adds breath, weight, hair swing.
- Elbows and knees have a half bone that turns half the bend: sleeves keep their thickness.
- **Acts**: arms are [out, forward, roll, elbow, palm, grip, index]; `both` brings the left hand to the cup (`Figure.reach`),
  `Figure.grasp` turns the wrist so that the cup stands upright. Not everything moves at once (`LATE` in acts.ts) and poses
  settle. First always holds the cup (Juno sprays with the left), second raises a fist or waves, third is the loudest;
  Roxy cocky, Silas exact, Wren short sharp moves, Juno dances, Greta small and meant. Lines unchanged. Wren is a he.
- Podium system, camera, steps, wall, cups, confetti, captions: untouched.
- Rival colours come from the portraits: Greta wears purple now (was crimson), as in her brief.

## Before the race: loading screen and film (28 Dec, night; requested by the owner)
- `game/intro.ts` (`RaceIntro`) + `ui/loadingScreen.ts` / `loading.css` / `loadIcons.ts` + `camera/flyby.ts` + `home/parked.ts`.
- From the menu the next race's road is already there with the car on it: it stays while the race is put together
  (`live`). Other maps: their own picture (`assets/maps`) with the car in front, races of the day the drawn land.
- When everything is built a wipe hides the change and the **film** runs on the real track: `wide` (from 28 m down toward
  the parked car, eyes on the map's landmark; 8.4 m in caves, 3 m in tunnels) -> `run` (best stretch) -> `car` (the player's car
  at `home/spots.ts`, light and camera of the menu picture, in the space the panels leave) -> `grid` -> driving camera. 7.6 s; a
  key, tap or pad button skips it, `settings.intro` switches it off, reduced motion shows only `car` and `grid`. No minimum
  time any more: the old drawn screen stayed at least 1.5 s.
- `ParkedCar` was split out of `HomeView`: the menu hands its car over (`release()`), else the film builds one.
- `session.drawFilm`: rain, snow and lamps follow the film's camera; `showGrid(false)` hides the grid until its shot.
- Progress is real: `game/loadSteps.ts` names the step that is running and how much of the work is done when it begins.
- All words come from the race: land, weather, night, surface, km, laps, contracts, rivals with mood, heat meter (-3..5) and
  the line they would say (`lineBefore`), car, number, drivetrain. Temperature is not in the game, so it is not shown.
- The secret car's hint is a card of its own on Career races on Hard until the car is found (`SECRET_HINT`); it left the tips.
- Checked: wide and car shots of all 80 maps by eye; `intro.test.ts` flies wide, run and grid on all 80 (road, hills, trees,
  cave roofs).

## Unlock scene from the garage, lighter slipstream (29 Dec; reported by the owner)
- `App.render` drew the garage turntable before `menuScene`, so an unlock (or a mystery box) opened over the garage never moved
  on: no texts, no buttons, no way out. `menuScene` comes first now. The page and the race HUD under an unlock are hidden
  (`career.css`). On the test page DRIVE IT starts the test drive of the secret car; nothing is given.
- `CONFIG.draftFx.solid` (0.48): how solid all of the slipstream's and the boost's air is; 1 = the version before.

## Buying: one fixed button (29 Dec)

- `src/ui/buyBar.ts` / `buyBar.css`: the bar in the bottom right corner of every garage and shop page. It is the only place that spends coins (the forced nitro page after the first races keeps its own button). Lists only pick: `bar.offer(el, offer)` makes a press on `el` show the thing on the car and fill the bar.
- The BUY button has one size and one place, whatever is picked; ad and test drive buttons stand in a row above it.
- Guards: deaf for 350 ms after a pick, counted from the picture that shows it; "BOUGHT" for 0.9 s after a purchase, so a double press never buys two levels; a held key counts once.
- The pick survives a rebuilt page (`picked`), and is dropped when something owned is fitted (`unpick`, `clear`).
- `onWalk` (dom.ts) instead of `focus`: previews follow keys and gamepad, but a press changes nothing before its click, otherwise the list moves under the finger.
- Banner on these pages: a flat strip at the top right, never next to BUY. Small landscape phones keep the list to half the width, narrow windows show the car under the list (`garage.tall`).

## The player's driver (29 Dec; requested by the owner)
- `people/player.ts`: `Driver` (name, head, extra, build, suit cut; places in the lists `SKINS`, `HAIRS`, `EYES`, `SUITS`: new
  entries go at the end), `cleanName` / `cleanDriver` for the save (`save.driver`; older saves get the helmet they always had),
  `playerLook` = what figure and portrait are built from, in the colours of the car unless others were picked (-1 = the car's).
- Everything is free. Names stay on the device: 12 characters, no filter. Online play will need one.
- Heads for you: the generic ones plus `loose`; `extra` (glasses, shades, headphones) goes over the hair, not under a helmet.
  `driverPortrait` draws all of them in the style of the rivals.
- `ui/driver.ts` + `driver.css` + `driverScene.ts` (own chunk, shares the figure with the podium): FACE looks at the head, SUIT at
  the whole driver (`IDLE_ACT`). Opened by the card with your face in the main menu; NEW until it was opened once.
- The name stands on the podium, in the results, on duel cards and on the loading screen; without one the game says YOU.
- The small driver inside the car is part of the car model and still wears the car's second colour.

## Voices of the rivals (29 Dec; requested by the owner)
- `game/voices/*`: one file per rival (about 230 lines each) with a bio (story, likes, hates, a secret told after their first lost
  duel, all on the RIVALS page), `extras.ts` with the talks between two rivals on the grid and the podium words of the drivers
  without a story. Plain English without apostrophes; road lines at most 46 characters, others 76 (`talk.test.ts` checks).
- Character: Roxy loud, scrapyard, truck called Bruno. Silas exact, counts everything. Wren teasing, trees, badger Biscuit. Juno all
  noise and stickers. Greta sweet and merciless. Greta taught Silas; Roxy repairs Greta's wagon; Wren and Juno are best friends.
- `game/talk.ts` picks: every line that fits (memory, mood, land, sky, home stage, your car, {name}, who else is there, series,
  duel) goes into one hat by weight; lines said before stay out until all were heard, then the oldest return. Marks of the last
  110 lines per rival are in `save.said` (under 1 KB each). Race card, loading page and grid no longer show the same line; the same
  page opened twice shows the same one.
- On the road (`session.watchRivals`, numbers in `CONFIG.talk`): hits are always answered; passes both ways, chasing, their own
  trick, your crashes, the last tenth and small talk only after some quiet. Measured with the autopilot: 4 to 9 lines a race.
- `line` left the podium acts: `Talk.podium` / `Talk.filler`.

## Sport handling (29 Dec; the owner: "doesnt feel responsive especially the steering")
- Cause: Sport was still the physics from before the overhaul, on cars that are 35% faster by now. Mean of 13 cars on gravel: a third
  to half of Easy's turn, 0.41-0.44 s to change direction (Easy 0.19), and up to 0.5 s of turning after letting go.
- Now both are the same machinery with their own numbers: `CONFIG.easy`, `CONFIG.sport`, read through `Vehicle.tuning`. No more
  `easy ? a : b` in `vehicle.ts`. Sport: quicker wheel and keys (`keys`, x in `core/input.ts`), firmer yaw, less weight in heavy cars
  (`heft`), a little less grip and cornering, a looser tail, held slides that open wider and faster. No steering help, as before.
- Now (gravel, 60-180 km/h): half of the turn after 0.07 s, 0.13 s to change direction, straight 0.10-0.12 s after letting go.
- Easy and the rivals (always `easy`) are unchanged: `sport.probe` prints the same numbers for Easy, car by car, before and after.
  So `physics.version` stays.
- HANDLING takes hold at once, also from the pause menu. Bent steering pulls about half as hard as before (25 degrees in 4 s).
- `npm run probe -- sport.probe` (answer to the wheel, next to Easy), `sportspin` (rough hands, does it spin), `SPORT=1 .. -- help` (whole
  stages, keys 0.23 s late, no help: eight stages, 0 finished before, 8 now; all maps once: 79 of 80 finished, loop-lake runs
  past the probe's 200 s as it does on Easy without help). Guards: `tests/sport.test.ts`.
- The stand-in in `help.probe` moved its key twice per tick during a slide; older DRIFT=1 numbers in these notes are from before that.

## Release 1.0.0 for CrazyGames (29 Dec; requested by the owner: "prep the game for release")
- Checked against docs.crazygames.com on 29 Dec 2026: requirements/intro, technical, gameplay, ads, quality, game-covers,
  account-integration; sdk/video-ads, sdk/user. New games start in **Basic Launch** (7 to 21 days, limited audience, no ads, no
  revenue); after good numbers (play time, day 1 return, conversion, click-through) comes **Full Launch**.
- `npm run pack` = the zip for Basic Launch (`vite build --mode basic`): `CONFIG.ads.on` is false, so no ad buttons, no ad words, no
  ad or banner calls. The SDK only says "ads disabled" after the first request, a button that then does nothing is not allowed.
  `npm run pack -- --full` = with ads. Both: under 20 MB in all (phone home page), 121 files, relative paths.
- **Text is never under 11 px** (their rule for a pixel ratio of 1): every `font-size` in our styles is `max(11px, ..)`; name tags over
  cars keep a smallest scale; `textaudit` walked every screen at 907x510, 844x390, 667x375. Only drawings are smaller (sponsor
  names on race suits). Race screen on small frames and the smallest phones: no more overlapping boxes.
- **QUALITY: AUTO** (`render/autoQuality.ts`, default, also for old saves): measured only while driving, in 3 s windows without the two
  worst pictures. Under 45 a second: a step down (pixels, then the low preset); smooth for long: a step up at the next race; no
  gain at the bottom but still near 30 (30 Hz screens): back to the start. Phones begin at pixel ratio 1.25 instead of 1.
- Low quality: cars cast the shadow of six boxes (`CarVisual.plainShadow`), 20-27% fewer triangles, 40 fewer draw calls, no visible
  difference. A shorter view was tried and saves little (0-20%): the weight is near the camera, mostly the cars.
- **Point sprites follow the height of the picture** (`render/pointScale.ts`, one shared uniform; tuned at 720 pixels). They had a fixed
  size in pixels: dust and snow clouds covered the road on phones and small windows, and grew when AUTO took pixels away.
- Headlight cones had broken pixels along their edge (`pow` of a negative number under edge smoothing): dotted white arcs around
  rivals in dark weather. Fixed for all maps.
- iOS: sound comes back after a call (`interrupted`, not only `suspended`). Prefixed `user-select: none` on the body. A clear message
  without WebGL. `window.__gd` only in development or with `?gd`.
- Tutorial: words for the device (phones: no keys), under the car instead of over it.
- Twelve races in a row on one page: geometries, textures, bodies, page elements and heap stay level.
- Store: `store/LISTING.md` (texts), covers (`scripts/cover.mjs`), videos (`scripts/preview.mjs`, 18 s, not in git: 54 MB).
- Third-party notices of three.js, Rapier and the fonts now ship in `THIRD-PARTY.txt`; tyre brands joined the word list of `npm run lint`.
- **Before Full Launch**: their account rules say no separate name and picture in the game. The driver page has a name of its own; offer
  the CrazyGames user name there (`SDK.user.getUser()`, 6-20 characters, ours has room for 12). Check photo downloads in their
  frame. Then `pack -- --full`.
- **Nobody could test**: a real phone, a real graphics card, a 4 GB Chromebook, a gamepad, Safari.


## The realistic look (31 Dec; requested by the owner: tone it down, make it fast, one system, every map)
- **One system for all 80 maps**, in `src/real/`, drawing only: road, collider, times, rivals and saves are untouched. It began on
  30 Dec as a snow look for Polar Forest alone (from a reel that goes from low-poly to realistic in 12 steps; only the list of techniques was
  used: noise, normals, roughness, contact shadows, sky, soft shadows, mirror, light through things, particles, light in the air, motion blur, film colours).
- **What differs, and where it stands**
  - map: nothing of its own. `air.ts airOf(params)` works sky, sun, haze, clouds, stars, light and exposure out of what the map already has: its palette
    (`CONFIG.sky` + `scene.sky`), its `weather` and its `night`. The sun stands ahead of the race and to one side (`look.ts sunAt`), over the sea if there is one.
  - land: one block in `CONFIG.real.lands` (sun, light, clouds, colour of rock and cover on the horizon, what lies on things, what cakes on cars...).
  - everywhere the same: the shaders, the leaf picture, the noise picture, the camera (`post.ts`) and all numbers above `lands`.
- **A new map** gets the look by itself. **A new land** needs a block in `lands` (the type checker asks for it) and, for a new kind of tree, a line in `trees.ts TREES`.
- Surfaces (`surface.ts`, patches of the standard material): snow has land, road, ice, cleared, rock; the other lands soil, track, tar, stone, which keep the
  colours the land is painted in. Boards with words are `sign`: always clean and lit. Roads that are not snow take colour from `CONFIG.stageLook.road/roadOf`
  and shape from `CONFIG.real.tracks` per ground; painted lines stay.
- Lamps: one picture of the map from above (`lamps.ts`, half float, 1.5 m per point) with the light of every lamp, sign, crystal and hole in the roof, and the height it comes
  from. Ground, walls, people and houses all look themselves up in it. The low-poly look still bakes into vertex colours (`lightBake.ts`).
- Trees: firs and palms are built; every other crown grows leaf cards over the low-poly model, so shape and colours are the known ones. Far away: a photo
  of the same tree taken at load, one draw call per square whatever the kinds, and the same photo throws the shadows.
- Horizon (`sky.ts`): one ring of land with a height rule per skyline (range, mesas, peaks, city, volcano with lava and ash, plains, peak).
- Coloured skies throw paler light (`LIGHT` in sky.ts, sunlight at half its colour): with the full colour a red evening made everything red and the road hard to read.
- Cars get `CONFIG.real.paint` times the sky's light: they were grey against bright ground.
- Setting: SETTINGS > GRAPHICS > LOOK: REALISTIC / LOW-POLY (`settings.realLook`, new name on purpose: AUTO may have switched the first, heavy version off). HIGH only;
  AUTO has steps of its own (`realLadder`) and goes back to LOW-POLY where a device is too slow. TRY IT went: the next race shows it anyway.
- **Cost** (software renderer, 960x540, same picture size; low-poly -> realistic): forest-01 812 -> 626 draw calls, 969k -> 809k triangles, 769 -> 968 ms; city-02 404 -> 392,
  557 -> 556 ms; tunnel-01 653 -> 788 ms; coast-01 543 -> 571 ms. The first version on Polar Forest took about 7 times as long as low-poly.
- **Shaders are kept between maps** (`render/programs.ts`): building them is what takes longest on many computers. They level off at about 85 after all lands. What makes
  them multiply: numbers written into the text of a shader (car sizes in `caked.ts` did; now uniforms), and hand-written ShaderMaterials (numbered anew by three.js, so those are not kept).
- Wet roads: `wetMaterial` now adds to whatever patch a material already has; in this look it mirrors the last finished picture.
- Effects that write their colour straight to the screen go through `render/film.ts`; shaders that multiply colour with opacity themselves call `film()` (slipstream).
- Ponds (`CONFIG.real.ponds`, Polar Forest) must stay 5 m off the road and may not cover ground within a car's reach by more than 25 cm (`tests/real.test.ts`).
- The pictures on the map cards (`src/assets/maps`) were taken again in this look.
- **Not tested**: a real graphics card, a real phone, Safari. Watch the frame rate there first.

## Smoother, and places that look lived in (31 Dec, evening; requested by the owner with six mood pictures)
- **The request**: the realistic look stays, but it must run smoothly in a browser and not look jagged; city and tunnels must feel natural; the people beside the road animated, in the new
  style and only where people would stand; a button that says online play is coming. The pictures were for mood only: all words on signs are invented or plain (`townSigns.ts`, `kit.ts`).
- **His computer**: Windows, Chrome on the processor's own graphics (Intel UHD, 0x9BC4), 1536x695 page at 125 %. That is the target: 60 pictures a second there.
- **Light** (`real/light.ts`): everything but cars is lit by a sun with four looks at the shadow map, the sky as nine terms (spherical harmonics) and the headlights. The engine's physical light is
  taken out of those shaders (`bare`); cars keep it.
- **Edges** (`real/post.ts`): no multisampling. Every picture is drawn a fraction of a point apart and joined with the ones before (temporal join with colour clipping, sharp history, speeds for moving
  cars), so the scene can be drawn with a third of the points and still come out clean. The grain of soft shadows and contact shadows changes every picture and evens out in the join, without blur passes.
- **Pace** (`render/pace.ts`, `CONFIG.real.pace`): while you drive, the number of points goes up and down in small steps by the time the graphics chip itself reports (`render/gpuClock.ts`, where the browser
  allows it) or else by the rate of the pictures. AUTO and HIGH both use it; HIGH never goes below 0.72. Only AUTO falls back to LOW-POLY, and only on the last step. The step is kept in the save (`paceStep`).
- **The ground knows the road** (`real/edge.ts`): a picture of the map with the distance to the road and to the side paths. Out of it come paving, kerbs and lines that follow the road exactly
  (`CONFIG.real.paving`: slabs, yards, setts, tiles per map) and, in every other land, tongues of road dirt on the verge instead of a ruler-straight edge.
- **City**
  - `towersVisual.ts`: rooms behind the windows (several share a lamp, some floors work late), curtains, panes that mirror the sky, shop fronts with boards, dirt, shutters in the old town.
  - `towers.ts`: house fronts stand 19.6 m beyond the road edge (limit + 4.6), side by side; `Plots` knows their outlines. The first row does not touch the ground (the grid is 5 m wide and would reach back over
    the limit).
  - `townSigns.ts`: upright signs, boards on walls and roofs, red lamps on the tallest. `streets.ts`/`streetsVisual.ts`: lamps, traffic lights with a crossing, bins, planters, benches, bollards right beside the road.
    They have **no collider**: a car knocks them over and drives on (same idea as the marker posts, which towns do not have).
  - Skies of the city maps are calmer; asphalt is neutral instead of violet.
- **Tunnels** (`cave.ts`, `caveVisual.ts`, `gallery.ts`): a gallery is now a vault that comes down to the ground right behind the limit (`reach` about 21 m), at least 13.4 m high over the road and the verge.
  Things beside the road and landmarks get rooms of their own (`CaveRoof.rooms`; grandstands add theirs). Per map: lining (rock, brick, concrete, panel, bunker), frames (timber, brick, steel, white), mine rails, crystals, holes with
  daylight. The land's own walls stand further out and are never seen. The Abyss stays one open cavern.
- **People** (`crowd.ts`, `crowdVisual.ts`): only in grandstands and in fan zones behind barriers, at start, finish, jumps and the outside of slow corners (`events.ts`; most per land in `CONFIG.crowd.zones`). Nobody stands
  loose beside the road any more. One model for everybody, two sizes of detail, one draw call per group: joints, clothes, hats, phones and flags are worked out on the graphics chip. They sit, chat, turn their heads
  to the car and cheer as it comes. Trees make room in front of them.
- **ONLINE - COMING SOON** in the main menu opens a small page; there is no online play yet (only after full launch, by the owner's wish) and no link out.
- Small things are not drawn where they would be a point or two (`stageLook.farM`).
- **Cost** (software renderer, 960x540, a race with seven rivals): forest-01 realistic 837 ms before, 451 now (low-poly 396); city-02 297 (336); tunnel-01 375 (332); city-09 322 (334). Draw calls: forest-01 626 -> 527.
- Tests: `tests/places.test.ts` (people, streets, houses, galleries, ground maps), `tests/real.test.ts` (pace on simulated computers).
- **Not tested**: the owner's Intel chip with this version, a real phone, Safari.

## Sharp at speed (1 Jan 2027; the owner: "it looks blurry, is there another technique ... high definition ... without sacrificing the performance")
- **Measured on his laptop** (Intel UHD 0x9BC4, page drawn 1920x813, before the change): forest-01 29.5 ms a picture with every point, 16.5 with 40 % of them each way. 12 to 13 ms of it did not depend on the number of
  points: joining 4.8, film 3.6, shadow map 3.6, last pass 1.5. So AUTO went down to the last step and never came back: the scene had about 770x350 points, in a picture of 1536 that the browser stretched to 1920.
- **What made it soft**, in order: that step; the stretching; motion blur; **dust sized for the screen instead of for the smaller picture** (at the last step every cloud was twice as wide and hid road and rivals); textures
  read as coarse as the small picture; a slow join at speed.
- **Now** (`real/post.ts`): no motion blur at all. The finished picture always has as many points as the screen (up to 1.5 per page point; smaller only when the last step is still too slow). `fitPoints` follows the picture that
  is being drawn. `uFine` (`real/light.ts`): every texture is read log2(scale) - 1.2 sizes finer; thin lines made in shaders use `texel()`. The join takes more of the new picture where things rush past (`post.join`).
- **Cheaper**: how a place moved is worked out in the join itself from its depth (cars: only inside the part of the screen that has cars), so the film writes one picture instead of two; the film marks the nearest neighbour in its
  alpha; 11 looks a point instead of 20 in the join, 5 instead of 6 in the last pass; contact shadows and rays with fewer samples (the join evens them out; their grain now really changes every picture, `uTurn` stood still
  before); textures with anisotropy 2 instead of 4; tree shadows are one sorted draw call, nearest to the sun first, with only the trees whose shadow can be seen (`RealWoods.follow`; forest-01: 133 ms to 62 on the software renderer); far rivals without brakes and stickers; the wet road mirrors a small soft copy of the
  last picture with 3 looks instead of 7.
- **AUTO** (`render/pace.ts`): steps 1.25 to 0.57, straight to the one that fits in both directions; a saved step from before is forgotten. The finished picture itself only shrinks on the last step and below 45 a second.
- **How good** (`quality.cjs`, outside the repo: the same moment of a race drawn several ways against one with four times the points, at speed): crispness (edges against the perfect picture) 37 % before on his step, 84 % now at 0.64 of
  the points each way, 87 % at 0.72, 91 % with all; likeness (SSIM) 0.68 before, 0.88 / 0.90 / 0.92 now.
- Laid paving has no loose pebbles any more (they were hidden by the blur). Dust behind rivals is thinner (`particles.dustRival`).
- Headlight beams fade before they touch the road (`weatherFx.ts`): without the blur the road cut them off in a hard line.
- **Not tested**: the speed of this version on the owner's Intel chip (only the version before was measured there), a real phone, Safari.
