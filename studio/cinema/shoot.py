"""Render frames of one shot.

  python shoot.py <work> <film> <shot> <first> <last> <step> <height> <samples> <out folder>

Frames already in the folder are left alone, so an interrupted run can simply be repeated.
"""
import sys, os, json, math, time
work, film, name, first, last, step, height, samples, out = sys.argv[1:10]; first, last, step, height, samples = map(int, (first, last, step, height, samples)); out = os.path.abspath(out) + '/'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = sys.argv[:2]
import film as F, rooms as R, numpy as np
os.makedirs(out, exist_ok=True); poses = json.load(open(R.D + 'poses.json')); shot = next(s for s in F.shots(film) if s[0] == name); _, i, seconds, span, _, aspect = shot; n = F.frames(shot)
todo = [k for k in range(first, min(last, n - 1) + 1, step) if not os.path.exists(f'{out}{k:04d}.png')]
if os.environ.get('CINEMA_PROBE')=='ends':
    todo=[i for i in todo if i in (0,n//2,n-1)]
if not todo: sys.exit()
t0 = time.time(); eye = F.camera(shot, .5, poses); Q = None; expose = 0.; stop = 2.8
if i in F.OUT:
    sky, bearing, _ = F.OUT[i]; near = i == 3; R.outside(sky, eye['at'], bearing); stop = 8 if near else 16; expose = {'day': .15, 'dusk': -.75, 'twilight': -1.5}[sky]
elif i in F.DEEP:
    import night as Q; C = F.DEEP[i]; Q.ship(rust=C.get('rust', 0.)); stop = 11; Q.stage(i, C); expose = Q.EXPOSE.get(i, 2.2)
else:
    s = poses[str(i)]; R.build(s['parts'], s['key'], eye['at']); b = {'suite': (2.213, .206), 'cafe': (.885, .182), 'dine': (1.29, .229)}.get(s['key'], (1.2, .438)); R.daylight((math.cos(b[0]) * math.cos(b[1]), math.sin(b[0]) * math.cos(b[1]), math.sin(b[1])), 14, 3.); stop = {5: 5.6, 6: 5.6}.get(i, 2.8 if i in F.IN else 4); expose = R.EXPOSE.get(s['key'], 0.) + (.9 if i == 12 else 0.)
h = height if aspect > 1 else round(height * 16 / 9); w = round(h * aspect / 2) * 2; R.setup(w, h, samples); R.sc.cycles.transparent_max_bounces = 400 if Q else 24; R.sc.render.image_settings.color_depth = '16'; R.sc.view_settings.exposure = expose
for k in todo:
    u = k / (n - 1); c = F.camera(shot, u, poses); t = (span[0] + (span[1] - span[0]) * u) if span else k / 60
    if Q and 'cam' not in R.ROOM: R.camera([c])
    if Q: c = Q.step(i, F.DEEP[i], t, c)
    elif i in F.OUT: R.tick(20 + i * 3 + t)
    c['stop'] = stop; R.shutter(c, F.camera(shot, max(0,k-1)/(n-1), poses), F.camera(shot, min(n-1,k+1)/(n-1), poses)) if not Q else R.look(c); R.sc.cycles.seed = 1912; R.sc.render.filepath = f'{out}part.png'; t1 = time.time()
    if i in F.OUT:
        import aerosol
        aerosol.trace(R.sc,out+'part.png')
    else:R.bpy.ops.render.render(write_still=True)
    os.replace(out + 'part.png', f'{out}{k:04d}.png'); print('frame', name, k, 'of', n, round(time.time() - t1, 1), 's; since start', round(time.time() - t0), flush=True)
