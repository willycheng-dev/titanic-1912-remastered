"""Splits the ship's texture atlas for Blender and fetches CC0 skies and oak from Poly Haven.

  python surfaces.py <work folder> <repository>
"""
import json, os, sys, urllib.request as u
import numpy as np
from PIL import Image
out, repo = sys.argv[1] + '/tex/', sys.argv[2]; os.makedirs(out, exist_ok=True); Image.MAX_IMAGE_PIXELS = None
im = Image.open(repo + '/dist/bell/maps/panels768.webp').convert('RGBA')
for i in range(im.height // 768):
    a = im.crop((0, 768 * i, 768, 768 * i + 768)); Image.fromarray(np.asarray(a)[..., 2]).save(f'{out}p{i}_tone.png')
    if i == 13: a.convert('RGB').save(out + 'p13_col.png')
Image.open(repo + '/dist/bell/maps/madder2048.webp').convert('RGB').save(out + 'madder.png')
def get(url): return u.urlopen(u.Request(url, headers={'User-Agent': 'curl/8'}), timeout=90).read()
for name, maps, size in [('oak_veneer_01', ('Diffuse', 'Rough'), '4k'), ('kloofendal_overcast_puresky', ('hdri',), '1k'), ('kloofendal_48d_partly_cloudy_puresky', ('hdri',), '4k'), ('kloppenheim_06_puresky', ('hdri',), '4k'), ('belfast_sunset_puresky', ('hdri',), '4k')]:
    listing = json.loads(get('https://api.polyhaven.com/files/' + name))
    for m in maps:
        kind = 'hdr' if m == 'hdri' else 'jpg'; url = listing[m][size][kind]['url']; path = f'{out}{name}_{m}_{size}.{kind}'
        if not os.path.exists(path): open(path, 'wb').write(get(url))
