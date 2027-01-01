// ALL tuning values live here (CLAUDE.md rule 0.3 and section 15). No magic numbers elsewhere.

export const CONFIG = {
  physics: {
    step: 1 / 60,
    gravity: -9.81,
    /** Bumped when vehicle/physics behaviour changes; ghosts from older versions are "legacy". */
    version: 8, // 8: driver-held slides, reverse only on request; 7: written courses, weather; 6: flat-out tracks, faster cars; 5: gears, grounds, tyre-based drifts, drivetrains; 4: 4: bigger stages, steering help; 3: held drifts; 2: easier handling, nitro, faster reverse
  },
  loop: {
    maxFrameS: 0.25, // clamp after tab switch (spiral-of-death guard)
    accEpsilonS: 1e-7, // float tolerance in the accumulator
  },
  handling: {
    downforceK: 0.9,
    airControl: 900,
    antiFlipTorque: 1500,
    autoRightAfterS: 1.5,
    // --- additions (see NOTES.md) ---
    maxSteerLow: 0.6, // rad at standstill
    showSteer: 0.3, // front wheel angle drawn at full lock for ghosts, replays and distant cars
    steerOver: 1.04, // front wheel angle = the one the turn needs x this...
    steerExtra: 0.004, // ...+ this
    /** Global multiplier on the car table's engineForce (spec values felt sluggish, see NOTES). */
    engineForceScale: 2.4,
    brakeScale: 1.16, // x the car table's brakeForce x the ground's brake value
    brakeFront: 0.62, // share of the braking done by the front wheels
    engineBrake: 1.9, // m/s^2 off the gas in a middle gear (x car.engineBrake)
    reverseMax: 0.85,
    reverseBelowSpeed: 0.5, // m/s
    reverseWaitS: 0.22, // the brake has to stay down this long after the car stopped
    reverseShownMs: -1.2, // rolling backwards this fast steers the other way
    handbrakeRearGripMul: 0.5, // spec value
    dragK: 0.3, // N per (m/s)^2 aerodynamic drag
    rollingResistanceN: 180, // applied as a light brake when coasting
    airYawShare: 0.6, // air steer -> yaw vs roll split
    airRollShare: 0.4,
    antiFlipRollDeg: 60,
    autoRightUpDot: 0.3,
    autoRightMaxSpeed: 2,
    linearDamping: 0.02,
    angularDamping: 0.35,
    inertiaScale: { x: 2.2, y: 1.15, z: 1.6 }, // chassis local: roll, yaw, pitch
    offroadGripMul: 0.86,
    shiftS: 0.22, // how long the weight takes to move to the other axle (DriveTune.transfer)
    gripEaseS: 0.13, // the grip of new ground builds up over this time
    maxSuspensionForcePerKg: 45,
    cabinHeight: 0.5,
    respawnLift: 0.6, // m above stored checkpoint pose
    throttleLossMinSpeed: 4, // m/s; below this, throttle does not cost rear grip (launches)
    // Yaw-rate assist: steering sets a target yaw rate = steer * min(yawRateMaxLow, yawLatAcc / v)
    // * car.rotation; a P controller nudges the chassis toward it (see NOTES "Handling").
    yawAssistGain: 3.4, // N*m per kg per (rad/s) of yaw-rate error
    yawLatShare: 1, // cornering the steering asks for, as a share of what the front tyres hold...
    yawRateMaxLow: 1.6, // rad/s cap at low speed
    yawAssistFullSpeed: 10, // m/s at which the assist reaches full strength
    driftLimitK: 30, // N*m per kg per rad beyond the car's driftMaxDeg
    driftLimitMinSpeed: 5,
  },
  /** Driving help for the player ("easy" handling, the default; Settings > HANDLING). The car
   *  goes where it points; big slides only happen on purpose, with the handbrake. */
  easy: {
    /** Full lock per second, standing still and at top speed (x car.steer); it centres itself faster than you can turn
     *  it; x how quickly a key turns the wheel (core/input.ts). */
    steerRate: 13,
    steerRateFast: 13,
    steerReturnMul: 1.5,
    keys: 1,
    yawMax: 1, // x handling.yawRateMaxLow
    rotation: [0.88, 0.5], // how much of CarConfig.rotation comes through: at least this, share of the difference from 1
    heft: 1, // x the delay of heavy cars (DriveTune.heftS, gasS)
    grip: 1.36, // all tyres
    speedGrip: [6, 76, 3.6], // x this from 6 to 76 m/s: bends taken at 300 km/h without a fight
    downforce: 1.7, // x handling.downforceK
    maxG: [36, 3.2, 74, 4.3], // cornering ends here (m/s, g, m/s, g), or the nimble cars get twitchy
    rearGripMin: 1.04, // rear axle at least this much of the front (no surprise spins)
    throttleLossMul: 0.4, // power oversteer left over
    yawGainMul: 2.3,
    overYawMul: 2.6,
    unwind: 2.5, // the front wheels straighten this much per share of too much turn...
    unwindMin: 0.35, // ...down to this
    driftMaxDeg: 10, // slide angle allowed without the handbrake...
    powerSlideDeg: 9, // ...plus this for a rear-wheel-drive car on full gas and lock, on loose ground
    /** Tail out on the gas (DriveTune.hang): steering it takes, m/s it comes in over, share left when fast, share on
     *  asphalt, how quickly it goes out and comes back, how firmly it is held, how much of the speed it would cost is kept. */
    hang: { steer: [0.35, 0.9], from: [6, 14], fast: [28, 55], fastShare: 0.35, tarmac: 0.66, outS: 0.3, backS: 0.16, hold: 10, keep: 0.5 },
    driftHandDeg: 38, // ...and with it (and just after)
    driftHoldS: 0.55, // the handbrake slide is allowed this long after letting go
    alignPerS: 1.6, // (x the ground's align value) sideways speed is turned back into forward speed at this rate
    alignKeep: 0.8, // share of it that is kept as forward speed
    handbrakeGripMul: 0.95,
    slideYawMul: 1.35, // the nose swings round faster in a handbrake slide
    offroadGrip: 1.12,
    airLevel: 16, // N*m per kg: brings the car level in the air...
    airSteer: 11, // m/s^2 sideways at full lock in the air
    airDamp: 5, // ...without swinging past
    slide: { rate: 1, angle: 1 }, // held slides (CONFIG.drift): x how quickly the angle follows, x how far it goes
  },
  /** SPORT: same machinery, for people who want to do it themselves. The wheel is quicker, the nose bites at once and
   *  the tail is looser; a little less grip than Easy, and no steering help. Only the player: rivals drive on `easy`. */
  sport: {
    steerRate: 22,
    steerRateFast: 19,
    steerReturnMul: 1.35,
    keys: 1.7,
    yawMax: 1.25,
    rotation: [0.92, 0.75],
    heft: 0.45,
    grip: 1.28,
    speedGrip: [6, 76, 3.35],
    downforce: 1.7,
    maxG: [36, 3.0, 74, 3.95],
    rearGripMin: 0.98,
    throttleLossMul: 0.7,
    yawGainMul: 3.6,
    overYawMul: 1.8,
    unwind: 1.2,
    unwindMin: 0.5,
    driftMaxDeg: 15,
    powerSlideDeg: 15,
    hang: { steer: [0.3, 0.85], from: [6, 14], fast: [30, 60], fastShare: 0.45, tarmac: 0.75, outS: 0.22, backS: 0.14, hold: 11, keep: 0.5 },
    driftHandDeg: 46,
    driftHoldS: 0.55,
    alignPerS: 1,
    alignKeep: 0.8,
    handbrakeGripMul: 0.95,
    slideYawMul: 1.5,
    offroadGrip: 1.06,
    airLevel: 11,
    airSteer: 11,
    airDamp: 4.5,
    slide: { rate: 1.25, angle: 1.1 },
  },
  /** Steering help (game/steerHelp.ts). */
  steerHelp: {
    aheadM: 6, // aims this far ahead...
    aheadS: 0.42, // ...plus this many seconds
    edgeM: 2.6, // brings the car back this far inside the road edge
    idle: 0.85, // share of the work it does with no key pressed
    idleBelow: 0.3,
    against: 1, // steering away from the road's direction at speed: all yours (was 0.62: the car felt stuck)
    againstMs: [12, 30],
    blend: 0.2, // while steering the same way as the road
    minSpeed: 5,
    // Holding a key at speed: the car crosses the road up to this fast (m/s), then runs along it again.
    // Comes in between these car speeds (m/s); a nudge never gets there.
    crossMs: [6, 13],
    crossFrom: [34, 58],
    crossFork: 1.8, // x crossMs toward an alternative path where it leaves...
    forkM: [30, 190], // ...from this far before that point to this far after
    leaveM: -1.2, // main road edge distance from which a side road takes over
    // Too fast for the bend: the tyres hold on harder and the car eases off by itself.
    // Turn the road asks for / fastest turn of this car: [starts, all of it]. First pair on a good line,
    // second pair once the car is at the outside of the bend: a tidy driver is left alone.
    hold: [[0.95, 1.4], [0.72, 1.05]],
    ease: [[1.15, 1.8], [0.86, 1.15]],
    wide: [0, 0.6], // outside of the bend, share of half the road
    holdGrip: 0.34, // extra grip then
    lookS: [0.35, 0.8, 1.25], // looks at the road this many seconds ahead
    lateMs2: [7.5, 14], // braking still needed for the bend ahead (m/s^2): from here the car helps, here fully
    lateLookM: 190,
    lateGrip: 0.86, // share of the car's cornering counted on in that bend
    easeGas: 0.85, // gas taken away
    easeSlow: 6.5, // m/s^2 on top
    holdUp: 6, // /s
    holdDown: 2.5,
  },
  /** Drift (Easy handling): handbrake + steering breaks the rear loose. From there the driver sets the angle:
   *  steering in and gas swing the tail out, opposite lock and lifting bring it back. The angle turns the push
   *  of the driven wheels into the corner, so slow, tight bends go round tighter than with grip; fast ones do
   *  not. Formulas in car/drift.ts, applied by Vehicle.holdDrift. */
  drift: {
    minSpeed: 7.5, // m/s to start...
    endSpeed: 4.5, // ...and to keep it going
    minSteer: 0.25,
    /** Slide angle at full steering: [m/s, deg, m/s, deg]. */
    angleAt: [13, 48, 42, 26],
    angleHand: 9, // more while the handbrake is held
    angleMax: 64,
    /** angle: x the table. gas: deg that full gas adds. swing: how fast the tail comes round. counter: how fast
     *  opposite lock catches it. thrust: share of the grip the driven wheels can push with. lift: angle left
     *  when the driver comes off the gas. */
    drive: {
      RWD: { angle: 1, gas: 6, swing: 1.08, counter: 0.82, thrust: 0.62, lift: 0.55 },
      AWD: { angle: 0.97, gas: 2, swing: 1, counter: 1, thrust: 0.6, lift: 0.72 },
      FWD: { angle: 1.04, gas: -5, swing: 0.9, counter: 1.2, thrust: 0.31, lift: 0.95 },
      '4WD': { angle: 0.8, gas: -3, swing: 0.72, counter: 0.9, thrust: 0.66, lift: 0.8 },
    },
    holdMin: 0.36, // of the largest angle, at the lightest steering in
    /** How fast the angle follows the driver (deg/s). */
    inRate: 105, // steering in...
    handRate: 185, // ...with the handbrake
    easeRate: 60, // steering in less than before
    neutralRate: 46, // hands off: the car straightens by itself
    liftRate: 24, // on top, off the gas
    counterRate: [70, 125], // opposite lock: from, + this at full lock
    follow: 9, // /s: how softly it settles on the new angle
    rateGain: 1700, // deg/s^2: the swing builds up, it does not jump
    /** Sideways pull of the sliding tyres, x their grip: [m/s, x, m/s, x]. */
    latAt: [15, 1.24, 40, 0.94],
    latShare: 1.05,
    latMin: 0.24, // of it left on opposite lock
    latFlat: 0.55, // of it before the car has turned in...
    latFullDeg: 24, // ...all of it from this angle
    latBackDeg: 22, // none while the nose still points this far the other way (swinging over)
    digDeg: [28, 58], // the driven wheels dig in between these angles (ground: dig)
    scrub: 4.1, // m/s^2 lost at 35 degrees (x ground)...
    scrubPow: 1.1, // ...rising a little faster than the angle
    scrubFast: [23, 0.045], // m/s, + this much per m/s above it: a slide taken too fast slows down
    scrubEase: 6, // steering help: the bend is too tight even for a slide
    scrubHand: 2.6, // the locked rear wheels, on top
    scrubBrake: 8.5, // the brake, x the ground's brake value
    scrubLift: 1.6, // off the gas
    wideAngle: 0.74, // steering help: in a wide bend the slide opens this far...
    widePull: 0.8, // ...and pulls this hard; in full from tightR[1] on
    tightR: [68, 28], // m
    insideS: 0.7, // steering help: no more pull than reaches the inside edge in this time...
    insideM: 1.2, // ...staying this far off it
    grip: 0.1, // what is left for the tyre model's own sideways hold (the rest is computed here)
    looseS: 0.11, // the rear lets go over this time...
    regainS: 0.34, // ...and bites again over this one
    yawGain: 26,
    angleGain: 7,
    endDeg: 4.5, // below this the slide is over
    kickAfterS: [0.7, 1.3, 2.1], // held this long...
    kickS: [0.55, 0.9, 1.3], // ...gives this much shove
    kickEngine: 1.55,
    kickVmax: 1.07,
    score: {
      minS: 0.4, // shorter slides do not count
      fullDeg: 38, // points x angle / this, up to 1.5
      wildDeg: 80, // further round than this, or slower than minMs, is a spin and earns nothing...
      minMs: 5.5,
      wildS: 0.6, // ...and this much of it spoils the slide
      smooth: 0.2, // bonus for an angle held steadily
      restless: [45, 130], // deg/s the angle moves on average: all of the bonus, none
      exit: 0.2, // bonus for leaving on the gas, on the road...
      exitKeep: 0.72, // ...with this much of the speed
      ratings: [0.7, 1.3, 2.1, 3.4], // GOOD, GREAT, PERFECT, LEGENDARY
      pointsPerS: 260,
      comboS: 4, // the next drift must start within this time
      comboStep: 0.5,
      comboMax: 3,
      scrappyShare: 0.4, // off the road for this share of it
      scrappyMul: 0.4,
      crashN: 60000, // contact force that loses it
      pointsPerCoin: 60,
      coinsMax: 60, // per race, before the tier multiplier
    },
  },
  /** Drift puffs and sparkles (visual only). */
  driftFx: {
    puffMax: 220, puffPerS: 17, puffAlpha: 0.5, rivalM: 170,
    landPuff: { volcano: 0x8a7e84, savanna: 0xd89064 } as Partial<Record<string, number>>,
    puffColors: { loose: 0xe0b890, ice: 0xe4f4ff, gravel: 0xd9b48c, tarmac: 0xe6dcf2, snow: 0xf4f6ff, dirt: 0xb98a62, sand: 0xf0cc98, mud: 0x6a4c3a },
    /** Per ground: how many, how big, how high, how long. */
    puff: {
      tarmac: [1.35, 1, 0.7, 1.3], gravel: [1, 0.8, 1, 0.95], loose: [1.25, 0.9, 1.1, 1], dirt: [1, 0.8, 0.95, 0.9],
      sand: [1.2, 1, 1.35, 1.1], mud: [0.4, 0.6, 0.8, 0.6], snow: [1.15, 0.8, 1.7, 0.9], ice: [0.55, 0.6, 1.2, 0.7],
    },
    spray: [1.1, 0.7, 1.5, 0.55], sprayColor: 0xb4c4de, // the same on a wet road
    throwOut: 0.5, // share of the tyres' sideways speed the cloud gets
    sparkMax: 120, sparkPerS: 26,
    levels: [0.7, 1.3, 2.1], // s: sparkles start, change colour
    sparkColors: [0x39d98a, 0x2de2e6, 0xffd166],
  },
  /** Nitro: a tank that empties while held and refills by itself, faster in slides and tows. */
  nitro: {
    unlockRaces: 2, // after this many finishes the garage sells it (and the game takes you there)
    price: 150,
    tankS: 2.6, // seconds of full boost
    refillS: 15,
    driftRefill: 2.4, // refill rate while sliding / slipstreaming
    engineMul: 1.6,
    vmaxMul: 1.16,
    rampUpS: 0.35, // the push swells instead of hitting
    rampDownS: 0.28,
    minToStart: 0.08,
    surgeS: 1.1, // Turbo response: the extra shove fades over this time
    flowS: 1.4, // Cornering flow: a tidy slide pays in full from here...
    flowDeg: [12, 46], // ...at these angles...
    flowRate: 90, // ...and as long as the angle moves slower than this (deg/s)
    driftDeg: 9,
    fov: 7,
    pull: 0.7, // m: the camera falls back a little
    shake: 0.5,
  },
  suspension: {
    stiffness: 30,
    compression: 4.4,
    relaxation: 2.3,
    maxTravel: 0.3,
    restLength: 0.35,
    radius: 0.36,
    sideFriction: 1.0,
    rearBite: 1.25, // rear tyres flex less than the front ones: the tail follows
  },
  tyreGrip: {
    gravel: { gravel: 1, tarmac: 0.85, snow: 0.8 },
    tarmac: { gravel: 0.8, tarmac: 1, snow: 0.7 },
    snow: { gravel: 0.85, tarmac: 0.75, snow: 1 },
  },
  /** The kinds of ground (types.ts Ground). bite: share of the sideways slip a tyre stops per tick.
   *  grip: x the tyre and surface tables. brake: x brakes. slide: grip left when sliding, falling from the
   *  first angle to the second (deg). align: how firmly the car tracks. drag: 1/s. Slides: driftAngle x the
   *  angle, scrub x the speed lost, loosen / regain x how fast the rear lets go and bites again, dig = push
   *  lost when far sideways, wander = grip that changes from metre to metre. */
  grounds: {
    tarmac: { base: 'tarmac', grip: 1, bite: 0.34, brake: 1.22, slide: 0.74, slideDeg: [5, 14], align: 1.5, drag: 0, driftAngle: 0.82, scrub: 1.45, rough: 0.15, loosen: 0.8, regain: 1.45, dig: 0, wander: 0 },
    gravel: { base: 'gravel', grip: 1, bite: 0.16, brake: 0.92, slide: 0.88, slideDeg: [8, 26], align: 1, drag: 0, driftAngle: 1, scrub: 1, rough: 0.55, loosen: 1, regain: 1, dig: 0, wander: 0 },
    /** Deep, freshly ploughed gravel: soft edges, long slides. */
    loose: { base: 'gravel', grip: 0.88, bite: 0.125, brake: 0.82, slide: 0.88, slideDeg: [8, 30], align: 0.8, drag: 0.016, driftAngle: 1.1, scrub: 1.05, rough: 0.75, loosen: 1.06, regain: 0.85, dig: 0.15, wander: 0 },
    dirt: { base: 'gravel', grip: 0.94, bite: 0.145, brake: 0.86, slide: 0.88, slideDeg: [8, 28], align: 0.9, drag: 0.004, driftAngle: 1.05, scrub: 0.95, rough: 0.6, loosen: 1.02, regain: 0.95, dig: 0, wander: 0 },
    sand: { base: 'gravel', grip: 0.86, bite: 0.12, brake: 0.88, slide: 0.86, slideDeg: [9, 30], align: 0.75, drag: 0.024, driftAngle: 1.08, scrub: 1.15, rough: 0.45, loosen: 0.92, regain: 0.8, dig: 0.45, wander: 0 },
    mud: { base: 'gravel', grip: 0.7, bite: 0.095, brake: 0.6, slide: 0.82, slideDeg: [9, 32], align: 0.55, drag: 0.04, driftAngle: 1.15, scrub: 1.1, rough: 0.8, loosen: 1, regain: 0.62, dig: 0.35, wander: 0.13 },
    ice: { base: 'snow', grip: 0.84, bite: 0.085, brake: 0.52, slide: 0.88, slideDeg: [9, 32], align: 0.55, drag: 0, driftAngle: 1.16, scrub: 0.66, rough: 0.1, loosen: 1.2, regain: 0.5, dig: 0.1, wander: 0 },
    snow: { base: 'snow', grip: 1, bite: 0.1, brake: 0.66, slide: 0.9, slideDeg: [10, 32], align: 0.65, drag: 0.006, driftAngle: 1.12, scrub: 0.76, rough: 0.35, loosen: 1.12, regain: 0.66, dig: 0.08, wander: 0 },
  },
  /** Surface base friction (multiplies the tyre table); snow/ice is slippery whatever the tyre. */
  surfaceGrip: { gravel: 0.8, tarmac: 1.08, snow: 0.62 },
  /**
   * What each kind of drive does to a car (car/carDefs.ts DriveTune). One set of physics for everybody: these numbers
   * steer it. The first five were always there and are what the first nine cars drive with. The others are neutral here
   * and set per car in `cars.*.feel`, so a new car can go further without touching an old one.
   */
  drives: {
    /** front: share of the push at the front wheels. spin: wheelspin is held at this share of the grip (Easy).
     *  rearLoss: x the sideways hold the rear tyres lose to the gas. nose: turn-in, + on the gas. powerSlide: share of
     *  easy.powerSlideDeg. */
    FWD: { front: 1, spin: 1.02, rearLoss: 1, nose: [0.07, -0.17], powerSlide: 0 },
    RWD: { front: 0, spin: 0.86, rearLoss: 1, nose: [0, 0.03], powerSlide: 1 },
    AWD: { front: 0.4, spin: 0.95, rearLoss: 0.5, nose: [0.02, -0.05], powerSlide: 0 },
    /** Off-road drive with locked axles: half and half, hardly ever spins, does not like to turn. */
    '4WD': { front: 0.5, spin: 1.1, rearLoss: 0.3, nose: [0, -0.04], powerSlide: 0 },
  },
  /** A car's own handling, as neutral as it gets. See DriveTune for what each one does. */
  feel: { lift: 0, gasTurn: 0, hang: 0, align: 1, turnIn: 1, heftS: 0, settle: 1, transfer: 0, gasS: 0, cap: 1, capOn: {}, soft: 1, ground: {} },
  /** The wheels of a car: tyre radius and width, wheel opening, how far the suspension lifts the body (m), x size of the rim. */
  wheels: { r: 0.36, w: 0.26, arch: 0.41, lift: 0, rim: 1 },
  /**
   * The cars (CLAUDE.md section 8). massKg / engineForce / vmax are the spec starting values.
   * layout MR => lower COM and COM 0.2 m rearward; shortWheelbase => wheels at +-1.1 m.
   */
  cars: {
    comet: {
      name: 'Hartwell Comet', layout: 'FR', drive: 'RWD',
      engine: 'na', steer: 1.0, engineBrake: 1.0, spring: 1.0, damper: 1.0, lean: 0.95, driftAngle: 1.0, driftGrip: 1.0, massKg: 1000, engineForce: 2600, vmax: 62.1,
      turbo: false, supercharged: false, lagS: 0, lagMin: 1, wheelX: 1.3, eraMul: 1,
      baseGrip: 1.5, gripFront: 1.0, gripRear: 0.9, driftMaxDeg: 26, rotation: 1.0, throttleRearLoss: 0.26, gravelMul: 1.0, brakeForce: 9500, handbrakeForce: 5200,
      comOffsetY: -0.1, comShiftX: 0, dims: { hx: 1.95, hy: 0.3, hz: 0.8 }, track: 0.78,
      price: 0,
      perk: { name: 'All-rounder', text: 'No weak spot. Easy to drive.', armour: 1, driftNitro: 1, nitroTank: 1, nitroPower: 1, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      personality: 'Forgiving, throttle slides. Starter.',
    },
    vagn: {
      name: 'Boreal Vagn', layout: 'FF', drive: 'FWD',
      engine: 'lazy', steer: 0.82, engineBrake: 1.1, spring: 0.8, damper: 0.9, lean: 1.35, driftAngle: 0.86, driftGrip: 0.94, massKg: 1150, engineForce: 3000, vmax: 64.8,
      turbo: false, supercharged: false, lagS: 0, lagMin: 1, wheelX: 1.3, eraMul: 1.25,
      baseGrip: 1.56, gripFront: 0.98, gripRear: 0.95, driftMaxDeg: 20, rotation: 0.85, throttleRearLoss: 0.16, gravelMul: 1.02, brakeForce: 10200, handbrakeForce: 5600,
      comOffsetY: -0.1, comShiftX: 0, dims: { hx: 2.05, hy: 0.3, hz: 0.81 }, track: 0.79,
      price: 800,
      perk: { name: 'Tank', text: 'Takes half the crash damage.', armour: 2, driftNitro: 1, nitroTank: 1, nitroPower: 1, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      personality: 'Family wagon gone feral. Front-wheel drive: pulls straight, tucks in when you lift.',
    },
    lucciola: {
      name: 'Vesper Lucciola', layout: 'MR', drive: 'RWD',
      engine: 'peaky', steer: 1.25, engineBrake: 1.15, spring: 1.12, damper: 1.0, lean: 0.85, driftAngle: 1.2, driftGrip: 1.04, massKg: 950, engineForce: 3000, vmax: 67.5,
      turbo: false, supercharged: false, lagS: 0, lagMin: 1, wheelX: 1.1, eraMul: 1.5,
      baseGrip: 1.52, gripFront: 1.04, gripRear: 0.84, driftMaxDeg: 36, rotation: 1.3, throttleRearLoss: 0.32, gravelMul: 1.0, brakeForce: 9800, handbrakeForce: 5000,
      comOffsetY: -0.14, comShiftX: -0.2, dims: { hx: 1.8, hy: 0.3, hz: 0.8 }, track: 0.78,
      price: 1600,
      perk: { name: 'Drift fuel', text: 'Slides refill nitro twice as fast.', driftNitro: 2, armour: 1, nitroTank: 1, nitroPower: 1, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      personality: 'Twitchy, snap oversteer',
    },
    mule: {
      name: 'Calloway Mule', layout: 'FR', drive: 'RWD',
      engine: 'v8', steer: 0.84, engineBrake: 1.25, spring: 0.74, damper: 0.85, lean: 1.5, driftAngle: 1.14, driftGrip: 0.92, massKg: 1200, engineForce: 3700, vmax: 67.5,
      turbo: false, supercharged: false, lagS: 0, lagMin: 1, wheelX: 1.3, eraMul: 1.5,
      baseGrip: 1.55, gripFront: 1.0, gripRear: 0.86, driftMaxDeg: 34, rotation: 1.05, throttleRearLoss: 0.3, gravelMul: 1.04, brakeForce: 11000, handbrakeForce: 5600,
      comOffsetY: -0.13, comShiftX: 0, dims: { hx: 2.05, hy: 0.32, hz: 0.83 }, track: 0.81,
      price: 2400,
      perk: { name: 'Big bottle', text: '60% more nitro.', nitroTank: 1.6, armour: 1, driftNitro: 1, nitroPower: 1, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      personality: 'Pickup. Big torque, bigger slides.',
    },
    /** Rear drive and nothing to hold it back: the gas steers it as much as the wheel does. */
    spectra: {
      name: 'Vesper Spectra', layout: 'MR', drive: 'RWD',
      engine: 'peaky', steer: 1.3, engineBrake: 1.25, spring: 1.2, damper: 1.05, lean: 0.8, driftAngle: 1.05, driftGrip: 1.08, massKg: 930, engineForce: 2900, vmax: 70.2,
      turbo: false, supercharged: false, lagS: 0, lagMin: 1, wheelX: 1.12, eraMul: 1.5,
      baseGrip: 1.46, gripFront: 1.03, gripRear: 0.83, driftMaxDeg: 37, rotation: 1.25, throttleRearLoss: 0.4, gravelMul: 0.98, brakeForce: 9600, handbrakeForce: 5000,
      comOffsetY: -0.14, comShiftX: -0.22, dims: { hx: 1.82, hy: 0.29, hz: 0.83 }, track: 0.79,
      price: 2900,
      perk: { name: 'Cornering flow', text: 'The longer and cleaner you hold a drift, the faster nitro fills.', flow: 1.9, driftNitro: 1.1, nitroTank: 1.1, nitroPower: 1.2, armour: 0.8, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      feel: { spin: 0.72, lift: 0.08, gasTurn: -0.04, hang: 15, align: 0.35, turnIn: 1.12, settle: 0.5, transfer: 0.1, cap: 0.97, capOn: { tarmac: 1.015, sand: 1.02, dirt: 0.98, mud: 0.96, snow: 0.96, ice: 0.96 }, ground: { tarmac: 1.04, dirt: 0.96, mud: 0.96, snow: 0.94, ice: 0.92 } },
      personality: 'Light, sharp, always ready to step out',
    },
    ferro: {
      name: 'Vesper Ferro', layout: 'MR', drive: 'RWD',
      engine: 'charged', steer: 1.16, engineBrake: 1.1, spring: 1.26, damper: 1.1, lean: 0.72, driftAngle: 1.06, driftGrip: 1.0, massKg: 1000, engineForce: 3300, vmax: 71.6,
      turbo: false, supercharged: true, lagS: 0, lagMin: 1, wheelX: 1.3, eraMul: 1.5,
      baseGrip: 1.55, gripFront: 1.0, gripRear: 0.88, driftMaxDeg: 30, rotation: 1.1, throttleRearLoss: 0.36, gravelMul: 0.9, brakeForce: 10200, handbrakeForce: 5200,
      comOffsetY: -0.14, comShiftX: -0.2, dims: { hx: 1.95, hy: 0.3, hz: 0.82 }, track: 0.8,
      price: 3400,
      perk: { name: 'Hot nitro', text: 'Nitro kicks 45% harder.', nitroPower: 1.45, armour: 1, driftNitro: 1, nitroTank: 1, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      personality: 'Instant power, loose on gravel',
    },
    /** Low-range four-wheel drive under a ladder frame: slow to turn, slow to start, does not care what it drives on. */
    titan: {
      name: 'Calloway Titan', layout: 'FR', drive: '4WD',
      engine: 'v8', steer: 0.9, engineBrake: 1.35, spring: 0.72, damper: 0.95, lean: 1.6, driftAngle: 0.8, driftGrip: 0.96, massKg: 1680, engineForce: 4750, vmax: 71.6,
      turbo: false, supercharged: false, lagS: 0, lagMin: 1, wheelX: 1.38, eraMul: 2,
      baseGrip: 1.54, gripFront: 0.96, gripRear: 1.0, driftMaxDeg: 11, rotation: 0.95, throttleRearLoss: 0.12, gravelMul: 1.03, brakeForce: 16800, handbrakeForce: 8200,
      comOffsetY: -0.24, comShiftX: 0, dims: { hx: 2.14, hy: 0.34, hz: 0.87 }, track: 0.87,
      price: 4000,
      perk: { name: 'All-terrain dominance', text: 'More grip and a steadier car on dirt, gravel and off the road.', loose: 1.08, steady: 1.5, offroad: 1.06, armour: 1.36, driftNitro: 1, nitroTank: 1, nitroPower: 1, launch: 1, launchBelow: 0, draft: 1 },
      feel: { lift: -0.02, gasTurn: 0, turnIn: 0.9, heftS: 0.07, settle: 1.1, align: 1.05, transfer: 0.05, gasS: 0.25, cap: 0.86, capOn: { gravel: 1.1, dirt: 1.2, loose: 1.21, sand: 1.28, mud: 1.22, snow: 1.13, ice: 1.06 }, soft: 0.35, ground: { tarmac: 0.9, gravel: 1.1, loose: 1.28, dirt: 1.24, sand: 1.34, mud: 1.4, snow: 1.03, ice: 1 } },
      wheels: { r: 0.46, w: 0.34, arch: 0.54, lift: 0.12, rim: 0.84 },
      personality: 'Heavy, unhurried, unstoppable off the tarmac',
    },
    blitz: {
      name: 'Kessler Blitz', layout: 'FR', drive: 'AWD',
      engine: 'turbo', steer: 0.86, engineBrake: 0.85, spring: 1.12, damper: 1.05, lean: 0.95, driftAngle: 0.86, driftGrip: 1.03, massKg: 1150, engineForce: 3600, vmax: 74.2,
      turbo: true, supercharged: false, lagS: 0.8, lagMin: 0.4, wheelX: 1.3, eraMul: 2.25,
      baseGrip: 1.68, gripFront: 0.92, gripRear: 1.0, driftMaxDeg: 12, rotation: 0.55, throttleRearLoss: 0.08, gravelMul: 1.0, brakeForce: 11500, handbrakeForce: 6000,
      comOffsetY: -0.1, comShiftX: 0, dims: { hx: 2.0, hy: 0.32, hz: 0.84 }, track: 0.82,
      price: 4600,
      perk: { name: 'Launch', text: 'Rockets off the line and out of slow corners.', launch: 1.35, launchBelow: 17, armour: 1, driftNitro: 1, nitroTank: 1, nitroPower: 1, offroad: 1, draft: 1 },
      personality: 'Huge grip, understeer',
    },
    /** All-wheel drive for traction: planted, pushes wide when you throw it in, drags itself out on the gas. */
    sturm: {
      name: 'Habicht Sturm', layout: 'FR', drive: 'AWD',
      engine: 'turbo', steer: 0.98, engineBrake: 1.0, spring: 1.16, damper: 1.08, lean: 1.0, driftAngle: 0.92, driftGrip: 1.06, massKg: 1140, engineForce: 3780, vmax: 71.8,
      turbo: true, supercharged: false, lagS: 0.4, lagMin: 0.6, wheelX: 1.24, eraMul: 2.25,
      baseGrip: 1.67, gripFront: 0.97, gripRear: 1.0, driftMaxDeg: 16, rotation: 0.9, throttleRearLoss: 0.1, gravelMul: 1.03, brakeForce: 11800, handbrakeForce: 5800,
      comOffsetY: -0.11, comShiftX: 0, dims: { hx: 1.96, hy: 0.32, hz: 0.87 }, track: 0.85,
      price: 5200,
      perk: { name: 'Rally control', text: 'Grips and steers better on gravel, dirt, sand and snow.', loose: 1.04, steady: 1.35, armour: 1.3, driftNitro: 1, nitroTank: 1, nitroPower: 1, launch: 1.1, launchBelow: 17, offroad: 1.04, draft: 1 },
      feel: { lift: -0.12, gasTurn: 0.05, align: 1.25, turnIn: 0.95, settle: 1.2, transfer: 0.06, gasS: 0.06, cap: 0.95, capOn: { gravel: 1.045, dirt: 1.045, mud: 1.03, snow: 1.02, ice: 1.02 }, soft: 0.8, ground: { tarmac: 0.97, gravel: 1.03, dirt: 1.05, loose: 0.97, sand: 0.95, snow: 1.07, ice: 1.07 } },
      wheels: { r: 0.36, w: 0.29, arch: 0.42, lift: 0, rim: 1 },
      personality: 'Planted and strong, pushes wide if you rush it',
    },
    zero: {
      name: 'Marceau Zero', layout: 'MR', drive: 'AWD',
      engine: 'turbo', steer: 1.2, engineBrake: 0.95, spring: 1.32, damper: 1.12, lean: 0.7, driftAngle: 1.0, driftGrip: 1.08, massKg: 950, engineForce: 3600, vmax: 75.6,
      turbo: true, supercharged: false, lagS: 0.5, lagMin: 0.45, wheelX: 1.3, eraMul: 2.25,
      baseGrip: 1.62, gripFront: 1.0, gripRear: 0.93, driftMaxDeg: 22, rotation: 1.0, throttleRearLoss: 0.26, gravelMul: 1.0, brakeForce: 11000, handbrakeForce: 5400,
      comOffsetY: -0.14, comShiftX: -0.2, dims: { hx: 1.9, hy: 0.3, hz: 0.82 }, track: 0.8,
      price: 6000,
      perk: { name: 'All-terrain', text: 'Keeps its grip off the road.', offroad: 1.22, armour: 1, driftNitro: 1, nitroTank: 1, nitroPower: 1, launch: 1, launchBelow: 0, draft: 1 },
      personality: 'Agile all-rounder',
    },
    /** All-wheel drive tuned to be even: does what you ask, everywhere, and jumps when the nitro lights. */
    tempest: {
      name: 'Kessler Tempest', layout: 'FR', drive: 'AWD',
      engine: 'turbo', steer: 1.12, engineBrake: 0.95, spring: 1.2, damper: 1.1, lean: 0.88, driftAngle: 1.02, driftGrip: 1.06, massKg: 1160, engineForce: 3760, vmax: 74.6,
      turbo: true, supercharged: false, lagS: 0.4, lagMin: 0.62, wheelX: 1.32, eraMul: 2.6,
      baseGrip: 1.66, gripFront: 1.01, gripRear: 0.95, driftMaxDeg: 23, rotation: 0.98, throttleRearLoss: 0.2, gravelMul: 1.0, brakeForce: 11800, handbrakeForce: 5900,
      comOffsetY: -0.11, comShiftX: 0, dims: { hx: 2.08, hy: 0.32, hz: 0.85 }, track: 0.82,
      price: 7000,
      perk: { name: 'Turbo response', text: 'Lighting the nitro wakes the turbo: full push at once.', nitroRise: 0.3, surge: 1.45, nitroPower: 1.12, nitroTank: 1.1, armour: 1.25, driftNitro: 1, launch: 1, launchBelow: 0, offroad: 1, draft: 1 },
      feel: { lift: 0.01, gasTurn: 0.03, hang: 3, align: 1, turnIn: 1.12, transfer: 0.08, gasS: 0.03, cap: 1.02, capOn: { loose: 0.985, sand: 0.985, mud: 0.97, snow: 0.97, ice: 0.97 }, ground: { tarmac: 1.02 } },
      personality: 'Quick to answer, good at everything',
    },
    kaze: {
      name: 'Hoshi Kaze', layout: 'FR', drive: 'AWD',
      engine: 'turbo', steer: 1.02, engineBrake: 0.9, spring: 1.2, damper: 1.1, lean: 0.85, driftAngle: 0.94, driftGrip: 1.05, massKg: 1200, engineForce: 3700, vmax: 77,
      turbo: true, supercharged: false, lagS: 0.4, lagMin: 0.5, wheelX: 1.3, eraMul: 3.0,
      baseGrip: 1.66, gripFront: 1.0, gripRear: 0.96, driftMaxDeg: 18, rotation: 0.8, throttleRearLoss: 0.2, gravelMul: 1.0, brakeForce: 12000, handbrakeForce: 6200,
      comOffsetY: -0.11, comShiftX: 0, dims: { hx: 2.05, hy: 0.32, hz: 0.85 }, track: 0.82,
      price: 8000,
      perk: { name: 'Tow hunter', text: 'Slipstream pulls twice as hard.', draft: 2, armour: 1, driftNitro: 1, nitroTank: 1, nitroPower: 1, launch: 1, launchBelow: 0, offroad: 1 },
      personality: 'Stable, fast everywhere',
    },
    /** Not for sale: the reward for winning every Career race on Hard. */
    leggenda: {
      name: 'Vesper Leggenda', layout: 'MR', drive: 'AWD',
      engine: 'charged', steer: 1.22, engineBrake: 1.05, spring: 1.28, damper: 1.12, lean: 0.72, driftAngle: 1.14, driftGrip: 1.1, massKg: 1020, engineForce: 3750, vmax: 76.4,
      turbo: true, supercharged: true, lagS: 0.25, lagMin: 0.72, wheelX: 1.3, eraMul: 3.0,
      baseGrip: 1.68, gripFront: 1.0, gripRear: 0.95, driftMaxDeg: 27, rotation: 1.08, throttleRearLoss: 0.24, gravelMul: 1.03, brakeForce: 11900, handbrakeForce: 5600,
      comOffsetY: -0.14, comShiftX: -0.2, dims: { hx: 2.0, hy: 0.3, hz: 0.86 }, track: 0.84,
      price: 0,
      perk: { name: 'Homologation special', text: 'Quicker off the line, more nitro from every slide, sure-footed off the road.', driftNitro: 1.5, launch: 1.15, launchBelow: 17, offroad: 1.1, armour: 1, nitroTank: 1, nitroPower: 1.1, draft: 1 },
      personality: 'Pulls from any speed, slides on a thought, never lets go',
    },
  },
  vehicleExtra: {
    reverseMaxSpeed: 19, // m/s (68 km/h)
    turboDropRateMul: 2, // boost bleeds off this much faster than it builds
    saturationRatio: 0.98, // friction-circle usage counted as sliding
    saturationSlipBonus: 2.5, // m/s added to slip when a tyre is saturated
    rpmAfterShift: 0.55,
  },
  drivetrain: {
    gears: 5,
    /** Torque from idle to the red line (6 points), by engine. */
    torque: {
      na: [0.6, 0.76, 0.92, 1.05, 1.12, 1.02],
      peaky: [0.5, 0.62, 0.82, 1.06, 1.24, 1.16],
      lazy: [0.95, 1.12, 1.14, 1.06, 0.95, 0.78],
      v8: [1, 1.18, 1.2, 1.12, 0.98, 0.82],
      charged: [0.94, 1.02, 1.06, 1.08, 1.05, 1],
      turbo: [0.58, 0.7, 0.98, 1.2, 1.16, 1],
    },
    gearPull: [1.38, 1.22, 1.06, 0.93, 0.82],
    upAt: 0.985, // of the gear's top speed
    downAt: 0.84,
    shiftS: 0.11,
    shiftCut: 0.45, // power left during a change
    clutchRpm: 0.5,
    revRate: 16,
    /** Upper speed of each gear as a fraction of vmax. */
    gearTop: [0.22, 0.4, 0.58, 0.78, 1.0],
    idleRpmNorm: 0.12,
  },
  upgrades: {
    maxLevel: 5,
    engineForcePerL: 0.05,
    topSpeedPerL: 0.03,
    suspensionPerL: 0.06,
    gripPerL: 0.04,
    brakesPerL: 0.06,
    armourPerL: 0.08,
    massPerL: -0.02,
  },
  damage: {
    eventThresholdN: 15000,
    // Spec start value k = 0.002 detached every part on a 10 km/h tap: Rapier reports contact
    // force = impulse / step, ~16 kN per km/h for a rigid stop (probe, NOTES "Damage").
    k: 0.00004,
    detachImpulse: 40,
    maxDebris: 20,
    // --- additions (see NOTES.md "Damage") ---
    damageThresholdN: 120_000, // the (f - threshold) term; below this a hit does no damage
    hangingBelow: 50,
    partMassKg: 8,
    detachUpImpulse: 26, // spec "+ up * 2" left a front-hit hood flying through the cabin
    spinImpulse: 2.5, // max random torque impulse per axis (seeded)
    engineShare: 0.35, // share of every hit that also damages the engine
    engineMaxLoss: 0.1, // engine force -10% at 0 engine health
    hoodDetachedTopSpeedMul: 0.98,
    frontPullAbove: 0.6, // front damage fraction (hood + bumperF)
    steerPullRad: 0.05,
    sideDot: 0.6, // |local x| above this = front / rear hit
    verticalDot: 0.7, // |local y| above this = roof / underbody hit: engine damage only
    verticalEngineMul: 0.3,
    smokeAbove: 0.2, // engine damage fraction where smoke starts
    maxHitsPerTick: 32,
    rngSeed: 0x0dd5ea1, // spin RNG (re-seeded on restart so crashes replay identically)
    partFriction: 0.6,
    partRestitution: 0.25,
    partLinearDamping: 0.05,
    partAngularDamping: 0.4,
    minHalfExtent: 0.03, // thin panels get a slightly thicker collider (no tunnelling)
    // Hinges: limits in rad for the joint's free axis; spring pulls toward closed.
    hinge: {
      hood: { open: 1.35, stiffness: 0, damping: 1.5 },
      door: { open: 1.2, stiffness: 6, damping: 1.2 },
      bumper: { open: 1.1, stiffness: 0, damping: 0.8 },
    },
    // A hanging hood flaps in the wind: lift = k * v^2 * (1 + flutter * sin(t * rate)).
    hoodLiftK: 0.1,
    hoodFlutter: 0.8,
    hoodFlutterRate: 0.9, // rad per tick
    crashCooldownTicks: 6, // analytics / trauma at most once per 100 ms
    crashTraumaDiv: 2_500_000,
    crashTraumaMax: 0.8,
  },
  fx: {
    // Spec start 60000 N would hit-stop on a 4 km/h bump (see damage.k note): ~75 km/h head-on.
    hitStopForce: 1_200_000,
    slowMoScale: 0.4,
    slowMoAirS: 0.6,
    slowMoDurS: 0.45,
    hitStopS: 0.06,
  },
  hoodOverlay: {
    height: 0.75, // element height as a fraction of the viewport (must match .hood-overlay)
    baseCover: 0.14, // screen fraction covered with the hood just loose
    openCover: 0.5, // extra cover when flapped fully open
    tiltDeg: 3,
    minDelta: 0.004,
  },
  smoke: {
    max: 160,
    perSecond: 26, // at full engine damage
    life: 1.8,
    size: 0.9,
    grow: 1.6,
    up: 1.4,
    spread: 0.5,
    alpha: 0.42,
    drag: 1.2,
    gravity: 0.6,
    color: 0x3a3442,
  },
  /** Crash dents (car/dents.ts). Visual only. */
  dents: {
    fromN: 150_000, // about 10 km/h into something solid
    fullN: 1_100_000,
    depthM: 0.15,
    maxM: 0.2, // a panel never moves further than this from where it was
    radiusM: 0.75,
    crumple: 0.22,
    scuff: 0.85, // how much of the dent loses its paint
    scuffDark: 0.5,
    scuffMin: 0.22,
    halfHeight: 0.4,
    cooldownTicks: 10,
    seed: 0xde47,
  },
  /** Tyre effects per kind of ground (fx/dust.ts). Numbers multiply the values in `particles`. */
  groundFx: {
    gravel: { a: 0xc58a68, b: 0x9a6248, perMetre: 0.55, perSlip: 6, minSlip: 0, size: 1, grow: 1, up: 1, spread: 1, life: 1, alpha: 1, glow: false, bitsA: 0x6b4a3a, bitsB: 0x3a261e, bitsPerMetre: 0.7, bitsPerSlip: 7, bitsSize: 0.09, bitsUp: 3.6, bitsSpread: 2.4, bitsCarry: 0.45, bitsLife: 0.8 },
    desert: { a: 0xe6a873, b: 0xc9764a, perMetre: 0.85, perSlip: 9, minSlip: 0, size: 1.25, grow: 1.35, up: 1.7, spread: 1.2, life: 1.3, alpha: 0.7, glow: false, bitsA: 0xf0c090, bitsB: 0xb8683a, bitsPerMetre: 1.1, bitsPerSlip: 11, bitsSize: 0.06, bitsUp: 4.2, bitsSpread: 3, bitsCarry: 0.4, bitsLife: 0.7 },
    ash: { a: 0x8e8288, b: 0x4e464c, perMetre: 0.8, perSlip: 9, minSlip: 0, size: 1.2, grow: 1.35, up: 1.6, spread: 1.2, life: 1.3, alpha: 0.75, glow: false, bitsA: 0xff9a4a, bitsB: 0x3a3238, bitsPerMetre: 0.8, bitsPerSlip: 9, bitsSize: 0.065, bitsUp: 4.2, bitsSpread: 3, bitsCarry: 0.4, bitsLife: 0.7 },
    redDust: { a: 0xdc9468, b: 0xa85a38, perMetre: 0.85, perSlip: 9, minSlip: 0, size: 1.25, grow: 1.4, up: 1.7, spread: 1.2, life: 1.4, alpha: 0.75, glow: false, bitsA: 0xe8b088, bitsB: 0x8a4428, bitsPerMetre: 0.9, bitsPerSlip: 9, bitsSize: 0.07, bitsUp: 4, bitsSpread: 2.8, bitsCarry: 0.4, bitsLife: 0.7 },
    snow: { a: 0xffffff, b: 0xc8d0ff, perMetre: 0.75, perSlip: 9, minSlip: 0, size: 0.95, grow: 1.15, up: 1.8, spread: 1.3, life: 1.1, alpha: 0.75, glow: true, bitsA: 0xffffff, bitsB: 0x9ab8ff, bitsPerMetre: 1, bitsPerSlip: 10, bitsSize: 0.075, bitsUp: 4, bitsSpread: 3.2, bitsCarry: 0.4, bitsLife: 0.9 },
    tarmac: { a: 0xd8d0e0, b: 0x8a8098, perMetre: 0.14, perSlip: 13, minSlip: 2, size: 1.15, grow: 1.5, up: 0.8, spread: 0.7, life: 1.2, alpha: 0.75, glow: true, bitsA: 0xffd27a, bitsB: 0xff6a1a, bitsPerMetre: 0, bitsPerSlip: 1.6, bitsSize: 0.05, bitsUp: 1.8, bitsSpread: 2.6, bitsCarry: 0.55, bitsLife: 0.35 },
    grass: { a: 0x8a6a48, b: 0x6a6a3a, perMetre: 0.5, perSlip: 6, minSlip: 0, size: 0.9, grow: 0.9, up: 1.1, spread: 1, life: 0.9, alpha: 0.9, glow: false, bitsA: 0x7a9a3a, bitsB: 0x4a2f1c, bitsPerMetre: 0.75, bitsPerSlip: 8, bitsSize: 0.1, bitsUp: 4.6, bitsSpread: 3, bitsCarry: 0.4, bitsLife: 0.95 },
    dirt: { a: 0x9a6a44, b: 0x6e4a30, perMetre: 0.6, perSlip: 7, minSlip: 0, size: 1, grow: 1, up: 1, spread: 1, life: 1, alpha: 0.95, glow: false, bitsA: 0x5a3a24, bitsB: 0x7a9a3a, bitsPerMetre: 0.75, bitsPerSlip: 8, bitsSize: 0.09, bitsUp: 3.8, bitsSpread: 2.6, bitsCarry: 0.42, bitsLife: 0.85 },
    loose: { a: 0xd8a47c, b: 0xa87456, perMetre: 0.85, perSlip: 8, minSlip: 0, size: 1.15, grow: 1.2, up: 1.3, spread: 1.2, life: 1.15, alpha: 1, glow: false, bitsA: 0x9a7a62, bitsB: 0x4a342a, bitsPerMetre: 1.6, bitsPerSlip: 14, bitsSize: 0.1, bitsUp: 4.4, bitsSpread: 3.2, bitsCarry: 0.45, bitsLife: 0.9 },
    ice: { a: 0xeaf4ff, b: 0xa8d0ff, perMetre: 0.2, perSlip: 6, minSlip: 0, size: 0.7, grow: 0.9, up: 1.2, spread: 1.1, life: 0.8, alpha: 0.6, glow: true, bitsA: 0xffffff, bitsB: 0x8ae0ff, bitsPerMetre: 0.5, bitsPerSlip: 9, bitsSize: 0.06, bitsUp: 3, bitsSpread: 3, bitsCarry: 0.5, bitsLife: 0.7 },
    /** Wet roads throw up spray instead of dust. */
    spray: { a: 0xd4deee, b: 0x9aa8c4, perMetre: 0.62, perSlip: 5, minSlip: 0, size: 0.95, grow: 1.6, up: 1.5, spread: 1.1, life: 0.55, alpha: 0.4, glow: false, bitsA: 0xc8d8f0, bitsB: 0x7a8cae, bitsPerMetre: 0.8, bitsPerSlip: 6, bitsSize: 0.045, bitsUp: 3.6, bitsSpread: 2.6, bitsCarry: 0.5, bitsLife: 0.5 },
    /** Through water: sheets of water. */
    splash: { a: 0xffffff, b: 0xb8dcf4, perMetre: 0.9, perSlip: 2, minSlip: 0, size: 1.15, grow: 1.8, up: 2.6, spread: 2, life: 0.5, alpha: 1, glow: false, bitsA: 0xffffff, bitsB: 0x9accec, bitsPerMetre: 1.6, bitsPerSlip: 4, bitsSize: 0.07, bitsUp: 6.4, bitsSpread: 2.6, bitsCarry: 0.62, bitsLife: 0.85 },
    /** Mud: hardly any dust, a lot of dark lumps thrown high. */
    mud: { a: 0x4a3426, b: 0x2e2018, perMetre: 0.12, perSlip: 1.6, minSlip: 0, size: 0.75, grow: 0.6, up: 1.3, spread: 0.9, life: 0.5, alpha: 0.9, glow: false, bitsA: 0x4a3222, bitsB: 0x241712, bitsPerMetre: 2.4, bitsPerSlip: 16, bitsSize: 0.14, bitsUp: 5.6, bitsSpread: 3.4, bitsCarry: 0.5, bitsLife: 1 },
    deepSnow: { a: 0xffffff, b: 0xdde4ff, perMetre: 1.2, perSlip: 11, minSlip: 0, size: 1.2, grow: 1.3, up: 2.4, spread: 1.5, life: 1.2, alpha: 0.6, glow: true, bitsA: 0xffffff, bitsB: 0xa8c4ff, bitsPerMetre: 0.9, bitsPerSlip: 8, bitsSize: 0.06, bitsUp: 5, bitsSpread: 3.6, bitsCarry: 0.4, bitsLife: 1 },
  },
  /** Things in the air (fx/ambience.ts). */
  ambience: {
    boxM: 46,
    boxHighM: 18,
    forest: { count: 220, a: 0xe89a3a, b: 0xc8502a, size: 0.13, alpha: 0.9, leaf: 1, wind: [0.9, -0.75, 0.5], sway: 0.6 },
    desert: { count: 520, a: 0xffc898, b: 0xe08a58, size: 0.05, alpha: 0.6, leaf: 0, wind: [7, -0.3, 3], sway: 0.2 },
    snow: { count: 1100, a: 0xffffff, b: 0xc8d4ff, size: 0.085, alpha: 0.85, leaf: 0, wind: [1, -2, 0.6], sway: 0.35 },
    /** Lands whose air is not that of their base land. */
    city: { count: 0, a: 0xffffff, b: 0xffffff, size: 0.05, alpha: 0, leaf: 0, wind: [1, 0, 0], sway: 0 },
    tunnel: { count: 170, a: 0xfff0d8, b: 0xb8c8ff, size: 0.045, alpha: 0.55, leaf: 0, wind: [0.4, -0.25, 0.3], sway: 0.5 },
    coast: { count: 90, a: 0xffffff, b: 0xffe0d0, size: 0.09, alpha: 0.8, leaf: 1, wind: [2.6, -0.4, 1.2], sway: 0.6 },
    volcano: { count: 420, a: 0xff9a4a, b: 0xb0a8b0, size: 0.06, alpha: 0.85, leaf: 0, wind: [1.4, 0.7, 0.6], sway: 0.5 },
    savanna: { count: 260, a: 0xffe0a0, b: 0xe0b060, size: 0.05, alpha: 0.6, leaf: 0, wind: [3.4, 0.1, 1.4], sway: 0.4 },
  },
  /** Weather (stage/weather.ts; drawn by render/weatherFx.ts). tint: colour the sky and the fog lean toward,
   *  `haze` = how much. sun / hemi: x the light. fog: [starts, ends] in metres (null: the biome's own, x
   *  far). wet: 0..1 mirror on the road. fall: what comes down. beam: how much the headlights show. */
  weather: {
    clear: { tint: 0xffffff, haze: 0, sun: 1, hemi: 1, fog: null, far: 1, wet: 0, beam: 0.12, clouds: 9, cloud: 0xff9a8a, stars: 0, aurora: 0, lightning: false, fall: null },
    rain: { tint: 0x5a6488, haze: 0.6, sun: 0.34, hemi: 0.95, fog: [30, 420], far: 1, wet: 1, beam: 0.55, clouds: 22, cloud: 0x4a4a68, stars: 0, aurora: 0, lightning: false, fall: { kind: 'rain', count: 1500, size: 0.95, speed: 17, wind: [3, 1.2], color: 0xb8ccec, alpha: 0.34 } },
    storm: { tint: 0x3a4268, haze: 0.72, sun: 0.16, hemi: 0.85, fog: [22, 330], far: 1, wet: 1, beam: 0.8, clouds: 26, cloud: 0x2c2c48, stars: 0, aurora: 0, lightning: true, fall: { kind: 'rain', count: 2400, size: 1.25, speed: 21, wind: [7.5, 3], color: 0xb8ccf4, alpha: 0.4 } },
    fog: { tint: 0xb0a4b8, haze: 0.86, sun: 0.42, hemi: 1.1, fog: [10, 235], far: 1, wet: 0.35, beam: 0.6, clouds: 0, cloud: 0xb0a4b8, stars: 0, aurora: 0, lightning: false, fall: null },
    snowfall: { tint: 0x8c92c8, haze: 0.42, sun: 0.55, hemi: 1.05, fog: [30, 480], far: 1, wet: 0, beam: 0.35, clouds: 16, cloud: 0x8a88b8, stars: 0, aurora: 0, lightning: false, fall: { kind: 'snow', count: 2600, size: 0.12, speed: 2.3, wind: [1.4, 0.8], color: 0xffffff, alpha: 0.9 } },
    blizzard: { tint: 0xa4b0dc, haze: 0.85, sun: 0.3, hemi: 1.05, fog: [8, 185], far: 1, wet: 0, beam: 0.85, clouds: 0, cloud: 0xa0a8d0, stars: 0, aurora: 0, lightning: false, fall: { kind: 'snow', count: 4200, size: 0.11, speed: 4.5, wind: [15, 7], color: 0xf2f6ff, alpha: 0.85 } },
    sandstorm: { tint: 0xd89458, haze: 0.8, sun: 0.5, hemi: 1.05, fog: [10, 240], far: 1, wet: 0, beam: 0.5, clouds: 0, cloud: 0xd89458, stars: 0, aurora: 0, lightning: false, fall: { kind: 'sand', count: 2600, size: 0.075, speed: 0.6, wind: [19, 6], color: 0xffd8a4, alpha: 0.6 } },
    ashfall: { tint: 0x8a8088, haze: 0.62, sun: 0.5, hemi: 1.1, fog: [16, 300], far: 1, wet: 0, beam: 0.5, clouds: 0, cloud: 0x7a7078, stars: 0, aurora: 0, lightning: false, fall: { kind: 'snow', count: 2600, size: 0.1, speed: 1.5, wind: [2.2, 1], color: 0x5a5258, alpha: 0.9 } },
    night: { tint: 0x1c2450, haze: 0.3, sun: 0.5, hemi: 0.95, fog: null, far: 1, wet: 0, beam: 0.6, clouds: 6, cloud: 0x3a3460, stars: 1, aurora: 0, lightning: false, fall: null },
    aurora: { tint: 0x102a58, haze: 0.35, sun: 0.45, hemi: 1, fog: null, far: 1, wet: 0, beam: 0.55, clouds: 0, cloud: 0x3a3460, stars: 1, aurora: 1, lightning: false, fall: { kind: 'snow', count: 420, size: 0.07, speed: 1.1, wind: [0.6, 0.4], color: 0xdfe8ff, alpha: 0.7 } },
  },
  weatherSound: { rain: 0.075, storm: 0.11, gale: 0.42, breeze: 0.1, thunder: 0.75 },
  weatherFx: {
    boxM: 44, // rain and snow live in a box this big round the camera
    boxHighM: 20,
    tunnelLight: 0.3, // daylight left inside a tunnel
    dustFog: [7, 112], // fog in a dust section
    dustColor: { forest: 0x9a7a62, desert: 0xc88a58, snow: 0xb8c0e0 },
    zoneInM: 26, // tunnels and dust come on over this distance
    lightningS: [6, 14], // between flashes
    flash: 1.5, // light added at the peak (one soft pulse, never a strobe)
    head: { intensity: 95, rangeM: 95, angle: 0.5, color: 0xffe2b4 },
    bloom: { threshold: 0.7, base: 0.22, dark: 0.75, radius: 1.35 },
    splash: { count: 460, perMetre: 16, maxPerS: 400, outMs: 6.5, upMs: 6, lifeS: 0.9, sizeM: 0.165, colors: [0xeef6ff, 0xcfe4f8, 0x9cc8ec, 0xdcecfc, 0x7ab0e0] },
    tailUpM: 0.25, // tail lamps above the middle of the car
    lampReachM: 120, // lamps this near shine on a wet road
    reflectM: 55, // the road mirrors what is about this far away
  },
  /** Racing line on the road (stage/raceLine.ts). */
  raceLine: {
    autoStages: ['forest-01', 'forest-05', 'forest-02'], // "AUTO" shows it on these
    gripUse: 0.86,
    halfWidthM: 0.95,
    liftM: 0.16,
    fromM: -5, // starts beside the car
    toM: 190,
    chevronM: 5,
    decel: 9,
    alpha: 0.9,
    go: 0x39ff9a,
    ease: 0xffd23a,
    stop: 0xff3a4a,
  },
  particles: {
    dustMax: 900,
    bitsMax: 420,
    glowMax: 320,
    dustPerMeter: 0.55, // particles per metre travelled per grounded wheel (rear wheels)
    dustPerSlip: 6, // extra particles per second per m/s of slip
    dustMinSpeed: 3,
    dustLife: 1.5,
    dustSize: 1.3,
    dustGrow: 2.4, // size growth per second
    dustUp: 1.1,
    dustSpread: 1.4,
    dustCarVelShare: 0.25,
    throwOut: 0.36, // share of a sliding tyre's sideways speed its dust and stones get
    dustAlpha: 0.36,
    dustRival: 0.27, // times as strong behind a rival: you have to see the car in it
    dustDrag: 1.6,
    dustGravity: -0.6,
    pointScale: 520, // gl_PointSize = size * pointScale / depth...
    pointScaleAt: 720, // ...in a picture this many pixels high (render/pointScale.ts)
    colors: {
      gravel: 0xc58a68,
      tarmac: 0x9a90a8,
      snow: 0xf2eeff,
      desertGravel: 0xe6a873,
    },
    tarmacDustMinSlip: 3.5, // tarmac only smokes when sliding
  },
  skid: {
    maxQuads: 4000,
    width: 0.24,
    minSlip: 2.2,
    slipForFull: 7,
    minSegment: 0.3,
    maxSegment: 4,
    lift: 0.03,
    color: 0x1a1222,
    snowColor: 0x8a86a8,
    /** Loose ground takes a mark from a rolling tyre too (x full strength at speed). */
    rut: { tarmac: 0, gravel: 0, loose: 0.26, ice: 0.1, dirt: 0.12, sand: 0.3, mud: 0.42, snow: 0.34 },
    mudColor: 0x24160f,
    sandColor: 0x8a5a34,
    maxAlpha: 0.55,
  },
  camera: {
    chaseDist: 6.6,
    chaseHeight: 2.25,
    // At speed the camera drops, closes in and widens: the road rushes past nearer the lens.
    chaseDistFast: 5.5,
    chaseHeightFast: 1.75,
    // Into the corner: radians of lead per radian the road bends ahead
    leadK: 0.34,
    leadMax: 0.3,
    leadDamp: 2.6,
    driftLook: 0.35, // more of the travel direction while sideways: the road stays in view at big angles
    driftBack: 0.7,
    airFromS: 0.18,
    airBack: 1.1,
    airUp: 0.7,
    airDown: 0.35,
    knockV: 5.5, // m/s at a full-strength hit
    knockSpring: 90,
    knockDamp: 7,
    knockMax: 0.55,
    accelPull: 0.07, // m further back per m/s^2 of acceleration (closer when braking)
    accelPullMax: 0.9,
    heightK: 9,
    velLook: 0.4, // share of the look direction taken from where the car is really going (drifts)
    turnRoll: 0.035, // rad of lean per rad/s of turning
    turnRollMax: 0.045,
    landingDip: 0.35, // m per unit of trauma
    fovMin: 60,
    fovMax: 88,
    fovSpeedRef: 60, // m/s at which FOV reaches fovMax
    posK: 6, // pos.lerp(target, 1 - exp(-posK * dt))
    lookK: 10,
    fovDamp: 4,
    fovEpsilon: 0.01,
    lookAhead: 2.5, // m in front of the car to look at
    lookHeight: 0.9,
    collisionPad: 0.3,
    swayMax: 0.05,
    swayK: 0.012, // m per (m/s^2) lateral acceleration
    swaySpring: 18,
    bumperOffset: { x: 2.2, y: 0.25 },
    incarFov: 72,
    bumperFov: 74,
    innerFovAdd: 12, // in-car / bumper views widen this much at full speed
    swayDamping: 8,
    teleportDistSq: 25,
  },
  cameraFx: {
    traumaDecay: 1.5, // per second
    landingTraumaDiv: 30000, // landing adds clamp(impact / div, 0, landingTraumaMax)
    landingTraumaMax: 0.6,
    reduceMotionShake: 0.2,
    shakeFreq: 38,
    shakeMaxOffset: 0.35, // m at trauma 1
    shakeMaxRoll: 0.05, // rad at trauma 1
  },
  analytics: { forceMediumN: 500_000, forceHeavyN: 1_200_000 },
  input: {
    steerRampUp: 14, // /s
    steerReturn: 12, // /s (the car itself smooths the steering: Vehicle.steerIn)
    deadzone: 0.15,
  },
  audio: {
    defaultVolume: 0.8,
    limiter: { thresholdDb: -9, ratio: 5 },
    echo: { gain: 0.16, seconds: 0.75 },
    engine: {
      gain: 0.62,
      onLow: 0.5, // pulling at idle speed, share of the level at the red line
      offLow: 0.36, // lifted: idle .. red line
      offHigh: 0.58,
      revLagS: 0.03,
      loadLagS: 0.025,
      shiftCutS: 0.09,
      shiftGain: 0.4,
    },
    gears: { gain: 0.07 },
    turbo: { gain: 0.12, dumpGain: 0.36 },
    backfire: { rpmMin: 0.55, chance: 0.4, chancePerEngineLevel: 0.1, gain: 0.7 },
    surface: { gravel: 0.42, tarmac: 0.26, snow: 0.36, speedForFull: 30 },
    wind: { gain: 0.34, fromMs: 16, fullMs: 70 },
    rival: { gain: 0.34, hearM: 45 },
    nitro: { gain: 0.42, startGain: 0.7 },
    crowd: { gain: 0.3 },
    skid: { loose: 0.55, squeal: 0.4, slipForFull: 8, minSlip: 2 },
    landing: { impactForFull: 14000, gain: 0.9 },
    crash: { minIntervalS: 0.1, minN: 120_000, mediumN: 500_000, heavyN: 1_200_000 }, // contact force (see damage.k)
    duckDrivingDb: -6,
    duckVoiceDb: -12,
  },
  garage: {
    zoom: [0.6, 1.25], // wheel / pinch, times the distance
    // Turntable preview (ui/garagePreview.ts)
    fov: 35,
    distance: 7.5,
    lookY: 0.55,
    startYaw: 0.9,
    pitch: 0.18,
    pitchMin: 0.02,
    pitchMax: 0.7,
    dragK: 0.006, // rad per px
    spinRadS: 0.35,
    resumeSpinS: 2.5,
    viewShift: 0.17, // fraction of the width the car is moved right
    tall: { below: 1.28, down: 0.15, back: 1.5 }, // narrow windows (width / height): the list is on top, the car under it and further away
  },
  /** The film before a race (camera/flyby.ts, game/intro.ts): the land from above, a part of the route, your car at the
   *  map's best sight, then the grid. */
  flyby: {
    wideS: 1.9,
    runS: 1.2,
    carS: 2.6,
    gridS: 1.9,
    stretchM: 120,
    // From this far before the car's place (or before the best part of the track), this many metres on
    wideFromM: -165,
    wideM: 86,
    // Height over the road at its start and end: under the sky, in a cave, in a tunnel
    wideOpen: [28, 8.5],
    wideCave: [8.4, 4.6],
    wideTunnel: [3.1, 1.9],
    wideLookM: 40, // looks past the car by this much, at what stands behind it
    glideFromM: -110,
    glideM: 62,
    glideLookM: 62,
    runFromM: -45,
    runM: 98, // ~80 m/s
    runUp: 1.5,
    runLookM: 26,
    bank: 0.42,
    bankMax: 0.38,
    gridAheadM: 7.5,
    gridSideM: 3.1,
    blend: 0.46, // last share of the grid shot: into the driving camera
    overM: 0.9,
    // Your car: how much of the free part of the screen it fills, and the camera's way in (m)
    carFill: 0.94,
    carHighest: 0.46,
    dollySide: 1.5,
    dollyBack: 2.2,
    dollyUp: 0.35,
  },
  /** Mystery box (ui/crateScene.ts). Looks only: prizes and odds are in `rewards`. */
  crate: {
    yaw: 0.5,
    tierOf: { small: 'common', big: 'rare', item: 'rare', upgrade: 'epic', jackpot: 'legendary' },
    shakeS: 1.75,
    beats: 3,
    tiers: {
      common: { label: 'COMMON', color: 0xffc060, extraS: 0, rays: 0.16, chips: 0.6 },
      rare: { label: 'RARE', color: 0x2de2e6, extraS: 0.1, rays: 0.24, chips: 0.8 },
      epic: { label: 'EPIC', color: 0xff5ac8, extraS: 0.3, rays: 0.32, chips: 1 },
      legendary: { label: 'LEGENDARY', color: 0xffd83a, extraS: 0.8, rays: 0.5, chips: 1 },
    },
  },
  /** Podium after a race (podium/ceremony.ts). */
  podium: {
    steps: [{ x: 0, h: 0.95 }, { x: -1.78, h: 0.62 }, { x: 1.78, h: 0.4 }], // 1st, 2nd, 3rd
    stepW: 1.7,
    stepD: 1.35,
    wallZ: -1.55,
    introS: 1.7, // third and second...
    winnerS: 2.6, // ...and the winner
    hopS: 0.42,
    wideS: 5.5, // wide shot before the results open by themselves
    /** Career: the podium wears the metal of the difficulty. */
    levels: {
      easy: { metal: '#c97a42', light: '#f0b184', dark: '#6e3818', beams: 1, beam: 0.07, confetti: 1, rays: 0, sparks: false },
      normal: { metal: '#c3cbdd', light: '#ffffff', dark: '#5d6784', beams: 1, beam: 0.09, confetti: 1.15, rays: 0, sparks: false },
      hard: { metal: '#ffc62e', light: '#fff0a8', dark: '#96600a', beams: 2, beam: 0.13, confetti: 1.7, rays: 14, sparks: true },
    },
  },
  /** Unlock screens (ui/revealScene.ts). */
  reveal: {
    lightS: 0.75, // the light comes on...
    textAfterS: 0.7, // ...then the name
    lampsFromS: 1.5, // secret car: its lamps, one after another...
    lampEveryS: 0.34,
    legendLightS: 4.4, // ...then everything
    spin: 0.22, // rad/s
    land: { metal: '#ff9a3d', light: '#ffe0a8' }, // a land's livery: the game's own dusk
  },
  /** The picture behind the main menu: the player's car on the road of the next race (home/homeView.ts). */
  homeView: {
    // Camera: this far from the car and this high above the road it stands on (m)
    distanceM: 10.6,
    highM: 1.5,
    noseDeg: 37, // the car's nose is turned this far out of the line to the camera
    steerDeg: 15,
    // Where the car stands in the free part of the screen (share of its width; of the screen's height)
    at: 0.47,
    fill: 0.5,
    highest: 0.4,
    below: 0.034,
    fov: [18, 58],
    // Light on the car comes from this far round to the left of the view, this high up
    lightDeg: 128,
    lightUpDeg: 34,
    sunSizeDeg: 4.6,
    fillLight: 1.5, // x the reflections on the paint
    key: 26, // high quality: the lamp that lights the car, in the dark
    // It breathes: metres, radians, seconds
    heave: 0.007,
    roll: 0.004,
    breathS: 3.1,
    revEveryS: [9, 16],
    revS: 1.5,
    steerS: 11,
    // The camera drifts by this much (m)
    drift: [0.34, 0.09],
    driftS: 17,
    follow: 2.6,
    dust: { max: 240, perS: 34, arriveS: 1.6, arrive: 80, life: 3.4, size: 0.62, grow: 0.5, back: 2.1, side: 0.42, up: 0.42, alpha: 0.4, light: 1.15, pale: 0.3, wet: 0.2, tarmac: 0.35 },
    fadeS: 0.7,
  },
  music: {
    // Procedural synthwave (fx/music.ts)
    crossfadeS: 1,
    trackGain: 0.32,
    tickMs: 50, // scheduler timer
    lookAheadS: 0.2,
    padGain: 0.05,
    padCutoff: 1400,
    bassGain: 0.16,
    bassCutoff: 520,
    arpGain: 0.045,
    arpCutoff: 2600,
    delayFeedback: 0.35,
    delayWet: 0.5,
    kickGain: 0.5,
    snareGain: 0.22,
    hatGain: 0.08,
  },
  voice: { rate: 1.25, volume: 1 },
  ghost: {
    sampleHz: 20,
    storageBudgetBytes: 700_000,
    // --- additions ---
    recordEveryTicks: 3, // 60 Hz physics / 3 = 20 Hz
    maxSeconds: 900, // recorder capacity (preallocated)
    opacity: 0.4,
  },
  pace: {
    cornerCurv: 0.0023, // |curvature| above this = corner (1/m)
    severityRadii: [27, 43, 66, 105, 180], // m: severity 1..5 below each, else 6 (flat out)
    minCornerM: 14, // shorter curvature blips are ignored
    longDeg: 105, // a bend that keeps turning this far is "long"...
    longM: 330, // ...or this long
    tightenBy: 1.35, // the second half this much sharper than the first (or the other way round)
    narrowLookM: 60,
    narrowDropM: 1,
    vertLookM: 45, // crest / jump flags look this far before the corner
    crestVcurv: 0.0055, // 1/m (negative vertical curvature)
    jumpVcurv: 0.02,
    leadS: 2.8, // show a note this many seconds ahead...
    leadSlowS: 1, // ...and this much longer for bends to brake for (severity 1-3)
    minLeadM: 70,
    keepAfterM: 4, // keep a note on screen just after its start
    maxVisible: 2,
  },
  stage: {
    sampleM: 1.5,
    headingMaxDeg: 35,
    segmentM: [40, 90],
    heightMaxM: 6,
    maxGrade: 0.12,
    heightSmoothM: 60, // hills are rounded over this much road each way
    jumpSmoothM: 24, // where the flat of a jump meets them
    controlPoints: [12, 30],
    clearanceM: 20, // centerline must not come within width + this of itself
    maxAttempts: 60,
    startStraightM: 150,
    finishStraightM: 130,
    spawnS: 6, // car spawn distance along the centerline
    spawnLift: 1.0, // chassis origin above the road surface at spawn
    startLineS: 14,
    courseBankK: 5.2, // written courses (course.ts): banking follows the bend...
    courseBankDeg: 6.5, // ...up to this
    courseGrade: 0.21, // and they may climb this steeply
    bankK: 26, // bank (rad) per curvature (1/m)
    maxBankDeg: 8,
    bankSmoothM: 60,
    curvSmoothM: 12,
    courseBlendM: 22, // the same for written courses
    widthBlendM: 70, // narrow sections ease in/out over this
    chunkM: 200, // road collider / surface chunk length
    shoulderM: 1.0, // sloped shoulder strip each side of the road
    shoulderDropM: 0.45,
    roadAboveTerrainM: 0.15,
    // Jumps: quadratic kicker up to the lip, then a gentle landing slope; base road flattened.
    jumpLipM: 30,
    jumpLandM: 75,
    jumpFlatBeforeM: 25,
    jumpFlatAfterM: 75,
    jumpMaxBaseGrade: 0.03,
    killBelowM: 12, // respawn if the car is this far under the lowest terrain point
  },
  /** Every stage is laid out at its drawing-board size and enlarged by this (stage/stages.ts). */
  stageScale: { length: 2.1, width: 2.1, height: 1.15, minWidthM: 16, minNarrowM: 13 },
  /** Alternative paths (stage/sideRoads.ts). */
  sideRoads: {
    widthM: 12,
    handle: 0.38, // how early a short cut turns off
    courseWidthM: 10,
    ramp: 0.5, // share of a loop used to swing out (and back)
    blendM: 24,
    clearGroundM: 0.07, // the ground stays at least this far below a path
    sinkM: 0.04, // under the main road where they overlap
    jumpMul: 0.85,
    minRadiusM: 185,
    courseMinRadiusM: 34, // on the written stages
    maxGrade: 0.15,
    maxOffM: 85,
    maxSkipM: 170,
    minIslandM: 9,
    clearOtherM: 34,
    signScale: 1.8,
    signM: 4.4, // the fork sign stands where the two roads are this far apart
  },
  /** Hidden finds (stage/eggs.ts). */
  eggs: { offM: 4.2, radiusM: 9.5, clearM: 7, scale: 1.15, coins: 150, allCoins: 1500 },
  /** Sponsor boards beside the road (stage/extrasVisual.ts), knocked flat by cars. */
  boards: { lenM: 4.6, heightM: 0.86, edgeM: 3.6, hitM: 1.3 },
  terrain: {
    cellM: 5,
    maxCells: 540, // per side; cell size grows for very large stages
    marginM: 120,
    noiseScaleM: 190,
    noiseAmpM: 16,
    noiseOctaves: 4,
    valleyBiasM: 3, // terrain sits slightly above the road far away (roads run in valleys)
    // Spec blend: smoothstep(w/2 + 2, w/2 + 12, d). Both edges are moved out by one cell diagonal
    // so a heightfield triangle spanning the road edge can never poke through the road.
    blendNearM: 2,
    blendFarM: 12,
    meshChunkCells: 48,
    baseSampleStepM: 24, // sparse road samples used for the far-field base height
    baseSoftM: 30, // IDW softening distance
    nearAmpMul: 0.25, // noise amplitude next to the road (ramps to 1 over rampM)
    rampM: 60,
    indexBinM: 16, // road spatial-hash bin size
  },
  /** The land beyond the track limit (stage/land.ts). */
  land: {
    riseM: 62, // hills grow over this distance
    insideShare: 0.22, // of their height inside a bend, where the road ahead should be seen
    open: [0.3, 0.62], // "inside" .. "outside" (0 = road all round)
    ridgeFullM: 330, // mountains reach full height this far from the road
    outerStepM: 20,
    outerRingsM: [-14, 0, 13, 30, 52, 80, 116, 162, 220, 292, 380, 490, 630],
  },
  trees: {
    poissonR: { forest: 7.5, desert: 22, snow: 9, city: 26, tunnel: 60, coast: 11, volcano: 30, savanna: 24 },
    clearRoadM: 8, // reject within road half-width + this
    corridorM: 98, // only scatter this far from the road (fog hides the rest)
    colliderFromEdgeM: 14, // trees nearer than this to the road edge get cylinder colliders
    trunkRadius: 0.35,
    trunkHeight: 2.2,
    scale: [0.8, 1.5],
    sinkM: 0.15, // trunks start slightly below the ground
    chunkM: 120, // one InstancedMesh per tree type per chunk of this size
    candidates: 24, // Bridson attempts per active point
    seedEveryM: 40, // Poisson seeds along both sides of the road
  },
  /** Bushes, stones and far woods (stage/flora.ts). */
  flora: {
    softFromM: 2.6, // soft plants from here beyond the road edge
    reachM: 58, // understory up to here
    everySamples: 6, // a pair of clump sites every 9 m
    clumps: [1, 3],
    farStepM: { forest: 10.5, desert: 26, snow: 12, city: 24, tunnel: 30, coast: 13, volcano: 30, savanna: 24 },
    farAreaM2: { forest: 190, desert: 1500, snow: 260, city: 1500, tunnel: 9000, coast: 420, volcano: 2600, savanna: 1100 }, // one far tree per this much ground
    farRings: 8,
    /** The strip between the road and the tape. */
    near: { everySamples: 2, fromM: 2.4, toM: 13.5, share: { forest: 0.85, desert: 0.36, snow: 0.2, city: 0.2, tunnel: 0.16, coast: 0.6, volcano: 0.16, savanna: 0.95 } },
    /** Rock formations (scale 1 = about 8 m across). */
    crag: { stepM: { forest: 58, desert: 44, snow: 54, city: 200, tunnel: 34, coast: 52, volcano: 38, savanna: 62 }, share: { forest: 0.32, desert: 0.5, snow: 0.34, city: 0, tunnel: 0.55, coast: 0.42, volcano: 0.62, savanna: 0.42 }, scale: [0.7, 1.7] },
    chunkM: 270,
    nearM: 125, // full models up to here from the camera, simple ones beyond
    lowM: 105, // understory is drawn up to here
    hystM: 12,
    sway: 0.011,
  },
  /** Rally dressing past the track limit (stage/events.ts); metres beyond the road edge. */
  /** Lamps, traffic lights and the like on the pavements of a town (stage/streets.ts): metres beyond the road edge; a car this near knocks them over. */
  streets: { light: 3.2, signalM: 1.7, lampM: 2, bitsM: [4.2, 11.5], binSamples: 10, fallS: 0.75, toppleS: 1.1, slideM: 4.5, treeM: 17.2, treeEveryM: 11, hitM: { lamp: 1.35, signal: 1.35, bin: 1.25, planter: 1.6, bollard: 1.05, bench: 1.7 } },
  /** The people who watch (stage/crowd.ts). */
  crowd: {
    size: [0.94, 1.06],
    kids: 0.08, // share of children
    /** What they do when a car comes; the rest stands and talks. */
    acts: { cheer: 0.3, clap: 0.2, film: 0.16, wave: 0.14, flag: 0.08, fold: 0.07 },
    nearM: 32, // full model up to here
    farM: 330, // no people beyond
    cheerM: 45, // heard from here
    wakeM: [16, 75], // fully awake, and where they begin to look up
    zone: { frontM: 16.2, rows: 3, rowM: 0.95, apartM: 0.78, fill: 0.8, lenM: [11, 21], least: 8, backM: 0.75, barrierM: 2.2 },
    /** Most fan zones per map besides start and finish. */
    zones: { forest: 6, desert: 5, snow: 5, city: 6, coast: 5, volcano: 3, savanna: 5, tunnel: 2 },
    vest: 0xf07818,
    skins: [0xe8b896, 0xf2cdb0, 0xc68a5e, 0x9a6440, 0x6a4028, 0x4e3020],
    hairs: [0x2a1c16, 0x4a3020, 0x7a5230, 0xb08a50, 0x1a1618, 0x8a8684],
    legs: [0x2e3a52, 0x3a4660, 0x2a2a30, 0x5a5448, 0x4a4038, 0x6e6654],
    accents: [0x9a342a, 0xc09038, 0x2f5580, 0xd8d0bc, 0x2e5f48, 0xb0582c, 0x2a2c34, 0x5c5c64, 0x7a6a50],
    /** Coats, share of each hat (the rest: none), share in short sleeves. */
    wear: {
      forest: { coats: [0x4a6a4a, 0xa8402e, 0x2f5a7a, 0xc89038, 0x6a5a4a, 0x38404e, 0xd8d0c0, 0x7a3a52], hats: { cap: 0.3, beanie: 0.2 }, bare: 0.15 },
      desert: { coats: [0xe8dcc0, 0xc86a3a, 0x4a7a8a, 0xd8b060, 0xf0ece0, 0x8a4a3a, 0x6a7a5a], hats: { cap: 0.35, sun: 0.35 }, bare: 0.7 },
      snow: { coats: [0xc8382e, 0x2a5a9a, 0xe8a028, 0x2a3a4a, 0x3a8a7a, 0xe8e4da, 0x6a3a7a, 0xd8602a], hats: { beanie: 0.72, hood: 0.15 }, bare: 0 },
      city: { coats: [0x2e3440, 0x4a5a74, 0xb83e34, 0xd8d4cc, 0x8a6a4a, 0x3a6a6a, 0xc8943a, 0x6a4a6a], hats: { cap: 0.25, beanie: 0.15 }, bare: 0.2 },
      tunnel: { coats: [0x3a4a5a, 0x6a5a4a, 0xa8522e, 0x4a5a4a, 0x8a8478, 0x2e3440], hats: { helmet: 0.85 }, bare: 0.1 },
      coast: { coats: [0xf0ece0, 0x3a8a9a, 0xe8785a, 0xe8c050, 0x4a6a9a, 0xd8e0e0, 0xc84a5a], hats: { cap: 0.3, sun: 0.3 }, bare: 0.75 },
      volcano: { coats: [0x3a3a42, 0xa83a2a, 0x5a5a66, 0xd88a2a, 0x2e4a5a, 0xc8c0b4], hats: { cap: 0.2, helmet: 0.4 }, bare: 0.1 },
      savanna: { coats: [0xe0cfa0, 0xb85a34, 0x6a7a4a, 0xf0e8d4, 0x3a6a7a, 0xd8a040], hats: { cap: 0.3, sun: 0.45 }, bare: 0.7 },
    },
  },
  events: { gantryM: 17, standM: 21.5, standLen: 15, flagsM: 17.6, railM: 16.9, fenceM: 18, wireM: 23, wireEveryM: 34, gapM: 95 },
  barriers: {
    // Straw bales (soft-looking barrier): boxes stacked along the road edge.
    baleLen: 1.3,
    baleH: 0.6,
    baleDepth: 0.7,
    rows: 2,
    offsetM: 1.5, // from the road edge to the bale centre
    taperM: 8,
    taperOutM: 2.2,
  },
  /** Bridges, tunnels, water, boulders, villages (stage/features.ts). */
  features: {
    rail: { offM: 0.35, heightM: 1.05, beforeM: 14, taperOutM: 3.6 },
    bridge: { depthM: { forest: 6.5, desert: 7.5, snow: 13 }, bankM: 15, reachM: 74, waterM: 1.1 },
    wade: { depthM: 0.9, bankM: 9, reachM: 52, waterM: 0.2, drag: 0.55, liftMs: 9 }, // drag: 1/s at full depth, from this speed on
    tunnel: { wallM: 0.5, wingM: 16, flareM: 4.2, moundM: 13, highM: 6.6, lampEveryM: 15 },
    boulder: { halfM: [0.95, 1.35], offM: 0.9 },
    village: { everyM: [15, 24], halfM: [3.6, 6.2], floorM: 3.1, offM: [6.5, 9.5], lampEveryM: 26, lampOffM: 3.4 },
    /** Arrow boards on the outside of bends to brake for (pace-note severity up to this). */
    chevrons: { maxSeverity: 3, everyM: 9, edgeM: 2.6, lenM: 2.3, heightM: 1.05, liftM: 0.55 },
  },
  rockWalls: {
    spacingM: 2.4,
    lenM: 2.9, // boulders overlap a little so the wall has no gaps
    depthM: [1.6, 2.6],
    heightM: [2.2, 4.2],
    offsetM: 1.8, // from the road edge to the wall face
    taperM: 10, // wall ends ease out over this length...
    taperOutM: 2.5, // ...by this much
    sinkM: 0.4,
    yawJitter: 0.25,
    seedSalt: 0x70c4,
  },
  gates: {
    spacingM: 620,
    clearM: 12, // from the ends of alternative paths
    leastM: 110, // two checkpoints are never closer than this
    courseSpacingM: 270, // on the written, slower stages
    min: 3,
    max: 10,
    sensorHalfX: 1.2,
    sensorHalfY: 4,
    sensorMarginM: 14, // beyond the road edge each side (the whole width inside the track limits)
    respawnLift: 1.0, // stored gate pose above the road (the vehicle adds handling.respawnLift)
    /** See-through light gates (stage/gateVisual.ts): no colliders at all. */
    ghost: { edgeM: 1.4, heightM: 4.4, next: 0x2de2e6, start: 0xffb04a, finish: 0xffe27a, passed: 0x39ff9a, faint: 0.3, flashS: 0.6, nearFade: [2, 9], farFade: [240, 420] },
  },
  /** Stage colours per biome (two-tone low-poly, dusk-lit). Visual only. */
  stageLook: {
    forest: { low: 0x2f4a3a, high: 0x55703f, verge: 0x7a5238, noiseMix: 0.35, crownA: 0x2c5a3f, crownB: 0x4f7a3a, trunk: 0x5a3a2a, rock: 0x6a6070, snowCap: 0xf0f0ff },
    desert: { low: 0xb8643f, high: 0xd89a5e, verge: 0xc98a5a, noiseMix: 0.4, crownA: 0x4a7a4a, crownB: 0x8a4a3a, trunk: 0x6a4a2a, rock: 0x8a4a3a, snowCap: 0xf0f0ff },
    snow: { low: 0xc8d0f0, high: 0xeef0ff, verge: 0x9a9ab8, noiseMix: 0.25, crownA: 0x24464a, crownB: 0x6a6a8a, trunk: 0x4a3a3a, rock: 0x6a6a8a, snowCap: 0xf4f6ff },
    road: {
      gravel: { base: 0xb88a5a, track: 0x8f6644, speck: 0xd8b080 },
      tarmac: { base: 0x4a4458, track: 0x3a3548, speck: 0x6a6478 },
      snow: { base: 0xdfe4f8, track: 0xb8c0e0, speck: 0xffffff },
      loose: { base: 0xc8a07a, track: 0xa88260, speck: 0x7a5a42 },
      ice: { base: 0xb4d4ee, track: 0x92bcdc, speck: 0xf4fbff },
      dirt: { base: 0x94643c, track: 0x6e4628, speck: 0xb4885a },
      sand: { base: 0xe8b878, track: 0xc8935a, speck: 0xffe0a8 },
      mud: { base: 0x9a8672, track: 0x64544a, speck: 0xcdb89c },
    },
    /** Lands whose roads are made of something else: ash and basalt grit, red earth. */
    roadOf: {
      volcano: { gravel: { base: 0xb4a6ac, track: 0x8a7c84, speck: 0xd4c8cc }, loose: { base: 0xb0a2a8, track: 0x84767e, speck: 0xd0c4c8 }, dirt: { base: 0xb8aeaa, track: 0x8e8482, speck: 0xd8d0cc }, tarmac: { base: 0x827a86, track: 0x6a626e, speck: 0x9c949e } },
      tunnel: { gravel: { base: 0x93867a, track: 0x71655b, speck: 0xb2a698 }, loose: { base: 0x8f8276, track: 0x6d6157, speck: 0xaea294 }, dirt: { base: 0x8a7a6c, track: 0x68594d, speck: 0xa89888 } },
      savanna: { gravel: { base: 0xc69468, track: 0xa06e4a, speck: 0xe6bc92 }, dirt: { base: 0xb46a48, track: 0x8a4a30, speck: 0xd69470 }, loose: { base: 0xcca078, track: 0xa87c58, speck: 0xecc8a0 } },
    } as Partial<Record<string, Partial<Record<string, { base: number; track: number; speck: number }>>>>,
    /** Alternative paths: a shade apart from the main road. */
    sideTint: { loose: 0xe0c8b0, ice: 0xd8ecff, gravel: 0xd8b8a0, tarmac: 0xd0c8d8, snow: 0xc4ccec, dirt: 0xf0d0b0, sand: 0xffe8cc, mud: 0xffffff },
    shoulderShade: 0.62, // vertex colour at the outer shoulder edge
    roadTexPx: [64, 256],
    /** Asphalt with painted lines, in the lands that have real roads. */
    street: { city: { base: 0x5f5f66, track: 0x525259, speck: 0x77777e, line: 0xe8e4dc, mid: 0xf0c468 }, tunnel: { base: 0x77787f, track: 0x66676e, speck: 0x919299, line: 0xf0ead0, mid: 0xffc060 }, coast: { base: 0x6c6b70, track: 0x5d5c62, speck: 0x87868c, line: 0xf4f0e4, mid: 0xffd070 } },
    bale: 0xe0b85a,
    /** How far small things are drawn (m), by the beginning of their names. */
    farM: { posts: 200, tufts: 110, boards: 300, chevrons: 320, boundary: 380, street_lamp: 460, street_signal: 340, street_: 150, zebras: 400, tracks: 200, hang: 300, gems: 340, frames: 420, sign_frames: 420, events: 460 },
  },
  tutorial: {
    steerAtM: 275, // step 2 trigger (first gentle bend)
    noteLeadM: 130, // step 3: ~2.5 s before the first note at tutorial speed
    jumpLeadM: 130,
    jumpPassM: 110,
    hairpinLeadM: 140,
    barrierLeadM: 60,
    cornerPassM: 110, // "corner passed" this far after a note starts
    driveKmh: 10,
    steerMin: 0.2,
    steerS: 0.5,
    airborneS: 0.15, // airtime that counts as "in the air" for step 4
    weakHoodHealth: 58, // hood health in the soft-barrier zone (a light hit makes it hang)
    fadeS: 0.6,
  },
  medals: {
    goldMul: 1.05,
    silverMul: 1.15,
    bronzeMul: 1.3,
    /** Written stages: there is more to get wrong. */
    course: { goldMul: 1.07, silverMul: 1.22, bronzeMul: 1.6 },
    guaranteedBronzeMs: 3_600_000, // tutorial: every finish earns bronze
  },
  /** Career results: the next race starts by itself after this, unless you touch anything. */
  autoNextS: 12,
  race: {
    countdownS: 3,
    splitShowS: 2,
    finishCoastS: 1.2, // car keeps rolling (brakes on) after the finish line
    finishBrake: 0.5, // brake applied automatically after the finish line
    finishStopSpeed: 1.5, // below this (m/s) the handbrake holds the car instead (no reversing)
    fallThroughM: 3, // safety net: respawn if the chassis is this far under the terrain
    offTrackM: 40, // rivals, and the player after the finish: respawn when this far beyond the road edge
    aiStuckS: 2.5, // AI only: respawn after this long nearly stopped (section 13.6)
    aiStuckSpeed: 1.0,
    wedgedS: 3.2, // the player: gas or reverse held this long...
    wedgedM: 5, // ...without getting this far: back to the checkpoint
  },
  minimap: { w: 190, h: 176, barH: 22, hz: 24, metresPerPx: 0.85, speedMetresPerPx: 0.6, aheadM: 700, tightCurv: 0.0042, easyCurv: 0.0025 },
  hud: {
    speedShown: 1.2, // the speedometer (and everything that talks about speed) reads this much more than the car does
    tachoSteps: 64, // tacho arc redraws only when the step changes
  },
  ai: {
    racePace: 1.05, // rivals have the player's Easy grip (see easy) and use this much of it on top
    // Speed profile (section 13.6) and simple driver; tiers are used from phase 6.
    gripUse: [0.8, 0.86, 0.91, 0.95, 0.985],
    gravity: 9.81,
    brakeUse: 0.92, // share of the brakes a plan counts on
    steerGrip: 1.45, // front tyre friction assumed when turning a wanted wheel angle into steering
    profileMu: 1.05, // effective lateral mu of a stock car on gravel (calibrated by probe)
    lateUse: 0.85, // how much of a heavy car's delay (DriveTune.heftS) he steers ahead of
    transferUse: 0.4, // how much of a car's weight transfer (DriveTune) he expects in a bend...
    pushUse: 0.2, // ...and of its habit of running wide
    speedGripUse: 1.4, // share of the extra grip at speed (easy.speedGrip) a plan counts on
    capUse: 0.75, // of the hardest cornering an Easy car can do (easy.maxG)
    course: { at: 1.06, capUse: 0.6, power: 2.4, brakePower: 1.5, most: 0.84 }, // written stages: share of maxG at gripUse `at`, and how fast it grows with it
    lineMarginM: 2, // the racing line stays this far inside the road edge
    flatPace: 0.3, // a beginner of a rival (pace below 0.95) does not quite keep his foot down: share of what is missing
    noLimitMs: 200, // speed plans hold bends and braking points only: the car itself sets the top speed
    accelLimit: 7, // m/s^2 forward pass
    lookAheadK: 0.25,
    lookAheadMin: 6,
    pid: { kp: 0.5, ki: 0.05, kd: 0.02, iClamp: 1 },
    minSpeed: 6,
    insideFrac: 0.4, // racing line: up to 40% of half-width toward the inside
    fullInsideCurv: 0.0042, // curvature (1/m) at which the full inside offset is used
    lineSmoothM: 70,
    brakeLookS: 0.35, // target speed is read this far ahead (reaction)
    sampleM: 1.5,
    // --- phase 6: personalities, mistakes, traction control ---
    brakeMulBase: 0.9, // braking decel = mu g (brakeMulBase + (1 - base) * aggression)
    lateZoneM: 120, // "brake late" mistake: braking zone length affected
    minBrakeLookS: 0.15,
    reactionLookMul: 0.5, // look-ahead shortened by reactionDelayS * this
    tcSlipStart: 3, // m/s of driven-wheel slip where traction control starts cutting throttle
    tcSlipRange: 5,
    tcMinThrottle: 0.25,
    offLineStartM: 2, // cross-track error where the driver starts slowing down
    offLineRangeM: 5,
    offLineSlow: 0.35, // max target-speed cut when far off the line
  },
  /** When a rival burns nitro (game/ai/craft.ts). Tank shares; s; m. */
  craft: {
    leastTank: 0.14,
    needS: 1.2, // free road before he starts...
    keepS: 0.3, // ...and stops
    gain: [1.13, 1.0], // the road has to allow this much more than he drives now: to start, to go on
    pauseS: 1.1, // between two bursts
    full: 0.94, // no special reason: when it would only overflow
    launchS: [0.5, 5],
    exitBelow: 0.8, // slower than this share of the top speed: out of a corner
    exitFreeS: 2,
    exit: 0.4,
    attackM: 48,
    attack: 0.36,
    defendM: 16,
    defend: 0.5,
    chaseM: 60,
    chase: 0.5,
    saving: 0.985,
    lastM: 520,
    eager: 0.24,
    saveUntil: 0.55, // Greta keeps hers until this share of the race
  },
  /** Rivals that drift (game/ai/driftPilot.ts). */
  aiDrift: {
    usualDeg: 44, // the angle the numbers below were set for...
    minScrub: 0.35, // ...and a car whose slides are far shallower than that is driven round on its tyres
    enterR: 72, // a bend begins and ends at this radius (m)
    maxR: 48, // mean radius of a bend worth a slide
    angleDeg: 50, // and how far it turns
    share: 0.92, // of the slide's full pull that he plans with
    entry: 1.2, // comes in this much faster than the slide holds
    tooFast: 1.5,
    tooFastNew: 1.24, // the newer cars: anything faster is taken on the tyres
    brakeUse: 0.9,
    leadS: 0.16, // flicks this long before the bend
    flickTicks: 14,
    lineM: 2.8,
    lostM: 6.5,
    aimM: 9,
    aimS: 0.62,
    outShare: 0.5, // needs less pull than this: slide over
    holdSteer: 0.17,
    liftShare: 1.12,
    liftGas: 0.55,
    maxS: 7,
    kickWorthS: 0.35,
    maxCostS: 0.6,
  },
  /** Coins, prices, rating (section 13.4). */
  economy: {
    finishCoins: 50,
    firstFinishCoins: 160, // once per stage (x tierMul): the first new car comes after 2-4 races
    medalBonus: { none: 0, bronze: 25, silver: 50, gold: 100, author: 150 },
    leadCoinsPerS: 2, // per second in 1st place (x tierMul) ...
    leadCoinsMax: 60, // ... up to this
    cleanCoins: 40, // no crash and no respawn (x tierMul)
    cleanMaxHitN: 450_000, // rubbing and small taps (< ~28 km/h into a wall) are not a crash
    placeCoins: [80, 50, 30], // Career, racing the pack: 1st, 2nd, 3rd (x tierMul)
    tierMul: [1, 2, 3],
    upgradeBase: 250,
    upgradeGrowth: 1.45,
    powerPartMul: 1.5, // engine + turbo cost more
    ratingClasses: [
      { cls: 'D', below: 110 },
      { cls: 'C', below: 125 },
      { cls: 'B', below: 140 },
      { cls: 'A', below: 155 },
    ],
    topClass: 'S',
    rewardedCoinMul: 2, // finish screen "2x coins"
    challengeWinCoins: [80, 140, 220, 320, 450], // per tier
    dailyRecordCoins: 60,
    dailyRallyCoins: 150,
    maxCoins: 1_000_000_000,
  },
  /** Daily goals and mystery box (game/rewards.ts). Weights add up to 100: shown to the player. */
  rewards: {
    goalCoins: [60, 90, 140], // easy, medium, hard
    smallCoins: [80, 200],
    bigCoins: 350,
    jackpotCoins: 1500,
    maxFreeLevel: 4, // free upgrades stop here; the top level is always bought
    shakeS: 0.95,
    odds: [
      { prize: 'small', weight: 42, label: '80-200 coins' },
      { prize: 'big', weight: 18, label: '350 coins' },
      { prize: 'item', weight: 25, label: 'Paint, rims, decal or body part' },
      { prize: 'upgrade', weight: 12, label: 'Free car upgrade' },
      { prize: 'jackpot', weight: 3, label: 'Jackpot: 1,500 coins' },
    ],
  },
  /** Progression gates (section 21). See NOTES "Progression" for how medals/golds count. */
  unlocks: {
    medalPoints: { none: 0, bronze: 1, silver: 2, gold: 3, author: 4 },
  },
  shop: {
    featuredCount: 4,
    featuredDiscount: 0.2,
    adTiers: [
      { upTo: 400, ads: 1 },
      { upTo: 800, ads: 2 },
      { upTo: 1500, ads: 3 },
    ],
    maxAds: 3,
    maxDecals: 3, // decal slots: hood, doors, rear quarter (car/carDecor.ts)
  },
  daily: {
    rallyStages: 3,
    freeRepairs: 1,
    adRepairs: 1,
    lengthM: [1900, 2500],
    rallyLengthM: [1600, 2100],
    /** Medal times of a stage nobody has driven: a car that corners, accelerates and brakes like this (m/s^2)
     *  drives the centre line; times mul = 1.045 x the quickest rival, within 5% (24 daily stages). */
    estimate: { lat: 24, accel: 6, brake: 8, vmax: 62, mul: 0.97 },
  },
  /** Two cars touching: they slide off each other, and at speed a side swipe is a shove, not a launch. */
  carHit: {
    nearM: 7, // between the centres
    sideMs: 1.3, // m/s sideways a hit may add per tick
    alongMs: 2.2, // and along the car
    upMs: 1.2, // riding up on another car
    spin: 0.5, // rad/s per tick
  },
  /** Overtaking and spacing in a pack (game/ai/pack.ts). */
  pack: {
    edgeM: 1.1, // keep the car centre this far inside the road edge
    clearM: 2.4, // side-by-side distance between car centres
    bodyM: 1.75,
    besideM: 4.6,
    pushK: 0.8,
    lookM: 9, // start moving over this far behind a car (+ closing speed x lookS)
    lookS: 1.6,
    followM: 10,
    easeOff: 0.92,
    minCap: 5,
    shiftRate: 1.9, // m/s sideways
    tightCurv: 0.0045, // 1/m: a full "tight corner" on the flat-out stages...
    courseTightCurv: 0.024, // ...and on the written ones
    noPassTight: 0.6,
    yieldMul: 0.93, // outside car slows to this share of the other's speed
    outsideHold: 0.75, // how much a tight corner cancels a move to the outside
    curvLookS: 1.6,
    stuckS: 3, // less than stuckM of progress in this time: put back on the road
    stuckM: 7,
    defendM: [6, 36], // covers the line of a player this close behind...
    defendMax: 1.5, // ...by moving over at most this far (m, x aggression)
    nitroFightM: 55, // closer to the player than this: nitro is used sooner
    rubberFreeM: 30,
    rubberFullM: 160,
    rubberSlow: 0.09,
    rubberFast: 0.07,
  },
  /** Catch-up: whoever is behind the leader (player or rival) gets more engine, nobody is moved. */
  catchUp: { freeM: 25, fullM: 230, rise: 0.7, fall: 1.4, engineAdd: 0.3, vmaxAdd: 0.1, nitroRefill: 1.8 },
  /** Career difficulty (game/difficulty.ts). The player's car is never touched: `level` is what the rivals' cars are
   *  worth against his own (model + upgrades), slowest to quickest driver; `shape` how far a car's strong and weak
   *  points go; `topShare` of the difference goes into the top speed, the rest into the other four numbers (at 300 km/h
   *  five per cent more top speed would be a wall nobody can drive through); `pace` how much of his car each driver uses (his skill), slowest to quickest, + perTier per star tier. */
  difficulty: {
    topShare: 0.25,
    /** The best rival's time over the race's author time that each level aims for. The pace per race that gets there is
     *  in game/paceTable.ts (`npm run probe -- balance`). */
    target: { easy: 1.13, normal: 1.04, hard: 0.99 },
    easy: { level: [0.95, 0.98], shape: 0.3, pace: [0.72, 0.85], perTier: 0.015 },
    normal: { level: [0.97, 1.03], shape: 1, pace: [0.85, 0.96], perTier: 0.02 },
    hard: { level: [1.05, 1.1], shape: 0.3, pace: [0.94, 1.02], perTier: 0.012 },
    /** Strong and weak points of a car (sum 0: the overall level stays what it is). */
    profiles: {
      accel: { accel: 0.035, top: -0.028, handling: -0.012, brakes: -0.012, traction: 0.017 },
      speed: { accel: -0.012, top: 0.03, handling: -0.012, brakes: 0.004, traction: -0.01 },
      corners: { accel: -0.022, top: -0.022, handling: 0.03, brakes: 0.024, traction: -0.01 },
      grip: { accel: 0.004, top: -0.026, handling: 0.012, brakes: -0.024, traction: 0.034 },
      allround: { accel: 0, top: 0, handling: 0, brakes: 0, traction: 0 },
    },
  },
  /** Career rewards (game/career.ts). Each is handed over once. */
  career: {
    hardWinCoins: [300, 450, 600], // first Hard win of a race, by its tier
    /** Hard wins in total. */
    milestones: [
      { wins: 3, coins: 0, item: 'decal-laurel' },
      { wins: 6, coins: 1500, item: '' },
      { wins: 9, coins: 0, item: 'rim-turbine' },
      { wins: 12, coins: 3000, item: '' },
      { wins: 15, coins: 0, item: 'finish-flip' },
      { wins: 25, coins: 5000, item: '' },
      { wins: 40, coins: 8000, item: '' },
      { wins: 60, coins: 12000, item: '' },
    ],
    landHardCoins: 1000, // every race of a land won on Hard; with it a second design of that land
    liveryInstead: 1200, // all designs of a pool owned already
    legendItem: 'rim-legend',
    tryHarderS: 4, // won by this much: the results call it too easy
    tryEasierS: 5, // this far behind: they offer the difficulty below
  },
  /** Grids (game/field.ts). */
  field: {
    career: { high: 5, low: 3 }, // rivals on a Career stage, by quality
    challengeCars: [4, 5, 6, 6, 8], // cars on the grid per tier, player included
    challengeLowMax: 5,
    fillerPace: [0.85, 0.95], // of the tier's own pace
    maxGripUse: 1.24, // beyond this they start to run off the road
    /** Cars of the rivals against the player's own (engine, top speed, grip, brakes). */
    levels: { above: [1.03, 1.02], below: [0.985, 0.975] },
    drift: [0.4, 0.9], // share of the tight bends a filler slides through
    rowM: 7,
  },
  /** Rivals who remember (game/grudge.ts). */
  grudge: {
    gridHigh: 3, // how many of them are on one grid (of 5 rivals)...
    gridLow: 2, // ...and on the small grid (of 3)
    heatMin: -3,
    heatMax: 5,
    respectAt: -2,
    revengeAt: 3,
    hitHeat: 1, // per hard knock (at most two count)
    stealHeat: 2,
    pacePerHeat: 0.012,
    duelBeats: 3, // finishes ahead of one of them until they want a duel
    duelAgainBeats: 5,
    duelHeat: 4,
    duelPace: 0.03,
    duelCoins: 300,
    knockN: 260_000, // contact force of a hard knock
    knockM: 5.4,
    knockGapS: 2.5,
    stealS: 9, // passed for the win this close to the end
    leanM: 1.1, // out for revenge: moves this far toward you alongside...
    leanS: 1.1, // ...for this long...
    leanEveryS: 4.5, // ...this often
    leanReachM: 6,
    // Juno: tucks in behind you this far back, for this long, then goes for it
    slingM: [6, 28],
    slingTowS: 3.2,
    slingGoS: 3.4,
    slingGo: 1.07,
    slingWait: [0.94, 0.84], // in front of you, just ahead .. slingWaitM away, until this much of the race is done
    slingWaitM: 90,
    slingWaitUntil: 0.8,
    // Greta: pace at the start and at the end of the race
    lateFrom: 0.955,
    lateTo: 1.06,
  },
  /** When rivals speak during a race (session.ts `watchRivals`): seconds of quiet before a pass, a chase or small talk is
   *  worth a word, and how near they have to be. A hit is always answered. */
  talk: { fromS: 6, passQuietS: 5, chatQuietS: 11, banterS: 21, chaseM: [4, 17], chaseS: 4, chaseEveryS: 34, clockEveryS: 30, hearM: 85, endFrom: 0.9, endM: 50 },
  /** Rivals on the alternative paths (game/ai/opponent.ts). */
  rivalPaths: { fox: 0.85, others: 0.12, enterM: 8, leaveM: 6, lostM: 9, lostDot: 0.45, latAcc: 21, backLat: 1.1, backLookM: 90, brake: 8, lookS: 0.3, speed: [20, 72] },
  /** Names over the cars. */
  nameTags: { nearM: 5, farM: 62, liftM: 1.45 },
  /** Slipstream: tuck in behind a rival for a tow. */
  draft: { minM: 3.5, maxM: 34, widthM: 2, minSpeed: 17, rise: 1.6, fall: 2.5, dragCut: 0.85, engineAdd: 0.14, vmaxAdd: 0.05 },
  /** The slipstream and the catch-up boost you can see (fx/slipstream.ts). Looks, camera and sound only. */
  draftFx: {
    lines: 46, veils: 9, own: 44, motes: 96, // between the cars: threads, soft bands; along the player's car; specks
    leastDensity: 0.45,
    lengthM: [3.2, 7.5],
    widthM: 0.062, // half, with its soft edge; the thread inside is a fifth of it
    alpha: 0.8,
    solid: 0.48, // how solid all of the air is: 1 = the first version, lower = you see more through it
    cool: 0x3fdcec, teal: 0x22c7b8, hot: 0xe6fdff,
    onSnow: { cool: 0x16bfe0, teal: 0x10aeb4, hot: 0xbdf6ff }, // deeper: it is seen against white
    paint: { day: 0.62, snow: 0.82, night: 0.4 }, // 1 = covers like paint, 0 = only adds light
    liftM: 0.18, behindM: 5.2, // it closes this far behind the middle of the player's car
    flow: [0.3, 0.72], // speed of the air, x the car's speed: faint start .. full tow
    farLess: 0.35, // fainter by this much at the far end of the tow
    hintM: 46, hintWideM: 6.5, hint: 0.62, hintDense: 0.5, hintReach: 0.55, // a car this near shows the start of its stream
    hintInS: 0.7, inS: 0.85, outS: 0.75, // seconds to come and to go
    ownShare: 0.72, hintOwn: 0.26,
    stayS: 0.3, glide: 9, // with one car this long before it changes to another, then over to it (1/s)
    leastM: 4.5,
    bendMax: 0.02, bendDamp: 7,
    // Catch-up boost: a wave of air over the car, faster and brighter for a moment
    boostFrom: 0.12, // of the boost: from here the HUD says so
    boostRestS: 2.5, // off for this long before it counts as a new one
    boostUpS: 0.08, boostS: 1.5, waveS: 0.5, boostFlow: 34, boostStays: 0.2,
    camera: { towIn: 0.35, towFov: 1.2, kickFov: 4.5, kickBack: 0.45, kickShake: 0.22 }, // m, degrees
    sound: { gain: 0.2, rate: [0.5, 0.74], kick: 0.5 },
  },
  /** Sense of speed. */
  speedFx: {
    fromMs: 16, // effects start here...
    fullMs: 60, // ...and are full here
    streaks: { count: 150, boxM: 44, boxHighM: 16, widthM: 0.012, stretchS: 0.075, alpha: 0.4, damp: 4, color: 0xffe2c4 },
    blur: { samples: 8, clearRadius: 0.42, length: 0.13, darken: 0.12, centreY: 0.55, max: 0.35 },
    shake: { pos: 0.022, rot: 0.0042, roughPos: 0.03, roughRot: 0.0045, hz: 13 },
    flame: { max: 260, nitroRate: 55, size: 0.5, life: 0.13, minRpm: 0.72, chance: 0.6, jet: { lengthM: 2.3, radiusM: 0.2 } },
    passM: 5.5, // a rival passing this close whooshes
    passMinRel: 3,
  },
  /** Track limits (stage/boundary.ts): cross the tape and you go back to the last checkpoint. */
  boundary: {
    edgeM: 14, // the line runs this far beyond the road edge
    resetM: 15, // the player goes back once the car's centre is this far out (fully across)
    warnM: 8, // "turn back" from here on
    searchM: 40,
    foldM: 0.3,
    stepM: 2,
    joinM: 9, // wider gaps are left open
    chunkM: 160, // one draw call per this much line
    tapeY: [0.62, 0.98], // striped tape: bottom, top (m above ground)
    lineHalfM: 0.22, // painted line on the ground
    stripeM: 1.5,
    postEveryM: 8,
    postH: 1.1,
    colorA: 0xff2f45,
    colorB: 0xfff4e0,
  },
  /** Roadside dressing (stage/roadside.ts): visual only. */
  roadside: {
    posts: { everyM: 18, edgeM: 0.75, heightM: 0.95, hitM: 1.15, binSamples: 10, fallS: 0.75, slideM: 5, hopM: 1.3 },
    tufts: { chance: 0.62, nearM: 0.5, farM: 5, scale: [0.6, 1.35] },
    look: {
      forest: { tuftA: 0x6a7a3a, tuftB: 0xc58a4a },
      desert: { tuftA: 0xb06a50, tuftB: 0xe0a070 },
      snow: { tuftA: 0xd8d4f4, tuftB: 0x8a86b0 },
      city: { tuftA: 0x8a889a, tuftB: 0x6a687a },
      tunnel: { tuftA: 0x7a6a80, tuftB: 0x5a4e66 },
      coast: { tuftA: 0x7aa04a, tuftB: 0xc8c070 },
      volcano: { tuftA: 0x3a323c, tuftB: 0x6a5a62 },
      savanna: { tuftA: 0xe0b850, tuftB: 0xb88a3a },
    },
  },
  challenge: {
    tiers: 5,
    racesPerTier: 4,
    lossesForOffer: 3,
    easierGripDrop: 0.03,
    behindGripDropS: 10, // tiers 1-2 only: AI this far ahead -> gripUse -2% (hidden)
    behindGripDrop: 0.02,
    biorhythmAmp: 0.01,
    biorhythmPeriodS: 100,
    bubbleM: 150, // full physics within this distance of the player
    bubbleHysteresisM: 15,
    lateBrakeM: 15, // mistake: brake this much later
    wideM: 1, // mistake: run this much wide
    mistakeLenM: 60, // a "run wide" mistake lasts this far
    mistakeLeadM: 15,
    kinLateMul: 0.75, // kinematic mode: speed through a late-brake mistake corner
    kinWideMul: 0.88,
    kinAccel: 5, // m/s^2
    kinPull: 1.3, // how early a far-away rival runs out of push toward its top speed
    kinPace: 1.0, // kinematic speed = profile x pace (calibrated vs the physics AI, NOTES)
    reviveOncePerSession: true,
    autoRightPenaltyS: 5, // section 7: +5 s in Challenge when auto-righted
    respawnBackM: 10, // AI respawn: back on its line this far behind, at rest
    rideHeightM: 0.636, // chassis origin above the road surface at rest (measured; bigger wheels and lift on top: carDefs rideHeight)
    wakeLiftM: 0.08, // extra lift when a kinematic car wakes into full physics
    kinSteerK: 9, // kinematic wheels: visual steer = line curvature x this
    teleportM: 5, // a longer move in one frame is a jump, not rolling
    gapMinSpeed: 8, // m/s: HUD gap seconds = distance / max(this, speed)
    gridBackM: 9, // second grid row this far behind the first
    gridSideFrac: 0.25, // grid slots at +-25% of the road width
  },
  save: {
    key: 'group-dusk-save',
    debounceS: 2,
  },
  // Sponsor contracts (section 13.8).
  contracts: {
    jumpAirS: 0.6, // a "big jump" lands after at least this much air time
    jumpsTarget: 3,
    topSpeedKmh: [240, 260, 280] as readonly number[], // by stage tier
    topSpeedTechnicalKmh: [180, 190, 190] as readonly number[], // on the winding stages
    twoContractsChance: 0.5, // otherwise one contract
    bonusFrac: 0.5, // +50% coins per fulfilled contract
  },
  achievements: {
    medalsSome: 20,
    medalsMany: 40,
    restarts: 10, // "Never Give Up": restarts before the finish
    shopItems: 10,
    coinsHeld: 10_000,
    bigAirS: 1.0,
    flyerJumps: 5, // big jumps (contracts.jumpAirS) in one stage
    tonKmh: 240,
    vmaxKmh: 322,
    handbrakeUses: 20,
    scrapParts: 3,
    toastS: 3.2, // each achievement toast
    toastMax: 3, // more unlocks at once collapse into "+N more"
    gapS: 0.3, // pause between queued toasts
  },
  /** Replay + photo mode (section 13.8). */
  replay: {
    speeds: [1, 0.5, 0.25] as readonly number[],
    endHoldS: 1.5, // hold on the last frame, then loop from GO
    tracksideSpacingM: 140, // fixed trackside cameras along the stage
    tracksideSideM: 3, // beyond the road edge (trees are kept 4 m clear of it)
    tracksideHeightM: 3.2,
    tracksideGateClearM: 20, // no trackside camera this close to a checkpoint gate
    tracksideSwitchM: 6, // a nearer camera must be this much closer to take over
    tracksideFrameM: 5, // keep about this much of the scene in frame around the car
    tracksideFov: [14, 55] as readonly number[], // min / max (deg)
    lookHeightM: 0.6,
    uiHz: 10, // timeline label refresh
  },
  orbit: {
    distM: [3, 30] as readonly number[],
    pitch: [-0.05, 1.35] as readonly number[], // rad
    startDistM: 8,
    maxStartFactor: 1.5, // entering free cam from further away starts at startDistM x this
    dragRadPerPx: 0.006,
    wheelZoom: 0.0015, // per wheel delta unit
    keyRadPerS: 1.6,
    keyZoomPerS: 1.2, // fraction of the distance per second
    smoothK: 12,
  },
  photo: {
    watermark: 'GROUP DUSK',
    watermarkHeightFrac: 0.06, // of the image height
    marginFrac: 0.025,
    opacity: 0.85,
  },
  ads: {
    /** `vite build --mode basic`: the package for the trial launch, where the platform shows no ads at all. No ad
     *  buttons then (a button that does nothing is not allowed); everything they give can be earned or bought. */
    on: import.meta.env.MODE !== 'basic',
    firstAdAfterS: 120,
    midgameSpacingS: 180,
    startTimeoutS: 20, // an ad request that has not started by then counts as failed (UI unblocks)
  },
  // In-game banners (garage, upgrades, shop only). Static sizes from the CrazyGames banner docs,
  // largest first; the first that fits the free area beside the panel is requested.
  banner: {
    sizes: [
      [300, 250],
      [320, 100],
      [468, 60],
      [320, 50],
    ] as ReadonlyArray<readonly [number, number]>,
    marginPx: 14,
    gapPx: 16, // min distance to the side panel
    maxHeightFrac: 0.36, // banner height <= this share of the viewport (small screens: 320x100 / 50)
    stripHeightFrac: 0.16, // the same where the buy bar stands: a flat strip over the car
  },
  ui: { toastS: 3.5 },
  // Touch controls (section 23). Sizes are CSS px at button size M; S/L scale them. Every
  // touch target is at least minHitPx (S keeps the 72 px handbrake above 64).
  touch: {
    steerPx: 88,
    gasPx: 104,
    brakePx: 88,
    handbrakePx: 72,
    nitroPx: 84,
    smallPx: 56, // pause / camera: drawn 56 px, hit area padded to minHitPx
    minHitPx: 64,
    gapPx: 12,
    edgePx: 16, // distance from the safe-area edge
    sizeScale: { S: 0.9, M: 1, L: 1.15 },
    tiltMaxDeg: 28, // device tilt for full steering lock
    tiltDeadDeg: 2.5,
  },
  device: {
    lowEndMemoryGB: 4, // navigator.deviceMemory at or below this: first-run quality default is low
  },
  /** The realistic look (src/real/): one system for every map. What is above `lands` is the same everywhere; a land only says
   *  what is different there, and most of that follows from its palette (CONFIG.sky), its weather and its night. */
  real: {
    /** QUALITY: AUTO (render/pace.ts): points of the scene per point of the page, from step to step while you drive; `out`: points of the finished
     *  picture, as many as the screen has up to this, and only when the last step is slower than `shrinkS` a picture down to `outLeast`; at `lite` and below without
     *  the dearest effects; `fixed`: share of the work that does not depend on the step. Slower than `slowS` a picture on the last step: low-poly
     *  from the next race on. */
    pace: { steps: [1.5, 1.25, 1.1, 1, 0.9, 0.8, 0.72, 0.64, 0.57], start: 0.9, out: 1.5, outLeast: 0.72, shrinkS: 1 / 45, highLeast: 0.9, lite: 0.64, fixed: 0.45, settleS: 1, windowS: 1, againS: 25, trySmooth: 6, slowS: 1 / 36 },
    exposure: 1.04,
    hemi: 0.1, // a little plain light, so that nothing is ever black
    fog: { near: 60 },
    farM: 1900,
    shadow: { map: 2048, halfM: 62, aheadM: 34, radius: 1.6, normalBias: 0.06, bias: -0.0006 },
    sign: 1.05, // boards with words shine by themselves: the sun may stand behind them
    lamp: [1.05, 1.9], // things that shine: times brighter by day, by night
    pool: 1.5, // light of lamps on the ground
    snow: { color: 0xe9eefb, bump: 0.85, glow: 0.15, spark: 1.8 },
    road: { bump: 1.1 },
    ground: { bump: 0.9, detail: 0.85 },
    /** Snow pushed aside by the plough: metres from the road's edge, height, one point every so many metres. */
    bank: { fromM: -0.5, widthM: 4.4, highM: 1.25, stepM: 0.8, across: 9 },
    /** Frozen hollows beside the road: metres along, side (1 = right), metres below the road. */
    ponds: { 'snow-01': [[550, 1, 1.1], [725, 1, 1.3], [1125, 1, 1.6], [1375, -1, 2.2], [1950, -1, 1.1]] } as Readonly<Record<string, ReadonlyArray<readonly [number, number, number]>>>,
    mirror: { reachM: 95, scale: 0.5 },
    /** Trees that only fill the picture: never nearer to a road than a car can get. */
    tree: { nearM: 72, withinM: [2.6, 6.5], edgeM: 17 },
    post: {
      ao: 1.0, aoRadiusM: 1.1, rays: 0.22, bloom: 0.13, vignette: 0.24, grain: 0.01,
      /** Textures are read finer than the picture is drawn, by this many sizes more than it is smaller. */
      fine: 1.2,
      /** With as many points as the screen has, and with half as many each way. */
      sharpen: [0.1, 0.15],
      /** How the pictures are laid over each other: how near a point must be to count; how far the old may be from the new; share of the
       *  new one (least; drawn right here; where things rush past, and how soon that is: per point they move). */
      join: { tight: 3.5, room: 1.2, least: 0.045, most: 0.13, fast: 0.4, rise: 0.03 },
    },
    /** How far the dirt of the road reaches onto the land (m). */
    vergeTar: 0xa8987c, // beside asphalt: grit, not tar
    verge: { forest: 2.6, desert: 3, snow: 0, city: 1.2, tunnel: 2.2, coast: 2.4, volcano: 2.6, savanna: 3 },
    /** Maps with paved ground: kind, colour of the stones, of the kerb or line, size (m), how far from the road (m). */
    paving: {
      'city-01': ['slabs', 0x9a9894, 0xb4b2ac, 0.9, 24], 'city-02': ['slabs', 0x72757c, 0x8e9098, 0.7, 24], 'city-03': ['yard', 0x77746e, 0xc89a38, 4.4, 24], 'city-04': ['setts', 0x8a8078, 0xb4a898, 0.2, 14],
      'city-05': ['slabs', 0x8e8e92, 0xaaaaae, 1.1, 24], 'city-06': ['yard', 0x74777a, 0xd0a83c, 4.4, 24], 'city-07': ['slabs', 0x888c90, 0xb0b4b6, 0.8, 24], 'loop-stadium': ['yard', 0x7c7468, 0xd8a038, 4.4, 24],
      'city-08': ['slabs', 0x8a8084, 0xb8b0ac, 0.9, 24], 'city-09': ['slabs', 0x7c7e84, 0x9a9aa0, 0.9, 24],
      'tunnel-03': ['tiles', 0x8c8e92, 0xd8b048, 1.2, 24], 'tunnel-06': ['yard', 0x7e8074, 0xd0a030, 4.4, 24], 'tunnel-08': ['setts', 0x6c6a58, 0x8a8a74, 0.2, 24], 'tunnel-10': ['tiles', 0xb0b8c2, 0x4ac0dc, 1.2, 24],
    } as Readonly<Record<string, readonly [kind: 'slabs' | 'yard' | 'setts' | 'tiles', stone: number, line: number, sizeM: number, toM: number]>>,
    beam: 0.55, // headlight beams in the air
    headlight: 1.3, // times brighter on the road
    /** Snow off every wheel: per metre, size, lifetime, up (m/s), opacity. */
    spray: { max: 420, perMetre: 1.1, size: 0.34, grow: 2.6, life: 0.42, up: 2.4, alpha: 0.46, clods: 2.6 },
    fall: { count: 1500, size: 0.05, alpha: 0.85 },
    caked: { fullAfterM: 700, start: 0.5 },
    paint: 1.35, // cars get this much more of the sky's light than the ground: they are what you look at
    /** How every kind of road looks: depth of the ruts, how dull the driven lines are (1 = dull), loose stones, ripples. */
    tracks: {
      gravel: { rut: 0.36, dull: 0.88, stones: 0.8, ripple: 0 },
      dirt: { rut: 0.46, dull: 0.84, stones: 0.35, ripple: 0 },
      loose: { rut: 0.5, dull: 0.94, stones: 1, ripple: 0 },
      sand: { rut: 0.6, dull: 0.96, stones: 0.05, ripple: 1 },
      mud: { rut: 0.9, dull: 0.36, stones: 0.12, ripple: 0 },
      tarmac: { rut: 0.2, dull: 0.7, stones: 0, ripple: 0 },
      snow: { rut: 1, dull: 0.8, stones: 0, ripple: 0 },
      ice: { rut: 0.3, dull: 0.1, stones: 0, ripple: 0 },
    },
    /** colour: how much of its palette a land keeps. sky: its palette in this look (maps with colours of their own keep those). sun: metres-long shadows from this
     *  side (degrees right of the way the race goes) and height. ambient: light from all sides. cloud: 0 none .. 1 closed. bounce: colour of the ground
     *  seen from far. lie: what lies on roofs and stones. cake: what sticks to the cars. rough: how uneven bare ground is; road: how light unpaved roads are (times). more: extra trees round every tree. hills: rock (dark,
     *  light), what covers the gentle slopes, from which steepness, height (times), snow from this height (m). */
    lands: {
      forest: {
        colour: 0.95, sky: { top: 0x35306e, mid: 0x8a5a78, horizon: 0xffa050, fog: 0xc08a80, sunLight: 0xffc890 },
        sun: { sideDeg: 28, highDeg: 17, power: 4.0 }, ambient: 0.3, exposure: 1.02, cloud: 0.5, farM: 2100, bounce: 0x5c6a3a,
        lie: [0x7a7a48, 0.12], cake: [0x6a4c34, 0.5], rough: 1, road: 1, more: 1.1,
        hills: { rock: [0x4a4452, 0x857888], cover: 0x3c5c3a, flat: [0.3, 0.5], high: 0.62, snowM: 620, bands: 0 },
      },
      desert: {
        colour: 0.92, sky: { top: 0x4a2a5a, mid: 0xb4506a, horizon: 0xffb088, fog: 0xd49088, sunLight: 0xffc49c },
        sun: { sideDeg: 32, highDeg: 19, power: 4.3 }, ambient: 0.27, exposure: 0.98, cloud: 0.34, farM: 2500, bounce: 0xc08a62,
        lie: [0xd8a478, 0.3], cake: [0xc89468, 0.55], rough: 0.9, road: 1, more: 0,
        hills: { rock: [0x8a4030, 0xd88a5c], cover: 0xcc8a5e, flat: [0.62, 0.78], high: 0.55, snowM: 0, bands: 1 },
      },
      snow: {
        colour: 0.9, sky: { top: 0x2c4a90, mid: 0x7c86bc, horizon: 0xf2bca4, fog: 0xb4b0cc, sunLight: 0xffdcb8 },
        sun: { sideDeg: 24, highDeg: 14, power: 3.9 }, ambient: 0.31, exposure: 1, cloud: 0.55, farM: 2600, bounce: 0xacaec0,
        lie: [0xe9eefb, 1], cake: [0xe4e9f5, 1], rough: 1, road: 1, more: 2,
        hills: { rock: [0x6c5e5c, 0xa29084], cover: 0xeaeffa, flat: [0.42, 0.62], high: 1, snowM: 0, bands: 0 },
      },
      city: {
        colour: 0.9, sky: { top: 0x2a2668, mid: 0x6a4a96, horizon: 0xff9a9a, fog: 0x8c6c9c, sunLight: 0xffb8b0 },
        sun: { sideDeg: 34, highDeg: 16, power: 3.2 }, ambient: 0.42, exposure: 1.04, cloud: 0.55, farM: 1700, bounce: 0x5a586a,
        lie: [0x8a889c, 0.1], cake: [0x4a4650, 0.2], rough: 0.4, road: 1, more: 0,
        hills: { rock: [0x3a3850, 0x5e5678], cover: 0x3e4a50, flat: [0.3, 0.5], high: 0.26, snowM: 0, bands: 0 },
      },
      tunnel: {
        colour: 0.85, sky: {},
        sun: { sideDeg: 40, highDeg: 62, power: 0.5 }, ambient: 0.35, exposure: 1.26, cloud: 0, farM: 900, bounce: 0x4a4050,
        lie: [0x8a7e90, 0.1], cake: [0x5a5058, 0.35], rough: 0.85, road: 1, more: 0,
        hills: { rock: [0x2a2434, 0x3e3448], cover: 0x2a2434, flat: [0.3, 0.5], high: 0.2, snowM: 0, bands: 0 },
      },
      coast: {
        colour: 0.92, sky: {},
        sun: { sideDeg: 30, highDeg: 27, power: 4.6 }, ambient: 0.32, exposure: 0.94, cloud: 0.42, farM: 3000, bounce: 0x7a8a62,
        lie: [0xd8c8a0, 0.14], cake: [0xa08a68, 0.28], rough: 0.9, road: 1, more: 0.5,
        hills: { rock: [0x7c7268, 0xb8a890], cover: 0x4c7448, flat: [0.34, 0.54], high: 0.4, snowM: 0, bands: 0 },
      },
      volcano: {
        colour: 0.9, sky: { top: 0x2c1824, mid: 0x7a3a38, horizon: 0xff8a4c, fog: 0x8c5a50, sunLight: 0xffae80 },
        sun: { sideDeg: 30, highDeg: 17, power: 3.3 }, ambient: 0.27, exposure: 1.08, cloud: 0.62, farM: 1800, bounce: 0x4a4048,
        lie: [0x8a7e80, 0.42], cake: [0x5c5254, 0.6], rough: 1, road: 0.72, more: 0,
        hills: { rock: [0x2c262c, 0x5c4c50], cover: 0x4e444a, flat: [0.4, 0.62], high: 0.5, snowM: 0, bands: 0 },
      },
      savanna: {
        colour: 0.94, sky: { top: 0x3a5498, mid: 0xc48a58, horizon: 0xffdc94, fog: 0xdcae78, sunLight: 0xffd8a0 },
        sun: { sideDeg: 30, highDeg: 19, power: 4.3 }, ambient: 0.29, exposure: 0.98, cloud: 0.4, farM: 2700, bounce: 0xb08848,
        lie: [0xc88a5c, 0.22], cake: [0xb06a44, 0.55], rough: 1, road: 0.95, more: 0,
        hills: { rock: [0x8a5438, 0xb88258], cover: 0xa88a48, flat: [0.3, 0.46], high: 0.2, snowM: 0, bands: 0 },
      },
    },
  },
  quality: {
    // farM / fogFarM: view distance (fog fully covers the cut); treeShadows: trees in the shadow pass.
    low: { pixelRatioCap: 1, shadowMap: 512, antialias: false, maxFullAI: 4, treeDensity: 0.4, farM: 700, fogFarM: 620, treeShadows: false },
    high: { pixelRatioCap: 2, shadowMap: 1024, antialias: true, maxFullAI: 7, treeDensity: 0.8, farM: 1400, fogFarM: 900, treeShadows: true },
  },
  /** QUALITY: AUTO (render/autoQuality.ts). Pixel ratios to go through, best first; low is also what follows high. */
  autoQuality: {
    high: [2, 1.5, 1],
    low: [2, 1.5, 1.25, 1, 0.8, 0.65],
    lowStart: 1.25, // phones begin here...
    settleS: 2.5, // not measured: just started, or just changed
    windowS: 3,
    downFps: 45, // below: a step down
    farDownFps: 26, // far below: two
    upFps: 57,
    upWindows: 6, // so many smooth stretches in a row: a step up at the next race
    gain: 1.12, // all the way down, not even this much faster...
    screenFps: 27, // ...and still at least this: a 30 Hz screen, back to the start
  },
  render: {
    near: 0.1,
    far: 1400,
    clearColor: 0x1a1030,
    toneMappingExposure: 1.0,
    shadowFrustum: 45, // half-size of the sun shadow camera around the car (m)
    sunDistance: 120,
    shadowBias: -0.0005,
    shadowNormalBias: 0.09,
  },
  /** Dusk palettes per biome (CLAUDE.md section 21): forest orange->purple, desert red->pink,
   *  snow blue->magenta (darkest). */
  sky: {
    forest: { top: 0x24104f, mid: 0x7b2869, horizon: 0xff8a3d, ground: 0x2a1640, sun: 0xffd27a, sunLight: 0xffb070, hemiSky: 0xffc89a, hemiGround: 0x3a1d5c, fog: 0xc0566a, sunIntensity: 2.6, hemiIntensity: 1.35, exposure: 1.0 },
    desert: { top: 0x3a0a2a, mid: 0xa4204d, horizon: 0xff8aa2, ground: 0x3a1430, sun: 0xffe08a, sunLight: 0xffa080, hemiSky: 0xffb0a0, hemiGround: 0x4a1a3a, fog: 0xd0607a, sunIntensity: 2.7, hemiIntensity: 1.1, exposure: 1.0 },
    snow: { top: 0x070a2a, mid: 0x2a2470, horizon: 0xb04cc0, ground: 0x1a1640, sun: 0xffc0e0, sunLight: 0xd8a0ff, hemiSky: 0xa0a8ff, hemiGround: 0x2a2050, fog: 0x6a3a90, sunIntensity: 1.9, hemiIntensity: 1.1, exposure: 0.95 },
    city: { top: 0x0e0a30, mid: 0x43207c, horizon: 0xff5a9a, ground: 0x1a1030, sun: 0xffb0d0, sunLight: 0xff9ac0, hemiSky: 0xb0a0ff, hemiGround: 0x2a1a4a, fog: 0x7a3a8a, sunIntensity: 1.7, hemiIntensity: 1.35, exposure: 1.0 },
    tunnel: { top: 0x07060e, mid: 0x0c0a1a, horizon: 0x1a1430, ground: 0x07060e, sun: 0x1a1430, sunLight: 0xb0a8ff, hemiSky: 0x9a90c8, hemiGround: 0x3a2a3a, fog: 0x171226, sunIntensity: 1.1, hemiIntensity: 2.6, exposure: 1.12 },
    coast: { top: 0x123a8a, mid: 0x3a9ad0, horizon: 0xffd09a, ground: 0x1a4a6a, sun: 0xfff0c0, sunLight: 0xffdcae, hemiSky: 0xd0ecff, hemiGround: 0x4a5a5a, fog: 0xa8cce0, sunIntensity: 2.9, hemiIntensity: 1.35, exposure: 1.0 },
    volcano: { top: 0x140810, mid: 0x4a141c, horizon: 0xff6428, ground: 0x1a0a0e, sun: 0xffc070, sunLight: 0xff9a68, hemiSky: 0xe0a0a0, hemiGround: 0x5a1a14, fog: 0x8a3428, sunIntensity: 2.1, hemiIntensity: 1.15, exposure: 1.0 },
    savanna: { top: 0x2a3a8a, mid: 0xd0783a, horizon: 0xffdc7a, ground: 0x5a3418, sun: 0xfff0b0, sunLight: 0xffcf8a, hemiSky: 0xffe0b0, hemiGround: 0x5a3a24, fog: 0xe0a060, sunIntensity: 2.8, hemiIntensity: 1.25, exposure: 1.0 },
    night: { skyDark: 0.55, horizonDark: 0.4, lightDark: 0.35, exposureDark: 0.15 }, // x StageParams.night
    sunElevationDeg: 7, // the disc in the sky
    lightElevationDeg: 21, // the light on the ground comes from higher up: low hills would swallow it
    sunSizeDeg: 9,
    sunStripes: 7,
    fogNear: 90, // fog end: CONFIG.quality[preset].fogFarM
  },
  decor: {
    // Livery / decal quads (car/carDecor.ts), chassis metres
    archGapM: 0.03, // decals stop just above the wheel openings
    sideBottomM: 0.06, // above the body floor
    sideTailM: 0.2, // skip the sloped tail
    sideNoseM: 0.3, // skip the sloped nose
    sideOffsetM: 0.0075, // out from the body side (above the stripes)
    doorOffsetM: 0.0165, // out from the door panel centre
    hoodLiftM: 0.009,
  },
  /** Visible suspension (car/bodyMotion.ts). Visual only. */
  bodyMotion: {
    springHz: 2.1,
    damping: 0.32, // < 1: the body settles with a small bounce
    maxAccel: 22, // m/s^2 used for pitch / roll
    maxAccelUp: 200, // landings are one-tick spikes
    pitchPerAccel: 0.0052, // rad per m/s^2 (8 m/s^2 of braking = 2.4 deg of dive)
    pitchMax: 0.085,
    rollPerAccel: 0.0058,
    rollMax: 0.1,
    heavePerAccel: 0.0022,
    heaveMax: 0.075,
    bumpFullSpeed: 14, // m/s
    bumpPerM: 0.55, // bumps per metre
    bump: { gravel: 0.02, tarmac: 0.004, snow: 0.011, loose: 0.032, ice: 0.004, dirt: 0.024, sand: 0.014, mud: 0.03, offroad: 0.04 }, // wheel movement (m)
    bumpToPitch: 0.4,
    bumpToRoll: 0.45,
    bumpToHeave: 0.8,
  },
  carModel: {
    farM: [42, 110], // rivals this far away are drawn without the brakes behind their rims, and without stickers
    bodyBottom: -0.42, // y of the body floor in chassis space (ground is ~-0.63)
    archY: -0.27, // wheel hub height at rest (measured suspension length ~0.28)
    archSegs: 18,
    shoulderSegs: 4,
    shadeLow: 0.56, // baked shading of the paint at the sills
    creaseRad: 0.42, // softer edges than this are shaded smooth
    glow: { front: 0.6, rear: 0.32, brake: 0.8, frontColor: 0xffdfa0, rearColor: 0xff2040, alpha: 0.42 },
    tailGlow: 0.35,
    brakeGlow: 1.6,
    envIntensity: 1,
    glassEnv: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    springColor: 0xffb04a,
    springTopY: 0.12, // chassis-side spring mount
    springInM: 0.21, // spring sits this far inside the wheel centre
    armInZ: 0.28,
    wheelTopMaxY: -0.17, // hub never rises above this (tyre would cut the hood)
    tyreColor: 0x17151c,
    rimR: 0.69, // rim radius as a share of the tyre's
    trimColor: 0x231c2e,
    glassColor: 0x2a2140,
    glassOpacity: [0.4, 0.72, 0.86, 0.95], // by window tint
    headlightColor: 0xfff1c0,
    taillightColor: 0xd01028,
    seatEye: { x: -0.3, y: 0.47, z: -0.3 },
  },
  testGround: {
    size: 400,
    ramps: [
      { x: 40, z: 0, len: 12, width: 8, height: 2.2, yaw: 0 },
      { x: 0, z: -60, len: 10, width: 8, height: 1.6, yaw: 1.5708 },
      { x: -70, z: 30, len: 14, width: 10, height: 3.0, yaw: 3.1416 },
    ],
    walls: [
      { x: 100, z: 50, hx: 1, hy: 1.5, hz: 20 },
      { x: -40, z: -100, hx: 25, hy: 1.5, hz: 1 },
    ],
    spawn: { x: 0, y: 1.2, z: 0, yaw: 0 },
  },
} as const;

export type QualityPreset = keyof typeof CONFIG.quality;

/** Collision groups (membership << 16 | filter). See NOTES.md "Collision groups". */
export const GROUP = {
  WORLD: 1 << 0,
  CAR: 1 << 1,
  DEBRIS: 1 << 2,
  AI: 1 << 3,
  SENSOR: 1 << 4,
} as const;

export function groups(membership: number, filter: number): number {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export const COLLISION = {
  world: groups(GROUP.WORLD, 0xffff),
  car: groups(GROUP.CAR, GROUP.WORLD | GROUP.AI | GROUP.SENSOR),
  ai: groups(GROUP.AI, GROUP.WORLD | GROUP.CAR | GROUP.AI),
  debris: groups(GROUP.DEBRIS, GROUP.WORLD | GROUP.DEBRIS),
  sensor: groups(GROUP.SENSOR, GROUP.CAR),
  /** Wheel rays and camera rays: hit only the world (never car, debris, ghosts, sensors). */
  worldQuery: groups(GROUP.CAR, GROUP.WORLD),
} as const;
