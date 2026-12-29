"""The opening picture of the site, wide and tall: the bow at the left of its own half, the title's half left open.

  python cover.py <work> <wide|tall> <sky> <height> <samples> <out.png>
"""
import os, sys, math
work, kind, sky, height, samples, out = sys.argv[1:7]; height, samples = int(height), int(samples); out = os.path.abspath(out)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = sys.argv[:2]
import rooms as R
wide = kind == 'wide'
pos, heading, tilt, fov, w = ((-118, -88, 6), 34.5, 2.8, 31, round(height * 16 / 9 / 2) * 2) if wide else ((-158, -118, 6), 26.3, -6, 44, round(height * 1220 / 2210 / 2) * 2)
sun = {'twilight': math.radians(heading + 17), 'dusk': math.radians(heading + 17), 'day': -2.2}[sky]
a, e = math.radians(heading), math.radians(tilt); c = dict(pos=list(pos), at=[pos[0] + 100 * math.cos(a), pos[1] + 100 * math.sin(a), pos[2] + 100 * math.tan(e)], fov=fov, stop=16)
R.outside(sky, c['at'], sun); R.setup(w, height, samples); R.sc.cycles.transparent_max_bounces = 24; R.sc.render.image_settings.color_depth = '16'; R.sc.view_settings.exposure = {'day': .15, 'dusk': -.75, 'twilight': -1.5}[sky]
R.tick(24); R.camera([c]); R.look(c); R.sc.render.filepath = out; R.bpy.ops.render.render(write_still=True)
