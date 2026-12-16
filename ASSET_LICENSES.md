# Asset licences

Allowed licences only: CC0, SIL OFL 1.1, Sonniss GDC bundle licence, Pixabay licence
(CLAUDE.md section 12.1). One row per shipped third-party file.

| File | Source URL | Author | Licence | Date |
|---|---|---|---|---|
| node_modules/dseg/fonts/DSEG7-Classic/DSEG7Classic-Bold.woff2 (bundled by Vite) | https://github.com/keshikan/DSEG (npm `dseg`) | keshikan | SIL OFL 1.1 | 2026-12-13 |
| node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff2 (bundled by Vite) | https://fontsource.org/fonts/russo-one (npm `@fontsource/russo-one`) | Jovanny Lemonad | SIL OFL 1.1 | 2026-12-13 |

All 3D models (cars, trees, rocks, gates), the sky, all sound effects and all music are generated
procedurally in code by this project, so they carry no third-party licence.

The KTX2 / Basis transcoder is not shipped: the game has no compressed textures to transcode
(everything is procedural), so `public/basis/` was never needed (NOTES, phase 8). Code
libraries (three.js, MIT; Rapier, Apache-2.0) are dependencies named by the spec, not assets.

The store covers in `store/` (not part of the game download) and the photo-mode watermark are
rendered by this project from its own stage, car and the Russo One font above
(`scripts/cover.mjs`, `src/render/photo.ts`).
