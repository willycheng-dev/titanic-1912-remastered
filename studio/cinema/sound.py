"""Cuts the original score to both films and lays synthesised effects under it.

  python sound.py <score.m4a> <promo|tour> <out.wav>

Everything besides the score is computed here: sea, wind, bell, steel, sub hits, risers.
"""
import sys, subprocess, numpy as np
import film as F
R = 48000; src, film, out = sys.argv[1:4]; rng = np.random.default_rng(1912)
raw = np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', src, '-f', 'f32le', '-ac', '2', '-ar', str(R), '-']), '<f4').reshape(-1, 2).astype(float)
T = {}; t = 0.
for s in F.shots(film): T[s[0]] = t; t += F.frames(s) / 60
END = t + (5.0 if film == 'promo' else 5.0); N = int(END * R); mix = np.zeros((N, 2))

def cut(at, start, length, fade_in=1.5, fade_out=1.5, gain=1.):
    a = raw[int(start * R):int((start + length) * R)].copy(); n = len(a); e = np.ones(n); i, o = int(fade_in * R), int(fade_out * R)
    if i: e[:i] = np.sin(np.linspace(0, np.pi / 2, i)) 
    if o: e[-o:] *= np.cos(np.linspace(0, np.pi / 2, o))
    add(at, a * e[:, None] * gain)
def add(at, a):
    if a.ndim == 1: a = np.column_stack([a, a])
    i = int(at * R); j = max(0, -i); i = max(0, i); n = min(len(a) - j, N - i)
    if n > 0: mix[i:i + n] += a[j:j + n]
def band(n, lo, hi, tilt=0.):
    f = np.fft.rfftfreq(n, 1 / R); s = np.fft.rfft(rng.standard_normal(n)); w = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6) * np.maximum(f, 20) ** tilt; x = np.fft.irfft(s * w, n); return x / np.abs(x).max()
def smooth(x, a, b): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def boom(at, gain=.8, f0=78, f1=27, long=3.2):
    n = int(long * R); x = np.arange(n) / R; f = f1 + (f0 - f1) * np.exp(-x * 9); y = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-x * 1.5); y = np.tanh(y * 1.8) + band(n, 30, 240) * np.exp(-x * 5) * .7 + band(n, 800, 5000) * np.exp(-x * 26) * .18; y[:60] *= np.linspace(0, 1, 60); add(at, y * gain)
def riser(end, long=3., gain=.3):
    n = int(long * R); u = np.arange(n) / n; f = 60 * 2 ** (u * 2.2); y = (np.sin(2 * np.pi * np.cumsum(f) / R) * .4 + band(n, 300, 6000, -.3) * u ** 1.5) * u ** 2.4; y[-400:] *= np.linspace(1, 0, 400); add(end - long, y * gain)
def bell(at, gain=.25):
    n = int(3.5 * R); x = np.arange(n) / R; y = sum(a * np.sin(2 * np.pi * f * x + p) * np.exp(-x * d) for f, a, d, p in [(523, .5, 1.1, 0), (1047, .8, 1.5, 1), (1246, .55, 2., 2), (1568, .5, 2.4, 3), (2093, .35, 3.4, 1), (2890, .2, 5., 0), (4200, .1, 9, 2)]); y[:30] *= np.linspace(0, 1, 30); add(at, y * gain)
def groan(at, long=3., gain=.3, base=62):
    n = int(long * R); x = np.arange(n) / R; w = np.cumsum(rng.standard_normal(n // 2400 + 3)); w = np.interp(np.arange(n), np.arange(len(w)) * 2400, w) * .05; f = base * 2 ** (w - .35 * x / long); p = 2 * np.pi * np.cumsum(f) / R; y = np.sin(p + 2.8 * np.sin(p * 1.414 + .7)) + .6 * np.sin(p * 2.76 + 1.7 * np.sin(p * .503)) + band(n, 180, 900) * .4; add(at, y * np.sin(np.pi * x / long) ** .8 * gain * .5)
def crack(at, gain=.6):
    n = int(1.6 * R); x = np.arange(n) / R; y = band(n, 60, 7000, -.45) * np.exp(-x * 6); 
    for k in range(9): j = int(rng.uniform(0, .7) * R); y[j:] += band(n - j, 200, 6000, -.3) * np.exp(-x[:n - j] * 30) * rng.uniform(.3, .8)
    add(at, y * gain)
def bed(a, b, lo, hi, gain, swell=.13, tilt=-.5, edge=1.2):
    n = int((b - a) * R); x = np.arange(n) / R; e = smooth(x, 0, edge) * smooth((b - a) - x, 0, edge); L, Q = band(n, lo, hi, tilt), band(n, lo, hi, tilt); m = .65 + .35 * np.sin(2 * np.pi * swell * x + rng.uniform(0, 6)); add(a, np.column_stack([L, Q]) * (e * m * gain)[:, None])

if film == 'promo':
    cut(0, 2.2, T['c1'] + 1.2, .05, 2.2, 1.15); cut(T['c1'] - .6, 100, T['e0'] - T['c1'] + 2.2, 2.4, 2.4, 1.2); cut(T['e0'] - .6, 168 - (END - T['e0'] + .6), END - T['e0'] + .6, 2.6, 0, 1.7)
    boom(0, .5); bed(0, T['b0'], 120, 5000, .17); bed(T['c0'], T['e0'] + .5, 90, 2600, .13)
    boom(T['b0'], .35); boom(T['b1'], .4); riser(T['c1'], 2.6, .3); boom(T['c1'], .85)
    for k in (0, .55, 1.1): bell(T['c2'] + .15 + k)
    riser(T['c3'] + .1, 2.2, .32); boom(T['c3'], .95); groan(T['c3'] + .2, 3., .42, 48); crack(T['c3'] + .1, .35)
    k = T['d0']
    while k < T['d2'] - .3: boom(k, .42, 66, 34, 1.1); boom(k + .24, .24, 60, 34, .9); k += 1.0
    groan(T['d1'], 3.4, .36, 55); riser(T['d2'] + .3, 2.8, .4); crack(T['d2'] + .45, .9); boom(T['d2'] + .45, 1.1, 90, 24, 4.); groan(T['d2'] + .6, 4., .6, 44); crack(T['d2'] + 1.9, .6); boom(T['d2'] + 2.1, .8); boom(T['d3'], .8); groan(T['d3'], 4., .42, 40); riser(T['e0'], 2.4, .32); boom(T['e0'], 1.0, 70, 22, 5.)
    bed(T['e0'], END, 25, 170, .34, .07, -.2, 1.5); boom(T['e2'], .5, 60, 25, 4.); boom(T['e2'] + 5.4, .75, 64, 24, 5.)
else:
    J = 47.6; cut(0, 0, J + 2.4, 0, 3.4); cut(J, 0, 168, .2, 0); a = T
    bed(0, a['s05'], 120, 5000, .11); bed(a['s05'], a['s08'], 120, 2400, .04); bed(a['s27'], a['s29'], 100, 3600, .10); bed(a['s29'], a['s31'], 90, 2600, .10); bed(a['s32'], a['s37'], 90, 2600, .12)
    for k in (0, .55, 1.1): bell(a['s29'] + 2.6 + k, .16)
    boom(a['s30'] + .8, .6); groan(a['s30'] + .9, 4.6, .3, 48); bed(a['s31'], a['s32'], 25, 200, .22, .1, -.2, .5); groan(a['s31'] + 1, 4, .25, 42)
    groan(a['s32'] + 2, 5, .16, 55); groan(a['s33'] + 1, 6, .24, 50); boom(a['s33'] + 2.4, .5); riser(a['s34'] + 2.9, 2.8, .25); crack(a['s34'] + 2.9, .7); boom(a['s34'] + 2.9, .95, 90, 24, 4.); groan(a['s34'] + 3.1, 4.6, .48, 44); crack(a['s34'] + 4.6, .4); groan(a['s35'], 5, .25, 46); groan(a['s36'], 6, .3, 40); boom(a['s37'], .8, 70, 22, 5.)
    bed(a['s37'], END, 25, 170, .24, .07, -.2, 1.5); groan(a['s38'] + 2, 6, .12, 36); groan(a['s39'] + 3, 6, .10, 33); boom(a['s42'] + .3, .8, 60, 22, 5.)
# gentle bus compression and a ceiling
env = np.abs(mix).max(1); k = 2400; pk = env[:len(env) // k * k].reshape(-1, k).max(1); pk = np.convolve(np.pad(pk, 3, mode='edge'), np.ones(7) / 7, 'valid'); g = np.interp(np.arange(N), np.arange(len(pk)) * k + k / 2, np.minimum(1, (.42 / np.maximum(pk, .42)) ** .45)); mix *= g[:, None]
e = np.ones(N); f = int(1.8 * R); e[-f:] = np.cos(np.linspace(0, np.pi / 2, f)); mix *= e[:, None]; mix = np.tanh(mix / np.abs(mix).max() * 1.25) * .89
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(R), '-i', '-', '-af', 'loudnorm=I=-15:TP=-1.2:LRA=14', '-ar', '48000', '-c:a', 'pcm_s24le', out], stdin=subprocess.PIPE); p.communicate(mix.astype('<f4').tobytes()); print(film, round(END, 2), 's')
