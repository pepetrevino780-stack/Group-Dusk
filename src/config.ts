// ALL tuning values live here (CLAUDE.md rule 0.3 and section 15). No magic numbers elsewhere.

export const CONFIG = {
  physics: { step: 1 / 60, gravity: -9.81 },
  loop: {
    maxFrameS: 0.25, // clamp after tab switch (spiral-of-death guard)
    accEpsilonS: 1e-7, // float tolerance in the accumulator
  },
  handling: { steerRate: 6, downforceK: 1.2, airControl: 900, antiFlipTorque: 1500, autoRightAfterS: 1.5 },
  suspension: {
    stiffness: 30,
    compression: 4.4,
    relaxation: 2.3,
    maxTravel: 0.3,
    restLength: 0.35,
    radius: 0.36,
    sideFriction: 1.0,
  },
  tyreGrip: {
    gravel: { gravel: 1, tarmac: 0.85, snow: 0.8 },
    tarmac: { gravel: 0.8, tarmac: 1, snow: 0.7 },
    snow: { gravel: 0.85, tarmac: 0.75, snow: 1 },
  },
  damage: { eventThresholdN: 15000, k: 0.002, detachImpulse: 40, maxDebris: 20 },
  fx: { hitStopForce: 60000, slowMoScale: 0.4, slowMoAirS: 0.6, slowMoDurS: 0.45 },
  camera: { chaseDist: 6, chaseHeight: 2.2, fovMin: 60, fovMax: 80 },
  ghost: { sampleHz: 20, storageBudgetBytes: 700_000 },
  ads: { firstAdAfterS: 120, midgameSpacingS: 180 },
  quality: {
    low: { pixelRatioCap: 1, shadowMap: 512, antialias: false, maxFullAI: 2, treeDensity: 0.5 },
    high: { pixelRatioCap: 2, shadowMap: 1024, antialias: true, maxFullAI: 4, treeDensity: 1 },
  },
  render: {
    near: 0.1,
    far: 1400,
    clearColor: 0x1a1030,
    toneMappingExposure: 1.0,
  },
  phase1: {
    cubeSize: 1.5,
    cubeSpinRadPerS: 0.8,
    cubeColor: 0xff7a3d,
  },
} as const;

export type QualityPreset = keyof typeof CONFIG.quality;
