"""DSP toolbox: numba kernels, filters, reverb, dynamics. All audio is float32 (n,2) @ 44.1 kHz."""
import numpy as np, scipy.signal as ss, scipy.fft as sf
from numba import njit, prange
SR = 44100
db = lambda x: 10 ** (x / 20)

@njit(cache=True, fastmath=True)
def place(out, src, start, off, ratio, gl, gr, dur, atk, rel, vib_d, vib_f, vib_ph, tail_len):
    """mix a (n,2) sample into out: cubic interpolation, start sample (float), offset into src, ratio, held for dur
    samples then exponential-ish release. vib_d in ratio units (delayed onset)."""
    n, m = out.shape[0], src.shape[0]
    pos = off; i0 = int(np.floor(start)); pos += (i0 + 1 - start) * ratio * 0.0
    total = int(dur + tail_len)
    ph = vib_ph; w = 2 * np.pi * vib_f / SR
    for k in range(total):
        j = int(pos)
        if j + 2 >= m: break
        f = pos - j
        env = 1.0
        if k < atk: env = k / atk
        if k > dur:
            x = (k - dur) / rel
            env *= np.exp(-3.5 * x)
            if env < 1e-4: break
        i = i0 + k
        if 0 <= i < n:
            for c in range(2):
                a = src[j - 1, c] if j > 0 else 0.0
                b = src[j, c]; d = src[j + 1, c]; e = src[j + 2, c]
                y = b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)))
                out[i, c] += y * env * (gl if c == 0 else gr)
        r = ratio
        if vib_d > 0: r = ratio * (1 + vib_d * min(1.0, k / 12000.0) * np.sin(ph)); ph += w
        pos += r

def bq(kind, f, q=0.707, g=0.0):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q)
    if kind == 'lp': b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'hp': b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'bp': b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'pk': b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    else:
        r = 2 * np.sqrt(A) * al
        if kind == 'ls': b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]; a = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
        else: b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]; a = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    b = np.array(b) / a[0]; a = np.array(a) / a[0]
    return np.concatenate([b, a])
def eq(x, *bands):
    """eq(x, ('hp',40), ('pk',300,1,-3), ('hs',8000,.7,2))"""
    return ss.sosfilt(np.array([bq(*b) for b in bands]), x, axis=0).astype(np.float32)

@njit(cache=True, fastmath=True)
def svf_lp(x, fc, res):
    """zero-delay state variable lowpass with per-sample cutoff; x (n,2)"""
    y = np.zeros_like(x)
    for c in range(x.shape[1]):
        s1 = 0.0; s2 = 0.0
        for i in range(x.shape[0]):
            g = np.tan(np.pi * min(fc[i], 20000.0) / SR); k = 2 - 2 * res
            a1 = 1 / (1 + g * (g + k)); v3 = x[i, c] - s2
            v1 = a1 * s1 + a1 * g * v3; v2 = s2 + g * v1
            s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
            y[i, c] = v2
    return y

def make_ir(t60=2.8, pre=0.018, hf=0.35, lf=1.15, size=1.0, er=0.5, seed=1, bright=9000):
    """synthetic hall: velvet early reflections + band-wise decaying diffuse tail, decorrelated L/R (with a mono-ish bass)."""
    r = np.random.default_rng(seed); n = int((t60 * 1.25 + pre) * SR); t = np.arange(n) / SR
    out = np.zeros((n, 2), np.float64)
    edges = [0, 180, 400, 900, 2000, 4200, 8000, 20000]
    m = [lf, 1.12, 1.0, .95, .8, (.8 + hf) / 2 * .8, hf]
    base = r.standard_normal((n, 3)); w = [.55, .3, .12, 0, 0, 0, 0]
    F = sf.rfft(base, axis=0); fr = sf.rfftfreq(n, 1 / SR)
    for b in range(7):
        lo, hi = edges[b], edges[b + 1]
        H = 1 / (1 + (lo / np.maximum(fr, 1)) ** 8) * (1 / (1 + (fr / hi) ** 8)) if lo else 1 / (1 + (fr / hi) ** 8)
        x = sf.irfft(F * H[:, None], n, axis=0) * np.exp(-6.91 * t / (t60 * m[b]))[:, None]
        k = w[b]; out[:, 0] += x[:, 0] * (1 - k) + x[:, 2] * k; out[:, 1] += x[:, 1] * (1 - k) + x[:, 2] * k
    build = np.clip(t / (.035 * size), 0, 1) ** .7  # diffuse build-up
    out *= build[:, None]
    e = np.zeros((n, 2))
    for i in range(26):
        d = .006 + .085 * size * (i / 26) ** 1.25 + r.uniform(0, .004); c = i % 2
        g = er * (1 - i / 30) * r.choice([-1, 1]) * r.uniform(.6, 1)
        j = int(d * SR); e[j, c] += g; e[j + int(r.uniform(4, 20)), 1 - c] += g * .45
    e = ss.sosfilt(np.array([bq('lp', 7000)]), e, axis=0)
    out = out / np.sqrt((out ** 2).sum() / 2) + e / max(1e-9, np.sqrt((e ** 2).sum() / 2)) * er
    p = int(pre * SR); out = np.vstack([np.zeros((p, 2)), out])[:n]
    out = ss.sosfilt(np.array([bq('hp', 90), bq('lp', bright, .6)]), out, axis=0)
    fade = np.ones(n); L = int(.2 * n); fade[-L:] = np.cos(np.linspace(0, np.pi / 2, L)) ** 2
    return (out * fade[:, None] / np.sqrt((out ** 2).sum() / 2)).astype(np.float32)
def conv(x, ir): return ss.oaconvolve(x, ir, axes=0)[:len(x)].astype(np.float32)

@njit(cache=True, fastmath=True)
def follow(lev, atk, rel):
    out = np.empty_like(lev); a = np.exp(-1 / (atk * SR)); r = np.exp(-1 / (rel * SR)); s = 0.0
    for i in range(len(lev)):
        x = lev[i]; k = a if x > s else r; s = x + k * (s - x); out[i] = s
    return out
def comp(x, thr=-18, ratio=2, atk=.02, rel=.2, knee=6, makeup=0, sc=None, mix=1.0):
    s = x if sc is None else sc
    p = follow((s ** 2).mean(1).astype(np.float64), atk, rel); L = 10 * np.log10(p + 1e-10)
    o = L - thr; g = np.where(o < -knee / 2, 0, np.where(o > knee / 2, o, (o + knee / 2) ** 2 / (2 * knee))) * (1 / ratio - 1)
    return (x * (1 - mix) + x * mix * db(g + makeup)[:, None]).astype(np.float32)

@njit(cache=True)
def _lim(pk, look, rel):
    n = len(pk); g = np.ones(n); need = np.where(pk > 1, 1 / pk, 1.0)
    # sliding minimum over the look-ahead window
    dq = np.empty(n, np.int64); h = 0; t = 0; mn = np.ones(n)
    for i in range(n + look):
        if i < n:
            while t > h and need[dq[t - 1]] >= need[i]: t -= 1
            dq[t] = i; t += 1
        j = i - look
        if j >= 0:
            while dq[h] < j: h += 1
            mn[j] = need[dq[h]]
    s = 1.0; k = np.exp(-1 / (rel * SR))
    for i in range(n):
        s = mn[i] if mn[i] < s else mn[i] + k * (s - mn[i]); g[i] = s
    return g
def limiter(x, ceil=-1.2, look=.004, rel=.09):
    c = db(ceil); up = ss.resample_poly(x, 4, 1, axis=0)
    pk = np.abs(up).max(1); pk = pk[:len(x) * 4].reshape(-1, 4).max(1) / c
    L = int(look * SR); g = _lim(pk, L * 2, rel)
    w = np.hanning(L * 2 + 1); w /= w.sum()
    g = np.convolve(np.concatenate([np.full(L, g[0]), g, np.full(L, g[-1])]), w, 'same')[L:-L]
    # gain is a smoothed look-ahead minimum: shift so the smoothing window lies inside the minimum window
    g2 = np.concatenate([np.full(L, g[0]), g])[:len(g)]
    return (x * np.minimum(g2, 1)[:, None]).astype(np.float32)
def softclip(x, drive=1.0): return (np.tanh(x * drive) / drive).astype(np.float32)
def width(x, w):
    m, s = x.mean(1), (x[:, 0] - x[:, 1]) / 2 * w; return np.stack([m + s, m - s], 1).astype(np.float32)
def monobass(x, f=120):
    s = (x[:, 0] - x[:, 1]) / 2; s = ss.sosfilt(np.array([bq('hp', f), bq('hp', f)]), s); m = x.mean(1); return np.stack([m + s, m - s], 1).astype(np.float32)
def pan(p): a = (p + 1) * np.pi / 4; return np.cos(a) * 1.414, np.sin(a) * 1.414
