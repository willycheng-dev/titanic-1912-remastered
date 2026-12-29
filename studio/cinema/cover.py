"""Photograph the home page in Cycles, with negative space for the titles.

python studio/cinema/cover.py WORK wide dusk 1440 40 wide.png
python studio/cinema/cover.py WORK tall twilight 2560 40 tall.png

The mobile lens sees the bow higher in its frame, leaving room over the
foreground water for the title and controls. Do not centre-crop the landscape.
"""
import math
import os
from pathlib import Path
import sys

def continuous_swell(mesh):
    """Blend the one-sided normals of the two copies of each ocean edge."""
    import numpy as np
    n=math.isqrt(len(mesh.vertices))
    if n*n!=len(mesh.vertices):raise RuntimeError('Expected a square Ocean tile')
    v=np.empty(3*n*n,'f4')
    mesh.vertices.foreach_get('normal',v)
    grid=v.reshape(n,n,3)
    for a in (grid,grid.swapaxes(0,1)):
        avg=a[0]+a[-1]
        avg/=np.maximum(1.e-6,np.linalg.norm(avg,axis=1,keepdims=True))
        a[0]=avg
        a[-1]=avg
    mesh.normals_split_custom_set_from_vertices(grid.reshape(-1,3))
    mesh.update()

def shoot():
    work, kind, sky, height, samples, dest = sys.argv[1:7]
    if kind not in ('wide','tall'):raise ValueError(kind)
    height, samples = int(height), int(samples)
    target = Path(dest).resolve()
    target.parent.mkdir(exist_ok=True, parents=True)
    sys.argv = sys.argv[:2]
    import rooms as R
    import aerosol
    if kind == 'wide':
        pos, heading, tilt, fov, aspect = (-114., -83., 5.3), 34.85, 3.5, 32.4, 16/9
    else:
        pos, heading, tilt, fov, aspect = (-153., -113., 4.3), 25.25, -6.85, 49.45, 9/16
    width = round(height * aspect / 2) * 2
    angle, elev = math.radians(heading), math.radians(tilt)
    distance = 182.
    framing = dict(pos=list(pos),at=[
        pos[0] + distance*math.cos(angle),
        pos[1] + distance*math.sin(angle),
        pos[2] + distance*math.tan(elev)],
        fov=fov,stop=11)
    offset = float(os.environ.get('SOLAR_OFFSET', '8.5' if kind=='wide' else '-9'))
    sun = -2.2 if sky=='day' else math.radians(heading + offset)
    R.outside(sky,framing['at'],sun)
    R.setup(width,height,samples)
    sc = R.sc
    c = sc.cycles
    c.transparent_max_bounces = 32
    c.adaptive_threshold = .012
    c.max_bounces = 8
    c.diffuse_bounces = 4
    c.glossy_bounces = 4
    c.transmission_bounces = 6
    c.sample_clamp_indirect = 7.
    c.seed = 1912
    sc.view_settings.exposure = {'day':.15,'dusk':-.83,'twilight':-1.52}[sky]
    R.ROOM['ocean'].viewport_resolution = 28
    R.ROOM['ocean'].resolution = 28
    R.tick(32.45)
    continuous_swell(R.ROOM['tile'])
    R.camera([framing])
    R.look(framing)
    aerosol.trace(sc,str(target))

if __name__=='__main__':shoot()
