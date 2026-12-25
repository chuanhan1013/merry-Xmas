"""wav -> public/audio/{show,loop,sfx}.{m4a,mp3} with a sync click in the lead-in (audio.js finds it: immune to encoder priming)."""
import sys, subprocess, pathlib, numpy as np, soundfile as sfile, os
from render import OUT; SR = 44100; CLICK = .1; LEAD = .4; DST = pathlib.Path(__file__).parents[2] / 'public/audio'; DST.mkdir(exist_ok=True, parents=True)
RATE = dict(show=('186k', '176k'), loop=('112k', '112k'), sfx=('112k', '96k'))
for name in sys.argv[1:] or RATE:
    x, _ = sfile.read(f'{OUT}/{name}.wav', always_2d=True); lead = np.zeros((int(LEAD * SR), 2))
    if name == 'loop': f = int(.05 * SR); lead[-f:] = x[-f:] * np.linspace(0, 1, f)[:, None]; x = np.vstack([x, x[:int(.3 * SR)]])  # periodic padding: the loop point can sit anywhere
    c = int(CLICK * SR); lead[c:c + 2] = [[.9, .9], [-.45, -.45]]; x = np.vstack([lead, x]); w = f'{OUT}/{name}_enc.wav'; sfile.write(w, x, SR, subtype='PCM_24')
    for ext, args in (('m4a', ['-c:a', 'aac', '-aac_coder', 'fast', '-cutoff', '18000', '-b:a', RATE[name][0], '-movflags', '+faststart']), ('mp3', ['-c:a', 'libmp3lame', '-b:a', RATE[name][1], '-compression_level', '0', '-joint_stereo', '1'])):
        o = DST / f'{name}.{ext}'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, *args, '-map_metadata', '-1', str(o)], check=True); print(o.name, round(o.stat().st_size / 1e6, 3), 'MB', end=' ')
        d = f'{OUT}/{name}_{ext}.wav'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(o), '-c:a', 'pcm_f32le', d], check=True); y, _ = sfile.read(d, always_2d=True)
        k = int(np.argmax(np.abs(y[:int(.3 * SR), 0]))); a = int(8.0 * SR) if len(x) > 20 * SR else 0; z = x[a:a + 4 * SR, 0]; s = k - c; q = y[a + max(0, s) - 0:a + max(0, s) + len(z), 0]; cc = np.fft.irfft(np.fft.rfft(q, 2 * len(z)) * np.conj(np.fft.rfft(z, 2 * len(z)))); j = int(np.argmax(cc)); j = j - 2 * len(z) if j > len(z) else j
        print(f'click at {k / SR * 1000:.2f} ms, music after click-sync off by {j / SR * 1000:.2f} ms, click level {np.abs(y[k, 0]):.2f}, peak after decode {20 * np.log10(np.abs(y[int(.35 * SR):]).max()):.2f} dBFS')
