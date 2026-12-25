"""look for clicks: isolated >9 kHz energy bursts lasting under 3 ms that stick out of their 60 ms neighbourhood; and the loop seam"""
import sys, numpy as np, soundfile as sf, scipy.signal as ss
for f in sys.argv[1:]:
    x, sr = sf.read(f, always_2d=True); y = np.abs(ss.sosfilt(ss.butter(6, 9000, 'hp', fs=sr, output='sos'), x, axis=0)).max(1); h = 44; e = y[:len(y) // h * h].reshape(-1, h).max(1); med = ss.medfilt(e, 61); r = 20 * np.log10((e + 3e-5) / (med + 3e-5)); post = np.array([e[i + 4:i + 14].mean() if i + 14 < len(e) else 0 for i in range(len(e))]); c = [(round(i * h / sr, 3), round(r[i], 1)) for i in np.argsort(-r)[:400] if r[i] > 22 and e[i] > 4 * post[i] + 1e-4 and e[i] > 8 * (e[i - 3] if i > 3 else 0) + 1e-4]
    print(f.split('/')[-1], 'suspects', c[:12]); d = np.abs(np.diff(x, axis=0)).max(1); print('  biggest sample step', d.max(), 'at', d.argmax() / sr)
    if 'loop' in f: z = np.vstack([x[-2205:], x[:2205]]); dd = np.abs(np.diff(z, 2, axis=0)).max(1); print('  seam 2nd diff', dd[2203:2206].max(), 'typical', np.median(dd), 'max nearby', dd.max())
