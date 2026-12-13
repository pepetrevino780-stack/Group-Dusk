# Source assets

Put source `.glb` files here (Blender export: +Y up, transforms applied, car nose = +X).
`npm run assets` optimises every `assets-src/**/*.glb` into `public/assets/` with
meshopt geometry compression and KTX2 textures (CLAUDE.md section 12).

Every file added here needs a row in `ASSET_LICENSES.md`.
