"""UI / fireworks sounds, packed in one sprite. python sfx.py -> out/sfx.wav + sprite map printed and patched into src/audio.js"""
import json, re, pathlib
from master import *
def fin(y, dur, pk=.8, rv=0., hall=None):
    n = int(dur * SR); z = np.zeros((n, 2), np.float32); m = min(n, len(y)); z[:m] = y[:m]
    if rv: z = z + conv(z, hall if hall is not None else HALL) * rv
    k = int(.12 * n); z[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5; return z / np.abs(z).max() * pk
HALL = make_ir(1.8, .012, .35, seed=12); COLD = make_ir(4, .03, .5, seed=13, bright=12000); FAR = make_ir(2.6, .05, .2, seed=14, bright=4000)
r = np.random.default_rng(5); T = lambda d: np.arange(int(d * SR)) / SR
def tear():   # paper: dense random fibre snaps whose rate and pitch rise with the pull, plus the perforation ticks
    d = .72; n = int(d * SR); u = T(d) / d; x = np.zeros((n, 2), np.float32); g = (r.random(n) < .012 + .03 * u) * r.standard_normal(n); body = svf_lp(nz(n, 41), 2500 + 5500 * u, .3) * .35
    x += eq(st(g * 2.2), ('hp', 900), ('pk', 3200, .8, 6)) + eq(body, ('hp', 700)); am = np.clip(np.interp(u, [0, .06, .3, .55, .8, .93, 1], [0, 1, .55, .9, .7, 1.2, 0]) * (1 + .35 * r.standard_normal(n // 300 + 1).repeat(300)[:n]), 0, 2); x *= am[:, None].astype(np.float32)
    for i in range(17): put(x, hat_s(.004, i, 2500), .02 + d * .9 * (i / 17) ** .9, .55)
    put(x, hat_s(.03, 3, 1500), d - .05, .9); return fin(x, 1.0, .8, .10)
def foil(): # holographic shimmer: glassy partial cloud
    x = np.zeros((int(1.1 * SR), 2), np.float32)
    for i in range(46): t = r.uniform(0, .75) ** 1.1; f = r.choice([2637, 3136, 3520, 4186, 4699, 5274, 6272, 7040, 8372]) * r.uniform(.995, 1.005); q = T(.3); put(x, st(np.sin(2 * np.pi * f * q) * np.exp(-q * r.uniform(14, 40)) * np.minimum(1, q / .003)), t, .1 * (1 - t * .6), r.uniform(-.9, .9))
    x[:] += eq(nz(len(x), 9), ('hp', 6000)) * (.05 * np.exp(-((np.arange(len(x)) / SR - .25) / .18) ** 2))[:, None].astype(np.float32); return fin(x, 1.5, .55, .35, COLD)
def whoosh(d=.75, f=1800, s=1):
    n = int(d * SR); u = np.arange(n) / n; x = nz(n, s); fc = 250 + f * np.sin(np.pi * u ** .8) ** 2; y = (svf_lp(x, fc, .5) - svf_lp(x, fc * .4, 0)) * (np.sin(np.pi * u ** .85) ** 2)[:, None]; p = np.linspace(-.7, .7, n); return fin(y * np.stack([1 - np.maximum(p, 0), 1 + np.minimum(p, 0)], 1), d + .3, .6, .15)
def boom(s, f=1.0):   # firework burst: sharp crack, chest thump, rolling city echo
    n = int(2.6 * SR); t = np.arange(n) / SR; x = impact(1.0, s)[:n]; x = np.pad(x, ((0, n - len(x)), (0, 0))); c = svf_lp(nz(n, s + 20), 500 + 9000 * np.exp(-t * 30), .1) * np.exp(-t * 11)[:, None]; w = wav(gl(M_ + 'Bass Drum 2/*hit_ff*')[0]); y = x * .7 + c * .9; put(y, w / np.abs(w).max(), 0, .7)
    if f != 1: y = ss.resample(y, int(n / f), axis=0).astype(np.float32)
    return fin(y, 2.4, .85, .35, FAR)
def crackle(s):
    q = np.random.default_rng(s); x = np.zeros((int(1.7 * SR), 2), np.float32)
    for i in range(120): t = .02 + q.beta(1.3, 2.4) * 1.5; k = T(.03); put(x, st(q.standard_normal(len(k)) * np.exp(-k * q.uniform(250, 700))), t, q.uniform(.1, .6) * (1 - t / 1.9), q.uniform(-1, 1))
    return fin(eq(x, ('hp', 1400), ('pk', 4500, .8, 5)), 1.8, .6, .16, FAR)
def notes(inst, ks, step, dur, rv, pk=.6, v=.7, extra=None):
    x = np.zeros((int(dur * SR), 2), np.float32); ns = [(.004 + i * step, 1.5, k, v * (1 - .03 * i)) for i, k in enumerate(ks)]; I(inst).render(x, ns, rel=.8, spread=.5, human=0); x += musicbox(len(x), ns) * (extra or 0); return fin(x, dur, pk, rv, COLD)
def click(): q = T(.06); y = np.sin(2 * np.pi * 1900 * q) * np.exp(-q * 160) + .5 * np.sin(2 * np.pi * 3100 * q) * np.exp(-q * 260); return fin(st(y) + hat_s(.003, 2, 3000)[:len(q)] * .6, .12, .45)
def shutter():
    x = np.zeros((int(.4 * SR), 2), np.float32)
    for t, g, f in ((0, 1, 1800), (.012, .5, 3200), (.085, .8, 1400), (.097, .5, 2600), (.13, .25, 4000)): k = T(.05); put(x, eq(st(r.standard_normal(len(k)) * np.exp(-k * 170)), ('hp', 500), ('pk', f, 2, 9)), t, g)
    return fin(x, .4, .6, .06)
def powerdown():
    q = T(1.5); u = q / 1.5; f = 220 * (1 - u) ** 1.6 + 24; ph = np.cumsum(f) / SR; y = sum((2 * ((ph * m_) % 1) - 1) for m_ in (1, 1.007, 1.5, 2.01)) / 4; x = svf_lp(st(y), 200 + 5000 * (1 - u) ** 2, .3) * ((1 - u) ** .7)[:, None]; b = np.zeros_like(x); put(b, impact(.8, 3), 0, .5); return fin((x + b).astype(np.float32), 1.9, .75, .2)
items = dict(tear=[tear()], foil=[foil()], whoosh=[whoosh(.7, 1800, 1), whoosh(.9, 1200, 2)], boom=[boom(3), boom(6, 1.15), boom(9, .85)], crackle=[crackle(1), crackle(2)], sparkle=[notes('glk', [84, 88, 91, 96, 100, 103], .055, 1.5, .4, extra=.5), notes('glk', [103, 98, 96, 91, 88, 86], .05, 1.5, .4, extra=.5)], click=[click()], shutter=[shutter()], bell=[notes('tub', [72], 0, 2.8, .3, .7, .8), notes('tub', [79], 0, 2.6, .3, .65, .8)], powerdown=[powerdown()])
pos = 0.; parts = []; mp_ = {}
for k, l in items.items():
    for y in l:
        mp_.setdefault(k, []).append([round(pos, 3), round(len(y) / SR, 3)]); L_ = int(np.ceil((len(y) / SR + .06) * 20) / 20 * SR); z = np.zeros((L_, 2), np.float32); z[:len(y)] = y; parts.append(z); pos += L_ / SR
sfile.write(f'{OUT}/sfx.wav', np.concatenate(parts), SR, subtype='FLOAT'); js = json.dumps(mp_).replace('"', '').replace(' ', ''); print(js, pos)
p = pathlib.Path(__file__).parents[2] / 'src/audio.js'; p.write_text(re.sub(r'/\*SPRITE\*/.*?/\*END\*/', lambda m_: '/*SPRITE*/' + js + '/*END*/', p.read_text(), flags=re.S))
