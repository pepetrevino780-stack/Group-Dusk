// Speed profile (CLAUDE.md section 13.6, pure, tested):
//   vMax_i = sqrt(mu * g * r_i), backward pass v_i = min(v_i, sqrt(v_{i+1}^2 + 2 mu g ds)),
//   forward pass for the acceleration limit.

export interface ProfileOptions {
  mu: number;
  g: number;
  accel: number;
  vmax: number;
  /** Braking deceleration = mu * g * brakeMul (default 1). */
  brakeMul?: number;
  /** Per-sample grip multiplier on mu (surface / tyre / car), default 1 everywhere. */
  muScale?: Float32Array;
  /** Per-sample vertical curvature (1/m, - = crest): crests unload the tyres,
   *  v^2 <= mu g / (k + mu |kv|) there. */
  vcurv?: Float32Array;
  /** Extra grip at speed (x mu), default none. */
  gain?: (v: number) => number;
  /** Hardest cornering (g) at a speed, whatever the grip. */
  capG?: (v: number) => number;
  /** Per-sample x on that (the car's drivetrain on this ground). */
  capMul?: Float32Array;
  /** Per-sample limit of the brakes (m/s^2). */
  dec?: Float32Array;
}

export function speedProfile(curvature: Float32Array, s: Float32Array, n: number, closed: boolean, lengthM: number, o: ProfileOptions): Float32Array {
  const v = new Float32Array(n);
  const mu = (i: number): number => o.mu * (o.muScale ? (o.muScale[i] ?? 1) : 1);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(curvature[i] ?? 0);
    const crest = o.vcurv ? Math.max(0, -(o.vcurv[i] ?? 0)) : 0;
    const den = k + mu(i) * crest;
    if (den <= 1e-6) {
      v[i] = o.vmax;
      continue;
    }
    // Fastest speed whose own grip still holds this bend
    let x = Math.min(o.vmax, Math.sqrt((mu(i) * o.g) / den));
    if (o.gain) {
      // Settles from both sides (grip grows with speed): halve the steps
      for (let pass = 0; pass < 24; pass++) {
        const m = Math.min(mu(i) * o.gain(x), o.capG ? o.capG(x) * (o.capMul?.[i] ?? 1) : Infinity);
        x += (Math.min(o.vmax, Math.sqrt((m * o.g) / (k + m * crest))) - x) * 0.6;
      }
    }
    v[i] = x;
  }
  const dec = (i: number): number => Math.min(mu(i) * o.g, o.dec?.[i] ?? Infinity) * (o.brakeMul ?? 1);
  const ds = (i: number, j: number): number => {
    const d = (s[j] ?? 0) - (s[i] ?? 0);
    return d > 0 ? d : d + lengthM; // wrap for loops
  };
  const passes = closed ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let i = n - 2 + (closed ? 1 : 0); i >= 0; i--) {
      const j = (i + 1) % n;
      v[i] = Math.min(v[i] ?? 0, Math.sqrt((v[j] ?? 0) ** 2 + 2 * dec(i) * ds(i, j)));
    }
  }
  for (let p = 0; p < passes; p++) {
    for (let i = 1; i < n + (closed ? 1 : 0); i++) {
      const j = i % n;
      const a = i - 1;
      v[j] = Math.min(v[j] ?? 0, Math.sqrt((v[a] ?? 0) ** 2 + 2 * o.accel * ds(a, j)));
    }
  }
  return v;
}
