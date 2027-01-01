// Preview videos for the CrazyGames submission (docs: requirements/game-covers, checked 2026-12-29): 15-20 s, 1080p, one
// 16:9 and one 2:3, at most 50 MB, no sound, first picture = the cover, no black bars, no cursor, no words but the title.
// Real races, driven by the autopilot, one picture per two physics ticks (30 a second). Without the instruments: they
// move by the clock on the wall, not by the time in the video.
//
// Usage: dev server on :5173, covers made with KEEP_2X=1 (scripts/cover.mjs), then
//   node scripts/preview.mjs landscape|portrait [outDir] [baseUrl]
// Takes a quarter of an hour without a graphics card. Needs Playwright (PLAYWRIGHT_DIR) and ffmpeg. TRY=1: every 15th picture only.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const format = process.argv[2] === 'portrait' ? 'portrait' : 'landscape';
const outDir = process.argv[3] ?? new URL('../store/', import.meta.url).pathname;
const base = process.argv[4] ?? 'http://localhost:5173/';
const [W, H, cover] = format === 'portrait' ? [1080, 1620, 'cover-portrait-800x1200.png.2x.png'] : [1920, 1080, 'cover-landscape-1920x1080.png.2x.png'];
const require = createRequire(process.env.PLAYWRIGHT_DIR ? join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = require('playwright');
const FPS = 30;
const EVERY = process.env.TRY ? 15 : 1;
const tall = format === 'portrait';

/** from: metres along the stage. cam: the game's own chase camera, or [ahead, right, up, lens, look ahead, look right, look up] from the car. */
const SHOTS = [
  { stage: 'forest-05', car: 'comet', from: 300, slide: true, secs: 1.2, cam: tall ? [5.3, -2.7, 0.55, 53, 0, 0.25, 1.55] : [5.7, -3.3, 0.5, 40, 0.1, 1.15, 1.12] },
  { stage: 'coast-03', car: 'zero', from: 545, secs: 2.5, cam: 'chase' },
  { stage: 'city-05', car: 'ferro', from: 835, secs: 2.4, cam: 'chase', boost: true },
  { stage: 'desert-07', car: 'titan', from: 925, secs: 2.3, cam: tall ? [6.5, 2.6, 1.1, 58, 0, 0, 1] : [6.6, 3.4, 0.9, 48, 0, 0, 0.8] },
  { stage: 'savanna-05', car: 'comet', from: 285, secs: 2, cam: tall ? [6.4, 3, 0.8, 56, 0, 0, 1.3] : [6.5, 3.2, 0.75, 42, 0, 0, 0.8] },
  { stage: 'snow-06', car: 'blitz', from: 600, secs: 2.4, cam: 'chase' },
  { stage: 'volcano-04', car: 'spectra', from: 455, secs: 2.3, cam: 'chase', boost: true },
  { stage: 'tunnel-05', car: 'zero', from: 660, secs: 2.4, cam: 'chase', boost: true },
];

const dir = join(outDir, `.frames-${format}`);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error(e.stack));
const save = { v: 2, layoutV: 4, tutorialDone: true, races: 52, nitro: true, ownedCars: ['comet', 'zero', 'spectra', 'titan', 'blitz', 'ferro'], settings: { quality: 'high', autoQuality: false, pixels: 1, raceLine: 'off', intro: false, podium: false } };
await page.addInitScript((j) => localStorage.setItem('group-dusk-save', j), JSON.stringify(save));
await page.route('**/sdk.crazygames.com/**', (r) => r.abort('blockedbyclient'));
await page.goto(`${base}?noTutorial`);
await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('hide'), null, { timeout: 120000 });
await page.addStyleTag({ content: '.gd-screens,.gd-screen,.gd-ach,.gd-toast,.gd-ui,.hud,.gd-touch,.gd-banner{display:none!important}' });
let n = 0;
for (const shot of SHOTS) {
  await page.evaluate(async (shot) => {
    const g = window.__gd;
    const a = g.app;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    g.loop.start();
    if (g.session) a.leaveRace(true);
    await wait(800);
    const plan = a.careerPlan(shot.stage);
    plan.setup = a.setupFor(shot.car);
    await a.drive(plan);
    for (let i = 0; i < 400 && a.intro; i++) await wait(50);
    g.loop.stop();
    a.setAutodrive(true);
    await wait(1500);
    const s = g.session;
    window.__now = 1e6;
    window.__real ??= a.drawWorld;
    a.drawWorld = () => {};
    for (let k = 0; s.race.progress.s < shot.from && k < 9000; k++) g.loop.frame((window.__now += 1000 / 60));
    window.__poll ??= a.input.poll;
    a.input.poll = window.__poll;
    if (shot.slide) {
      a.setAutodrive(false);
      let k = 0;
      a.input.poll = () => {
        k++;
        Object.assign(a.input.state, { throttle: 1, brake: 0, steer: k < 34 ? 1 : k < 58 ? 0.75 : 0.2, handbrake: k > 3 && k < 13, boost: false, resetPressed: false, cameraPressed: false });
      };
      for (let i = 0; i < 40; i++) g.loop.frame((window.__now += 1000 / 60));
    } else if (shot.boost && a.autodrive) {
      const drive = a.autodrive.update.bind(a.autodrive);
      a.autodrive.update = (k, dt, out) => {
        drive(k, dt, out);
        out.boost = true;
      };
    }
    let [hx, hz] = [0, 0];
    window.__shoot = () => {
      g.loop.frame((window.__now += 1000 / 60));
      // The second tick is the one that is seen, with the camera of this shot
      a.drawWorld = () => {
        if (shot.cam !== 'chase') {
          const v = s.vehicle;
          const p = v.currPos;
          const q = v.currQuat;
          const [fx, fz] = [1 - 2 * (q.y * q.y + q.z * q.z), 2 * (q.x * q.z - q.w * q.y)];
          const k = hx === 0 && hz === 0 ? 1 : 0.16;
          [hx, hz] = [hx + (fx - hx) * k, hz + (fz - hz) * k];
          const l = Math.hypot(hx, hz) || 1;
          const at = (ahead, right, up) => [p.x + (hx / l) * ahead - (hz / l) * right, p.y + up, p.z + (hz / l) * ahead + (hx / l) * right];
          const [x, y, z, lens, la, lr, lu] = shot.cam;
          const c = g.rc.camera;
          c.position.set(...at(x, y, z));
          c.up.set(0, 1, 0);
          c.lookAt(...at(la, lr, lu));
          c.fov = lens;
          c.updateProjectionMatrix();
        }
        window.__real.call(a);
      };
      g.loop.frame((window.__now += 1000 / 60));
      a.drawWorld = () => {};
    };
    for (let i = 0; i < 4; i++) window.__shoot(); // the glow and the blur use the picture before
  }, shot);
  const count = Math.round(shot.secs * FPS);
  for (let i = 0; i < count; i++) {
    await page.evaluate(() => window.__shoot());
    if (i % EVERY === 0) await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 96 });
  }
  console.log(`${format}: ${shot.stage}, ${n} pictures`);
}
await browser.close();
if (EVERY === 1) {
  const out = join(outDir, `preview-${format}-${W}x${H}.mp4`);
  // The cover for half a second, then it melts into the same slide in motion
  const filter = `[0]scale=${W}:${H}:flags=lanczos,fps=${FPS},format=yuv420p,setsar=1[c];[1]fps=${FPS},format=yuv420p,setsar=1[g];[c][g]xfade=transition=fade:duration=0.35:offset=0.5,format=yuv420p[v]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-framerate', String(FPS), '-t', '0.85', '-i', join(outDir, cover), '-framerate', String(FPS), '-i', join(dir, '%04d.jpg'), '-filter_complex', filter, '-map', '[v]', '-an', '-c:v', 'libx264', '-b:v', '12M', '-maxrate', '16M', '-bufsize', '24M', '-movflags', '+faststart', out]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`preview: ${out}`);
}
