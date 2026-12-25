"""python render.py [show|loop|all]   renders score.py -> wav stems -> master -> public/audio (see encode.py).
Set MUSIC_LIB (samples, see sampler.py) and MUSIC_OUT (scratch dir). Track renders are cached by content."""
import sys, os, hashlib, pickle, json, numpy as np, soundfile as sfile, multiprocessing as mp
from dsp import *; from sampler import *; from synth import *; import synth, score, pyloudnorm as pyln
OUT = os.environ.get('MUSIC_OUT', LIB + '/out'); os.makedirs(OUT + '/cache', exist_ok=True)
S = VC + 'Idiophones/Struck Idiophones/'; M_ = VC + 'Membranophones/Struck Membranophones/'; V1 = VS + 'VSCO 1 Percussion/'; PC = VS + 'Percussion/'
gl = lambda p: sorted(glob.glob(p))
@functools.lru_cache(None)
def I(name):
    f = Inst.files; z = Inst.sfz; d = Inst.drum
    if name == 'timp':
        i = z('Timpani'); fix = {42: 41.46, 46: 46.82, 49: 49.5, 52: 52.42, 54: 54.55}
        for r in i.r: r['root'] = fix[round(r['root'])]
        return i
    if name == 'timpR':
        i = z('TimpaniRolls', True); fix = {42: 41.7, 46: 46.82, 49: 49.5, 52: 52.42, 54: 54.55}
        for r in i.r: r['root'] = min(fix.values(), key=lambda q: abs(q - r['root']))
        return i
    return dict(glk=lambda: f(S + 'Glockenspiel/*.wav', [('soft', 0, 50), ('medium', 51, 105), ('loud', 106, 127)], 2),
      hc=lambda: f(S + 'Hand Chimes/*.wav', [('.', 0, 127)], 2), tub=lambda: f(S + 'Tubular Bells 2/*.wav', [('_v2', 0, 85), ('_v4', 86, 127)]),
      vib=lambda: f(S + 'Vibraphone/Soft Mallets/*.wav', [('_v1', 0, 60), ('_v2', 61, 127)], 2), harp=lambda: f(VC + 'Chordophones/Composite Chordophones/Concert Harp/*.wav', [('_(mf|p|mp)\\d', 0, 95), ('_f\\d', 96, 127)]),
      xyl=lambda: Inst([dict(r, root=r['root'] + 12, lo=r['lo'] + 12, hi=r['hi'] + 12) for r in z('Xylophone').r]), picS=lambda: Inst([dict(r, root=r['root'] + 12, lo=r['lo'] + 12, hi=r['hi'] + 12) for r in z('PiccoloStac').r]),
      picL=lambda: Inst([dict(r, root=r['root'] + 12, lo=r['lo'] + 12, hi=r['hi'] + 12) for r in z('PiccoloSus').r], True),
      taikoL=lambda: d([gl(V1 + 'drums/other/ethnic/giant/mallet/*pp*'), gl(V1 + 'drums/other/ethnic/giant/mallet/*mf*') + gl(V1 + 'drums/other/ethnic/giant/hand/*_f_*'), gl(V1 + 'drums/other/ethnic/giant/mallet/*_f*')]),
      taikoS=lambda: d([gl(V1 + 'drums/tenor/tenor_lower/*p_*'), gl(V1 + 'drums/tenor/tenor_lower/*mf*'), gl(V1 + 'drums/tenor/tenor_lower/*_f*')]),
      gst=lambda: d([gl(V1 + 'drums/other/ethnic/giant/sticks/*_p*'), gl(V1 + 'drums/other/ethnic/giant/sticks/*_m*'), gl(V1 + 'drums/other/ethnic/giant/sticks/*_f*')]),
      bd=lambda: d([gl(M_ + 'Bass Drum 1/*v3*'), gl(M_ + 'Bass Drum 1/*v5*'), gl(M_ + 'Bass Drum 1/*v7*')]), bd2=lambda: d([gl(M_ + 'Bass Drum 2/*hit_mf*'), gl(M_ + 'Bass Drum 2/*hit_f*')]),
      snare=lambda: d([gl(PC + f'Snare2-HitSN_v{i}_*') for i in (1, 3, 5, 7, 9)]),
      crash=lambda: d([gl(S + 'Clash Cymbals 1/*mf*'), gl(S + 'Clash Cymbals 1/*ff*') + gl(S + 'Clash Cymbals 2/*_f*')]), crash2=lambda: d([gl(V1 + 'varMetal/Cymbals/clash/*ff_loose.wav'), gl(V1 + 'varMetal/Cymbals/clash/*fff*')]),
      crashS=lambda: d([gl(S + 'Suspended Cymbal 1/susCymb1_hit_mp*'), gl(S + 'Suspended Cymbal 1/susCymb1_hit_f1*')]), gong=lambda: d([gl(V1 + 'varMetal/Gong/gong_hit_mf.wav'), gl(V1 + 'varMetal/Gong/gong_hit_f.wav') + gl(V1 + 'varMetal/Gong/gong_hit_ff.wav')]),
      sleigh=lambda: d([gl(S + 'Sleigh Bells/*Mid*') + [S + 'Sleigh Bells/sleighbell2_hit_2.wav'], [S + 'Sleigh Bells/sleighbell2_hit_loud.wav', S + 'Sleigh Bells/sleighbell2_hit_2.wav']]),
      tamb=lambda: d([gl(PC + 'Tamb1-Hit_v1*'), gl(PC + 'Tamb1-Hit_v2*')]), tri=lambda: d([gl(PC + 'Triangle6-Hit_v1*') + gl(PC + 'Triangle6-Hit_v2*')]), btree=lambda: d([gl(PC + 'BellTree_Stroke[12]*')]))[name]() if not name[0].isupper() else z(name, 'Sus' in name or 'Trem' in name)

L = lambda inst, g=0, **k: ('s', inst, g, k)
F = lambda prog, g=0, **k: ('f', prog, g, k)
Y = lambda fn, g=0, **k: ('y', fn, g, k)
# track -> (bus, gain dB, pan, hall send dB, layers)
TR = dict(
 mb=('BELL', -5, 0, -9, [Y('musicbox'), F(10, -13), F(8, -14)]), mbT=('BELL', -8, 0, -9, [Y('musicbox')]), mblow=('BELL', -6, -.2, -8, [F(8, 0), Y('musicbox', -8, bright=.4)]),
 cel=('BELL', -5, .25, -8, [F(8, 0), L('glk', -14)]), glk=('BELL', -11, .35, -9, [L('glk')]), hchime=('BELL', -9, -.3, -6, [L('hc', rel=.6)]), lone=('LONE', 0, 0, 0, [L('tub', rel=2.), L('hc', -3, rel=2.)]),
 vibes=('BELL', -5, .1, -8, [L('vib', rel=.35)]), ping=('BELL', -11, 0, -5, [L('glk', spread=.8), L('hc', -4, spread=.8)]), tub=('BELL', -7, -.35, -9, [L('tub', rel=.8)]), xyl=('BELL', -10, .4, -12, [L('xyl')]),
 harp=('BELL', -8, -.45, -9, [L('harp', rel=.5, spread=.1)]), gliss=('BELL', -7, -.3, -9, [Y('gliss')]), tri=('CYM', -14, .5, -9, [L('tri', rel=.8)]), belltree=('CYM', -17, .3, -8, [L('btree', rel=1)]),
 pzV=('STRS', -8, -.35, -11, [L('ViolinEnsPizz', spread=.15, dbl=.7, rel=.3)]), pzA=('STRS', -8, .1, -11, [L('ViolaEnsPizz', spread=.15, dbl=.7, rel=.3)]), pzC=('STRS', -7, .35, -11, [L('CelloEnsPizz', spread=.1, dbl=.6, rel=.4)]), pzB=('STRS', -5, .4, -13, [L('ContrabassPizz', rel=.4), L('CelloEnsPizz', -5, rel=.4, xpose=0)]),
 spV1=('STRS', -4, -.45, -11, [L('ViolinEnsSpic', spread=.18, dbl=.8), F(48, -9)]), spV2=('STRS', -6, -.15, -11, [L('ViolinEnsSpic', spread=.18, dbl=.8, seed=77)]), spA=('STRS', -6, .15, -12, [L('ViolaEnsSpic', spread=.15, dbl=.8)]), spC=('STRS', -5, .4, -13, [L('CelloEnsSpic', spread=.12, dbl=.7)]), spB=('STRS', -5, .3, -15, [L('ContrabassSpic', spread=.05), L('CelloEnsSpic', -8)]),
 suV1=('STRL', -3, -.4, -9, [L('ViolinEnsSusVib', spread=.2, dbl=.8, rel=.16, atk=.03), F(49, -7), F(48, -8)]), suV2=('STRL', -5, -.1, -9, [L('ViolinEnsSusVib', spread=.2, dbl=.8, rel=.16, atk=.03, seed=31), F(49, -7)]), suA=('STRL', -5, .15, -9, [L('ViolaEnsSusVib', spread=.2, dbl=.8, rel=.18, atk=.03), F(49, -9)]),
 suC=('STRL', -5, .35, -11, [L('CelloEnsSusVib', spread=.1, dbl=.7, rel=.18, atk=.03), F(48, -10)]), suB=('STRL', -6, .25, -15, [L('ContrabassSusVB', rel=.2, atk=.03), F(43, -9)]), tremH=('STRL', -9, -.2, -4, [L('ViolinEnsTrem', rel=1.2, atk=1.6, dbl=.9, spread=.4)]), tremP=('STRL', -8, -.2, -7, [L('ViolinEnsTrem', rel=.3, atk=.1, dbl=.9, spread=.4)]),
 fl=('WW', -7, -.1, -9, [L('FluteSusVib', rel=.12, vib=.002), F(73, -10)]), picc=('WW', -12, .05, -10, [L('picL', rel=.08), F(72, -6)]), ob=('WW', -9, .15, -10, [F(68, 0), L('OboeStac', -4)]), cl=('WW', -8, .2, -10, [L('ClarinetStac'), F(71, -5)]), clS=('WW', -9, .2, -10, [L('ClarinetStac')]), bn=('WW', -6, .3, -11, [L('BassoonStac')]),
 hn=('BR', -4, -.3, -8, [L('FHornSus', spread=.2, dbl=.8, rel=.14, atk=.02), F(60, -5)]), hnS=('BR', -5, -.3, -9, [L('FHornStac', spread=.2, dbl=.8, rel=.2), F(60, -6)]), tp=('BR', -7, .2, -10, [L('TrumpetSus', spread=.15, dbl=.75, rel=.1, atk=.01), F(61, -7)]), tpS=('BR', -8, .2, -10, [L('TrumpetStac', spread=.2, dbl=.75), F(61, -7)]),
 tb=('BR', -6, .4, -10, [L('TromboneSus', spread=.12, dbl=.7, rel=.12, atk=.015), F(57, -7)]), tbS=('BR', -6, .4, -10, [L('TromboneStac', spread=.12, dbl=.7), F(57, -8)]), tu=('BR', -7, .3, -14, [L('TubaSus', rel=.12, atk=.01)]), tuS=('BR', -7, .3, -14, [L('TubaStac')]),
 chSa=('CH', -2, -.25, -7, [Y('choir', 0, part='S'), F(52, -9)]), chAa=('CH', -4, .2, -7, [Y('choir', 0, part='A'), F(52, -10)]), chTa=('CH', -4, -.1, -7, [Y('choir', 0, part='T'), F(52, -10)]), chBa=('CH', -3, .1, -9, [Y('choir', 0, part='B'), F(52, -8)]),
 chSu=('CH', -4, -.2, -6, [Y('choir', 0, part='S', vowel='u'), F(53, -6)]), chAu=('CH', -6, .2, -6, [Y('choir', 0, part='A', vowel='u'), F(53, -7)]), chTu=('CH', -6, -.1, -6, [Y('choir', 0, part='T', vowel='u'), F(53, -7)]),
 org=('ORG', -13, 0, -9, [L('OrganLoud', spread=.3, rel=.2)]), orgP=('ORG', -9, 0, -13, [L('OrganLoudPedal', rel=.2)]),
 timp=('PERC', -4, .1, -11, [L('timp', rel=.8)]), timpR=('PERC', -10, .1, -10, [L('timpR', rel=.12, atk=.4)]), taikoL=('PERC', -2, 0, -12, [L('taikoL', rel=.5, xpose=-2), L('bd', -5, rel=.5)]), taikoS=('PERC', -7, 0, -12, [L('taikoS', rel=.4, spread=.6), L('gst', -6, rel=.4, spread=.5)]), bd=('PERC', -3, 0, -12, [L('bd2', rel=.8), L('bd', -4, rel=.8)]), snare=('PERC', -11, .1, -13, [L('snare', rel=.2), Y('snare', -6)]),
 crash=('CYM', -9, -.2, -13, [L('crash', rel=1.5), L('crash2', -3, rel=1.5, p=.5)]), crashS=('CYM', -12, .2, -10, [L('crashS', rel=1.5)]), gong=('CYM', -7, .3, -12, [L('gong', rel=2)]), sleigh=('CYM', -17, .3, -12, [L('sleigh', rel=.2, spread=.35, human=.009)]), sleighD=('SLD', -20, .5, 0, [L('sleigh', rel=.3, spread=.3, human=.012)]), tamb=('CYM', -17, -.4, -14, [L('tamb', rel=.2, spread=.1)]),
 kick=('KICK', -1, 0, -40, [Y('kick')]), clap=('DR', -6, 0, -14, [Y('clap')]), hat=('DR', -10, .15, -30, [Y('hat')]), ohat=('DR', -12, -.15, -24, [Y('ohat')]),
 sub=('SUB', -2, 0, -60, [Y('sub')]), ssaw=('EL', -7, 0, -13, [Y('ssaw')]), swpad=('EL', -8, 0, -9, [Y('swpad')]), plk=('EL', -4, 0, -10, [Y('plk')]), lead=('EL', -7, 0, -10, [Y('lead')]), chip=('EL', -11, -.3, -14, [Y('chip')]), chip2=('EL', -14, .35, -14, [Y('chip2')]),
 pad=('STRL', -8, 0, -7, [F(49, 0), Y('swpad', -9), F(53, -9)]), padB=('STRL', -8, 0, -12, [L('CelloEnsSusVib', rel=.4, atk=.12, dbl=.7), Y('sub', -14)]),
)
def layer(n, notes, L_, p):
    kind, a, g, k = L_
    if kind == 's':
        k = dict(k); pp = k.pop('p', 0) + p; x = I(a).render(np.zeros((n, 2), np.float32), notes, p=pp, **k); 
    elif kind == 'f':
        lo, hi = (0, 127); x = soundfont(notes, a, n, f'{a}_{abs(hash(str(notes[:3])))%99999}', gain=.9); x = x * 1.0
        # level-match: soundfont peaks vary per patch
        r = np.sqrt((x ** 2).mean(1)); r = np.sqrt(np.mean(r[r > r.max() * .1] ** 2) + 1e-12); vv = np.mean([w[3] for w in notes]) ** 1.6; x = x * (.12 * vv / r)
        gl_, gr_ = pan(p * .5); x = x * np.array([gl_, gr_], np.float32)
    else:
        if a == 'musicbox': x = musicbox(n, notes, **k)
        elif a == 'choir': x = choir(n, notes, **k); x *= .12 * np.mean([w[3] for w in notes]) ** 1.5 / (np.sqrt(np.mean(x[np.abs(x).max(1) > np.abs(x).max() * .05] ** 2)) + 1e-9) * 1.1; gl_, gr_ = pan(p); x = x * np.array([gl_, gr_], np.float32)
        elif a == 'sub': x = sub(n, notes)
        elif a in ('kick', 'clap', 'hat', 'ohat', 'snare'):
            s = dict(kick=[kick_s()], clap=[clap_s(3), clap_s(9)], hat=[hat_s(.022, i) for i in range(4)], ohat=[hat_s(.085, 7), hat_s(.085, 8)], snare=[snare_s(.1, 4), snare_s(.1, 5)])[a]; x = np.zeros((n, 2), np.float32)
            for i, (t, d, kk, v) in enumerate(notes): put(x, s[i % len(s)], t, v ** 1.3, p)
        elif a == 'ssaw':
            x = supersaw(n, notes, voices=9, det=.17, atk=.004, rel=.09); x = eq(x, ('hp', 170), ('lp', 9500, .6), ('pk', 380, 1, -2))
        elif a == 'swpad':
            x = supersaw(n, notes, voices=7, det=.12, atk=.09, rel=.35); T = np.arange(n) / SR; x = svf_lp(x, 900 + 500 * np.sin(2 * np.pi * T / 4) + 900 * np.clip((T - 48) / 4, 0, 1) * (T < 73), .15); x = eq(x, ('hp', 180))
        elif a == 'plk': x = pluck(n, notes, fmax=6500, dec=.11, voices=5, det=.09, rel=.15)
        elif a == 'lead': x = supersaw(n, notes, voices=5, det=.1, atk=.003, rel=.08); x = eq(x, ('hp', 250), ('lp', 8000, .7), ('pk', 2600, 1, 2))
        elif a in ('chip', 'chip2'): x = supersaw(n, notes, voices=2, det=.04, sq=.5 if a == 'chip' else .25, atk=.002, rel=.02, w=.4); x = eq(x, ('lp', 7500))
        elif a == 'gliss':
            x = np.zeros((n, 2), np.float32); ns = []
            for t, d, kk, v in notes:
                sc = [z for z in range(kk, kk + 37) if z % 12 in ((0, 2, 4, 5, 7, 9, 11) if t > 100 else (0, 2, 3, 5, 6, 7, 9, 10) if t < 60 else (0, 2, 3, 5, 7, 9, 10))]
                for i, z in enumerate(sc): ns.append((t + d * (i / len(sc)) ** .85, 1.2, z, v * (.5 + .5 * i / len(sc))))
            x = I('harp').render(x, ns, rel=.5)
        if a not in ('choir',) and p: gl_, gr_ = pan(p); x = x * np.array([gl_, gr_], np.float32) if a not in ('kick', 'clap', 'hat', 'ohat', 'snare') else x
    return x * db(g)
def job(args):
    name, notes, n = args; bus, g, p, send, layers = TR[name]
    key = hashlib.md5(pickle.dumps((notes, n, p, layers, open(synth.__file__).read() if any(l[0] == 'y' for l in layers) else '', 6))).hexdigest(); f = f'{OUT}/cache/{key}.npy'
    if not os.path.exists(f):
        x = np.zeros((n, 2), np.float32)
        for l in layers: x += layer(n, notes, l, p)
        np.save(f, x)
    return name, f
def tracks(T, n, t0, procs=3):
    jobs = [(k, [(t - t0, d, kk, v) for t, d, kk, v in v_], n) for k, v_ in T.items() if v_]
    with mp.get_context('fork').Pool(procs) as P: return {k: f for k, f in P.imap_unordered(job, sorted(jobs, key=lambda j: -len(j[1])))}

def fx(FXL, n, t0):
    x = np.zeros((n, 2), np.float32); cy = np.zeros((n, 2), np.float32); r = {}
    cres = [(wav(p), int(np.argmax(env10(wav(p), .05)))) for p in (S + 'Suspended Cymbal 1/susCymb1_cresc_1.5s.wav', S + 'Suspended Cymbal 1/susCymb1_cresc_2s.wav', S + 'Suspended Cymbal 1/susCymb1_cresc_4s.wav')]
    cr = wav(gl(S + 'Clash Cymbals 1/*ff2*')[0]); revc = cr[:int(1.6 * SR)][::-1].copy(); revc /= np.abs(revc).max()
    for i, f in enumerate(FXL):
        k, t = f[0], f[1] - t0
        if k == 'impact': s = round(f[2], 1); y = r.setdefault(s, impact(.7 + .5 * s, 2)); put(x, y, t, .42 * min(1.2, s) ** 1.5)
        elif k == 'rev':
            d = f[2]; m = int(d * SR); y = revc[-m:] * (np.linspace(0, 1, m) ** 2.2)[:, None].astype(np.float32); y[-200:] *= np.linspace(1, 0, 200)[:, None]; put(x, y, t - d, .38 * f[3])
        elif k == 'susp':
            w, pk = cres[0 if f[2] < 1.6 else 1]; m = min(pk, int(f[2] * SR)); y = w[pk - m:pk + int(.05 * SR)].copy(); y /= np.abs(y).max(); y[:2000] *= np.linspace(0, 1, 2000)[:, None]; y[-1500:] *= np.linspace(1, 0, 1500)[:, None]; put(cy, y, t - m / SR, .42 * f[3])
        elif k == 'riser': put(x, noise_riser(f[2], seed=i), t - f[2], .5 * f[3])
        elif k == 'toneriser': put(x, tone_riser(f[2], *f[3], seed=i), t - f[2], .5 * f[4])
        elif k == 'down':
            y = noise_riser(f[2], 200, 7000, seed=i)[::-1]; put(x, y, t, .3 * f[3])
    return x, cy

BUS_EQ = dict(BELL=[('hp', 180), ('hs', 6500, .7, 1.5)], STRS=[('hp', 45), ('pk', 320, .9, -1.5), ('pk', 3200, .9, 2.5), ('hs', 9000, .7, 2)], STRL=[('hp', 45), ('pk', 350, .8, -2.5), ('hs', 7000, .7, 2.5)], WW=[('hp', 180), ('hs', 7000, .7, 1)], BR=[('hp', 50), ('pk', 380, .8, -2), ('pk', 2600, .8, 2)], CH=[('hp', 110), ('pk', 420, .8, -2), ('pk', 3000, .8, 2.5), ('hs', 9000, .7, 3)], ORG=[('hp', 32), ('hs', 5000, .7, -2)], PERC=[('hp', 32), ('pk', 75, 1, 2), ('pk', 330, .9, -3), ('pk', 4500, .8, 3)], CYM=[('hp', 300), ('hs', 9000, .7, 1)], EL=[('hp', 120)], SUB=[('hp', 28), ('lp', 400)], KICK=[('hp', 28)], DR=[('hp', 250)], FX=[('hp', 28)], LONE=[('hp', 200)], SLD=[('hp', 600)])
DUCK = dict(SUB=.92, EL=.72, STRL=.38, CH=.28, BR=.2, ORG=.4, STRS=.12, WET=.4)
def envelope(n, t0, pts):
    """piecewise (time, dB) with smoothstep"""
    t = np.arange(0, n, 64) / SR + t0; ts, ds = zip(*pts); y = np.interp(t, ts, ds); return np.interp(np.arange(n), np.arange(0, n, 64), db(y)).astype(np.float32)[:, None]
def tapestop(x, t, dur=.62):
    a = int(t * SR); m = int(dur * SR); u = np.arange(m) / m; sp = (1 - u) ** 1.35; pos = a + np.cumsum(sp); j = pos.astype(int); f = (pos - j)[:, None]
    y = (x[j] * (1 - f) + x[j + 1] * f).astype(np.float32); y = svf_lp(y, 200 + 17000 * (1 - u) ** 2, .1) * np.clip((1 - u) * 6, 0, 1)[:, None].astype(np.float32); x[a:a + m] = y; x[a + m:] = 0; return x
def assemble(T, FXL, n, t0, auto, stop=None, cold=0., tail=None, report=None):
    """-> dry busses + reverb returns, mixed"""
    tr = tracks(T, n, t0); bus = {}; hs = np.zeros((n, 2), np.float32); cs = np.zeros((n, 2), np.float32)
    fxx, cy = fx(FXL, n, t0); bus['FX'] = fxx; bus['CYM'] = cy; hs += fxx * db(-16) + cy * db(-13)
    for k, f in tr.items():
        b, g, p, send, _ = TR[k]; x = np.load(f) * db(g); a = auto.get(k)
        if a: x = x * envelope(n, t0, a)
        if b not in bus: bus[b] = np.zeros((n, 2), np.float32)
        if stop is not None: x = tapestop(x, stop - t0)
        if b == 'SLD': cs += x * 1.5; continue
        bus[b] += x; hs += x * db(send)
        if cold and b in ('BELL', 'STRL', 'CYM'): cs += x * envelope(n, t0, [(0, -3), (9, -5), (20, -12), (28, -60)]) * db(-3)
        if b == 'LONE': cs += x * db(-2)
    if stop is not None: bus['FX'] = tapestop(bus['FX'], stop - t0)
    for b in bus: bus[b] = eq(bus[b], *BUS_EQ[b])
    for b, a in auto.items():
        if b in bus: bus[b] = bus[b] * envelope(n, t0, a)
    if 'CH' in bus: bus['CH'] = comp(bus['CH'], -22, 2.2, .02, .2, makeup=2)
    if 'STRS' in bus: bus['STRS'] = comp(bus['STRS'], -20, 2, .015, .15, makeup=1.5)
    if 'PERC' in bus: bus['PERC'] = comp(bus['PERC'], -20, 3, .012, .14, makeup=2, mix=.6)
    if 'BR' in bus: bus['BR'] = softclip(bus['BR'], 1.3)
    if 'SUB' in bus: bus['SUB'] = monobass(bus['SUB'])
    ir = make_ir(2.5, .02, .3, seed=4); wet = eq(conv(hs, ir), ('hp', 140), ('pk', 380, .8, -2)) * db(3)
    if cs.any(): wet = wet + eq(conv(cs, make_ir(6.5, .045, .5, seed=8, bright=12000)), ('hp', 260), ('hs', 5000, .7, 3))
    # sidechain from the kick
    du = np.zeros(n, np.float32); sh = np.arange(int(.34 * SR)) / SR; sh = np.where(sh < .008, sh / .008, np.exp(-np.maximum(0, sh - .05) / .085)).astype(np.float32)
    for t, d, k, v in T.get('kick', []):
        a = int((t - t0) * SR); mm = min(len(sh), n - a); du[a:a + mm] = np.maximum(du[a:a + mm], sh[:mm] * min(1, v))
    bus['WET'] = wet
    for b, dp in DUCK.items():
        if b in bus: bus[b] = bus[b] * (1 - dp * du)[:, None]
    for b, a in auto.items():
        if b == 'WET': bus[b] = bus[b] * envelope(n, t0, a)
    if tail: bus['WET'] = bus['WET'] * envelope(n, t0, tail)
    return bus
