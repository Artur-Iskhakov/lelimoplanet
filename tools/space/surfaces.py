#!/usr/bin/env python3
"""Space Map surface maps from spacecraft photos. Run by hand; the results are committed. Needs numpy and pillow.

  python3 tools/space/surfaces.py <dir with the downloads>

Downloads (names as on the sites):
  2k_{sun,mercury,venus_atmosphere,earth_daymap,earth_clouds,moon,mars,jupiter,saturn,uranus,neptune}.jpg
      https://www.solarsystemscope.com/textures/  (Solar System Scope, CC BY 4.0, based on NASA images)
  pluto_newhorizons_global_mosaic_300m_jul2017_1024.jpg
      https://astrogeology.usgs.gov/search/map/pluto_new_horizons_lorri_mvic_global_mosaic_300m  (NASA/JHUAPL/SwRI/USGS)
Never use the "fictional" maps of the first site.

Every map we write: equirectangular, longitude -180 on the left, 0 in the middle.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'client/public/space'
LUM = np.array([0.30, 0.59, 0.11])

def read(name, w):
    return np.asarray(Image.open(SRC / name).convert('RGB').resize((w, w // 2), Image.LANCZOS)).astype(float)
def save(name, a, q=78):
    Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(OUT / f'{name}.jpg', quality=q, optimize=True, progressive=True)
def calmer(a, k):
    """less saturated: the source says its colours are a little too strong"""
    g = (a @ LUM)[..., None]; return g + (a - g) * k
def tint(a, colour, contrast):
    """keep the light and dark of the map, set its average colour"""
    g = a @ LUM; return np.array(colour) * (1 + contrast * (g / g.mean() - 1))[..., None]

save('sun', read('2k_sun.jpg', 1024))
save('venus', read('2k_venus_atmosphere.jpg', 1024))
save('saturn', read('2k_saturn.jpg', 1024))
save('mercury', read('2k_mercury.jpg', 2048), 70)
save('moon', read('2k_moon.jpg', 2048), 70)
save('mars', calmer(read('2k_mars.jpg', 2048), 0.72), 74)
save('jupiter', read('2k_jupiter.jpg', 2048))
# Uranus and Neptune have almost the same pale colour (Irwin et al. 2024, doi 10.1093/mnras/stad3761); old pictures made Neptune too blue
save('uranus', tint(read('2k_uranus.jpg', 1024), (172, 219, 224), 0.5))
save('neptune', tint(read('2k_neptune.jpg', 1024), (146, 194, 220), 0.35))
# Earth: land and sea, with the clouds of the cloud map over them (the clouds of some day, not of today)
cloud = read('2k_earth_clouds.jpg', 2048)[..., :1] / 255 * 0.85
save('earth', read('2k_earth_daymap.jpg', 2048) * (1 - cloud) + 250 * cloud, 74)
# Pluto: a grey mosaic with longitude 0 on the left, so it turns by half; coloured from the brightness
g = np.asarray(Image.open(SRC / 'pluto_newhorizons_global_mosaic_300m_jul2017_1024.jpg').convert('L')).astype(float)
g = np.roll(g, g.shape[1] // 2, 1); h, w = g.shape
rows = np.arange(h)[:, None] * np.ones((1, w))
seen = np.where(g > 12, rows, 0); seen[int(h * 0.80):] = 0; last = np.minimum(seen.max(0), h - 1) - 4  # the edge of the part in sunlight, per column
miss = rows > last[None, :]
fill = np.median(g[~miss & (rows > h * 0.55)])  # the south was dark in 2015: one plain colour, no invented land
soft = np.asarray(Image.fromarray((miss * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3))) / 255.0
g = np.where(miss, fill, g); g = g * (1 - soft) + fill * soft
xs = [0, 70, 150, 215, 255]
save('pluto', np.stack([np.interp(g, xs, c) for c in ((60, 112, 184, 232, 246), (34, 74, 152, 212, 236), (24, 52, 122, 186, 220))], -1))
