// Phase 1: empty scene with a lit cube and the fixed-step loop running.
import * as THREE from 'three';
import { CONFIG } from './config';
import { FixedLoop } from './core/loop';

const app = document.getElementById('app');
if (!app) throw new Error('#app missing');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.quality.high.pixelRatioCap));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(CONFIG.render.clearColor);
renderer.shadowMap.enabled = true;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  CONFIG.camera.fovMin,
  window.innerWidth / window.innerHeight,
  CONFIG.render.near,
  CONFIG.render.far,
);
camera.position.set(3, 2.5, 4);
camera.lookAt(0, 0, 0);

scene.add(new THREE.HemisphereLight(0xffc89a, 0x3a1d5c, 0.8));
const sun = new THREE.DirectionalLight(0xffb070, 2.2);
sun.position.set(5, 6, 3);
sun.castShadow = true;
scene.add(sun);

const s = CONFIG.phase1.cubeSize;
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(s, s, s),
  new THREE.MeshStandardMaterial({ color: CONFIG.phase1.cubeColor, flatShading: true }),
);
cube.castShadow = true;
scene.add(cube);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x3a1d5c }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -s;
floor.receiveShadow = true;
scene.add(floor);

let angle = 0;
let prevAngle = 0;
const loop = new FixedLoop({
  savePrevTransforms: () => {
    prevAngle = angle;
  },
  pollInput: () => {},
  fixedUpdate: (step) => {
    angle += CONFIG.phase1.cubeSpinRadPerS * step;
  },
  stepPhysics: () => {},
  drainEvents: () => {},
  postPhysics: () => {},
  render: (_dt, alpha) => {
    const a = prevAngle + (angle - prevAngle) * alpha;
    cube.rotation.set(a * 0.5, a, 0);
    renderer.render(scene, camera);
  },
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.getElementById('boot')?.classList.add('hide');
loop.start();
