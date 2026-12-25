"""objective listening: arc, tonal balance, melody pitch, onset-vs-grid. python analyze.py file.wav [t0]"""
import sys, numpy as np, soundfile as sfile, scipy.signal as ss, score, pyloudnorm as pyln, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
f = sys.argv[1]; t0 = float(sys.argv[2]) if len(sys.argv) > 2 else 0; x, SR = sfile.read(f, always_2d=True); x = x[int(t0 * SR):]; mono = x.mean(1); M = pyln.Meter(SR)
SEC = [(0, 4), (4, 8), (8, 12), (12, 16), (16, 20), (20, 24), (24, 28), (28, 32), (32, 36), (36, 40), (40, 44), (44, 48), (48, 52), (52, 56), (56, 60), (60, 62), (62, 64), (64, 66), (66, 68), (68, 72), (72.6, 73.9), (74, 75), (75, 76), (76, 80), (80, 84), (84, 90), (90, 96), (96, 100), (100, 102), (102, 108), (108, 109), (109, 116), (116, 121), (121, 124), (124, 126), (126, 128), (128, 130)]
bands = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
print('integrated', round(M.integrated_loudness(x), 2), 'peak', round(20 * np.log10(np.abs(x).max()), 2)); print('section      LUFS crest corr |', ' '.join(f'{b[0]:>5}' for b in bands))
for a, b in SEC:
    y = x[int(a * SR):int(b * SR)]; L = M.integrated_loudness(y) if b - a > .5 else 0; fr, P = ss.welch(y.mean(1), SR, nperseg=8192); e = [10 * np.log10(P[(fr >= l) & (fr < h)].sum() + 1e-14) for l, h in bands]; e = np.array(e) - 10 * np.log10(P.sum() + 1e-14)
    cr = 20 * np.log10(np.abs(y).max() / np.sqrt((y ** 2).mean() + 1e-12)); co = np.corrcoef(y[:, 0], y[:, 1])[0, 1]; print(f'{a:5.1f}-{b:5.1f} {L:6.1f} {cr:5.1f} {co:4.2f} |', ' '.join(f'{v:5.1f}' for v in e))
# melody check: energy at the expected fundamental+octave vs the neighbouring semitones
def sal(t, d, k):
    a = int((t + .02) * SR); n = max(4096, int(min(d, .5) * SR)); y = mono[a:a + n]; y = y * np.hanning(len(y)); N = 1 << 17; S = np.abs(np.fft.rfft(y, N))
    def e(kk): r = 0; \
        r = sum(S[int(440 * 2 ** ((kk + c - 69) / 12) * N / SR)] for c in (-.15, 0, .15)); return r
    return e(k), max(e(k - 1), e(k + 1))
for tr, lo, hi in (('mb', 0, 24), ('spV1', 24, 72), ('suV1', 32, 48), ('chSa', 32, 72), ('spV1', 76, 84), ('chSa', 76, 84), ('suV1', 84, 109), ('chSa', 84, 109), ('suV1', 109, 124), ('mb', 126, 130)):
    r = [sal(t, d, k) for t, d, k, v in score.SHOW[tr] if lo <= t < hi and d > .1]; ok = [a > b for a, b in r]; print(f'melody {tr:5s} {lo}-{hi}: {np.mean(ok) * 100:.0f}% of {len(ok)} notes dominate both semitone neighbours, median +{20 * np.log10(np.median([a / (b + 1e-9) for a, b in r])):.1f} dB')
# onset grid: spectral flux peaks vs bar lines
hop = 128; F, T, Z = ss.stft(mono, SR, nperseg=1024, noverlap=1024 - hop, padded=False, boundary=None); T = T; G = np.log1p(200 * np.abs(Z)); fl = np.maximum(0, np.diff(G, axis=1)).sum(0); fl = np.concatenate([[0], fl]); fl /= np.percentile(fl, 99)
ts = T  # window centre
dev = []
for b in list(range(1, 72)) + list(range(76, 125)):
    w = (ts > b - .06) & (ts < b + .06); i = np.argmax(fl * w); dev.append((ts[i] - b) * 1000)
dev = np.array(dev); print('downbeat flux peak vs grid ms: median %.1f  iqr %.1f..%.1f' % (np.median(dev), *np.percentile(dev, [25, 75])))
from score import SHOW_FX
for t in sorted({f_[1] for f_ in SHOW_FX if f_[0] == 'impact'}): 
    a = int(t * SR); e = lambda s, l: 10 * np.log10((mono[int(s * SR):int((s + l) * SR)] ** 2).mean() + 1e-12); print(f'accent {t:5.1f}: {e(t, .12) - e(t - .13, .12):+.1f} dB', end='; ')
fig, ax = plt.subplots(3, 1, figsize=(22, 13)); F, T, Z = ss.stft(mono, SR, nperseg=4096, noverlap=2048); S = 20 * np.log10(np.abs(Z) + 1e-7); ax[0].imshow(S[1:], origin='lower', aspect='auto', extent=[0, T[-1], F[1], F[-1]], vmin=-110, vmax=-25, cmap='magma'); ax[0].set_ylim(0, 16000)
ax[1].pcolormesh(T[::2], F[2:400], S[2:400, ::2], vmin=-90, vmax=-20, cmap='magma', shading='auto'); ax[1].set_yscale('log'); ax[1].set_ylim(30, 4000); st = [M.integrated_loudness(np.pad(x[int(t * SR):int((t + 1) * SR)], ((0, 100), (0, 0)))) for t in range(0, int(len(x) / SR) - 1)]
ax[2].plot(np.clip(st, -60, 0)); ax[2].grid(); [a.set_xticks(range(0, 131, 4)) for a in ax]; [a.set_xlim(0, 131) for a in ax]; plt.tight_layout(); plt.savefig(f.replace('.wav', '.png'), dpi=60)
