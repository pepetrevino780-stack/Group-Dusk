#!/usr/bin/env python3
"""Builds every car and world sound (python3 tools/sound/make_sounds.py). Needs gcc, ffmpeg, numpy, scipy.

Engines: engine.c (own physical model) through real exhaust impulse responses from engine-sim (MIT).
World sounds: own granular / modal synthesis, with a few CC0 recordings layered in (src/).
Output: src/assets/sound/*.mp3 and src/fx/soundMap.ts (where each sound sits in its file).
Loops are stored with the loop wrapped on both sides, so the decoder's padding cannot break them.
"""
import os, subprocess, sys, tempfile
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'src/assets/sound')
FS = 44100
PAD = 0.12
rng = np.random.default_rng(1986)

def load(name, fs=FS):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{HERE}/src/{name}', '-f', 'f32le', '-ac', '1', '-ar', str(fs), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, 'f4').astype('f8')

def bp(x, lo=None, hi=None, order=2, fs=FS):
    if lo: x = sosfilt(butter(order, lo, 'high', fs=fs, output='sos'), x)
    if hi: x = sosfilt(butter(order, hi, 'low', fs=fs, output='sos'), x)
    return x

def norm(x, rms_db=-17, peak=0.92):
    x = x - x.mean()
    x = x * 10 ** (rms_db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9)
    p = np.abs(x).max()
    return np.tanh(x / peak * 1.0) * peak if p > peak else x

def loopify(x, fade):
    """x is `fade` samples longer than the loop: blend its end into what came before the start."""
    n = len(x) - fade
    y = x[fade:].copy()
    w = np.linspace(0, 1, fade)
    y[n - fade:] = y[n - fade:] * np.sqrt(1 - w) + x[:fade] * np.sqrt(w)
    return y

# ---------------------------------------------------------------- engines
# n cylinders, bank delay (m), collector, tailpipe (m), turbo, pops, intake; cylinders; responses; rpm range
V8 = [0, 1, 1, 0, 1, 0, 0, 1]  # cross-plane firing order by bank: the uneven burble
ENGINES = {
    'comet': dict(head='4 0 0.34 1.7 0 0.05 1.15', cyl=[(0, 0, .62), (180, 0, .70), (360, 0, .66), (540, 0, .74)], ir=[('13', .7), ('21', .5)], rpm=(950, 7200), dry=.45),
    'vagn': dict(head='4 0 0.24 2.4 0 0.03 0.8', cyl=[(0, 0, .80), (180, 0, .98), (360, 0, .90), (540, 0, 1.1)], ir=[('16', .8), ('39', .3)], rpm=(850, 6300), dry=.3),
    'lucciola': dict(head='6 0.25 0.4 1.3 0 0.07 1.3', cyl=[(0, 0, .55), (120, 1, .58), (240, 0, .6), (360, 1, .54), (480, 0, .57), (600, 1, .62)], ir=[('13', .6), ('a14', .6)], rpm=(1000, 7900), dry=.5),
    'mule': dict(head='8 0.5 0.26 2.2 0 0.05 0.9', cyl=[(k * 90, V8[k], .7 + .22 * ((k * 5) % 8) / 8) for k in range(8)], ir=[('a16', .7), ('16', .5)], rpm=(720, 5700), dry=.35),
    # High-strung six with short pipes behind the driver's head
    'spectra': dict(head='6 0.12 0.5 0.95 0 0.1 1.45', cyl=[(0, 0, .6), (120, 1, .52), (240, 0, .64), (360, 1, .5), (480, 0, .62), (600, 1, .56)], ir=[('13', .8), ('22', .35)], rpm=(1100, 8400), dry=.6),
    'ferro': dict(head='8 0.12 0.44 1.1 0 0.08 1.4', cyl=[(k * 90, k % 2, .5 + .03 * (k % 4)) for k in range(8)], ir=[('13', .7), ('a14', .4)], rpm=(1050, 8300), dry=.55),
    # Big lazy eight with long pipes
    'titan': dict(head='8 0.62 0.2 2.9 0 0.04 0.75', cyl=[(k * 90, V8[k], .86 + .26 * ((k * 3) % 8) / 8) for k in range(8)], ir=[('a16', .9), ('39', .4)], rpm=(620, 5000), dry=.28),
    'blitz': dict(head='5 0 0.32 1.6 0.5 0.16 1.0', cyl=[(0, 0, .58), (144, 0, .72), (288, 0, .64), (432, 0, .8), (576, 0, .68)], ir=[('21', .8), ('13', .4)], rpm=(950, 7400), dry=.4),
    # Group-era five, deeper and rounder than the Blitz, with a big blower
    'sturm': dict(head='5 0 0.27 2.0 0.62 0.13 0.9', cyl=[(0, 0, .66), (144, 0, .9), (288, 0, .7), (432, 0, .98), (576, 0, .78)], ir=[('16', .7), ('21', .5)], rpm=(850, 6900), dry=.35),
    'zero': dict(head='4 0 0.38 1.1 0.55 0.2 1.1', cyl=[(0, 0, .45), (180, 0, .5), (360, 0, .48), (540, 0, .53)], ir=[('13', .8), ('22', .3)], rpm=(1050, 7800), dry=.45),
    # Nineties turbo four: smoother than the Kaze, more whistle
    'tempest': dict(head='4 0 0.35 1.45 0.62 0.14 1.0', cyl=[(0, 0, .6), (180, 0, .82), (360, 0, .64), (540, 0, .88)], ir=[('22', .5), ('21', .6)], rpm=(950, 7600), dry=.4),
    'kaze': dict(head='4 0 0.3 1.8 0.45 0.16 0.95', cyl=[(0, 0, .55), (180, 0, 1.15), (360, 0, .6), (540, 0, 1.25)], ir=[('a16', .7), ('21', .5)], rpm=(900, 7300), dry=.4),
    # The reward car: a hard, uneven four with short pipes, blower and turbo together
    'leggenda': dict(head='4 0 0.43 1.0 0.28 0.18 1.5', cyl=[(0, 0, .42), (180, 0, .78), (360, 0, .46), (540, 0, .86)], ir=[('13', .75), ('a14', .5)], rpm=(1000, 8100), dry=.6),
}
POINTS = 7

def rpm_points(lo, hi):
    return [int(round(r)) for r in np.geomspace(lo, hi, POINTS)]

def run_engine(exe, e, rpm, on, seed):
    cfg = e['head'] + '\n' + '\n'.join(f'{a} {b} {l}' for a, b, l in e['cyl'])
    sec = 3.1
    r = subprocess.run([exe, str(rpm), '1' if on else '0.1', str(sec), str(seed)], input=cfg.encode(), capture_output=True, check=True)
    x = np.frombuffer(r.stdout, 'f4').astype('f8')
    cyc = [int(q) // 2 for q in r.stderr.split()]
    x = resample_poly(x, 1, 2)
    wet = np.zeros(len(x))
    for name, g in e['ir']:
        h = load(f'ir_{name}.wav')
        k = max(0, np.abs(h).argmax() - 90)
        h = h[k:k + int(.26 * FS)] * np.exp(-np.arange(min(len(h) - k, int(.26 * FS))) / (.085 * FS))
        h /= np.sqrt((h ** 2).sum())
        wet += g * fftconvolve(x, h)[:len(x)]
    d = bp(x, None, 9000)
    y = wet / (wet.std() + 1e-9) + e['dry'] * d / (d.std() + 1e-9)
    # Loud pipes overdrive the mic: that is the rasp. Then flatten any single booming partial and
    # lift the bite of the exhaust.
    y = y / (y.std() + 1e-9)
    if on:
        y = .55 * y + .9 * np.tanh(1.9 * y + .35)
        n = len(y); Y = np.fft.rfft(y); mag = np.abs(Y); f = np.fft.rfftfreq(n, 1 / FS)
        w = max(8, int(140 * n / FS)); env = np.sqrt(np.convolve(mag ** 2, np.ones(w) / w, 'same')) + 1e-9
        tilt = 1 / np.sqrt(1 + (np.maximum(f, 60) / 420) ** 1.5)  # the long-term shape we want
        g = (tilt / tilt[1] * np.median(env[(f > 100) & (f < 2000)]) / env) ** .5
        y = np.fft.irfft(Y * np.clip(g, .22, 3.2), n)
    y = y + .55 * bp(y, 1400, 5200) * (1 if on else .6)
    y = bp(y, 38, 13500)
    # Whole engine cycles, so the join is in step
    first = next(q for q in cyc if q > int(.75 * FS))
    want = 1.7 if on else 1.9
    last = [q for q in cyc if q <= first + want * FS][-1]
    fade = min(int(.07 * FS), first)
    return norm(loopify(y[first - fade:last], fade), -17)

# ---------------------------------------------------------------- world
def modal(freqs, decays, amps, dur):
    t = np.arange(int(dur * FS)) / FS
    return sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * t + p) for f, d, a, p in zip(freqs, decays, amps, rng.uniform(0, 6.28, len(freqs))))

def grains(dur, rate, flo, fhi, dlo, dhi, spread=.8, click=.4):
    """Many small hits (stones, ice): short damped rings with a noisy attack."""
    n = int(dur * FS); x = np.zeros(n + FS // 4)
    for t in np.cumsum(rng.exponential(1 / rate, int(rate * dur * 1.3))):
        i = int(t * FS)
        if i >= n: break
        f = np.exp(rng.uniform(np.log(flo), np.log(fhi))); d = np.exp(rng.uniform(np.log(dlo), np.log(dhi)))
        m = int(min(.12, d * 7) * FS); tt = np.arange(m) / FS
        g = np.exp(-tt / d) * (np.sin(6.283 * f * tt) + .6 * np.sin(6.283 * f * rng.uniform(1.5, 2.4) * tt) + click * rng.standard_normal(m) * np.exp(-tt / (d * .35)))
        x[i:i + m] += g * rng.lognormal(0, spread) * .3
    return x[:n]

def wander(n, hz, depth):
    """Slow random gain around 1."""
    k = max(4, int(n / FS * hz) + 3)
    return np.interp(np.linspace(0, k - 1, n), np.arange(k), np.exp(depth * rng.standard_normal(k)))

L = 3.2; F = int(.25 * FS); N = int(L * FS) + F
wn = lambda n=N: rng.standard_normal(n)
unit = lambda x: x / (x.std() + 1e-9)

def world():
    s = {}
    gravel = unit(grains(N / FS, 520, 700, 6500, .0006, .004)) * .8 + unit(grains(N / FS, 14, 240, 900, .006, .02, 1.0)) * .45 + unit(bp(wn(), 45, 170)) * .6 * wander(N, 9, .35) + unit(bp(wn(), 900, 5000)) * .3 * wander(N, 14, .4)
    s['gravel'] = ('loop', loopify(gravel, F), -18)
    tarmac = unit(bp(wn(), 60, 420)) * .8 * wander(N, 7, .2) + unit(bp(wn(), 700, 2400)) * .28 + unit(grains(N / FS, 26, 900, 4000, .0006, .002)) * .1
    s['tarmac'] = ('loop', loopify(tarmac, F), -19)
    snow = unit(grains(N / FS, 380, 350, 2600, .0015, .007, .7, 1.4)) * .7 + unit(bp(wn(), 300, 2200)) * .5 * wander(N, 22, .55) + unit(bp(wn(), 50, 160)) * .5 * wander(N, 8, .3)
    s['snow'] = ('loop', loopify(snow, F), -19)
    # Loose surface slide: a dense scrape with stones flying
    slide = unit(bp(wn(), 380, 3200)) * wander(N, 30, .45) * .8 + unit(grains(N / FS, 1100, 600, 5200, .0008, .005)) * .8 + unit(bp(wn(), 60, 240)) * .5 * wander(N, 16, .4)
    s['slide'] = ('loop', loopify(slide, F), -17)
    # Tarmac squeal: rubber sticking and slipping, two tyres slightly apart, never quite steady
    t = np.arange(N) / FS; sq = np.zeros(N)
    for f0, a in [(742, 1), (815, .8), (1130, .35)]:
        f = f0 * (1 + .018 * np.interp(t, np.linspace(0, t[-1], 40), rng.standard_normal(40)) + .01 * unit(bp(wn(), None, 60)))
        ph = 2 * np.pi * np.cumsum(f) / FS
        sq += a * (np.sin(ph) + .55 * np.sin(2 * ph) + .32 * np.sin(3 * ph) + .16 * np.sin(4 * ph)) * wander(N, 24, .35)
    sq = np.tanh(unit(sq) * 1.1) * .75 + unit(bp(wn(), 900, 5200)) * .3 * wander(N, 25, .3)
    s['squeal'] = ('loop', loopify(bp(sq, 300, 7500), F), -18)
    gust = unit(bp(wn(), 120, 900, 1)) * wander(N, 3, .28) + unit(bp(wn(), 1500, 6500, 1)) * .22 * wander(N, 5, .4)
    s['wind'] = ('loop', loopify(gust, F), -19)
    # Turbo: a breathy whistle (narrow noise around the blade tone, never a pure sine)
    ph = 2 * np.pi * np.cumsum(3000 * (1 + .004 * unit(bp(wn(), None, 25)))) / FS
    tb = (np.sin(ph) + .25 * np.sin(2 * ph)) * (1 + .5 * unit(bp(wn(), None, 180))) * .5 + unit(bp(wn(), 2300, 4200, 3)) * .8 + unit(bp(wn(), 5000, 9000)) * .25
    s['turbo'] = ('loop', loopify(tb, F), -20)
    # Straight-cut gears: tooth contacts, rough and a little uneven
    ph = 2 * np.pi * np.cumsum(620 * (1 + .0025 * unit(bp(wn(), None, 30)))) / FS
    gw = sum(a * np.sin(k * ph + q) for k, a, q in [(1, 1, 0), (2, .6, 1), (3, .35, 2), (5, .16, .4)]) * (1 + .28 * unit(bp(wn(), None, 120))) + unit(bp(wn(), 500, 2600)) * .5
    s['gears'] = ('loop', loopify(gw, F), -20)
    # Nitro: a hard jet of gas
    jet = np.tanh(unit(bp(wn(), 90, 700)) * 1.5) * wander(N, 26, .35) + unit(bp(wn(), 1400, 9000)) * .75 * wander(N, 40, .2)
    s['jet'] = ('loop', loopify(jet, F), -16)
    ap = load('celebration-applause-big.flac'); a0 = int(.7 * FS); ap = ap[a0:a0 + int(2.6 * FS)]
    voices = np.zeros(len(ap)); tt = np.arange(len(ap)) / FS
    for _ in range(26):  # cheering: vowels at different heights
        f = rng.uniform(170, 420) * (1 + .1 * np.sin(6.283 * rng.uniform(.4, 1.4) * tt + rng.uniform(0, 6)) + .006 * np.cumsum(rng.standard_normal(len(tt))) / 200)
        p = 2 * np.pi * np.cumsum(f) / FS; w = np.clip(np.sin(6.283 * rng.uniform(.25, .6) * tt + rng.uniform(0, 6)), 0, 1)
        voices += np.tanh(3 * np.sin(p)) * w * rng.uniform(.4, 1)
    voices = bp(voices, 450, 2100, 2)
    s['crowd'] = ('loop', loopify(unit(ap) + unit(voices) * .5, F), -19)

    # One-shots
    def shot(x, db): return ('shot', x, db)
    def lay(dur, *parts):
        y = np.zeros(int(dur * FS))
        for at, g, p in parts:
            i = int(at * FS); m = min(len(p), len(y) - i); y[i:i + m] += g * p[:m]
        y[-int(.03 * FS):] *= np.linspace(1, 0, int(.03 * FS)); return y
    pk = lambda x: x / (np.abs(x).max() + 1e-9)
    env = lambda d, dur: np.exp(-np.arange(int(dur * FS)) / FS / d)
    nb = lambda lo, hi, d, dur: pk(bp(rng.standard_normal(int(dur * FS)), lo, hi) * env(d, dur))
    metal, slam, deep, heavy, medium, light = [pk(load(f)) for f in ('cinematic-metal-big.flac', 'cinematic-slam-big.flac', 'impact-deep-hard.flac', 'impact-heavy-hard.flac', 'impact-medium-hard.flac', 'impact-light-hard.flac')]
    def panel(base, dur, dec):  # sheet metal: many uneven modes that die fast
        k = 34; f = base * np.sort(rng.uniform(1, 17, k)); return pk(np.tanh(modal(f, dec * rng.uniform(.35, 1.2, k) / (f / base) ** .45, rng.uniform(.3, 1, k) / (f / base) ** .35, dur) * .5))
    def bits(dur, rate, lo, hi): x = grains(dur, rate, lo, hi, .004, .022, .9, .5); return pk(x * np.exp(-np.arange(len(x)) / FS / (dur * .33)))
    for v in range(2):
        s[f'hitS{v}'] = shot(lay(.42, (0, .7, medium), (0, .55, panel(230 + 60 * v, .3, .05)), (.002, .5, nb(700, 5000, .012, .1)), (.03, .22, bits(.35, 40, 1200, 5200))), -4)
        s[f'hitM{v}'] = shot(lay(.85, (0, .9, heavy), (0, .75, panel(150 + 35 * v, .6, .1)), (0, .55, nb(300, 6500, .03, .25)), (.012, .4, panel(260, .4, .06)), (.05, .35, bits(.75, 60, 900, 6000))), -2)
        s[f'hitL{v}'] = shot(lay(1.7, (0, 1, deep), (0, .7, slam), (0, .85, panel(95 + 22 * v, 1.0, .17)), (0, .7, nb(200, 7500, .05, .5)), (.03, .55, panel(190, .7, .1)), (.07, .22, metal), (.06, .5, bits(1.5, 85, 1500, 8200)), (.14, .3, bits(1.3, 26, 500, 2400))), -1)
    s['clatter'] = shot(lay(.9, (0, .5, panel(320, .3, .05)), (.09, .4, panel(410, .25, .04)), (.21, .34, panel(290, .3, .05)), (.36, .25, panel(480, .2, .04)), (0, .4, bits(.85, 34, 900, 4500))), -6)
    s['knock'] = shot(lay(.22, (0, .8, light), (0, .5, panel(420, .18, .03)), (0, .35, nb(900, 4000, .01, .08))), -6)
    s['land'] = shot(lay(.6, (0, 1, pk(modal([48, 71, 96], [.09, .06, .04], [1, .7, .4], .5))), (0, .45, nb(80, 900, .04, .3)), (.012, .28, panel(130, .35, .05)), (.05, .3, bits(.5, 60, 600, 3800))), -3)
    s['shift'] = shot(lay(.16, (0, .6, panel(520, .1, .012)), (.028, .8, panel(390, .12, .016)), (.028, .4, pk(modal([120], [.02], [1], .12)))), -9)
    # Exhaust bangs: a crack through the same pipes as the engine
    h13 = load('ir_13.wav'); h16 = load('ir_a16.wav')
    for v in range(3):
        x = np.zeros(int(.5 * FS)); at = 0
        for q in range(1 + v):
            i = int(at * FS); m = int(.02 * FS); x[i:i + m] += rng.standard_normal(m) * np.exp(-np.arange(m) / FS / .0022) * (1 - .25 * q); at += rng.uniform(.045, .09)
        y = fftconvolve(x, h13)[:len(x)]; z = fftconvolve(x, h16)[:len(x)]
        s[f'pop{v}'] = shot(np.tanh(pk(pk(y) + .7 * pk(z)) * 2.2), -3)
    # Dump valve: flutter, then air
    d = .62; tt = np.arange(int(d * FS)) / FS; rate = 34 * np.exp(-tt * 1.3); fl = np.clip(np.sin(2 * np.pi * np.cumsum(rate) / FS), 0, 1) ** .7
    s['dump'] = shot((pk(bp(rng.standard_normal(len(tt)), 900, 7000)) * fl * np.exp(-tt / .2) + .45 * pk(bp(rng.standard_normal(len(tt)), 2500, 11000)) * np.exp(-tt / .11)) * np.minimum(1, tt / .006), -9)
    s['jetOn'] = shot(lay(.6, (0, 1, pk(modal([55, 82], [.11, .07], [1, .6], .5))), (0, .7, nb(150, 2600, .09, .5)), (0, .5, nb(2500, 11000, .05, .4))), -4)
    d = .7; tt = np.arange(int(d * FS)) / FS; w = np.exp(-((tt - .3) / .12) ** 2)
    s['pass'] = shot((unit(bp(rng.standard_normal(len(tt)), 150, 1100, 1)) + .4 * unit(bp(rng.standard_normal(len(tt)), 1200, 6000, 1))) * w, -7)
    # Space: a short outdoor echo off trees and rock (stereo, for the convolver)
    return s

# ---------------------------------------------------------------- files
def encode(name, parts, kbps):
    """parts: (key, kind, mono). Returns {key: [start, length]} in seconds."""
    out = []; at = 0; where = {}
    p = int(PAD * FS)
    for key, kind, x in parts:
        if kind == 'loop':
            seg = np.concatenate([np.tile(x, 2)[-p:] if len(x) < p else x[-p:], x, x[:p]]); start = at + p
        else:
            seg = np.concatenate([np.zeros(int(.06 * FS)), x, np.zeros(int(.06 * FS))]); start = at + int(.06 * FS)
        where[key] = [round(start / FS, 5), round(len(x) / FS, 5)]
        out.append(seg); at += len(seg)
    raw = np.clip(np.concatenate(out), -1, 1).astype('f4').tobytes()
    os.makedirs(OUT, exist_ok=True)
    f = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(FS), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f], input=raw, check=True)
    print(name, f'{at / FS:.1f} s', os.path.getsize(f) // 1024, 'kB')
    return where

def main():
    exe = os.path.join(tempfile.mkdtemp(), 'engine')
    subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-o', exe, f'{HERE}/engine.c', '-lm'], check=True)
    only = sys.argv[1:]
    eng = {}
    for car, e in ENGINES.items():
        if only and car not in only: continue
        parts = []; pts = rpm_points(*e['rpm'])
        for i, r in enumerate(pts):
            for on in (True, False):
                parts.append((f"{'on' if on else 'off'}{i}", 'loop', run_engine(exe, e, r, on, 7 + i * 2 + on)))
        w = encode(f'engine-{car}', parts, 96)
        eng[car] = dict(rpm=pts, on=[w[f'on{i}'] for i in range(POINTS)], off=[w[f'off{i}'] for i in range(POINTS)])
    if only:  # new banks go into soundMap.ts on their own lines, everything else stays
        p = f'{ROOT}/src/fx/soundMap.ts'; s = open(p).read()
        j = lambda a: '[' + ', '.join(f'[{s}, {l}]' for s, l in a) + ']'
        for c, b in eng.items():
            line = f"  {c}: {{ rpm: {b['rpm']}, on: {j(b['on'])}, off: {j(b['off'])} }},\n"
            i = s.find(f'  {c}: {{ rpm'); e = s.index('\n', i) + 1 if i >= 0 else s.index('};\n\nexport const WORLD')
            s = s[:i if i >= 0 else e] + line + s[e:]
        open(p, 'w').write(s)
        return
    parts = [(k, kind, norm(x, db) if kind == 'loop' else x / np.abs(x).max() * 10 ** (db / 20)) for k, (kind, x, db) in world().items()]
    w = encode('world', parts, 112)
    kinds = {k: kind for k, kind, _ in parts}
    with open(f'{ROOT}/src/fx/soundMap.ts', 'w') as f:
        f.write('// Made by tools/sound/make_sounds.py: do not edit. [start, length] in seconds inside each file.\n')
        f.write("import type { CarId } from '../types';\n\nexport type Span = readonly [number, number];\nexport interface EngineBank {\n  /** Engine speed of each recording; on = pulling, off = lifted. */\n  rpm: readonly number[];\n  on: readonly Span[];\n  off: readonly Span[];\n}\n\n")
        j = lambda a: '[' + ', '.join(f'[{s}, {l}]' for s, l in a) + ']'
        f.write('export const ENGINE_BANKS: Record<CarId, EngineBank> = {\n' + ''.join(f"  {c}: {{ rpm: {b['rpm']}, on: {j(b['on'])}, off: {j(b['off'])} }},\n" for c, b in eng.items()) + '};\n\n')
        f.write('export const WORLD = {\n' + ''.join(f'  {k}: [{s}, {l}],\n' for k, (s, l) in w.items()) + '} as const satisfies Record<string, Span>;\n')
        f.write('export type WorldSound = keyof typeof WORLD;\n')

main()
