// Store covers for the CrazyGames submission (docs: requirements/game-covers, checked 2026-12-29): landscape 1920x1080,
// portrait 800x1200, square 800x800; no borders, no text but the title, nothing blurry, not a plain screenshot.
// The game itself takes the picture: a real slide into the sunset with a rival on the tail, seen by a camera of its own,
// with thicker dust than usual and the title over it. Not part of the game download (written to store/).
//
// Usage: start the dev server (npm run dev -- --port 5173), then
//   node scripts/cover.mjs [baseUrl] [outDir] [landscape,portrait,square]
// Needs Playwright with Chromium (set PLAYWRIGHT_DIR if it is installed outside this project) and ffmpeg.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173/';
const outDir = process.argv[3] ?? new URL('../store/', import.meta.url).pathname;
const only = process.argv[4]?.split(',');
const require = createRequire(process.env.PLAYWRIGHT_DIR ? join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = require('playwright');

const STAGE = 'forest-05';
const FROM_M = 300; // the slide begins here...
const TICKS = 58; // ...and the picture is taken so many ticks later
/** Camera from the car: ahead, to its right, above the road (m), lens; looks at ahead, right, above. Title: left, top, width (%). */
const FORMATS = [
  { name: 'landscape', w: 1920, h: 1080, cam: [5.7, -3.3, 0.5, 40], at: [0.1, 1.15, 1.12], logo: [2.6, 3.5, 46], rival: [-9, 13.2, -0.62] },
  { name: 'portrait', w: 800, h: 1200, cam: [5.3, -2.7, 0.55, 53], at: [0, 0.25, 1.55], logo: [4, 3, 92], rival: [-9, 8.6, -0.5] },
  { name: 'square', w: 800, h: 800, cam: [5.5, -3, 0.5, 47], at: [0.1, 0.35, 1.45], logo: [10, 2, 80], rival: [-9, 9.4, -0.55] },
].filter((f) => !only || only.includes(f.name));

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const f of FORMATS) {
  // Twice the size, then scaled down: clean edges
  const page = await browser.newPage({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error(e.stack));
  const save = { v: 2, layoutV: 4, tutorialDone: true, races: 52, nitro: true, settings: { quality: 'high', autoQuality: false, pixels: 2, raceLine: 'off', intro: false, podium: false } };
  await page.addInitScript((j) => localStorage.setItem('group-dusk-save', j), JSON.stringify(save));
  await page.route('**/sdk.crazygames.com/**', (r) => r.abort('blockedbyclient'));
  await page.goto(`${base}?noTutorial`);
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('hide'), null, { timeout: 120000 });
  await page.addStyleTag({ content: '.gd-screens,.gd-screen,.gd-ach,.gd-toast,.gd-ui,.hud,.gd-touch,.gd-banner{display:none!important} .cv{position:fixed;inset:0;pointer-events:none;z-index:200} .cv svg{position:absolute;filter:drop-shadow(0 10px 26px #1a0a2c99)}' });
  await page.evaluate(async ({ f, STAGE, FROM_M, TICKS }) => {
    const { CONFIG } = await import('/src/config.ts');
    const { LOGO } = await import('/src/ui/icons.ts');
    const THREE = await import('/node_modules/.vite/deps/three.js');
    CONFIG.speedFx.blur.max *= f.w > f.h ? 0.8 : 0.3; // the car is not in the middle of every picture
    const g = window.__gd;
    const a = g.app;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await a.drive(a.careerPlan(STAGE));
    for (let i = 0; i < 400 && a.intro; i++) await wait(50);
    g.loop.stop();
    const s = g.session;
    a.setAutodrive(true);
    await wait(1500);
    const draw = a.drawWorld;
    a.drawWorld = () => {};
    let now = 1e6;
    const step = (n) => {
      for (let i = 0; i < n; i++) g.loop.frame((now += 1000 / 60));
    };
    for (let k = 0; s.race.progress.s < FROM_M && k < 4000; k++) step(1);
    a.setAutodrive(false);
    let k = 0;
    a.input.poll = () => {
      k++;
      Object.assign(a.input.state, { throttle: 1, brake: 0, steer: k < 34 ? 1 : 0.75, handbrake: k > 3 && k < 13, boost: false, resetPressed: false, cameraPressed: false });
    };
    step(TICKS);
    a.drawWorld = draw;
    const v = s.vehicle;
    const q = v.currQuat;
    const p = v.currPos;
    const l = Math.hypot(1 - 2 * (q.y * q.y + q.z * q.z), 2 * (q.x * q.z - q.w * q.y));
    const fx = (1 - 2 * (q.y * q.y + q.z * q.z)) / l;
    const fz = (2 * (q.x * q.z - q.w * q.y)) / l;
    const at = (ahead, right, up) => [p.x + fx * ahead - fz * right, p.y + up, p.z + fz * ahead + fx * right];
    // The rival: right behind, in the dust
    const near = s.opponents.map((o) => o.visual?.root).filter(Boolean);
    near.forEach((root, i) => {
      root.visible = i === 0;
      if (i > 0) return;
      const [x, , z] = at(f.rival[0], f.rival[1], 0);
      const d = a.stage.physics.data;
      let [y, best] = [p.y, 1e9];
      for (let j = 0; j < d.count; j++) {
        const e = Math.hypot(d.pos[j * 3] - x, d.pos[j * 3 + 2] - z);
        if (e < best) [best, y] = [e, d.pos[j * 3 + 1]];
      }
      root.position.set(x, y + (p.y - d.pos[s.race.progress.sample * 3 + 1]), z);
      const yaw = Math.atan2(-fz, fx) + f.rival[2];
      root.quaternion.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      root.updateMatrixWorld(true);
    });
    // Dust in the style of the game's clouds: faceted lumps thrown out by the rear wheels, growing on their way
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lump = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
    const bump = lump.getAttribute('position');
    for (let i = 0; i < bump.count; i++) {
      const h = 0.86 + 0.28 * Math.abs(Math.sin(bump.getX(i) * 9 + bump.getY(i) * 7 + bump.getZ(i) * 5));
      bump.setXYZ(i, bump.getX(i) * h, bump.getY(i) * h, bump.getZ(i) * h);
    }
    lump.computeVertexNormals();
    const put = (ahead, right, up, size, color, opacity) => {
      const m = new THREE.Mesh(lump, new THREE.MeshLambertMaterial({ color, emissive: opacity < 1 ? 0xb0683a : 0, transparent: opacity < 1, opacity, depthWrite: opacity === 1, flatShading: true }));
      m.position.set(...at(ahead, right, up - 0.55));
      m.scale.set(size, size * 0.8, size);
      m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      g.rc.scene.add(m);
    };
    for (let i = 0; i < 150; i++) {
      const k = (i / 150) ** 1.1; // 0 = at the wheel, 1 = far behind
      const wheel = i % 3 ? -0.95 : 0.7;
      const size = 0.13 + k * 1.05 * (0.5 + rnd() * 0.7);
      put(-1.5 - k * 9 - rnd() * 0.8, wheel - k * 4.4 + (rnd() - 0.5) * (0.4 + k * 3.4), 0.08 + size * 0.7 + rnd() * k * 1.9, size, [0xffdcb0, 0xf6c08c, 0xffe9c8][i % 3], 0.62 - k * 0.42);
    }
    for (let i = 0; i < 26; i++) put(-1.2 - rnd() * 3, -1 - rnd() * 1.4, 0.1 + rnd() * 1.1, 0.018 + rnd() * 0.03, 0x6a3a20, 1);
    const cam = g.rc.camera;
    cam.position.set(...at(f.cam[0], f.cam[1], f.cam[2]));
    cam.up.set(0, 1, 0);
    cam.lookAt(...at(f.at[0], f.at[1], f.at[2]));
    cam.fov = f.cam[3];
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    a.drawWorld();
    const over = document.createElement('div');
    over.className = 'cv';
    over.style.background = 'linear-gradient(180deg,#2b105580 0%,#2b105500 42%),radial-gradient(120% 100% at 50% 45%,#0000 62%,#1a0a2c88 100%)';
    over.innerHTML = LOGO;
    Object.assign(over.firstElementChild.style, { left: `${f.logo[0]}%`, top: `${f.logo[1]}%`, width: `${f.logo[2]}%` });
    document.body.append(over);
  }, { f, STAGE, FROM_M, TICKS });
  const out = join(outDir, `cover-${f.name}-${f.w}x${f.h}.png`);
  const big = `${out}.2x.png`;
  await page.screenshot({ path: big });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', big, '-vf', `scale=${f.w}:${f.h}:flags=lanczos`, out]);
  if (!process.env.KEEP_2X) rmSync(big); // the preview videos begin with this picture (scripts/preview.mjs)
  await page.close();
  console.log(`cover: ${out}`);
}
await browser.close();
