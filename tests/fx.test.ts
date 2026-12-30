import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { TimeFx } from '../src/fx/timeFx';
import { Particles } from '../src/fx/particles';
import { Skidmarks } from '../src/fx/skidmarks';
import { fitPoints, POINT_SCALE } from '../src/render/pointScale';
import { shapeAxis, smoothDigital } from '../src/core/input';
import type { Vehicle } from '../src/car/vehicle';

describe('TimeFx', () => {
  it('slow-mo starts once per jump after slowMoAirS and lasts slowMoDurS', () => {
    const t = new TimeFx();
    t.onAirTime(0.3);
    expect(t.update(0.016)).toBe(1);
    t.onAirTime(CONFIG.fx.slowMoAirS + 0.01);
    expect(t.update(0.016)).toBe(CONFIG.fx.slowMoScale);
    let real = 0.016;
    while (t.update(0.016) !== 1) real += 0.016;
    expect(real).toBeCloseTo(CONFIG.fx.slowMoDurS, 1);
    t.onAirTime(1.5); // same jump: no second slow-mo
    expect(t.update(0.016)).toBe(1);
    t.onAirTime(0); // landed
    t.onAirTime(1.0); // new jump
    expect(t.update(0.016)).toBe(CONFIG.fx.slowMoScale);
  });

  it('hit-stop freezes for ~60 ms only above the force threshold', () => {
    const t = new TimeFx();
    t.hitStop(CONFIG.fx.hitStopForce - 1);
    expect(t.update(0.016)).toBe(1);
    t.hitStop(CONFIG.fx.hitStopForce + 1);
    expect(t.update(0.016)).toBe(0);
    for (let i = 0; i < 5; i++) t.update(0.016);
    expect(t.update(0.016)).toBe(1);
  });

  it('reduce motion disables slow-mo and hit-stop', () => {
    const t = new TimeFx();
    t.reduceMotion = true;
    t.onAirTime(2);
    t.hitStop(1e9);
    expect(t.update(0.016)).toBe(1);
  });
});

describe('Particles', () => {
  it('ring pool never exceeds max and particles die', () => {
    const p = new Particles({ max: 16, drag: 1, gravity: 0 });
    const c = new THREE.Color(1, 1, 1);
    for (let i = 0; i < 100; i++) p.emit(0, 0, 0, 1, 0, 0, 0.5, 1, c, 1, 0);
    p.update(0.1);
    const col = p.points.geometry.getAttribute('aColor');
    expect(col.count).toBe(16);
    for (let i = 0; i < 10; i++) p.update(0.1);
    let alive = 0;
    for (let i = 0; i < 16; i++) if (col.getW(i) > 0) alive++;
    expect(alive).toBe(0);
    p.dispose();
  });
});

describe('Skidmarks', () => {
  it('caps at maxQuads (ring buffer) and clears', () => {
    const scene = new THREE.Scene();
    const s = new Skidmarks(scene);
    // Minimal fake vehicle: one sliding wheel moving along +X.
    const fake = {
      wheelSlip: new Float32Array([10, 0, 0, 0]),
      wheelContact: [true, false, false, false],
      wheelSurface: ['gravel', 'gravel', 'gravel', 'gravel'],
      wheelGround: ['gravel', 'gravel', 'gravel', 'gravel'],
      wheelOffroad: [false, false, false, false],
      speed: 20,
      wheelContactPos: new Float32Array(12),
    };
    for (let i = 0; i < CONFIG.skid.maxQuads + 500; i++) {
      fake.wheelContactPos[0] = i * 0.5;
      s.update(fake as unknown as Vehicle);
    }
    expect(s.quadCount).toBe(CONFIG.skid.maxQuads);
    s.clear();
    expect(s.quadCount).toBe(0);
    s.dispose();
  });
});

describe('input shaping', () => {
  it('deadzone + square curve', () => {
    expect(shapeAxis(0.1, 0.15)).toBe(0);
    expect(shapeAxis(1, 0.15)).toBeCloseTo(1);
    expect(shapeAxis(-1, 0.15)).toBeCloseTo(-1);
    expect(shapeAxis(0.575, 0.15)).toBeCloseTo(0.25, 2);
  });

  it('digital steer is almost direct: the car does the smoothing, so keys never lag twice', () => {
    let v = 0;
    let n = 0;
    while (v < 1 && n < 60) {
      v = smoothDigital(v, 1, 1 / 60);
      n++;
    }
    expect(n / 60).toBeLessThan(0.13);
    n = 0;
    while (v > 0 && n < 60) {
      v = smoothDigital(v, 0, 1 / 60);
      n++;
    }
    expect(n / 60).toBeLessThanOrEqual(0.1);
  });
});

describe('point sprites', () => {
  it('cover the same part of the picture whatever its height', () => {
    fitPoints(720);
    expect(POINT_SCALE.value).toBe(CONFIG.particles.pointScale);
    fitPoints(360);
    expect(POINT_SCALE.value / 360).toBeCloseTo(CONFIG.particles.pointScale / 720, 6);
    fitPoints(1440);
    expect(POINT_SCALE.value / 1440).toBeCloseTo(CONFIG.particles.pointScale / 720, 6);
  });
});
