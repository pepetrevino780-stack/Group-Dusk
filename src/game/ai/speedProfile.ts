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
}

export function speedProfile(curvature: Float32Array, s: Float32Array, n: number, closed: boolean, lengthM: number, o: ProfileOptions): Float32Array {
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(curvature[i] ?? 0);
    v[i] = k > 1e-6 ? Math.min(o.vmax, Math.sqrt((o.mu * o.g) / k)) : o.vmax;
  }
  const dec = o.mu * o.g * (o.brakeMul ?? 1);
  const ds = (i: number, j: number): number => {
    const d = (s[j] ?? 0) - (s[i] ?? 0);
    return d > 0 ? d : d + lengthM; // wrap for loops
  };
  const passes = closed ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let i = n - 2 + (closed ? 1 : 0); i >= 0; i--) {
      const j = (i + 1) % n;
      v[i] = Math.min(v[i] ?? 0, Math.sqrt((v[j] ?? 0) ** 2 + 2 * dec * ds(i, j)));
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
