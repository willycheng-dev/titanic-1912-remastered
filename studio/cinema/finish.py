"""Finish one shot, or join the finished shots into a film.

  python finish.py shot <film> <shot> <pieces> <out>        steady the noise, grade, set the captions
  python finish.py all <film> <machine> <machines>            the same, on hosted runners
  python finish.py cards <film> <out>                        the end card
  python finish.py join <film> <out> <sound.wav> <file.mp4> [crf] [preset] [width]

Needs numpy, opencv-python-headless, pillow, ffmpeg and FONTS (Noto Serif TC, Cinzel).
"""
import glob, json, math, os, re, subprocess, sys
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import film as F
FONTS = os.environ.get('FONTS', HERE + '/fonts'); cv2.setNumThreads(1)
SIZE = {'promo': (1080, 1920), 'tour': (1920, 1080)}; END = 5.
NAMES = {0: ('北大西洋', 'The North Atlantic'), 1: ('破浪的船首', 'The Bow'), 2: ('駕駛台', 'The Bridge'), 3: ('錨鏈與絞盤', 'Chains & Windlass'), 4: ('艇甲板', 'The Boat Deck'), 5: ('散步甲板', 'The Promenade'), 6: ('廊窗', 'Promenade Windows'), 7: ('頭等大樓梯', 'The Grand Staircase'), 8: ('玻璃穹頂', 'The Glass Dome'), 9: ('榮譽與光榮', 'Honour and Glory'), 10: ('雕花扶梯', 'The Balustrade'), 11: ('路易十五交誼廳', 'The Louis XV Lounge'), 12: ('提花絨面', 'Figured Velvet'), 13: ('座鐘', 'The Mantel Clock'), 14: ('瓷杯與茶席', 'Tea in the Lounge'), 15: ('頭等艙走廊', 'First-Class Corridor'), 16: ('頭等套房', 'First-Class Suite'), 17: ('旅行箱', 'The Suitcase'), 18: ('瓷壺', 'The Porcelain Jug'), 19: ('舷窗', 'The Porthole'), 20: ('接待大廳', 'The Reception Room'), 21: ('頭等餐廳', 'The Dining Saloon'), 22: ('水晶杯', 'Crystal'), 23: ('白麻與銀器', 'Linen & Silver'), 24: ('巴黎咖啡廳', 'Café Parisien'), 25: ('午後茶點', 'Afternoon Pastries'), 26: ('花與藤椅', 'Roses & Rattan'), 27: ('船尾餘暉', 'Evening off the Stern'), 28: ('最後的日落', 'The Last Sunset'), 29: ('冰海之夜', 'The Night of Ice'), 30: ('右舷擦撞', 'The Starboard Blow'), 31: ('水線之下', 'Below the Waterline'), 32: ('船首吃水', 'Down by the Head'), 33: ('船尾抬升', 'The Stern Rises'), 34: ('船體中央斷裂', 'The Break'), 35: ('龍骨牽引', 'Dragged by the Keel'), 36: ('船尾直立', 'The Stern Stands'), 37: ('沉入海中', 'Beneath the Surface'), 38: ('微光帶', 'The Twilight Zone'), 39: ('午夜帶', 'The Midnight Zone'), 40: ('深海', 'The Deep'), 41: ('海床浮現', 'The Sea Bed Appears'), 42: ('觸底分離', 'Contact'), 43: ('海底長眠', 'At Rest, 3,800 Metres')}
# Fades to black, in seconds, where one part of the story ends and the next begins.
IN_ = {'promo': {'a0': .7, 'b0': .25, 'c1': .5, 'd0': .3, 'e0': .5, 'e1': .4, 'e2': .5}, 'tour': {'s00': 1.2, 's05': .3, 's27': .4, 's29': .7, 's31': .3, 's32': .5, 's37': .5, 's43': .7}}
OUT_ = {'promo': {'a2': .2, 'c0': .5, 'c3': .25, 'd3': .4, 'e0': .3, 'e1': .5, 'e2': 1.}, 'tour': {'s04': .3, 's26': .4, 's28': .7, 's30': .25, 's31': .4, 's36': .5, 's42': .6, 's43': 1.4}}

def font(name, size, weight):
    f = ImageFont.truetype(f'{FONTS}/{name}.ttf', size); f.set_variation_by_axes([weight]); return f
def spaced(d, x, y, text, f, gap, fill, anchor='l'):
    w = sum(d.textlength(c, font=f) + gap for c in text) - gap; x -= {'l': 0, 'm': w / 2, 'r': w}[anchor]
    for c in text: d.text((x, y), c, font=f, fill=fill, anchor='ls'); x += d.textlength(c, font=f) + gap
    return w
def plate(film, lines, at, anchor, rule=None):
    """A caption with a soft shadow, as (rgb, alpha) floats. lines: (text, font, size, weight, gap, colour)."""
    w, h = SIZE[film]; k = 2; im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im); x, y = at
    for text, name, size, weight, gap, colour, down in lines: y += down; spaced(d, x, y, text, font(name, size, weight), gap, colour, anchor)
    if rule: d.rectangle(rule, fill=(222, 190, 128, 255))
    a = np.asarray(im).astype(np.float32) / 255; alpha = a[..., 3:]; broad = cv2.GaussianBlur(cv2.resize(alpha, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), 15); shade = 1 - (1 - np.minimum(cv2.GaussianBlur(alpha, (0, 0), 7) * 1.3, .8)) * (1 - np.minimum(cv2.resize(broad, (w, h)) * 3.4, .5)); shade = shade[..., None]; total = alpha + shade * (1 - alpha); rgb = a[..., :3] * alpha / np.maximum(total, 1e-4); return rgb[..., ::-1].copy(), total
IVORY, GOLD = (246, 240, 226, 255), (222, 190, 128, 255)
def captions(film, shot):
    w, h = SIZE[film]
    if film == 'tour':
        i = int(shot[1:]); zh, en = NAMES[i]; out = []
        if i == 0: out.append((plate(film, [('TITANIC', 'cinzel', 118, 500, 34, IVORY, 0), ('一九一二 · 北大西洋', 'tc', 36, 600, 14, IVORY, 78)], (w / 2, 250), 'm'), 1.0, 4.7))
        else: out.append((plate(film, [(zh, 'tc', 40, 500, 7, IVORY, 0), (en.upper(), 'cinzel', 18, 500, 5, GOLD, 36)], (96, h - 112), 'l', (72, h - 146, 74, h - 74)), .45, min(3.6, F.frames(next(s for s in F.shots(film) if s[0] == shot)) / 60 - .3)))
        return out
    P = {'a0': [('一九一二年四月', 'APRIL 1912')], 'a1': [('當代最大的郵輪', 'THE LARGEST SHIP AFLOAT')], 'b1': [('走進她的輝煌', 'STEP INSIDE')], 'c0': [('駛向最後的夕陽', 'HER LAST SUNSET')], 'c1': [('四月十四日 深夜', '14 APRIL · 11:40 P.M.')], 'd0': [('兩小時四十分', 'TWO HOURS, FORTY MINUTES')], 'e1': [('三千八百公尺之下', '3,800 METRES DOWN')]}
    return [(plate(film, [(z, 'tc', 62, 500, 12, IVORY, 0), (e, 'cinzel', 27, 500, 7, GOLD, 62)], (w / 2, 1500), 'm'), .35, F.frames(next(s for s in F.shots(film) if s[0] == shot)) / 60 - .25) for z, e in P.get(shot, [])]

def writer(path, w, h, crf=8, fps=60): return subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr48le', '-s', f'{w}x{h}', '-r', str(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', str(crf), '-g', '60', '-pix_fmt', 'yuv420p10le', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', path], stdin=subprocess.PIPE)
def reader(files, w, h):
    for f in files:
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', f, '-vf', 'scale=in_color_matrix=bt709:flags=accurate_rnd+full_chroma_int', '-f', 'rawvideo', '-pix_fmt', 'bgr48le', '-'], stdout=subprocess.PIPE)
        while len(b := p.stdout.read(w * h * 6)) == w * h * 6: yield np.frombuffer(b, np.uint16).reshape(h, w, 3)
        p.wait()

def small(a): return cv2.cvtColor(cv2.resize(cv2.convertScaleAbs(a, alpha=1 / 257), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
def steady(files, w, h, radius=2):
    """Average each picture with its neighbours along the motion, only where they agree."""
    flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST); gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); src = reader(files, w, h); store = {}; count = 0; ended = False; t = 0
    while True:
        while not ended and count <= t + radius:
            a = next(src, None)
            if a is None: ended = True
            else: store[count] = (a, small(a)); count += 1
        if t >= count: return
        a, g = store[t]; base = a.astype(np.float32) / 65535; ref = cv2.blur(base, (5, 5)); total = base.copy(); weight = np.ones((h, w, 1), np.float32)
        for k in range(-radius, radius + 1):
            if not k or t + k not in store: continue
            b, gb = store[t + k]; f = cv2.resize(flow.calc(g, gb, None), (w, h), interpolation=cv2.INTER_LINEAR) * 2; m = cv2.remap(b, gx + f[..., 0], gy + f[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 65535
            e = np.abs(cv2.blur(m, (5, 5)) - ref).max(2) / (.012 + .05 * ref.max(2)); q = np.exp(-e * e)[..., None] * (.9 if abs(k) == 1 else .7); total += m * q; weight += q
        store.pop(t - radius, None); yield total / weight; t += 1

def look(film, shot):
    s = next(s for s in F.shots(film) if s[0] == shot); i = s[1]
    if i in F.IN or 5 <= i <= 26: return dict(gain=(1.075, 1.0, .985), curve=.16, bloom=.20, edge=.20)
    if i == 43: return dict(gain=(1.03, 1.0, .95), curve=.22, bloom=.30, edge=.26, colour=.74)
    if i >= 37 or i == 31: return dict(gain=(1.0, 1.0, 1.0), curve=.22, bloom=.30, edge=.26)
    if i >= 29: return dict(gain=(1.02, 1.0, 1.0), curve=.14, bloom=.42, edge=.22)
    return dict(gain=(.985, 1.0, 1.015), curve=.18, bloom=.12, edge=.14)
def grade(a, L, edge, rng):
    a = a * np.array(L['gain'], np.float32); h, w = a.shape[:2]; q = cv2.resize(a, (w // 4, h // 4), interpolation=cv2.INTER_AREA); hot = np.maximum(q - .72, 0) * 1.6; glow = cv2.GaussianBlur(hot, (0, 0), 5) * .6 + cv2.GaussianBlur(hot, (0, 0), 22) * .8; glow = cv2.resize(glow, (w, h), interpolation=cv2.INTER_CUBIC); a = np.clip(a, 0, 1); a = 1 - (1 - a) * (1 - np.clip(glow * L['bloom'], 0, 1)); a += L['curve'] * (a * a * (3 - 2 * a) - a); y = a.mean(2, keepdims=True); a = y + (a - y) * L.get('colour', 1.05); a *= edge
    n = rng.standard_normal((h, w), np.float32); n = cv2.GaussianBlur(n, (0, 0), .6)[..., None]; a += n * .009 * (.35 + np.sqrt(np.clip(y, 0, 1)) * (1 - .55 * y)); return a
def vignette(w, h, k): y, x = np.mgrid[-1:1:h * 1j, -1:1:w * 1j].astype(np.float32); r = np.sqrt((x * x + y * y) / 2); return (1 - k * np.clip((r - .35) / .65, 0, 1) ** 2)[..., None]
def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)

# The site's film: the same pictures without captions, 1920 x 816 at 24 frames a second, on its own clock.
def site_times(i):
    t = 0.
    for k, (j, d) in enumerate(F.OLD):
        if j == i: return [(n / 24 - t) * 60 for n in range(round(t * 24), round((t + d) * 24))]
        t += d
    return []
class Site:
    def __init__(self, path, i, need): self.times = [min(max(x, 0), need - 1) for x in site_times(i)]; self.p = writer(path, 1920, 816, fps=24) if self.times else None; self.last = None; self.k = 0; self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
    def add(self, n, a):
        if not self.p: return
        a = a[132:948]; b = self.last; h, w = a.shape[:2]
        while self.k < len(self.times) and self.times[self.k] <= n + 1e-3:
            u = self.times[self.k] - (n - 1); self.k += 1
            if u > .999 or b is None: out = a
            else:
                g = [small((np.clip(x, 0, 1) * 65535).astype(np.uint16)) for x in (b, a)]; f = cv2.resize(self.flow.calc(*g, None), (w, h)) * 2; gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); fx, fy = f[..., 0], f[..., 1]
                out = (1 - u) * cv2.remap(b.astype(np.float32), gx - u * fx, gy - u * fy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) + u * cv2.remap(a.astype(np.float32), gx + (1 - u) * fx, gy + (1 - u) * fy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            self.p.stdin.write((np.clip(out, 0, 1) * 65535 + .5).astype(np.uint16).tobytes())
        self.last = a
    def close(self):
        if self.p: self.p.stdin.close(); self.p.wait(); assert self.k == len(self.times), 'site film'

def pieces(folder, film, shot, step=1):
    """The newest tag rendered for this shot."""
    f = glob.glob(f'{folder}/*-{film}-{shot}-*-{step}.mkv'); tag = max((os.path.basename(x).split('-')[0] for x in f), default=''); return sorted((x for x in f if os.path.basename(x).startswith(tag + '-')), key=lambda x: int(x.split('-')[-3]))
if __name__ == '__main__':
    job, film = sys.argv[1:3]; w, h = SIZE[film]
    if job == 'shot':
        shot, folder, out = sys.argv[3:6]; need = F.frames(next(s for s in F.shots(film) if s[0] == shot)); files = pieces(folder, film, shot); L = look(film, shot); edge = vignette(w, h, L['edge']); caps = captions(film, shot); fi, fo = IN_[film].get(shot, 0), OUT_[film].get(shot, 0); rng = np.random.default_rng(sum(map(ord, film + shot))); p = writer(f'{out}/{film}-{shot}.mkv.part.mkv', w, h); n = 0; need = int(os.environ.get('LIMIT', need)); site = Site(f'{out}/site-{shot}.mkv', int(shot[1:]), need) if film == 'tour' else None
        for a in steady(files, w, h):
            t = n / 60; a = grade(a, L, edge, rng); v = (ease((t + .017) / fi) if fi else 1) * (ease((need / 60 - t - .017) / fo) if fo else 1); open_ = a; a = a * v
            if site:
                site.add(n, open_ if shot == 's00' else a) # the site's prologue leads straight into the first picture
                if n == need // 2: cv2.imwrite(f'{out}/still-{shot}.png', (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
            for (rgb, alpha), t0, t1 in caps:
                k = ease((t - t0) / .7) * ease((t1 - t) / .6)
                if k > 0: a = a * (1 - alpha * k) + rgb * alpha * k
            p.stdin.write((np.clip(a, 0, 1) * 65535 + .5).astype(np.uint16).tobytes()); n += 1
        if site: site.close()
        p.stdin.close(); p.wait(); assert n == need, f'{shot}: {n} frames, not {need}'; os.replace(f'{out}/{film}-{shot}.mkv.part.mkv', f'{out}/{film}-{shot}.mkv'); print(film, shot, n)
    elif job == 'all':
        # On hosted runners: this machine's share of the shots, from the release and back to it. Four at a time.
        m, n = map(int, sys.argv[3:5]); os.makedirs('pieces', exist_ok=True); os.makedirs('cut', exist_ok=True); stores = ['render-work', 'render-work-2']; names = [x for r in stores for x in json.loads(subprocess.check_output(['gh', 'release', 'view', r, '--json', 'assets', '-q', '[.assets[].name]']))]; todo = sorted(F.shots(film), key=lambda s: -F.frames(s))[m::n]; jobs = []
        for s in todo:
            if f'cut-{film}-{s[0]}.mkv' in names and f'{film}-{s[0]}' not in os.environ.get('REDO', '').split(): continue
            for r in stores: subprocess.run(['gh', 'release', 'download', r, '-D', 'pieces', '--skip-existing', '-p', f'v*-{film}-{s[0]}-*'])
            jobs.append((s[0], subprocess.Popen([sys.executable, __file__, 'shot', film, s[0], 'pieces', 'cut'])))
        bad = 0
        for name, p in jobs:
            if p.wait(): bad += 1; continue
            os.rename(f'cut/{film}-{name}.mkv', f'cut-{film}-{name}.mkv'); more = [f for f in (f'cut/site-{name}.mkv', f'cut/still-{name}.png') if os.path.exists(f)]; subprocess.run(['gh', 'release', 'upload', stores[-1], *more, f'cut-{film}-{name}.mkv', '--clobber'], check=True)
        sys.exit(bad)
    elif job == 'cards':
        out = sys.argv[3]; big = film == 'promo'; m = h * (.45 if big else .46)
        rgb, alpha = plate(film, [('TITANIC', 'cinzel', 122 if big else 132, 500, 26 if big else 38, IVORY, 0), ('1912', 'cinzel', 46, 400, 26, GOLD, 92), ('線上走進她的每一個房間' if big else '一段航程，一千五百個未竟的人生', 'tc', 38 if big else 32, 400, 9, IVORY, 128), ('willycheng-dev.github.io/titanic-1912-remastered', 'cinzel' if 0 else 'tc', 27, 400, 1.5, GOLD, 78)], (w / 2, m), 'm'); p = writer(f'{out}/{film}-zz.mkv', w, h)
        for n in range(round(END * 60)):
            t = n / 60; k = ease((t - .25) / 1.1) * ease((END - .15 - t) / 1.1); p.stdin.write((np.clip(rgb * alpha * k, 0, 1) * 65535 + .5).astype(np.uint16).tobytes())
        p.stdin.close(); p.wait()
    else:
        out, sound, target = sys.argv[3:6]; crf, preset, width = (sys.argv[6:] + ['15', 'slow', '0'][len(sys.argv) - 6:])[:3]; names = [s[0] for s in F.shots(film)] + ['zz']; open(f'{out}/{film}.txt', 'w').write(''.join(f"file '{os.path.abspath(out)}/{film}-{n}.mkv'\n" for n in names))
        vf = (f'scale={width}:-2:flags=lanczos,' if int(width) else '') + 'format=yuv420p'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{out}/{film}.txt', '-i', sound, '-vf', vf, '-c:v', 'libx264', '-profile:v', 'high', '-preset', preset, '-crf', crf, '-g', '120', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', '-shortest', target], check=True)
