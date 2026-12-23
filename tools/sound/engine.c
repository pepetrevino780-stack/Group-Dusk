// Exhaust note of a piston engine, from the physics that makes it: every cylinder fires a
// pressure pulse into its own header pipe, the pipes ring and feed a collector and a tailpipe,
// and the gas roars. Steady rpm; make_sounds.py cuts seamless loops from it.
// usage: engine rpm load seconds seed  < config   > float32 mono @ 88200 (cycle starts on stderr)
// config: n  bankDelay collector tail turbo pops intake  then n lines: angle(0..720) bank header(m)
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define FS 88200.0
#define MAXD 8192
static unsigned long long S;
static double rnd(void) { S ^= S << 13; S ^= S >> 7; S ^= S << 17; return (double)(S >> 11) / 9007199254740992.0; }
static double gauss(void) { return sqrt(-2 * log(rnd() + 1e-12)) * cos(6.283185307 * rnd()); }
typedef struct { float f[MAXD], b[MAXD]; int p; double len, lp; } Pipe;
static double rd(const float *d, int p, double len) {
  double x = p - len; int i = (int)floor(x); double t = x - i;
  return d[(i + 4 * MAXD) % MAXD] * (1 - t) + d[(i + 1 + 4 * MAXD) % MAXD] * t;
}
// One-way waveguide with a lossy, inverting far end. Returns what leaves the far end.
static double pipe_step(Pipe *q, double in, double r0, double r1, double loss) {
  double atEnd = rd(q->f, q->p, q->len), atStart = rd(q->b, q->p, q->len);
  q->lp += loss * (atEnd - q->lp); // highs leave, lows reflect
  q->f[q->p % MAXD] = (float)(in + r0 * atStart);
  q->b[q->p % MAXD] = (float)(-r1 * q->lp);
  q->p = (q->p + 1) % MAXD;
  return atEnd - r1 * q->lp;
}
int main(int c, char **v) {
  if (c < 5) return 1;
  double rpm = atof(v[1]), load = atof(v[2]), secs = atof(v[3]);
  S = 88172645463325252ULL ^ ((unsigned long long)atoi(v[4]) * 2654435761ULL);
  for (int i = 0; i < 20; i++) rnd();
  int n; double bankDelay, coll, tail, turbo, pops, intake;
  if (scanf("%d %lf %lf %lf %lf %lf %lf", &n, &bankDelay, &coll, &tail, &turbo, &pops, &intake) != 7) return 1;
  double ang[16], len[16]; int bank[16];
  for (int i = 0; i < n; i++) if (scanf("%lf %d %lf", &ang[i], &bank[i], &len[i]) != 3) return 1;
  static Pipe hp[16], tp[2];
  const double C = 520; // hot gas, m/s
  for (int i = 0; i < n; i++) hp[i].len = len[i] / C * FS;
  for (int b = 0; b < 2; b++) tp[b].len = (tail + b * bankDelay) / C * FS;
  double amp[16], age[16], boom[16];
  for (int i = 0; i < n; i++) { amp[i] = 0; age[i] = 1e9; boom[i] = 0; }
  double th = 0, drift = 0, collP[2] = {0, 0}, nz1 = 0, nz2 = 0, hiss = 0, dc = 0, last = 0, in1 = 0, in2 = 0, inN = 0, tick = 0, tk1 = 0, tk2 = 0, suckAvg = n * 0.19;
  long N = (long)(secs * FS), cycle = 0;
  const double rn = rpm / 7000;
  const double tau = 0.00075 + 0.0011 * (1 - 0.6 * load); // blowdown time constant (s)
  for (long t = 0; t < N; t++) {
    drift += 0.00002 * gauss() - 0.00005 * drift;
    double d = rpm / 60 * 360 / FS * (1 + drift * (load < 0.3 ? 3 : 1));
    double th0 = th; th += d;
    if (th >= 720) { th -= 720; fprintf(stderr, "%ld ", t); cycle++; }
    double flow[2] = {0, 0}, suck = 0;
    for (int i = 0; i < n; i++) {
      double a0 = fmod(th0 - ang[i] - 128 + 1440, 720), a1 = fmod(th - ang[i] - 128 + 1440, 720);
      if (a1 < a0) { // exhaust valve opens
        double var = load > 0.3 ? 0.055 : 0.2;
        amp[i] = (0.1 + 0.9 * load) * (0.55 + 0.45 * rn) * exp(var * gauss());
        age[i] = 0; boom[i] = 0;
        if (load < 0.3 && rnd() < pops * rn * rn) { amp[i] *= 4.5 + 4 * rnd(); boom[i] = 1; } // unburnt fuel lights in the pipe
        tick += 0.5 + 0.5 * rnd();
      }
      double x = age[i] / FS; age[i] += 1;
      double q = 0;
      if (x < 0.03) {
        double rise = 1 - exp(-x / (boom[i] ? 0.00005 : 0.00013));
        q = amp[i] * rise * exp(-x / tau);
        // Piston pushes the rest out over the stroke
        double st = a1 / 230; if (st < 1) q += amp[i] * 0.10 * sin(3.14159 * st) ;
      }
      double out = pipe_step(&hp[i], q - 0.12 * collP[bank[i]] * (x < 0.006), 0.82, 0.55, 0.42);
      flow[bank[i]] += out;
      double ia = fmod(a1 + 720 - 240, 720); // intake stroke
      if (ia < 220) suck += sin(3.14159 * ia / 220);
    }
    double y = 0;
    for (int b = 0; b < 2; b++) {
      collP[b] += (flow[b] - collP[b]) * coll;
      double g = collP[b] * (1 + 0.35 * collP[b]); // steepens when loud
      // Turbulence: noise carried by the gas
      nz1 += 0.35 * (gauss() - nz1);
      double turb = nz1 * pow(fabs(g), 1.4) * (0.1 + 0.12 * load);
      double o = pipe_step(&tp[b], g + turb, 0.45, 0.62, 0.3);
      y += o;
    }
    // Sound radiates from the change of flow, plus some direct pressure
    double rad = (y - last) * 5.5 + y * 0.42; last = y;
    // Intake honk: induction pulses through a small resonant airbox with rushing air
    inN += 0.2 * (gauss() - inN);
    double ac = suck - suckAvg; suckAvg += 0.0006 * ac;
    double ex = (ac * 0.9 + suck * 0.16 * inN) * load * intake;
    double f0 = 2 * sin(3.14159 * (330 + 150 * rn) / FS);
    in1 += f0 * in2; in2 += f0 * (ex - in1 - 0.35 * in2);
    // Valve gear: tiny metallic ticks
    double e = tick * gauss(); tick *= 0.9975;
    double f1 = 2 * sin(3.14159 * 4300 / FS); tk1 += f1 * tk2; tk2 += f1 * (e - tk1 - 0.6 * tk2);
    // Exhaust hiss through the turbine smooths the pulses
    nz2 += 0.12 * (gauss() - nz2); hiss += 0.002 * (fabs(y) - hiss);
    double s = rad * (1 - 0.28 * turbo) + in2 * 0.16 + tk2 * 0.012 * (0.4 + rn) + turbo * nz2 * hiss * 0.35;
    dc += 0.0012 * (s - dc);
    s = s - dc;
    s = tanh(s * 0.85 + 0.12) - tanh(0.12); // slight asymmetry, like a real mic near an exhaust
    float o = (float)s; fwrite(&o, 4, 1, stdout);
  }
  return 0;
}
