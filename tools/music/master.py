"""mix, section levelling, master bus. python master.py show|loop"""
import sys, time
from render import *
METER = pyln.Meter(SR)
def lufs(x):
    if len(x) < .41 * SR: x = np.pad(x, ((0, int(.42 * SR) - len(x)), (0, 0)))
    v = METER.integrated_loudness(x.astype(np.float64)); return v if np.isfinite(v) else -70.
END = 130.6; CUT = 73.9
AUTO = {'mb': [(0, 3), (8, 1), (24, 0), (125.9, 0), (126.2, 3), (127, 9), (131, 11)], 'STRL': [(0, 0), (30, -1), (75, -2), (115.8, -2), (116.2, -5), (131, -5)], 'BELL': [(0, 0), (21, 0), (26, 6), (72, 6), (73.5, 0), (75.5, 3), (76, 7), (123, 6), (124.6, 5), (126, 0), (131, 0)],
  'PERC': [(0, 5), (75, 6), (84, 7), (131, 7)], 'CYM': [(0, 0), (8, 5), (123.8, 6), (123.95, 0), (131, 0)], 'WW': [(0, 4), (40, 6), (131, 7)], 'EL': [(0, 9), (75, 9), (76, 8), (131, 7)], 'DR': [(0, 6), (131, 6)], 'SUB': [(0, -5.5), (131, -5.5)], 'KICK': [(0, -3), (131, -3)], 'STRS': [(0, 0), (47, 0), (48.3, 4), (59.5, 4), (60, 1), (131, 1)], 'ORG': [(0, 4), (131, 4)], 'CH': [(0, 2), (47, 2), (49, 4), (59, 4), (131, 3.5)], 'BR': [(0, 0), (75, 0), (84, -1), (131, -1)], 'FX': [(0, 1), (131, 2)],
  'WET': [(0, -4), (20, -6), (26, -8), (71.9, -8), (72.4, -3), (75, -5), (76, -8.5), (123.9, -8.5), (124.5, -8.5), (126.5, -17), (127.3, -9), (131, -5)]}
for b in ('STRL', 'CH', 'BR', 'ORG', 'EL', 'PERC', 'FX', 'SUB', 'CYM'):  # the last chord dies away like a real hall would let it
    a = AUTO.setdefault(b, [(0, 0), (131, 0)]); v = a[-1][1]; a[-1:] = [(124.5, v), (125.5, v - 3.5), (126.6, v - 13), (131, v - 16)]
# section targets, short-term LUFS before the limiter
TARGET = [(0, 4, -25), (4, 8, -24), (8, 12, -21.5), (12, 16, -19.5), (16, 20, -17.5), (20, 24, -15.5), (24, 28, -13.8), (28, 32, -13.4), (32, 36, -13), (36, 40, -12.3), (40, 42, -15.5), (42, 44, -13.5), (44, 48, -12.3), (48, 52, -11.8), (52, 56, -14), (56, 60, -12.3), (60, 62, -11.8), (62, 64, -12.3), (64, 66, -11.6), (66, 68, -11.9), (68, 70, -11.6), (70, 72.62, -10.9),
  (76, 80, -8.4), (80, 84, -8.4), (84, 90, -10.8), (90, 96, -10.4), (96, 100, -10), (100, 102, -14.5), (102, 108, -9.8), (108, 109, -10), (109, 116, -9), (116, 118, -9.4), (118, 121, -11.2), (121, 124, -9.8), (124, 125.1, -8.6)]
# accents: (time, width s, depth dB)
GAPS = [(24, .13, 9), (28, .08, 5), (32, .08, 5), (36, .08, 6), (40, .08, 6), (44, .09, 8), (46, .07, 6), (48, .13, 10), (52, .09, 8), (56, .09, 8), (60, .08, 7), (62, .08, 8), (64, .08, 7), (66, .07, 6), (68, .09, 8), (72, .05, 5), (76, .07, 30), (80, .06, 5), (84, .13, 11), (90, .06, 5), (92, .06, 4), (96, .07, 6), (102, .1, 9), (109, .11, 11), (116, .11, 10), (124, .16, 13)]
def master(x, up=0.0):
    x = eq(x, ('hp', 26), ('ls', 60, .7, -2), ('pk', 260, .8, -1.2), ('pk', 850, .8, -1.8), ('pk', 3000, .7, 1.2), ('hs', 6000, .6, 2.6)); x = monobass(x, 110)
    return x
def level(x, t0, tg):
    n = len(x); pts = []
    for a, b, L in tg:
        i, j = int((a - t0) * SR), int((b - t0) * SR)
        if i < 0 or i >= n: continue
        g = L - lufs(x[i:j]); pts += [(a + .02, g), (b - .06, g)]
    print('level gains', [(round(p[0]), round(p[1], 1)) for p in pts[::2]])
    return x * envelope(n, t0, pts)
def table(bus, t0, secs):
    print('bus LUFS'.ljust(8), ' '.join(f'{a:6.0f}' for a, b in secs))
    for b, x in bus.items():
        print(b.ljust(8), ' '.join(f'{max(-70, lufs(x[int((a - t0) * SR):int((z - t0) * SR)])):6.1f}' for a, z in secs))
def buzz(n):
    """mains hum + relay clunk. 72.0-72.5 uses the same gate as power() in src/show.js, so the lights and the buzz flicker together"""
    t = np.arange(n) / SR; y = np.zeros(n)
    def hum(a, d, f): i, j = int(a * SR), int((a + d) * SR); u = np.arange(j - i) / (j - i); ph = np.cumsum(f(u)) / SR; return i, j, u, np.tanh(3 * (2 * (ph % 1) - 1)) * .5 + .5 * (2 * ((ph * 2.003) % 1) - 1)
    i, j, u, h = hum(72, .5, lambda u: 120 - 45 * u); y[i:j] += h * (1 - u) * np.where(np.sin(u * 60) > 0, 1, .15) * .05
    i, j, u, h = hum(72.5, .9, lambda u: 75 * (1 - u) ** 1.5 + 20); y[i:j] += h * (1 - u) ** 2 * .02
    i, j, u, h = hum(8, .42, lambda u: 100 + 20 * u); y[i:j] += h * np.where(np.sin(u * 47) * np.sin(u * 19 + 1) > 0, 1, .1) * .02 * np.minimum(1, (1 - u) * 8)
    x = eq(st(y), ('hp', 90), ('pk', 1900, .8, 6), ('lp', 6500))
    for a, g in ((72.5, .10), (8.0, .05)): put(x, impact(.5, 5)[:SR // 2] * np.linspace(1, 0, SR // 2)[:, None].astype(np.float32), a, g); put(x, clap_s(8), a, g * .7)
    return x
def show():
    T1 = {k: [w for w in v if w[0] < CUT] for k, v in score.SHOW.items()}; T2 = {k: [w for w in v if w[0] >= CUT] for k, v in score.SHOW.items()}
    F1 = [f for f in score.SHOW_FX if f[1] < CUT + .1]; F2 = [f for f in score.SHOW_FX if f[1] >= CUT + .1]
    n1 = int(77 * SR); b1 = assemble(T1, F1, n1, 0, AUTO, stop=72.0, cold=1, tail=[(0, 0), (72.3, 0), (72.9, -9), (74.0, -22), (75.5, -45), (77, -80)])
    table(b1, 0, [(0, 4), (4, 8), (8, 12), (16, 20), (20, 24), (24, 28), (28, 32), (32, 36), (36, 40), (40, 44), (44, 48), (48, 52), (52, 56), (56, 60), (60, 62), (62, 64), (64, 66), (66, 68), (68, 72)])
    w = eq(wind(n1), ('hp', 250)) * envelope(n1, 0, [(0, -34), (1.5, -20), (6, -20), (10, -30), (16, -60), (72.4, -60), (72.9, -30), (74, -27), (75.4, -30), (76, -70)])
    x1 = sum(b1.values()) ; x1 = level(master(x1), 0, [q for q in TARGET if q[1] < CUT]) + w
    x1 = x1 + buzz(n1)
    t2 = CUT - .4; n2 = int((END - t2) * SR); b2 = assemble(T2, F2, n2, t2, AUTO)
    table(b2, t2, [(74, 75), (75, 76), (76, 80), (80, 84), (84, 88), (88, 92), (92, 96), (96, 100), (100, 102), (102, 108), (108, 109), (109, 116), (116, 121), (121, 124), (124, 126), (126, 130)])
    x2 = level(master(sum(b2.values())), t2, [(74, 75.4, -25), (75.5, 76, -15)] + TARGET)
    N_ = int(END * SR); x = np.zeros((N_, 2), np.float32); x[:n1] += x1; a = int(t2 * SR); m = min(n2, N_ - a); x[a:a + m] += x2[:m]
    for t, w, d in GAPS:  # the band breathes in: a short dip right before each big downbeat
        i, m = int(t * SR), int(w * SR); r = int(.008 * SR); g = np.full(m, db(-d)); f = int(m * .55); g[:f] = db(-d * np.linspace(0, 1, f) ** 1.5); g[-r:] = np.linspace(db(-d), 1, r); x[i - m - int(.002 * SR):i - int(.002 * SR)] *= g[:, None].astype(np.float32)
    g = comp(x, -15, 1.7, .03, .25, knee=8, makeup=1.2); g = softclip(g * 1.0, .9) if 0 else g
    return finish(g, -12.2, fade=(128.6, END))
def finish(x, target, fade=None):
    g = 0; x = ss.sosfilt(ss.butter(8, 17200, 'lp', fs=SR, output='sos'), x, axis=0).astype(np.float32)  # what the codec would drop anyway: avoids overshoot
    for _ in range(5):
        y = limiter(softclip(x * db(g), .55), -2.3); L = lufs(y); g += (target - L) * .8
    print('final', L, 'gain', g, 'peak', 20 * np.log10(np.abs(y).max()))
    if fade: a, b = int(fade[0] * SR), len(y); y[a:b] *= (np.cos(np.linspace(0, np.pi / 2, b - a)) ** 1.2)[:, None]
    return y
def loop():
    n0 = score.LB * SR; n = n0 + 8 * SR; b = assemble(score.LOOP, [], n, 0, {'BELL': [(0, 4), (60, 4)], 'CYM': [(0, 5), (60, 5)], 'WET': [(0, -1), (60, -1)]}); table(b, 0, [(0, 8), (8, 16), (16, 24), (24, 32), (32, 40), (40, 48)])
    x = master(sum(b.values())); y = x[:n0].copy(); y[:n - n0] += x[n0:]  # wrap the tails: seamless
    y3 = np.concatenate([y, y, y]); y3 = comp(y3, -22, 1.6, .03, .3); y3 *= db(-19 - lufs(y3)); y3 = limiter(y3, -3); return y3[n0:2 * n0]
if __name__ == '__main__':
    w = sys.argv[1]; t = time.time(); y = dict(show=show, loop=loop)[w](); sfile.write(f'{OUT}/{w}.wav', y, SR, subtype='FLOAT'); print(w, y.shape, round(time.time() - t), 's')
