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
