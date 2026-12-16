// Store covers for the CrazyGames submission (docs: requirements/game-covers, checked
// 2026-12-16): landscape 1920x1080, portrait 800x1200, square 800x800; no borders, no text
// except the title, no icons or store logos. Original art: a posed hero shot of our own car on
// one of our own stages, rendered by the game engine, plus the title in the game's menu font.
// Not part of the game download (written to store/).
//
// Usage: start the dev server (npm run dev -- --port 5173), then
//   node scripts/cover.mjs [baseUrl] [outDir]
// Needs Playwright with Chromium (set PLAYWRIGHT_DIR if it is installed outside this project).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173/';
const outDir = process.argv[3] ?? new URL('../store/', import.meta.url).pathname;
const require = createRequire(process.env.PLAYWRIGHT_DIR ? join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = require('playwright');

// Stage and car for the shot (our own content: Sundown Plateau, Hartwell Comet).
const STAGE = 'desert-04';
const CAR = 'comet';
const LOOK = {
  primary: '#f3ead8',
  secondary: '#2b1055',
  finish: 'gloss',
  rimId: 'rim-star',
  rimColor: '#ffd166',
  rimScale: 1,
  tint: 2,
  decalIds: ['decal-star'],
  raceNumber: 7,
  liveryId: 'livery-stripes',
};

/** Per-format camera and title layout (fractions of the image). */
// shiftX / shiftY move the car right / down by that fraction of the image (title space).
const FORMATS = [
  { name: 'landscape', w: 1920, h: 1080, fov: 30, dist: 9.5, side: 3.2, height: 0.65, shiftX: -0.16, shiftY: 0.12, title: { top: 0.07, left: 0.05, size: 0.15, align: 'left' } },
  { name: 'portrait', w: 800, h: 1200, fov: 40, dist: 10.5, side: 2.4, height: 0.6, shiftX: 0, shiftY: 0.2, title: { top: 0.05, left: 0, size: 0.115, align: 'center' } },
  { name: 'square', w: 800, h: 800, fov: 34, dist: 10, side: 2.8, height: 0.6, shiftX: 0, shiftY: 0.18, title: { top: 0.05, left: 0, size: 0.115, align: 'center' } },
];

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const f of FORMATS) {
  const page = await browser.newPage({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: 1 });
  const save = JSON.stringify({ v: 2, tutorialDone: true, lastStage: STAGE, settings: { quality: 'high' } });
  await page.addInitScript((j) => localStorage.setItem('group-dusk-save', j), save);
  await page.route('**/sdk.crazygames.com/**', (r) => r.abort('blockedbyclient'));
  await page.goto(`${base}?noTutorial`);
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('hide'), null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(async ({ f, CAR, LOOK }) => {
    const gd = window.__gd;
    gd.loop.stop();
    const css = document.createElement('style');
    css.textContent = '.gd-screens,.gd-ach,.gd-toast,.gd-touch,.gd-banner,.gd-adwait{display:none!important}';
    document.head.appendChild(css);
    const { CarVisual } = await import('/src/car/carVisual.ts');
    const { poseAtSample } = await import('/src/stage/stageGen.ts');
    const rc = gd.rc;
    // The game's own three.js classes (no second copy of the library on the page).
    const THREE = {
      Vector3: rc.camera.position.constructor,
      Quaternion: rc.camera.quaternion.constructor,
      PerspectiveCamera: rc.camera.constructor,
    };
    const d = gd.stage.physics.data;
    // Sun direction on the ground plane: the camera looks toward the sun, the car faces us.
    const sun = rc.sky.getSunDirection(new THREE.Vector3());
    const sunH = new THREE.Vector3(sun.x, 0, sun.z).normalize();
    let best = -1;
    let bestScore = -Infinity;
    for (let i = Math.floor(d.count * 0.15); i < d.count * 0.85; i++) {
      const k = i * 3;
      const t = new THREE.Vector3(d.tan[k], 0, d.tan[k + 2]).normalize();
      // Straight, flat road running toward the sun (either direction).
      const score = Math.abs(t.dot(sunH)) * 2 - Math.abs(d.curvature[i]) * 400 - Math.abs(d.grade[i]) * 6;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    const pose = { pos: new THREE.Vector3(), rot: new THREE.Quaternion() };
    poseAtSample(d, best, 0.45, pose);
    const q = new THREE.Quaternion(pose.rot.x, pose.rot.y, pose.rot.z, pose.rot.w);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    if (fwd.dot(sunH) > 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    const car = new CarVisual(CAR, LOOK);
    car.setPose(new THREE.Vector3(pose.pos.x, pose.pos.y, pose.pos.z), q);
    car.setWheelPose(0.18, 0);
    rc.scene.add(car.root);
    const p = car.root.position;
    fwd.set(1, 0, 0).applyQuaternion(q).setY(0).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
    const cam = new THREE.PerspectiveCamera(f.fov, f.w / f.h, 0.1, 2000);
    cam.position.copy(p).addScaledVector(fwd, f.dist).addScaledVector(right, f.side).add(new THREE.Vector3(0, f.height, 0));
    cam.lookAt(p.x, p.y + 0.55, p.z);
    // Frame the car off-centre (title space) without changing the perspective.
    cam.setViewOffset(f.w, f.h, -f.shiftX * f.w, -f.shiftY * f.h, f.w, f.h);
    // Warm fill light from the camera side: the sun is behind the car (cover art only).
    const fill = new rc.sun.constructor(0xffc9a0, 1.6);
    fill.position.copy(cam.position).add(new THREE.Vector3(0, 3, 0));
    fill.target = car.root;
    rc.scene.add(fill);
    rc.followShadow(p.x, p.y, p.z);
    rc.renderer.setSize(f.w, f.h, false);
    rc.renderer.render(rc.scene, cam);
    rc.renderer.render(rc.scene, cam); // second frame: shadow map settled
    // Title: the game's menu font, sunset gradient, chunky outline (no other text).
    const t = document.createElement('div');
    const size = Math.round(f.h * f.title.size);
    t.textContent = 'GROUP DUSK';
    Object.assign(t.style, {
      position: 'fixed',
      top: `${f.title.top * f.h}px`,
      left: f.title.align === 'center' ? '0' : `${f.title.left * f.w}px`,
      right: f.title.align === 'center' ? '0' : 'auto',
      textAlign: f.title.align,
      zIndex: '999',
      font: `${size}px 'Russo One', sans-serif`,
      letterSpacing: '0.04em',
      lineHeight: '1',
      whiteSpace: f.name === 'landscape' ? 'nowrap' : 'normal',
      backgroundImage: 'linear-gradient(180deg, #fff4e0 0%, #ffd166 45%, #ff5e9c 100%)',
      webkitBackgroundClip: 'text',
      backgroundClip: 'text',
      color: 'transparent',
      webkitTextStroke: `${Math.max(2, Math.round(size * 0.045))}px #2b1055`,
      filter: `drop-shadow(${Math.round(size * 0.06)}px ${Math.round(size * 0.06)}px 0 #2b1055)`,
    });
    if (f.name !== 'landscape') t.innerHTML = 'GROUP<br>DUSK';
    document.body.appendChild(t);
    await document.fonts.ready;
  }, { f, CAR, LOOK });
  await page.waitForTimeout(300);
  const file = join(outDir, `cover-${f.name}-${f.w}x${f.h}.png`);
  await page.screenshot({ path: file });
  console.log('wrote', file);
  await page.close();
}
await browser.close();
