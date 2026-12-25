"""Sample playback. Sources (all freely licensed, not in the repo, only needed to re-render):
  VSCO 2 CE   github.com/sgossner/VSCO-2-CE  (branch SFZ)  CC0
  VCSL        github.com/sgossner/VCSL                      CC0
  MuseScore_General_Full.sf2  apt: musescore-general-soundfont-lossless   MIT
Point $MUSIC_LIB at a folder holding the clones as  vs/vsco  and  vs/vcsl."""
import os, re, glob, struct, subprocess, functools, numpy as np, soundfile as sfile, scipy.signal as ss
from dsp import *
LIB = os.environ.get('MUSIC_LIB', '/tmp/claude-0/s/247682014865/scratchpad/music'); VS = LIB + '/vs/vsco/'; VC = LIB + '/vs/vcsl/'
SF2 = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'

@functools.lru_cache(None)
def wav(path):
    x, sr = sfile.read(path, dtype='float32', always_2d=True)
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    x = x[:, :2]
    if sr != SR: x = ss.resample_poly(x, SR, sr, axis=0).astype(np.float32)
    x = x - x.mean(0)
    if len(x) > 20 * SR: x = x[:20 * SR]
    return np.ascontiguousarray(x)
def env10(x, w=.008):
    k = int(w * SR); p = np.convolve((x ** 2).mean(1), np.ones(k) / k, 'same'); return np.sqrt(p)
@functools.lru_cache(None)
def meta(path, sus):
    """(read offset, onset position, level): level = rms of the body used to even out the library"""
    x = wav(path); e = env10(x); lim = min(len(e), int((1.2 if sus else .5) * SR)); pk = e[:lim].max()
    on = int(np.argmax(e > pk * (.45 if sus else .4))); st = int(np.argmax(e > pk * .02)); st = max(st, on - int(.25 * SR), 0)
    seg = x[on:on + int((.9 if sus else .16) * SR)]; return st, on, float(np.sqrt((seg ** 2).mean()) + 1e-6)

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
class Inst:
    """regions: dict(path,lo,hi,root,vlo,vhi)"""
    def __init__(s, regions, sus=False, name='', gain=0): s.r = regions; s.sus = sus; s.name = name; s.rr = {}; s.gain = gain
    @staticmethod
    def sfz(f, sus=False, gain=0):
        path = 'Strings/'; R = []; cur = {}; grp = {}
        for ln in open(VS + f + '.sfz', encoding='latin1').read().replace('\r', '\n').split('\n'):
            ln = ln.split('//')[0].strip()
            if ln.startswith('<'):
                if cur.get('sample'): R.append({**grp, **cur})
                if 'region' in ln: cur = {}
                else: grp = {}; cur = grp if 'group' in ln else {}
                tgt = cur; continue
            m = re.match(r'(\w+)=(.*)', ln)
            if m:
                if m[1] == 'default_path': path = m[2].replace('\\', '/')
                else: tgt[m[1]] = m[2]
        if cur.get('sample'): R.append({**grp, **cur})
        out = []
        for r in R:
            p = VS + path + r['sample'].replace('\\', '/')
            if not os.path.exists(p): continue
            g = lambda k, d: int(r.get(k, d))
            tune = float(r.get('tune', 0)) / 100
            out.append(dict(path=p, lo=g('lokey', 0), hi=g('hikey', 127), root=g('pitch_keycenter', 60) - tune, vlo=g('lovel', 0), vhi=g('hivel', 127)))
        return Inst(out, sus, f, gain)
    @staticmethod
    def files(pattern, layers, octave=1, sus=False, name='', gain=0):
        """from file names containing a note name; layers: [(regex, vlo, vhi)]"""
        out = []
        for p in sorted(glob.glob(pattern)):
            b = os.path.basename(p); m = re.search(r'(?:^|_)([A-G])(#?)(-?\d)_', b)
            if not m: continue
            k = NOTE[m[1]] + (m[2] == '#') + 12 * (int(m[3]) + octave)
            for rx, a, z in layers:
                if re.search(rx, b): out.append(dict(path=p, root=k, vlo=a, vhi=z, lo=0, hi=127))
        for r in out:  # nearest-root mapping inside each layer
            ks = sorted({q['root'] for q in out if q['vlo'] == r['vlo']}); i = ks.index(r['root'])
            r['lo'] = -99 if i == 0 else (ks[i - 1] + r['root']) // 2 + 1; r['hi'] = 199 if i == len(ks) - 1 else (ks[i + 1] + r['root']) // 2
        return Inst(out, sus, name, gain)
    @staticmethod
    def drum(paths, name='', gain=0):
        """list soft->loud of lists of round robins"""
        n = len(paths); out = []
        for i, l in enumerate(paths):
            for p in l:
                if os.path.exists(p): out.append(dict(path=p, lo=0, hi=127, root=60, vlo=i * 128 // n, vhi=(i + 1) * 128 // n - 1))
                else: print('missing', p)
        return Inst(out, False, name, gain)
    def pick(s, k, v, alt=0):
        c = [r for r in s.r if r['lo'] <= k <= r['hi'] and r['vlo'] <= v <= r['vhi']]
        if not c:
            c = sorted(s.r, key=lambda r: (abs(r['root'] - k) + (0 if r['vlo'] <= v <= r['vhi'] else 3)))[:1]
        if alt:  # neighbour sample re-pitched: honest-sounding double tracking
            roots = sorted({r['root'] for r in s.r if r['root'] != c[0]['root']}, key=lambda q: abs(q - k))
            if roots and abs(roots[0] - k) < 7:
                d = [r for r in s.r if r['root'] == roots[0] and r['vlo'] <= v <= r['vhi']]; c = d or c
        key = (c[0]['root'], c[0]['vlo'], alt); i = s.rr.get(key, 0); s.rr[key] = i + 1
        return c[i % len(c)]
    def render(s, out, notes, p=0., spread=0., rel=.12, dbl=0., vib=0., human=.006, seed=3, curve=1.6, xpose=0, atk=.002, off_ms=0):
        rng = np.random.default_rng(seed)
        for (t, d, k, v) in notes:
            k = k + xpose
            for a in range(2 if dbl else 1):
                vv = float(np.clip(v * rng.uniform(.93, 1.07), .02, 1)); r = s.pick(k, int(vv * 126) + 1, a)
                x = wav(r['path']); st, on, lv = meta(r['path'], s.sus)
                ratio = 2 ** ((k - r['root'] + rng.normal(0, .03 + .04 * a)) / 12)
                g = db(s.gain) * .12 / lv * vv ** curve * (dbl if a else 1)
                pp = np.clip(p + rng.uniform(-spread, spread) + (spread if a else 0) * (1 if p <= 0 else -1), -1, 1); gl, gr = pan(pp)
                t0 = (t + rng.normal(0, human) + off_ms / 1000) * SR - (on - st) / ratio
                place(out, x, t0, float(st), ratio, g * gl, g * gr, max(1., d * SR + (on - st) / ratio), max(1., atk * SR), rel * SR, vib, 5.2 + rng.uniform(-.4, .4), rng.uniform(0, 6.28), rel * SR * 2.6)
        return out

def vlq(n):
    b = [n & 127]; n >>= 7
    while n: b.insert(0, n & 127 | 128); n >>= 7
    return bytes(b)
def soundfont(notes, prog, n, name, cc=None, bank=0, gain=.5, sf=SF2, human=.005, seed=5):
    """render one GM program through fluidsynth, dry. cc: list of (t, num, val)"""
    rng = np.random.default_rng(seed); ev = [(0, 0, bytes([0xB0, 0, bank])), (0, 1, bytes([0xC0, prog])), (0, 2, bytes([0xB0, 91, 0])), (0, 2, bytes([0xB0, 93, 0]))]
    T = lambda t: int(round(max(0, t) * 960))  # 480 tpq @120 -> 960 ticks/s
    for t, d, k, v in notes:
        t = max(0, t + rng.normal(0, human)); vv = int(np.clip(v * 127 * rng.uniform(.95, 1.05), 1, 127))
        ev += [(T(t), 5, bytes([0x90, k, vv])), (max(T(t) + 10, T(t + d)), 4, bytes([0x80, k, 0]))]
    for t, c, v in cc or []: ev.append((T(t), 3, bytes([0xB0, c, int(np.clip(v, 0, 127))])))
    ev.sort(key=lambda e: (e[0], e[1])); trk = b''; last = 0
    for t, _, b in ev: trk += vlq(t - last) + b; last = t
    trk += vlq(0) + b'\xff\x2f\x00'; base = f'{LIB}/tmp_{name}_{os.getpid()}'
    open(base + '.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(trk)) + trk)
    subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', str(gain), '-r', str(SR), '-O', 'float', '-T', 'wav', '-F', base + '.wav', sf, base + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    x, _ = sfile.read(base + '.wav', dtype='float32', always_2d=True); os.remove(base + '.wav'); os.remove(base + '.mid')
    out = np.zeros((n, 2), np.float32); m = min(n, len(x)); out[:m] = x[:m]; return out
