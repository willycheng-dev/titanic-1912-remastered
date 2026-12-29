"""The quick look at sink.py's shots.

  python preview.py render <machine> <machines> <work> <out>   one machine's share, as <shot>/<frame>.png
  python preview.py join <frames> <score.m4a> <film.mp4>       captions, sound and one film
"""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import sink as K
HEIGHT, SAMPLES = 540, 8
SLOW = {'hit': 2., 'under': 1.8, 'boiler': 1.3}

def share(m, n):
    """Contiguous runs of frames of equal cost, so that few machines build more than two scenes."""
    each = [(s[0], k, SLOW.get(s[1], 1.)) for s in K.SHOTS for k in range(K.frames(s))]; total = sum(c for *_, c in each); at = 0; got = {}
    for name, k, c in each:
        if int(at / total * n) == m: got.setdefault(name, []).append(k)
        at += c
    return got

def sound(score, out):
    import numpy as np
    R = 48000; T = {}; t = 0.
    for s in K.SHOTS: T[s[0]] = t; t += K.frames(s) / K.FPS
    N = int((t + 1.5) * R); mix = np.zeros((N, 2)); g = np.random.default_rng(1912)
    def noise(n, lo, hi, tilt=-.4): f = np.fft.rfftfreq(n, 1 / R); x = np.fft.irfft(np.fft.rfft(g.standard_normal(n)) / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6) * np.maximum(f, 20) ** tilt, n); return x / np.abs(x).max()
    def add(at, y, gain=1.):
        i = int(at * R); y = y[:max(0, N - i)]; mix[i:i + len(y)] += (y if y.ndim == 2 else np.column_stack([y, y])) * gain
    def boom(at, gain=.8, long=3.5, f0=85, f1=25): n = int(long * R); x = np.arange(n) / R; f = f1 + (f0 - f1) * np.exp(-x * 8); y = np.tanh(2 * np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-x * 1.4)) + noise(n, 40, 500) * np.exp(-x * 4); y[:80] *= np.linspace(0, 1, 80); add(at, y, gain)
    def bed(a, b, lo, hi, gain, tilt=-.4): n = int((b - a) * R); x = np.arange(n) / R; e = np.clip(np.minimum(x, x[-1] - x) / .35, 0, 1); add(a, np.column_stack([noise(n, lo, hi, tilt), noise(n, lo, hi, tilt)]) * e[:, None], gain)
    def scrape(a, b, gain): n = int((b - a) * R); x = np.arange(n) / R; w = np.repeat(g.random(n // 1200 + 1), 1200)[:n]; w = np.convolve(w, np.ones(900) / 900, 'same'); p = 2 * np.pi * np.cumsum(46 + 34 * w) / R; y = np.sin(p + 3 * np.sin(p * 1.41)) * .5 + noise(n, 150, 3500) * (.3 + w); add(a, y * np.clip(np.minimum(x, x[-1] - x) / .2, 0, 1), gain)
    def snap(at, gain=.5): n = int(.9 * R); x = np.arange(n) / R; add(at, noise(n, 120, 8000, -.3) * np.exp(-x * 14), gain)
    def groan(a, long, gain, base=48): n = int(long * R); x = np.arange(n) / R; f = base * (1 + .25 * np.sin(x * 1.3) - .2 * x / long); p = 2 * np.pi * np.cumsum(f) / R; add(a, (np.sin(p + 2.8 * np.sin(p * 1.414)) + .5 * np.sin(p * 2.76)) * np.sin(np.pi * x / long) ** .8, gain * .5)
    raw = np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', '56', '-i', score, '-f', 'f32le', '-ac', '2', '-ar', str(R), '-']), '<f4').reshape(-1, 2).astype(float)[:N].copy(); e = np.ones(len(raw)); e[-3 * R:] = np.linspace(1, 0, 3 * R); add(0, raw * e[:, None], .8)
    for k in (0, .5, 1.): n = 3 * R; x = np.arange(n) / R; add(T['01'] + .4 + k, sum(a * np.sin(2 * np.pi * f * x) * np.exp(-x * d) for f, a, d in ((523, .5, 1.1), (1047, .8, 1.5), (1568, .5, 2.4), (2093, .3, 3.4))), .16)
    bed(0, T['05'], 90, 3000, .12); boom(T['03'] + .45, 1.1, 4.5); scrape(T['03'] + .45, T['05'], .5); scrape(T['05'], T['06'], .42); scrape(T['06'], T['07'], .28)
    for k in range(16): snap(T['05'] + .4 + g.uniform(0, 3.3), g.uniform(.15, .4))
    for k in range(5): boom(T['06'] + .5 + k * .45, .35, 1., 120, 50)
    boom(T['07'] + .3, .8); bed(T['07'] + .3, T['08'], 200, 7000, .55, -.1); bed(T['08'], T['09'], 25, 260, .4); bed(T['09'], T['23'], 90, 2600, .12); groan(T['11'], 4, .3); bed(T['12'], T['13'], 100, 4000, .3); groan(T['13'], 3, .4); boom(T['13'] + 2.6, .8); groan(T['14'], 4, .4, 42); groan(T['15'], 3, .45, 50); groan(T['16'], 3.2, .6, 56); scrape(T['16'] + 1.4, T['17'], .3)
    boom(T['17'], 1.1, 4.5, 95, 24); scrape(T['17'], T['19'], .5)
    for k in range(22): snap(T['17'] + g.uniform(0, 6), g.uniform(.25, .7))
    boom(T['18'] + 1.5, .9); boom(T['19'] + 1.35, 1.3, 5., 80, 20); bed(T['19'] + 1.35, T['20'] + .5, 90, 5000, .5); groan(T['20'], 4, .45, 40); groan(T['21'], 4, .4, 36); bed(T['22'], T['23'] + .4, 60, 3000, .42); bed(T['23'], N / R - .1, 22, 160, .4, -.1)
    for b in (1.6, 3.1, 4.6, 6.2, 7.6): boom(T['24'] + b / 2, .85, 2.4, 60, 22)
    boom(T['25'] + 1.45, 1.2, 5., 60, 18); boom(T['26'] + 1.4, 1.3, 5., 60, 18)
    mix = np.tanh(mix / np.abs(mix).max() * 1.9) * .85; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(R), '-i', '-', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '48000', out], input=mix.astype('<f4').tobytes(), check=True); return T

if sys.argv[1] == 'render':
    m, n, work, out = int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]; bad = 0
    for name, ks in share(m, n).items(): bad |= subprocess.run([sys.executable, HERE + '/sink.py', work, name, str(ks[0]), str(ks[-1]), '1', str(HEIGHT), str(SAMPLES), f'{out}/{name}']).returncode
    sys.exit(bad)
if sys.argv[1] == 'join':
    from PIL import Image, ImageDraw, ImageFont
    src, score, film = sys.argv[2:5]; font = lambda z: ImageFont.truetype(os.environ.get('FONTS', HERE + '/fonts') + '/tc.ttf', z)
    for s in K.SHOTS: missing = [k for k in range(K.frames(s)) if not os.path.exists(f'{src}/{s[0]}/{k:04d}.png')]; assert not missing, (s[0], missing)
    sound(score, src + '/sound.wav'); p = None
    for s in K.SHOTS:
        for k in range(K.frames(s)):
            im = Image.open(f'{src}/{s[0]}/{k:04d}.png').convert('RGB'); d = ImageDraw.Draw(im)
            d.text((30, im.height - 48), s[6], font=font(23), fill=(240, 240, 235), stroke_width=2, stroke_fill=(0, 0, 0)); d.text((im.width - 24, 18), s[0], font=font(26), fill=(255, 205, 120), anchor='ra', stroke_width=2, stroke_fill=(0, 0, 0))
            if p is None: p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{im.width}x{im.height}', '-r', str(K.FPS), '-i', '-', '-i', src + '/sound.wav', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', film], stdin=subprocess.PIPE)
            p.stdin.write(im.tobytes())
    p.stdin.close(); assert p.wait() == 0
