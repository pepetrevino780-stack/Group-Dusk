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
