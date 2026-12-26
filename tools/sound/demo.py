#!/usr/bin/env python3
"""Mixes a short drive per car from the finished files, with the same blending as src/fx/engineVoice.ts."""
import re, subprocess, sys, json
import numpy as np
ROOT = __file__.rsplit('/tools/', 1)[0]; FS = 44100
def dec(n): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{ROOT}/src/assets/sound/{n}.mp3','-f','f32le','-ac','1','-ar',str(FS),'-'],capture_output=True).stdout,'f4').astype('f8')
src = open(f'{ROOT}/src/fx/soundMap.ts').read()
def bank(c):
    m = re.search(rf"  {c}: \{{ rpm: (\[.*?\]), on: (\[\[.*?\]\]), off: (\[\[.*?\]\]) \}}", src); return [json.loads(q) for q in m.groups()]
WORLD = {k: json.loads(v) for k, v in re.findall(r"  (\w+): (\[[\d., ]+\]),", src)}
def drive(car):
    rpm, on, off = bank(car); b = dec(f'engine-{car}'); w = dec('world'); lo, hi = rpm[0], rpm[-1]
    dt = 1/FS; T = 11.5; n = int(T*FS); t = np.arange(n)*dt
    R = np.full(n, lo*1.02, 'f8'); ld = np.zeros(n); shifts = []
    # idle, blip, three gears, lift, brake down
    def seg(a, z, r0, r1, l, curve=1.0):
        i, j = int(a*FS), int(z*FS); u = np.linspace(0, 1, j-i)**curve; R[i:j] = r0+(r1-r0)*u; ld[i:j] = l
    seg(.9, 1.15, lo, hi*.6, 1); seg(1.15, 1.8, hi*.6, lo*1.1, 0)
    seg(2, 3.7, lo*1.3, hi*.97, 1, .8); seg(3.7, 5.7, hi*.64, hi*.97, 1, .85); seg(5.7, 8.2, hi*.7, hi*.95, 1, .85); shifts = [3.7, 5.7]
    seg(8.2, 9.6, hi*.95, hi*.5, 0); seg(9.6, 9.75, hi*.5, hi*.72, .8); seg(9.75, 11.5, hi*.72, lo*1.3, 0)
    for a in shifts: i = int(a*FS); ld[i:i+int(.09*FS)] = 0
    k = 1-np.exp(-1/(.035*FS))
    from scipy.signal import lfilter
    R = lfilter([k], [1, k-1], R, zi=[R[0]*(1-k)])[0]; k2 = 1-np.exp(-1/(.03*FS)); ld = lfilter([k2], [1, k2-1], ld)
    y = np.zeros(n); lr = np.log(np.array(rpm, 'f8')); pos = np.interp(np.log(R), lr, np.arange(len(rpm)))
    for i in range(len(rpm)):
        wt = np.clip(1-np.abs(pos-i), 0, 1); wt = np.sin(wt*np.pi/2)
        rate = np.cumsum(R/rpm[i])
        for sp, g in ((on[i], np.sqrt(ld)*(.5+.5*(R-lo)/(hi-lo))), (off[i], np.sqrt(1-ld)*(.34+.22*(R-lo)/(hi-lo)))):
            s, l = sp; p = s*FS + np.mod(rate, l*FS); y += wt*g*np.interp(p, np.arange(len(b)), b)
    def shot(k, at, g):
        s, l = WORLD[k]; x = w[int(s*FS):int((s+l)*FS)]; i = int(at*FS); m = min(len(x), n-i); y[i:i+m] += g*x[:m]
    for a in shifts: shot('shift', a, .5)
    shot('pop1', 8.35, .7); shot('pop0', 9.1, .5)
    if car in ('blitz','zero','kaze'): [shot('dump', a, .7) for a in (3.72, 5.72, 8.22)]
    s, l = WORLD['gravel']; sp = np.clip((t-2)/6, 0, 1); y += .3*sp*np.interp(s*FS+np.mod(np.arange(n), l*FS), np.arange(len(w)), w)
    return np.tanh(y*1.1)
if __name__ == '__main__':
    cars = sys.argv[2:] or ['comet','vagn','lucciola','mule','ferro','blitz','zero','kaze']
    y = np.concatenate([np.concatenate([drive(c), np.zeros(int(.5*FS))]) for c in cars])
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(FS),'-ac','1','-i','-','-b:a','160k',sys.argv[1]], input=(y*.9).astype('f4').tobytes(), check=True)
