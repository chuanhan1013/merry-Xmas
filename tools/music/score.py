"""The score. t is in seconds == bars of 3/4 at 180 bpm; q = one beat.
Tunes (public domain): M. Leontovych "Shchedryk"; English trad. "We Wish You a Merry Christmas". Arrangement original."""
from collections import defaultdict
import re
q = 1 / 3; e = 1 / 6; s16 = 1 / 12
T = defaultdict(list)   # track -> [(t, dur, midi, vel)]
FX = []                 # (kind, t, args)
ACC = []                # accents beyond the plain bar grid, reported to the visual teams
def N(tr, t, d, k, v):
    for x in tr.split():
        for kk in (k if isinstance(k, (list, tuple)) else [k]): T[x].append((t, d, kk, v))
P = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def m(s): a = re.match(r'([A-G])([#b]?)(-?\d)', s); return P[a[1]] + (a[2] == '#') - (a[2] == 'b') + 12 * (int(a[3]) + 1)
QUAL = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'sus4': (0, 5, 7), '7sus4': (0, 5, 7, 10), 'add9': (0, 2, 4, 7), 'dim': (0, 3, 6), 'm9': (0, 2, 3, 7, 10), '5': (0, 7)}
def ch(c):
    a, _, b = c.partition('/'); r = re.match(r'([A-G][#b]?)(.*)', a); root = m(r[1] + '0') % 12
    return [(root + i) % 12 for i in QUAL[r[2]]], (m(b + '0') % 12 if b else root)
def bass(c, lo=31):
    b = ch(c)[1]; k = lo - lo % 12 + b; return k if k >= lo else k + 12
_last = {}
def voic(c, center, n=3, key=None):
    """n-note close voicing nearest to a centre (or to the previous voicing of `key`: smooth voice leading)"""
    pcs = ch(c)[0]; cen = _last.get(key, center); cen = .6 * cen + .4 * center; cand = []
    for lo in range(center - 14, center + 10):
        if lo % 12 in pcs:
            v = [lo]; 
            while len(v) < n:
                k = v[-1] + 1
                while k % 12 not in pcs: k += 1
                v.append(k)
            cand.append((abs(sum(v) / n - cen), v))
    v = min(cand)[1]
    if key: _last[key] = sum(v) / n
    return v
def line(tr, t, notes, v=.7, leg=1.0, up=0, acc=True):
    """notes: 'G5:1 A5:.5' beats; '-' rest"""
    p = 0
    for tok in notes.split():
        if tok == '|': continue
        n, _, d = tok.partition(':'); d = float(d or 1)
        if n != '-': N(tr, t + p * q, d * q * leg, m(n) + up, v * (1.06 if acc and abs(p % 3) < .01 else .97))
        p += d
    return p
def ost(tr, t, top='Bb5', shape=None, v=.7, leg=.95, up=0):
    """the four-note bell motif  q e e q"""
    a, b, c = shape or [m(top), m(top) - 1, m(top) - 3]
    for p, d, k, w in ((0, 1, a, 1.08), (1, .5, b, .97), (1.5, .5, a, .9), (2, 1, c, .96)): N(tr, t + p * q, d * q * leg, k + up, v * w)
def ost_c(tr, t, c, base, v, up=0, minor=None):
    """motif adapted to a major/minor harmony: 3rd-2nd-3rd-root"""
    pcs, _ = ch(c); r = pcs[0]; th = pcs[1]; k = base - base % 12 + th
    if k < base: k += 12
    ost(tr, t, shape=[k, k - (2 if (th - r) % 12 == 4 else 1), k - ((th - r) % 12)], v=v, up=up)
def arp(tr, t, c, lo, v=.5, step=e, pat=(0, 1, 2, 3, 4, 3), dur=None, bars=1):
    pcs = ch(c)[0]; ks = [k for k in range(lo, lo + 40) if k % 12 in pcs]; n = round(1 / step)
    for i in range(n * bars): N(tr, t + i * step, (dur or step * 1.6), ks[pat[i % len(pat)]], v * (1.12 if i % n == 0 else .92 if i % 2 else 1))
def pulse(tr, t, ks, v=.6, step=e, n=6, acc=(0,), dur=None, amt=.30):
    for i in range(n): N(tr, t + i * step, (dur or step * .7), ks, v * (1 + amt * .5 if i in acc else 1 - amt * (.5 if i % 2 else .3)))
def pad(tr, t, d, c, center, n=3, v=.6, key=None): N(tr, t, d * .99, voic(c, center, n, key or tr), v)
def drums(t, kick=1, clap=1, hats=1, oh=1, v=1.0):
    if kick: N('kick', t, .3, 60, v); N('kick', t + .5, .3, 60, v * .94)
    if clap: N('clap', t + .5, .3, 60, v)
    if hats:
        for i in range(6): N('hat', t + i * e, .05, 60, v * (.8, .35, .55, .7, .35, .6)[i])
    if oh: N('ohat', t + 2 * e, .1, 60, v * .8); N('ohat', t + 5 * e, .1, 60, v * .7)
def subs(t, c, v=.9):  # off the kick: syncopated dotted pulse
    b = bass(c, 29)
    for i in (1, 2, 4, 5): N('sub', t + i * e, e * .93, b, v * (1 if i in (2, 5) else .86))
def taiko(t, pat, v=.8):
    """pat: 12 chars of sixteenths; X accent x soft o rim/small"""
    for i, c in enumerate(pat):
        if c == 'X': N('taikoL', t + i * s16, .5, 60, v)
        if c == 'x': N('taikoS', t + i * s16, .3, 60, v * .72)
        if c == 'o': N('taikoS', t + i * s16, .3, 60, v * .45)
def accent(t, size=1.0, cym=True, gong=False, note=None, rev=.45):
    """board change / formation change: reverse breath -> hit"""
    FX.append(('impact', t, size))
    if rev: FX.append(('rev', t, rev, .55 * size))
    if cym: N('crash', t, 3, 60, min(1, .55 + .4 * size))
    N('bd', t, 1, 60, min(1, .6 + .35 * size))
    if gong: N('gong', t, 4, 60, .55 * size)
    if note is not None: N('timp', t, 1, note, min(1, .7 + .25 * size))
TET = ['Gm', 'F', 'Eb', 'D']; BASS4 = ['G', 'F', 'Eb', 'D']
THEME = ['G5:1 G5:.5 G5:.5 F5:.5 Eb5:.5', 'D5:1 D5:.5 D5:.5 C5:.5 Bb4:.5', 'C5:1 C5:.5 C5:.5 D5:.5 C5:.5', 'Bb4:1 A4:.5 Bb4:.5 G4:1']
RUN = 'D4:.5 E4:.5 F#4:.5 G4:.5 A4:.5 Bb4:.5'; CLIMB = 'C5:.5 D5:.5 C5:1 Bb4:1'

# ============ 0-8  prologue ======================================================
for t in range(0, 8):
    ost('mb', t, 'Bb5', v=(.62, .55, .58, .55, .64, .6, .6, .56)[t], leg=1.6)
    if t >= 4: N('mblow', t, 1, m(BASS4[t % 4] + '4'), .42); N('hchime', t, 1.8, m(BASS4[t % 4] + '4'), .30)
    if t >= 2:
        for i, w in ((0, .5), (2, .28), (4, .36), (5, .2)): N('sleighD', t + i * e, .2, 60, w)
N('mb', 6.99, 1, m('D7'), .3)
for t, k in ((0, 'D6'), (4, 'G5')): N('tremH', t + .2, 3.9, m(k), .22)
# ============ 8-24  ignite: something new in every bar ==========================
accent(8, .55, cym=False, note=m('G2'), rev=.7)
IGN = {9: 'pzB', 10: 'glk', 11: 'tri'}
for i, t in enumerate(range(8, 24)):
    c = TET[t % 4]; b = BASS4[t % 4]; k = i / 16
    ost('mb', t, 'Bb5', v=.55, leg=1.4)
    if t < 22: arp('harp', t, c, m('G3') if t < 16 else m('D4'), .42 + .2 * k, pat=(0, 2, 3, 4, 3, 2) if t % 2 else (0, 1, 2, 4, 3, 2))
    if t >= 9: N('pzB', t, .5, m(b + '2'), .6 + .2 * k); N('pzC', t, .5, m(b + '3'), .5 + .2 * k)
    if t >= 10: ost('glk', t, 'Bb5', v=.3 + .1 * k)
    if t >= 11:
        N('tri', t + 2 * q, 1, 60, .4)
        for j, w in enumerate((.6, .2, .4, .24, .42, .24)): N('sleigh', t + j * e, .2, 60, w * (.5 + .5 * k))
    if t >= 12: ost('pzA', t, 'Bb4', v=.5 + .25 * k)
    if t >= 13: N('suC', t, 1.0, m(b + '3'), .32 + .4 * k); N('suB', t, 1.0, m(b + '2'), .3 + .35 * k)
    if t >= 14: [N('pzV', t + j * q, .3, voic(c, 74, 2, 'pzv'), .4 + .2 * k) for j in (1, 2)]
    if t >= 15: line('fl', t, ['Bb5:3', 'A5:3', 'G5:3', 'F#5:2 A5:1'][t % 4], .42 + .2 * k)
    if t >= 16: pulse('spC', t, m(b + '3'), .42 + .28 * k)
    if t >= 17: ost('spV1', t, 'Bb5', v=.5 + .25 * k); ost('spA', t, 'Bb4', v=.5 + .2 * k)
    if t >= 18: ost('spV2', t, shape=[m('D6'), m('C6'), m('Bb5')], v=.42 + .25 * k)
    if t >= 19: pad('hn', t, 1, c, 60, 3, .34 + .22 * k)
    if t >= 20: pad('chAu', t, 1, c, 67, 2, .5 + .2 * k); pad('chTu', t, 1, c, 57, 2, .5 + .2 * k)
    if t >= 21: taiko(t, 'X..o..x..o..' if t < 23 else 'X.x.x.x.xxxx', .4 + .3 * k)
N('crashS', 17, 2, 60, .45); FX.append(('rev', 17, .6, .3)); N('timp', 17, 1, m('F2'), .5); ACC.append((17, 'title swell'))
line('spV1 spV2', 22, 'D5:.5 E5:.5 F#5:.5 G5:.5 A5:.5 Bb5:.5 | C6:.5 D6:.5 E6:.5 F#6:.5 G6:.5 A6:.5', .75)
line('picc', 22, 'D6:.5 E6:.5 F#6:.5 G6:.5 A6:.5 Bb6:.5', .5)
N('timpR', 22, 2.0, m('D3'), .6); FX += [('susp', 24, 2.0, .7), ('riser', 24, 6.5, .55), ('toneriser', 24, 4, (50, 74), .5)]
# front runs down the street: lamp pings accelerate with it (visual gag: igniteFront)
for i in range(22):
    tt = 8 + 14 * (i / 22) ** (1 / 1.25); N('ping', round(tt * 12) / 12, .6, [m(x) for x in ('G5', 'Bb5', 'D6', 'A5', 'F6', 'G6')][i % 6], .3 + .02 * i)

# ============ 24-40  boulevard I ================================================
accent(24, 1.0, note=m('G2'), rev=0)
for t in range(24, 32):
    c = TET[t % 4]; b = BASS4[t % 4]; hi = t >= 28
    ost('spV1', t, 'Bb5', v=.72); ost('spV2 spA', t, 'Bb4', v=.66)
    pulse('spC', t, m(b + '3'), .72); pulse('spB', t, m(b + '2'), .7, acc=(0, 3))
    N('suB', t, 1, m(b + '2'), .62); N('suC', t, 1, [m(b + '2'), m(b + '3')], .55)
    ost('glk', t, 'Bb5', v=.4); arp('harp', t, c, m('D4'), .4)
    line('hn', t, ['D4:3', 'C4:2 D4:1', 'Bb3:3', 'A3:3', 'D4:2 G4:1', 'A4:2 Bb4:1', 'G4:3', 'F#4:2 A4:1'][t - 24], .62 if hi else .55)
    taiko(t, ('X..x..x..x..', 'X..x..x.x.x.')[t % 2], .62 if hi else .5)
    for j, w in enumerate((.7, .3, .5, .3, .5, .3)): N('sleigh', t + j * e, .2, 60, w * .6)
    if hi: pad('suA suV2', t, 1, c, 67, 2, .5); ost('ob', t, 'Bb5', v=.42); pad('chAa', t, 1, c, 65, 2, .5); pad('chTa', t, 1, c, 58, 2, .55); N('chBa', t, 1, m(b + '3'), .55)
accent(28, .85, note=m('G2')); pad('tbS', 28, .4, 'Gm', 55, 3, .7); N('hnS', 28, .4, [m('G3'), m('D4')], .75)
for t in range(32, 40):   # 32 street: the descending song; 36 bbq: motif in thirds, low brass
    c = TET[t % 4]; b = BASS4[t % 4]; j = t % 4
    if t < 36:
        line('suV1 chSa', t, THEME[j], .72); line('suV2 chAa', t, THEME[j], .62, up=0 if 0 else -12 if j == 0 else 0); line('hn', t, THEME[j], .62, up=-12)
        ost('spV2 spA', t, 'Bb4', v=.62); ost('glk', t, 'Bb5', v=.42); ost('fl', t, 'Bb5', v=.5)
        pad('chTa', t, 1, c, 58, 2, .6); N('chBa', t, 1, m(b + '3'), .6)
    else:
        ost('spV1 ob', t, shape=[m('D6'), m('C6'), m('Bb5')], v=.76); ost('spV2 cl', t, 'Bb5', v=.7); ost('spA', t, 'Bb4', v=.7); ost('glk xyl', t, 'Bb5', v=.45)
        line('hn', t, ['G4:3', 'F4:2 A4:1', 'Bb4:2 G4:1', 'F#4:1 A4:1 D5:1'][j], .74); pad('tb', t, 1, c, 53, 3, .6); N('tu', t, 1, m(b + '2'), .6)
        pad('chAa', t, 1, c, 67, 2, .62); pad('chTa', t, 1, c, 59, 2, .62); N('chBa', t, 1, m(b + '3'), .6)
    pulse('spC', t, m(b + '3'), .75, step=s16 if t >= 36 else e, n=12 if t >= 36 else 6, acc=(0, 6) if t >= 36 else (0, 3)); pulse('spB', t, m(b + '2'), .74, acc=(0, 3)); N('suB suC', t, 1, m(b + '2'), .62)
    taiko(t, ('X..x..X..x..', 'X..x..X.x.xx')[t % 2], .66 if t < 36 else .78); arp('harp', t, c, m('D4'), .42)
    for i, w in enumerate((.7, .3, .5, .3, .5, .3)): N('sleigh', t + i * e, .2, 60, w * .7)
accent(32, .85, note=m('G2')); N('timp', 32, 1, m('G2'), .8); accent(36, .95, note=m('G2'), gong=False); pad('tpS', 36, .35, 'Gm', 67, 3, .7); pad('tbS', 36, .4, 'Gm', 55, 3, .8)
N('timp', 39 + q, .4, m('D3'), .6); N('timp', 39 + 2 * q, .4, m('D3'), .7)
# ============ 40-44  river: everything opens, dominant pedal, slow-breathing swell ====
accent(40, .6, note=m('D3')); N('gliss', 40, 1.0, m('D4'), .6)
for t in range(40, 44):
    up = 12 if t >= 42 else 0; L = RUN if t % 2 == 0 else CLIMB; k = (t - 40) / 4
    line('suV1 fl', t, L, .5 + .3 * k, up=up); line('cel', t, L, .55, up=12); line('chSu' if t < 42 else 'chSa', t, L, .55 + .2 * k, up=up if up == 0 else 0); line('suA', t, L, .45 + .25 * k)
    N('suB', t, 1, m('D2'), .5 + .2 * k); N('suC', t, 1, [m('D2'), m('A2')], .5 + .2 * k); pad('chAu chTu' if t < 42 else 'chAa chTa', t, 1, 'D7' if t % 2 == 0 else 'Gm/D', 60, 3, .5 + .2 * k)
    arp('harp', t, 'D7' if t % 2 == 0 else 'Gm', m('D3'), .55, pat=(0, 1, 2, 3, 4, 5)); pad('hn', t, 1, 'D7' if t % 2 == 0 else 'Gm/D', 57, 3, .35 + .3 * k)
    if t >= 42: pulse('spC spA', t, m('D3'), .5 + .2 * k, step=s16, n=12, acc=(0, 3, 6, 9)); taiko(t, 'X..x..x..x..' if t == 42 else 'X.x.x.x.xxxx', .6)
N('timpR', 42, 2, m('D3'), .7); FX += [('susp', 44, 2.0, .8), ('riser', 44, 2.5, .5)]
# ============ 44-48  2-bar cuts: sixteenths, syncopated brass ===================
for t, c in zip(range(44, 48), ('Eb', 'F', 'Gm', 'D')):
    ost('spV1 picc', t, 'Bb5' if c != 'D' else 'A5', shape=None if c != 'D' else [m('A5'), m('G5'), m('F#5')], v=.82); ost('xyl glk', t, shape=[m('D6'), m('C6'), m('Bb5')] if c != 'D' else [m('A5'), m('G5'), m('F#5')], v=.5)
    pulse('spV2', t, voic(c, 72, 2, 'cut2'), .7, step=s16, n=12, acc=(0, 3, 6, 9)); pulse('spA', t, voic(c, 64, 2, 'cut'), .74, step=s16, n=12, acc=(0, 3, 6, 9)); pulse('spC', t, bass(c, 43), .8, step=s16, n=12, acc=(0, 3, 6, 9)); pulse('spB', t, bass(c, 31), .8, acc=(0, 3))
    for p, v in ((0, .9), (.5, .75), (.5 + 2 * e, .7)): pad('tpS', t + p, .16, c, 69, 3, v * .85, 'tpS'); pad('tbS', t + p, .16, c, 55, 3, v, 'tbS'); pad('hnS', t + p, .16, c, 60, 3, v, 'hnS')
    N('suB suC', t, 1, bass(c, 31), .7); taiko(t, 'X..x..X..xXx', .85)
    for i in range(12): N('snare', t + i * s16, .1, 60, (.62 if i % 3 == 0 else .3) * (.8 + .1 * (t - 44)))
    pad('chAa chTa', t, 1, c, 63, 3, .62); N('chSa', t, 1, {'Eb': m('G5'), 'F': m('A5'), 'Gm': m('Bb5'), 'D': m('A5')}[c], .7)
accent(44, .9, note=m('Eb3')); accent(46, .95, note=m('G2'), rev=.35)
FX += [('riser', 48, 1.5, .6), ('down', 48, 1.6, .5)]
# ============ 48-56  electronic city: 120bpm dotted pulse inside the 3/4 ========
E1 = ['Gm', 'Eb', 'Bb', 'F', 'Gm', 'Eb', 'Cm7', 'D']
accent(48, 1.1, note=m('G2'), rev=.4)
for t in range(48, 56):
    c = E1[t - 48]; owl = t >= 52
    subs(t, c, .95); pad('swpad', t, 1, c, 62, 4, .55 if not owl else .42)
    if not owl:
        drums(t, v=.95); ost('plk', t, 'Bb4', v=.8); ost('plk', t, 'Bb5', v=.55); ost('mb', t, 'Bb5', v=.5); pad('chAu chTu', t, 1, c, 62, 3, .5)
        pulse('spC', t, bass(c, 43), .6, acc=(1, 2, 4, 5)); line('hn', t, ['D4:3', 'Eb4:3', 'F4:3', 'F4:1.5 G4:1.5'][t - 48], .55)
        ost('spV1', t, 'Bb5', v=.55)
    else:
        j = t - 52; drums(t, clap=0, oh=0, v=.75); line('chSu fl cel', t, THEME[j] if j < 3 else 'A4:1 G4:.5 A4:.5 F#4:1', .62); line('ob', t, THEME[j] if j < 3 else 'A4:3', .42)
        arp('harp cel', t, c, m('G4'), .5, pat=(5, 4, 3, 4, 2, 3)); pad('tremP', t, 1, c, 79, 3, .4); pad('chAu chTu', t, 1, c, 60, 3, .55); ost('plk', t, 'Bb4' if c != 'D' else 'A4', shape=None if c != 'D' else [m('A4'), m('G4'), m('F#4')], v=.45); N('suC suB', t, 1, bass(c, 31), .45)
        N('hchime', t, 1.5, voic(c, 72, 2, 'hc'), .5)
accent(52, .6, note=m('G2'), gong=False); N('belltree', 52, 2, 60, .6); N('gliss', 51.2, .8, m('G3'), .6)
FX += [('riser', 56, 2.0, .45), ('susp', 56, 1.5, .55)]; N('timpR', 55, 1, m('D3'), .6)
# ============ 56-60  arcade: chip square, xylophone, stabs, oom-pah =============
accent(56, .9, note=m('G2'))
for t in range(56, 60):
    c = TET[t % 4]; b = BASS4[t % 4]
    ost('chip xyl', t, 'Bb5', v=.7); ost('spV1 picc', t, 'Bb5' if t % 2 == 0 else 'D6', v=.7) if t % 2 == 0 else ost('spV1 picc', t, shape=[m('D6'), m('C6'), m('Bb5')], v=.7)
    line('chip2', t, ['G4:.5 Bb4:.5 D5:.5 G5:.5 D5:.5 Bb4:.5', 'F4:.5 A4:.5 C5:.5 F5:.5 C5:.5 A4:.5', 'Eb4:.5 G4:.5 Bb4:.5 Eb5:.5 Bb4:.5 G4:.5', 'D4:.5 F#4:.5 A4:.5 D5:.5 F#5:.5 A5:.5'][t - 56], .5)
    drums(t, v=.9); subs(t, c, .85); N('bn tuS pzB', t, .2, m(b + '2'), .75); [pad('clS pzV pzA', t + i * q, .15, c, 67, 3, .55) for i in (1, 2)]
    pad('tpS', t + 1.5 * q, .14, c, 69, 3, .62); pad('tpS', t + 2.5 * q, .14, c, 69, 3, .5); taiko(t, 'X.....X..x..' if t < 59 else 'X..x..X.xxxx', .7)
    pulse('spC', t, m(b + '3'), .65); pad('swpad', t, 1, c, 60, 3, .35)
# ============ 60-68  four 2-bar cuts, each its own colour =======================
accent(60, 1.1, note=m('G2'), gong=True, rev=.35); accent(62, .8, note=m('Eb3'), rev=.35); accent(64, 1.0, note=m('G2'), rev=.35); accent(66, .85, note=m('Bb2'), rev=.35)
for t in (60, 61):   # the big one growls
    b = 'G' if t == 60 else 'Ab'; line('tu tb', t, f'{b}2:.5 {b}2:.5 - {b}2:.5 {b}2:.5 - '.replace(' - ', ' -:.5 '), .95, leg=.8); line('tbS spC spB', t, f'{b}2:.5 {b}2:.5 -:.5 {b}2:.5 {b}2:.5 -:.5', .95)
    ost('hn', t, 'Bb3', v=.85) if t == 60 else ost('hn', t, shape=[m('C4'), m('Bb3'), m('Ab3')], v=.85)
    ost('tbS', t, 'Bb3', v=.8) if t == 60 else ost('tbS', t, shape=[m('C4'), m('Bb3'), m('Ab3')], v=.8)
    N('chBa', t, .95, m(b + '2'), .85); N('chTa', t, .95, m(b + '3'), .85); taiko(t, 'X.xX.xX.xX.x', .95); subs(t, 'Gm' if t == 60 else 'Ab', .95); N('kick', t, .3, 60, 1); N('kick', t + .5, .3, 60, 1); pulse('spA spV2', t, m(b + '3') + 12, .7, step=s16, n=12, acc=(0, 3, 6, 9))
for t, c in ((62, 'Eb'), (63, 'F')):   # strings take flight
    ost('spV1 spV2 picc', t, shape=[m('D6'), m('C6'), m('Bb5')], v=.85); ost('spA ob', t, 'Bb5', v=.75); pad('hn', t, 1, c, 62, 3, .72); line('tp', t, 'G4:1 Bb4:1 Eb5:1' if t == 62 else 'A4:1 C5:1 F5:1', .7); arp('harp', t, c, m('Eb4'), .55); pulse('spC', t, bass(c, 43), .8, step=s16, n=12, acc=(0, 6))
    N('suB suC', t, 1, bass(c, 31), .7); taiko(t, 'X..x..X..x..', .7); pad('chSa', t, 1, c, 74, 2, .65); pad('chAa chTa', t, 1, c, 62, 3, .6); [N('tamb', t + i * e, .1, 60, .5 if i % 2 else .7) for i in range(6)]
for t, c in ((64, 'Gm'), (65, 'Eb')):  # neon
    drums(t); subs(t, c, 1); pad('ssaw', t, .95, c, 67, 4, .8); ost('lead', t, 'Bb5', v=.85); ost('lead', t, 'Bb4', v=.6); ost('spV1', t, 'Bb5', v=.7); taiko(t, 'X.....X..x..', .7); pad('chAa chTa', t, 1, c, 63, 3, .6)
for t, c in ((66, 'Bb'), (67, 'F')):   # smeared
    drums(t, clap=0); subs(t, c, .9); [pad('ssaw', t + i * e, e * .55, c, 67 + (i // 3) * 0, 4, .55 + .05 * i, 'st') for i in range(6)]; ost('lead', t, shape=[m('D6'), m('C6'), m('Bb5')], v=.7)
    for i in range(12): N('snare', t + i * s16, .1, 60, .25 + .03 * i + (t - 66) * .15)
    pulse('spA spC', t, bass(c, 55), .7, step=s16, n=12, acc=(0, 3, 6, 9)); pad('chAa chTa', t, 1, c, 65, 3, .62); pad('hn', t, 1, c, 60, 3, .65)
FX += [('riser', 68, 1.8, .5)]
# ============ 68-72  finale of the boulevard: dominant pedal, all hands climb ====
accent(68, 1.15, note=m('D3'), gong=False, rev=.4)
for t in range(68, 72):
    L = RUN if t % 2 == 0 else CLIMB; up = 12 if t >= 70 else 0; k = (t - 68) / 4; c = 'D7' if t % 2 == 0 else 'Gm/D'
    line('suV1 spV1 fl', t, L, .8 + .1 * k, up=12); line('spV2 picc', t, L, .75, up=12 if not up else 24); line('spA suA ob', t, L, .75); line('tp', t, L, .75 + .1 * k); line('hn', t, L, .8, up=-0 if up else 0); line('chSa', t, L, .8, up=up); line('chAa', t, L, .75); line('chTa', t, L, .75, up=0 if up else 0); line('lead', t, L, .6 + .2 * k, up=up); line('glk xyl', t, L, .5, up=12)
    N('chBa', t, 1, m('D3'), .8); N('suB', t, 1, m('D2'), .8); pulse('spB', t, m('D2'), .8); pulse('spC', t, m('D3'), .85, step=s16, n=12, acc=(0, 3, 6, 9)); pad('tb', t, 1, c, 55, 3, .72 + .1 * k); N('tu', t, 1, m('D2'), .75); pad('ssaw', t, .97, c, 64, 4, .5 + .35 * k)
    drums(t, clap=t < 71, v=1); subs(t, 'D', .9); taiko(t, ('X..x..X..x..', 'X..x..X.x.x.', 'X.xxX.xxX.xx', 'XxxxXxxxXXXX')[t - 68], .9)
    for i in range(12 if t < 71 else 24): N('snare', t + i * (s16 if t < 71 else s16 / 2), .06, 60, (.3 + .5 * (t - 68 + i / 24) / 4) * (1.15 if i % 3 == 0 else .85))
N('timpR', 70, 2, m('D3'), .85); FX += [('susp', 72, 2.0, 1.0), ('riser', 72, 4, .8), ('toneriser', 72, 4, (62, 86), .7)]
# 72.0: the hit that dies. mix.py tape-stops the whole band over 0.6 s
accent(72, 1.1, note=m('G2'), rev=0)
for tr, k, v in (('suV1', 'Bb5 G5', .85), ('suV2', 'D5 G4', .8), ('suA', 'Bb4', .8), ('suC suB', 'G2', .85), ('tp', 'G4 Bb4 D5', .8), ('hn', 'G3 D4 G4', .85), ('tb', 'G2 D3 G3', .85), ('tu', 'G1', .85), ('ssaw', 'G3 D4 G4 Bb4 D5 G5', .85), ('chSa', 'Bb5', .8), ('chAa', 'G4 D5', .8), ('chTa', 'Bb3 D4', .8), ('chBa', 'G2 G3', .8)): N(tr, 72, 1.4, [m(x) for x in k.split()], v)
ost('lead mbT', 72, 'Bb5', v=.8); ost('lead mbT', 73, 'Bb5', v=.8); N('sub', 72, 1.2, 31, .9)
# ============ 74 one bell, 75-76 intake ==========================================
N('lone', 74.0, 5, m('D5'), .62); ACC.append((74.0, 'lone bell'))
FX += [('riser', 76, 1.0, .75), ('toneriser', 76, 1.0, (50, 74), .5), ('rev', 76, 1.15, .95), ('susp', 76, 1.0, .75)]
line('spV1 spA', 75, 'D5:.5 E5:.5 F#5:.5 G5:.5 A5:.5 C6:.5', .55); N('timpR', 75.2, .8, m('D3'), .7)

# ============ 76-84  THE DROP ====================================================
accent(76, 1.5, note=m('G2'), gong=True, rev=0); N('crash', 76, 4, 60, 1); accent(80, 1.0, note=m('G2'), rev=.4)
DR = ['Gm', 'Eb', 'Bb', 'F/A', 'Gm', 'Eb', 'Cm7', 'F7']
for t in range(76, 84):
    c = DR[t - 76]; j = (t - 76) % 4; b = bass(c, 29)
    o = [m('C5'), m('Bb4'), m('A4')] if c[0] == 'F' else [m('Bb4'), m('A4'), m('G4')]; O = [k + 12 for k in o]
    if t < 83: ost('spV1 spV2 lead', t, shape=O, v=.95); ost('suV1', t, shape=O, v=.8); ost('picc', t, shape=O, v=.8); ost('tp', t, shape=o, v=.85)
    else: ost('spV2 lead', t, shape=O, v=.95)
    ost('lead xyl glk', t, shape=o if t < 80 else O, v=.8); ost('tub', t, shape=o, v=.55) if t % 2 == 0 else None
    if t < 80: line('chSa', t, ['D5:3', 'Eb5:3', 'F5:3', 'F5:1.5 A5:1.5'][j], .95)
    else: line('chSa suV2', t, THEME[j] if j < 3 else 'A4:.5 Bb4:.5 C5:.5 D5:.5 Eb5:.5 F5:.5', .95)
    line('hn', t, ['D4:2 G4:1', 'Bb4:2 G4:1', 'F4:2 Bb4:1', 'C5:1.5 A4:1.5', 'D4:2 G4:1', 'Bb4:3', 'C5:3', 'A4:1 C5:1 Eb5:1'][t - 76], .95)
    pad('chAa', t, 1, c, 65, 2, .9); pad('chTa', t, 1, c, 59, 2, .9); N('chBa', t, 1, bass(c, 43), .9); pad('ssaw', t, .97, c, 67, 5, .95); pad('suA suV2', t, 1, c, 69, 3, .75)
    pulse('spA', t, voic(c, 64, 2, 'dr'), .8, step=s16, n=12, acc=(0, 3, 6, 9)); pulse('spC', t, bass(c, 43), .9, step=s16, n=12, acc=(0, 3, 6, 9)); pulse('spB', t, bass(c, 31), .85); N('suB suC', t, 1, bass(c, 31), .85); pad('tb', t, 1, c, 55, 3, .85); N('tu', t, 1, bass(c, 31), .85)
    drums(t, v=1.05); subs(t, c, 1.05); taiko(t, ('X..x..X..x..', 'X..x..X.x.xx')[t % 2] if t < 83 else 'XxxXxxXXXXXX', 1.0); N('timp', t, .5, bass(c, 41), .8)
    [N('tamb', t + i * e, .1, 60, (.7, .3, .5, .6, .3, .5)[i]) for i in range(6)]; arp('harp', t, c, m('F4'), .6, pat=(0, 2, 4, 6, 4, 2))
N('crash', 78, 2, 60, .7); N('crash', 82, 2, 60, .7)
line('spV1 suV1 tp picc', 83, 'F4:.5 G4:.5 A4:.5 Bb4:.5 C5:.5 D5:.5', .85, up=12)
for i in range(12): N('snare', 83 + i * s16, .06, 60, .4 + .05 * i)
N('timpR', 82.6, 1.4, m('F2'), .9); FX += [('susp', 84, 1.5, .9), ('riser', 84, 2, .55)]

# ============ 84-116  We Wish You a Merry Christmas, maestoso ====================
VERSE = ['Bb4:1 Bb4:.5 C5:.5 Bb4:.5 A4:.5', 'G4:1 G4:1 G4:1', 'C5:1 C5:.5 D5:.5 C5:.5 Bb4:.5', 'A4:1 F4:1 F4:1', 'D5:1 D5:.5 Eb5:.5 D5:.5 C5:.5', 'Bb4:1 G4:1 F4:.5 F4:.5', 'G4:1 C5:1 A4:1', 'Bb4:2 F4:1']
VH = [['Bb'], ['Eb'], ['C7'], ['F'], ['D7/F#'], ['Gm'], ['Cm7', 'Cm7', 'F7'], ['Bb']]
CHOR = ['Bb4:1 Bb4:1 Bb4:1', 'A4:2 A4:1', 'Bb4:1 A4:1 G4:1', 'F4:2 C5:1', 'D5:1 C5:1 Bb4:1', 'F5:1 F4:1 F4:.5 F4:.5', 'G4:1 C5:1 A4:1', 'Bb4:2 F4:1']
CH = [['Bb'], ['F/A'], ['Gm', 'Gm', 'C7'], ['F'], ['Gm'], ['Dm7'], ['Eb', 'Cm7', 'F7'], ['Bb']]
QUAL['m7'] = (0, 3, 7, 10)
def tr_ch(c, n):  # transpose a chord symbol
    if not n: return c
    names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; f = lambda r: names[(m(r + '0') + n) % 12]
    return re.sub(r'[A-G][#b]?', lambda x: f(x[0]), c)
def hymn(t, mel, H, up=0, full=1.0, choirs=True, br=True, run=True, elec=0, last=False, ostin=True):
    H = [tr_ch(c, up) for c in H]; h = H * 3 if len(H) == 1 else H; v = .62 + .3 * full
    line('suV1', t, mel, v, up=up + 12); line('suV2', t, mel, v * .95, up=up); line('tp', t, mel, v * .95, up=up) if br else None
    if choirs: line('chSa', t, mel, v, up=up); line('chTa', t, mel, v * .8, up=up - 12)
    for i, c in enumerate(H):
        d = 1 / len(H); tt = t + i * d
        pad('hn', tt, d, c, 60, 3, v * .8); pad('suA', tt, d, c, 65, 2, v * .75); N('suC suB', tt, d, bass(c, 31), v * .85); pad('chAa', tt, d, c, 65, 2, v * .8) if choirs else None; N('chBa', tt, d, bass(c, 41), v * .85) if choirs else None
        if br: pad('tb', tt, d, c, 56, 3, v * .85); N('tu', tt, d, bass(c, 31), v * .85)
        N('timp', tt, .5, bass(c, 41), v * .85); pad('org', tt, d, c, 64, 4, .5 * full); N('orgP', tt, d, bass(c, 36), .5 * full)
        if elec: pad('ssaw', tt, d * .97, c, 67, 4, .45 * elec + .2)
    if ostin: ost_c('glk', t, h[0], m('F5'), .5 * full + .1); ost_c('tub', t, h[0], m('F4'), .5 * full) if t % 2 == 0 else None
    if run:
        for i in range(6): c = h[i // 2]; N('spV1 spV2', t + i * e, e * .8, voic(c, 81, 4, 'run')[(0, 1, 2, 3, 2, 1)[i]], v * .75); N('harp', t + i * e, .4, voic(c, 74, 4, 'runh')[(0, 1, 2, 3, 2, 1)[i]], .5)
    for i in range(3): N('spC', t + i * q, q * .7, bass(h[i], 43), v * (.95, .7, .7)[i]); N('spA', t + i * q, q * .7, voic(h[i], 62, 2, 'sa'), v * (.8, .75, .75)[i])
    N('bd', t, 1, 60, v * .8); [N('snare', t + p * q, .1, 60, w * full) for p, w in ((0, .5), (1, .42), (1.5, .28), (2, .45), (2.5, .3))]; [N('tamb', t + i * e, .1, 60, (.7, .25, .5, .3, .5, .3)[i] * full) for i in range(6)]
    [N('sleigh', t + i * e, .1, 60, (.7, .3, .5, .3, .5, .3)[i] * full) for i in range(6)]
    if elec: drums(t, v=.85 * elec, clap=elec > .8, oh=elec > .8); subs(t, H[0], .75 * elec)
N('suV1 tp chSa hn', 83 + 2 * q, q, m('F4'), .9)
accent(84, 1.35, note=m('Bb2'), gong=True, rev=0); N('crash', 84, 4, 60, 1)
for i in range(8): hymn(84 + i, VERSE[i], VH[i], full=.85, elec=.55 if i >= 4 else 0)
accent(90, .95, note=m('C3')); N('belltree', 90, 1, 60, .6)
for i in range(8): hymn(92 + i, CHOR[i], CH[i], full=.95, elec=.75)
accent(92, .9, note=m('Bb2')); accent(96, 1.1, note=m('G2'))
line('tp', 91 + q, 'F4:.5 A4:.5 C5:.5 F5:.5', .8); line('hn', 95 + q, 'F4:.5 G4:.5 A4:.5 C5:.5', .85)
# 100-102 toys only, then the name lands
for i in (0, 1):
    t = 100 + i; line('picc cel', t, VERSE[i], .66, up=12); line('cl glk', t, VERSE[i], .6); N('bn pzB', t, .3, bass(VH[i][0], 43), .7); [pad('pzV pzA', t + j * q, .2, VH[i][0], 69, 3, .6) for j in (1, 2)]; [N('sleigh', t + j * e, .1, 60, (.8, .3, .55, .3, .55, .3)[j]) for j in range(6)]; [N('tri', t + j * q, .5, 60, .5) for j in (0,)]; ost_c('mb', t, VH[i][0], m('F5'), .6)
FX += [('susp', 102, 1.6, .9), ('riser', 102, 1.6, .5)]; N('timpR', 101.2, .8, m('G2'), .8); line('spV1 spV2', 101 + q, 'G4:.5 A4:.5 Bb4:.5 C5:.5', .8, up=12)
accent(102, 1.35, note=m('C3'), gong=True, rev=.5); N('belltree', 102, 1, 60, .7)
for i in range(2, 8): hymn(100 + i, VERSE[i] if i < 7 else 'Bb4:3', VH[i], full=1.0, elec=.8)
# 108: one bar of dominant, everything winds up a tone
for i, (k, c) in enumerate((('G4', 'Gsus4'), ('B4', 'G7'), ('D5', 'G7'))):
    t = 108 + i * q; pad('tpS tp', t, q * .8, c, 70, 3, .85, 'tpx'); pad('tb hn', t, q * .9, c, 57, 3, .9, 'tbx'); N('tu suB suC', t, q, m('G2'), .85); N('timp', t, .3, m('G2'), .85); pad('chAa chTa', t, q, c, 63, 3, .8, 'chx'); pad('ssaw', t, q * .9, c, 67, 4, .7)
line('spV1 spV2 suV1 picc', 108, 'G4:.5 A4:.5 B4:.5 C5:.5 D5:.5 F5:.5', .95, up=12); line('chSa', 108, 'D5:2 G4:1', .9); taiko(108, 'XxxXxxXXXXXX', 1); N('kick', 108, .3, 60, 1); N('kick', 108.5, .3, 60, 1)
for i in range(12): N('snare', 108 + i * s16, .06, 60, .45 + .045 * i)
N('timpR', 108, 1, m('G2'), .9); FX += [('susp', 109, 1.0, 1), ('riser', 109, 1.5, .65), ('toneriser', 109, 1, (55, 79), .5)]
accent(109, 1.5, note=m('C3'), gong=True, rev=0); N('crash', 109, 4, 60, 1); accent(113, 1.0, note=m('E3'))
for i in range(7):
    t = 109 + i; hymn(t, VERSE[i], VH[i], up=2, full=1.1, elec=1.0); c = tr_ch(VH[i][0], 2)
    ost_c('tub', t, c, m('G4'), .6); ost_c('lead', t, c, m('G5'), .75); ost_c('picc', t, c, m('G5'), .75); taiko(t, ('X..x..X..x..', 'X..x..X.x.xx')[t % 2], .9)
N('timpR', 115.2, .8, m('G2'), .9); FX += [('susp', 116, 1.6, 1), ('riser', 116, 1.5, .5)]

# ============ 116-124  landing: the last line in four-fold augmentation ==========
accent(116, 1.45, note=m('C3'), gong=True, rev=0); N('crash', 116, 4, 60, 1)
LH = [('C', 116, 2), ('Ab', 118, 1), ('Bb', 119, 1), ('C/G', 120, 1), ('F', 121, 1), ('D7/F#', 122, 1), ('G7sus4', 123, .5), ('G7', 123.5, .5)]
for c, t, d in LH:
    f = .95 if t < 118 else .8 if t < 121 else .95
    pad('suV2 suA', t, d, c, 69, 3, f * .85); N('suC suB', t, d, bass(c, 31), f * .9); pad('hn', t, d, c, 61, 3, f * .9); pad('tb', t, d, c, 55, 3, f * .85); N('tu', t, d, bass(c, 31), f * .85); pad('chAa', t, d, c, 65, 2, f * .9); pad('chTa', t, d, c, 58, 2, f * .9); N('chBa', t, d, bass(c, 41), f * .9)
    pad('org', t, d, c, 64, 4, .62); N('orgP', t, d, bass(c, 36), .65); pad('ssaw', t, d * .98, c, 67, 5, .55); N('timp', t, 1, bass(c, 41), .8); N('sub', t, d * .97, bass(c, 29), .6)
line('suV1 chSa tp', 116, 'C5:3 | E5:3 | Eb5:3 | F5:3 | G5:1 G4:1 G4:1 | A4:3 | D5:3 | C5:1.5 B4:1.5', .92); line('suV1', 116, 'C5:3 | E5:3 | Eb5:3 | F5:3 | G5:1 G4:1 G4:1 | A4:3 | D5:3 | C5:1.5 B4:1.5', .9, up=12)
for t in range(116, 121): c = {116: 'C', 117: 'C', 118: 'Ab', 119: 'Bb', 120: 'C'}[t]; ost_c('glk mb', t, c, m('G5'), .6); ost_c('tub', t, c, m('G4'), .55); arp('harp', t, c, m('C4'), .55, pat=(0, 2, 4, 6, 4, 2)); [N('sleigh', t + i * e, .1, 60, (.6, .25, .4, .25, .4, .25)[i]) for i in range(6)]; ost_c('spV1 spV2', t, c, m('G5'), .7)
for t in (116, 117, 118, 119): taiko(t, 'X.....X..x..', .8); N('bd', t, 1, 60, .7)
for t in (120, 121, 122, 123): N('bd', t, 1, 60, .7 + .08 * (t - 120)); N('crash', t, 2, 60, .4 + .1 * (t - 120)) if t > 120 else None
N('timpR', 122, 1, m('F#2'), .7); N('timpR', 123, 1.0, m('G2'), .95); FX += [('susp', 124, 2.0, 1.0), ('rev', 124, .9, .7), ('riser', 124, 2.5, .4)]
N('gliss', 123.0, .95, m('G3'), .8); ACC += [(121, 'hap-'), (122, '-py'), (123, 'New')]
# ============ 124  the chord =====================================================
accent(124, 1.6, note=m('C3'), gong=True, rev=0); N('crash', 124, 5, 60, 1); N('belltree', 124, 2, 60, .8)
for tr, k, v in (('suV1', 'C6 G6 E6', .9), ('suV2', 'G5 E5 C5', .85), ('suA', 'G4 E4', .85), ('suC', 'C3 G3', .9), ('suB', 'C2', .9), ('tp', 'E5 C5 G4', .9), ('hn', 'C4 E4 G4', .9), ('tb', 'C3 G3 C4', .9), ('tu', 'C2', .9), ('chSa', 'C6 G5', .95), ('chAa', 'E5 C5', .9), ('chTa', 'G4 E4', .9), ('chBa', 'C3 G3', .95), ('org', 'C4 G4 C5 E5 G5', .7), ('orgP', 'C2', .75), ('ssaw', 'C4 G4 C5 E5 G5 C6', .6)): N(tr, 124, 2.6 if tr[0] in 'sc' or tr in ('hn', 'org', 'orgP') else 1.7, [m(x) for x in k.split()], v)
N('sub', 124, 2.2, 36, .7); N('timpR', 124.05, 1.8, m('C3'), .6)
for i, k in enumerate('C5 G4 E5 C5 G5 E5'.split()): N('tub', 124 + i * q, 3, m(k), .85 - .07 * i)
for i, k in enumerate('C6 E6 G6 C7 E7 G7 C7 G6 E6'.split()): N('glk', 124 + i * e, 1, m(k), .6 - .03 * i)
# music box waves goodbye: the motif, slower and slower, now in the major
for t, k, v in ((126, 'E6', .5), (126 + q, 'D6', .42), (126.5, 'E6', .44), (126 + 2 * q, 'C6', .42), (127, 'E6', .42), (127.42, 'D6', .34), (127.63, 'E6', .36), (128, 'C6', .4), (128, 'G5', .25)): N('mb', t, 1, m(k), v)
SHOW = {k: v for k, v in T.items()}; SHOW_FX = FX

# ============ ENCORE LOOP: 48 bars, 48 s =========================================
T = defaultdict(list); FX = []
LB = 48
for t in range(0, 16):     # A: lullaby version of the carol, in C
    i = t % 8; mel, H = (VERSE[i], VH[i]) if t < 8 else (CHOR[i], CH[i]); H = [tr_ch(c, 2) for c in H]
    line('mb', t, mel, .5, up=14, leg=1.5)
    if t >= 8: line('cel', t, mel, .3, up=2)
    for n, c in enumerate(H): d = 1 / len(H); pad('pad', t + n * d, d, c, 60, 3, .5); N('padB', t + n * d, d, bass(c, 41), .5); N('pzB', t + n * d, .4, bass(c, 36), .42)
    h = H * 3 if len(H) == 1 else H; [N('harp', t + j * q, .8, voic(h[j], 67, 2, 'lh'), .3) for j in (1, 2)]
SH = ['Am', 'G', 'F', 'E7', 'Am', 'G', 'F', 'G', 'Am', 'Em7', 'F', 'C/E', 'Dm7', 'G', 'C', 'G7sus4']
for t in range(16, 32):    # B: the bells, far away
    c = SH[t - 16]; shp = [m('C6'), m('B5'), m('A5')] if t - 16 < 8 else [m('E6'), m('D6'), m('C6')]
    if c == 'E7': shp = [m('B5'), m('A5'), m('G#5')]
    if t == 29: shp = [m('D6'), m('C6'), m('B5')]
    if t < 30: ost('mb', t, shape=shp, v=.46, leg=1.5)
    else: line('mb', t, 'E6:3' if t == 30 else 'D6:1.5 G5:1.5', .4)
    pad('pad', t, 1, c, 60, 4, .5); N('padB', t, 1, bass(c, 41), .5); arp('harp', t, c, m('G3'), .3, pat=(0, 2, 4, 5, 4, 2)); N('hchime', t, 1.5, voic(c, 72, 2, 'hcl')[1], .3) if t % 2 == 0 else None; N('pzB', t, .4, bass(c, 36), .4)
for t in range(32, 48):    # C: horn sings, box answers
    i = t - 32; mel, H = (VERSE[i % 8], VH[i % 8]) if i < 8 else (CHOR[i % 8], CH[i % 8]); H = [tr_ch(c, 2) for c in H]
    line('vibes', t, mel, .5, up=2); h = H[0]; ost_c('mb', t, h, m('G5'), .34, up=0)
    for n, c in enumerate(H): d = 1 / len(H); pad('pad', t + n * d, d, c, 62, 4, .55); N('padB', t + n * d, d, bass(c, 41), .5); N('pzB', t + n * d, .4, bass(c, 36), .42)
    arp('harp', t, h, m('G3'), .3, pat=(0, 2, 3, 4, 3, 2))
for t in range(LB): [N('sleigh', t + i * e, .1, 60, (.5, .14, .3, .16, .3, .16)[i]) for i in range(6)]; N('tri', t + 2 * q, .5, 60, .22) if t % 4 == 3 else None
LOOP = {k: v for k, v in T.items()}
