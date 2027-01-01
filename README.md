# Group Dusk

An original low-poly 3D rally game for the web: 80s-poster dusk, two-tone low-poly cars,
retro stage-board HUD, synthwave. Built with Three.js + Rapier, targeting CrazyGames
(desktop + mobile web).

```bash
npm install
npm run dev        # local dev server
npm run typecheck  # tsc --noEmit
npm test           # vitest
npm run build      # production build into dist/ (relative paths)
npm run lint       # typecheck + hard-rule checks (brands, paths, any, RNG)
npm run size       # initial-download budget (< 20 MB)
npm run pack       # the zip to upload, into release/ (trial launch, no ads; `-- --full` with ads)
node scripts/cover.mjs     # store covers into store/ (needs the dev server on :5173)
node scripts/preview.mjs   # store videos into store/ (the same)
```

The full technical spec lives in [CLAUDE.md](CLAUDE.md); decisions and deviations in
[NOTES.md](NOTES.md); third-party asset licences in [ASSET_LICENSES.md](ASSET_LICENSES.md).
