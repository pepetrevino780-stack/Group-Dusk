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
  - Stage unlocks ("8 medals") use medal points (bronze 1, silver 2, gold 3, author 4). The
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
