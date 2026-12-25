"""Synthesis: choir (glottal source + formant bank), supersaws, plucks, sub, drums, music box, risers, impacts."""
import numpy as np, scipy.signal as ss
from numba import njit
from dsp import *
mtof = lambda k: 440 * 2 ** ((k - 69) / 12)
nz = lambda n, s=0: np.random.default_rng(s).standard_normal((int(n), 2)).astype(np.float32)

@njit(cache=True, fastmath=True)
def blep(p, d):
    if p < d: x = p / d; return x + x - x * x - 1
    if p > 1 - d: x = (p - 1) / d; return x * x + x + x + 1
    return 0.0
@njit(cache=True, fastmath=True)
def saw_add(out, s, n, f, gl, gr, ph, atk, rel, dur, vd, vf, vph, scoop, sq):
    """polyBLEP saw/square voice with scoop, delayed vibrato, slow drift"""
    dr = 0.0; seed = int(ph * 1e6) + 7
    for k in range(n):
        i = s + k
        e = min(1.0, k / atk)
        e = e * e * (3 - 2 * e)
        if k > dur: 
            x = 1 - (k - dur) / rel
            if x <= 0: break
            e *= x * x
        if (k & 255) == 0:
            seed = (seed * 1103515245 + 12345) & 0x7fffffff; dr += 0.06 * ((seed / 0x7fffffff - .5) * 2 - dr)
        v = vd * min(1.0, k / 14000.0) * np.sin(vph + 6.2831853 * vf * k / SR)
        d = f * (1 + v + dr * vd * .8 - scoop * np.exp(-k / 2200.0)) / SR
        ph += d
        if ph >= 1: ph -= 1
        y = 2 * ph - 1 - blep(ph, d)
        if sq > 0:
            q = ph + sq
            if q >= 1: q -= 1
            y -= 2 * q - 1 - blep(q, d)
        if 0 <= i < out.shape[0]: out[i, 0] += y * e * gl; out[i, 1] += y * e * gr

FORM = {  # f, bw, dB   (classic published formant tables)
 'S': dict(a=[(800, 80, 0), (1150, 90, -6), (2900, 120, -24), (3900, 130, -22), (4950, 140, -44)], u=[(325, 50, 0), (700, 60, -16), (2700, 170, -35), (3800, 180, -40), (4950, 200, -60)]),
 'A': dict(a=[(800, 80, 0), (1150, 90, -4), (2800, 120, -20), (3500, 130, -30), (4950, 140, -55)], u=[(325, 50, 0), (700, 60, -12), (2530, 170, -30), (3500, 180, -40), (4950, 200, -64)]),
 'T': dict(a=[(650, 80, 0), (1080, 90, -6), (2650, 120, -10), (2900, 130, -11), (3250, 140, -22)], u=[(350, 40, 0), (600, 60, -16), (2700, 100, -19), (2900, 120, -16), (3300, 120, -28)]),
 'B': dict(a=[(600, 60, 0), (1040, 70, -7), (2250, 110, -11), (2450, 120, -11), (2750, 130, -20)], u=[(350, 40, 0), (450, 80, -14), (2400, 100, -30), (2675, 120, -28), (2950, 120, -36)])}
def choir(n, notes, part, vowel='a', singers=9, seed=11):
    """notes (t,d,k,v). Every singer has own timing, pitch, vibrato; three formant sizes per section."""
    r = np.random.default_rng(seed); out = np.zeros((n, 2), np.float32); G = 3
    src = [np.zeros((n, 2), np.float64) for _ in range(G)]; br = np.zeros(n)
    for t, d, k, v in notes:
        for i in range(singers):
            p = (i / (singers - 1) - .5) * 1.5; gl, gr = pan(np.clip(p, -1, 1)); g = .05 * v ** 1.5
            s = int((t + r.normal(-.012, .014)) * SR); D = int((d - .02 + r.normal(0, .02)) * SR); rel = int(r.uniform(.12, .22) * SR); a = max(600, int(r.uniform(.035, .075) * SR * (1.7 if d > .8 else 1)))
            saw_add(src[i % G], s, D + rel, mtof(k + r.normal(0, .09)), g * gl, g * gr, r.uniform(), a, rel, max(D, a), r.uniform(.004, .011), r.uniform(4.8, 6.1), r.uniform(0, 6.28), r.uniform(0, .022), 0.0)
        a, b = int(t * SR), int((t + d) * SR); br[max(0,a):b] += v ** 2 * np.hanning(max(1, b - max(0,a)) * 2)[:max(1, b - max(0,a))][::-1][:max(0, len(br[max(0,a):b]))]
    noise = nz(n, seed) * (br[:, None] * .02)
    for j in range(G):
        x = ss.sosfilt(np.array([bq('lp', 2300, .5)]), src[j] , axis=0) * 1.5 + noise; sc = 1 + (j - 1) * .045
        for f, bw, dB in FORM[part][vowel]:
            f *= sc; q = f / (bw * 1.7); out += (ss.sosfilt(np.array([bq('bp', f, q)]), x, axis=0) * db(dB * (.8 if f < 2000 else .62)) * (f / 700) ** .85).astype(np.float32)
        out += (x * .05).astype(np.float32)
    return out

def supersaw(n, notes, voices=7, det=.16, atk=.004, rel=.12, sq=0.0, seed=21, w=.9):
    r = np.random.default_rng(seed); out = np.zeros((n, 2), np.float64)
    for t, d, k, v in notes:
        for i in range(voices):
            x = (i / max(1, voices - 1) - .5) * 2 if voices > 1 else 0; gl, gr = pan(x * w * (1 if i % 2 else -1)); g = .16 * v / voices ** .5
            R = int(rel * SR); D = int(d * SR)
            saw_add(out, int(t * SR), D + R, mtof(k + det * x * abs(x) ** .3 + r.normal(0, .01)), g * gl, g * gr, r.uniform(), max(40, int(atk * SR)), R, D, 0.0, 5, 0, 0.0, sq)
    return out.astype(np.float32)
def pluck(n, notes, fmax=7000, dec=.16, res=.35, **kw):
    """supersaw through a per-note decaying filter"""
    x = supersaw(n, notes, **kw); fc = np.full(n, 180.0)
    for t, d, k, v in notes:
        a = int(t * SR); m = min(n - a, int(SR * 1.2)); e = np.exp(-np.arange(m) / (dec * SR)); fc[a:a + m] = np.maximum(fc[a:a + m] if 0 else 180, 180 + fmax * v * e + mtof(k) * .7)
    return svf_lp(x, fc, res)
def sub(n, notes):
    out = np.zeros((n, 2), np.float32)
    for t, d, k, v in notes:
        a = int(t * SR); D = int(d * SR); m = min(D + int(.05 * SR), n - a); T = np.arange(m) / SR; f = mtof(k)
        y = np.sin(2 * np.pi * f * T) + .34 * np.sin(4 * np.pi * f * T) + .2 * np.sin(6 * np.pi * f * T) + .1 * np.sin(8 * np.pi * f * T)
        e = np.minimum(1, T / .012) * np.clip((D / SR + .05 - T) / .05, 0, 1); out[a:a + m] += (np.tanh(y * 1.6) * e * v * .5)[:, None].astype(np.float32)
    return out

def musicbox(n, notes, seed=9, bright=1.0):
    """plucked steel tine: clamped-bar partials, tiny comb click, per-tine detune"""
    r = np.random.default_rng(seed); out = np.zeros((n, 2), np.float32); det = {}
    for t, d, k, v in notes:
        k0 = det.setdefault(k, r.normal(0, .035)); f = mtof(k + k0); m = int(2.6 * SR); a = int((t + r.normal(0, .004)) * SR)
        if a < 0: a = 0
        m = min(m, n - a); T = np.arange(m) / SR; p = np.clip((k - 78) / 30, -.6, .6); gl, gr = pan(p)
        y = np.sin(2 * np.pi * f * T) * np.exp(-T * (1.5 + (k - 60) * .05)) + .16 * np.sin(2 * np.pi * f * 2.003 * T + 1) * np.exp(-T * 4) \
          + bright * v * .30 * np.sin(2 * np.pi * min(f * 6.27, 15000) * T) * np.exp(-T * 16) + bright * v * .10 * np.sin(2 * np.pi * min(f * 9.1, 17000) * T) * np.exp(-T * 45)
        c = r.standard_normal(min(m, 900)) * np.exp(-np.arange(min(m, 900)) / 120) * .05 * v; y[:len(c)] += c
        y *= np.minimum(1, T / .0008) * v ** 1.4 * .22 * np.exp(-np.maximum(0, T - d) / .22)  # damper: neighbouring semitones must not smear
        out[a:a + m, 0] += (y * gl).astype(np.float32); out[a:a + m, 1] += (y * gr).astype(np.float32)
    return out

def put(out, x, t, g=1., p=0.):
    a = int(round(t * SR)); s = 0
    if a < 0: s = -a; a = 0
    m = min(len(x) - s, len(out) - a)
    if m > 0:
        gl, gr = pan(p); out[a:a + m, 0] += x[s:s + m, 0] * g * gl; out[a:a + m, 1] += x[s:s + m, 1] * g * gr
def st(y): return np.stack([y, y], 1).astype(np.float32)
def kick_s(punch=1.0):
    T = np.arange(int(.42 * SR)) / SR; f = 47 + 150 * np.exp(-T * 38) + 900 * np.exp(-T * 260) * punch; y = np.sin(2 * np.pi * np.cumsum(f) / SR)
    y = np.tanh(y * 1.9 * np.exp(-T * 6.5)) * np.clip((.42 - T) / .06, 0, 1) * np.minimum(1, T / .0006); c = nz(len(T), 5)[:, 0] * np.exp(-T * 300) * .3 * punch
    return st((y + c) * .8)
def hat_s(dec=.03, seed=1, f=7600):
    T = np.arange(int(max(.12, dec * 7) * SR)) / SR; y = sum(np.sign(np.sin(2 * np.pi * h * T * 1.0 + i)) for i, h in enumerate([5290, 6317, 7411, 8963, 9907, 11213])) / 6
    x = nz(len(T), seed) * .8 + st(y) * .35; return eq(x, ('hp', f, .8), ('hp', f, .7), ('pk', 10500, 1, 3)) * np.exp(-T / dec)[:, None] * np.minimum(1, T / .0005)[:, None] * .5
def clap_s(seed=3):
    T = np.arange(int(.35 * SR)) / SR; e = np.zeros(len(T))
    for d in (0, .010, .019, .028): e += (T >= d) * np.exp(-np.maximum(0, T - d) * (150 if d < .028 else 17))
    return eq(nz(len(T), seed), ('hp', 700), ('pk', 1500, 1, 7), ('lp', 9500)) * e[:, None] * .3
def snare_s(dec=.12, seed=4):
    T = np.arange(int(.35 * SR)) / SR; b = np.sin(2 * np.pi * np.cumsum(185 + 120 * np.exp(-T * 60)) / SR) * np.exp(-T * 24)
    return st(b * .5) + eq(nz(len(T), seed), ('hp', 1400), ('hs', 7000, .7, 3)) * np.exp(-T / dec)[:, None] * .3
def noise_riser(dur, f0=300, f1=9000, q=1.1, seed=6, curve=2.2, stop=.012):
    n = int(dur * SR); u = np.arange(n) / n; x = nz(n, seed); fc = f0 * (f1 / f0) ** (u ** 1.1)
    lo = svf_lp(x, fc, .55); hi = svf_lp(x, fc * .35, .1); e = u ** curve * np.clip((1 - u) * dur / stop, 0, 1); return ((lo - hi) * e[:, None] * .5).astype(np.float32)
def tone_riser(dur, k0, k1, seed=8, curve=1.8, voices=5):
    n = int(dur * SR); u = np.arange(n) / n; out = np.zeros((n, 2)); r = np.random.default_rng(seed)
    for i in range(voices):
        f = mtof(k0 + (k1 - k0) * u ** 1.4 + (i - voices // 2) * .12); ph = np.cumsum(f) / SR + r.uniform(); y = 2 * (ph % 1) - 1; gl, gr = pan((i / (voices - 1) - .5) * 1.6); out += np.stack([y * gl, y * gr], 1)
    out = svf_lp(out.astype(np.float32), 200 + 6500 * u ** 2.5, .25); return (out * (u ** curve * np.clip((1 - u) * dur / .012, 0, 1))[:, None] * .1).astype(np.float32)
def impact(size=1.0, seed=2):
    n = int(2.8 * size * SR); T = np.arange(n) / SR; f = 34 + 62 * np.exp(-T * 7) + 260 * np.exp(-T * 60); b = np.tanh(2.2 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-T * 2.3 / size))
    x = nz(n, seed); w = svf_lp(x, 90 + 7000 * np.exp(-T * 9), .1) * np.exp(-T * 3.2 / size)[:, None]; return (st(b * .75) + w * .55) * np.minimum(1, T / .001)[:, None].astype(np.float32) * np.clip((n / SR - T) / .3, 0, 1)[:, None].astype(np.float32)
def wind(n, seed=31):
    r = np.random.default_rng(seed); x = nz(n, seed); T = np.arange(n) / SR; m = 520 + 260 * np.sin(T * .9) + 160 * np.sin(T * 2.3 + 1) + 90 * np.sin(T * 4.1)
    y = svf_lp(x, m, .82) - svf_lp(x, m * .6, .2); return y * (.7 + .3 * np.sin(T * 1.3 + 2))[:, None].astype(np.float32) * .12
