#!/usr/bin/env python3
"""Space Map data. Run by hand; the results are committed. Needs numpy, pillow, skyfield, skyfield-data (JPL DE421).

  python3 tools/space/build_data.py <d3-celestial package dir> <world-atlas package dir>

Writes
  client/public/space/stars.bin   Int16 x 4 per star: ecliptic lon, lat (J2000, 0.01 deg), magnitude and B-V (0.01)
  client/public/space/<id>.jpg    surface maps: Earth = real coastlines (Natural Earth, public domain) with drawn colours;
                                  all others = DRAWINGS (random spots and bands in the right colours), not photographs
  tests/space/de421.json          positions from the JPL ephemeris DE421: the independent check of astronomy-engine
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'client/public/space'
CEL, ATLAS = Path(sys.argv[1]), Path(sys.argv[2])
EPS = np.radians(23.4392911)
OUT.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- stars down to magnitude 6 (d3-celestial, BSD-3; XHIP catalogue)
rows = []
for f in json.loads((CEL / 'data/stars.6.json').read_text())['features']:
    ra, dec = np.radians(f['geometry']['coordinates'])
    x, y, z = np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)
    y, z = y * np.cos(EPS) + z * np.sin(EPS), -y * np.sin(EPS) + z * np.cos(EPS)
    p = f['properties']
    rows.append([np.degrees(np.arctan2(y, x)) * 100, np.degrees(np.arcsin(z)) * 100, p['mag'] * 100, float(p['bv'] or 0.6) * 100])
np.round(np.array(sorted(rows, key=lambda r: r[2]))).astype('<i2').tofile(OUT / 'stars.bin')
print('stars', len(rows))

# ---------------------------------------------------------------- surface maps
W, H = 1024, 512
lat = np.linspace(90, -90, H)[:, None] * np.ones((1, W))
def noise(seed, base=4, octaves=6, stretch=1.0):
    """smooth random field on the sphere (3D value noise, so there is no seam and no pinch at the poles)"""
    r = np.random.default_rng(seed)
    lo = np.linspace(-np.pi, np.pi, W, endpoint=False)[None, :]; la = np.radians(lat)
    P = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la) * stretch], -1)
    out = np.zeros((H, W)); amp = 1.0; tot = 0
    for o in range(octaves):
        n = 32; g = r.random((n, n, n)); q = (P * base * 2 ** o + 100.37) % n
        i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); j = (i + 1) % n; i %= n
        c = lambda a, b, d: g[a[..., 0], b[..., 1], d[..., 2]]
        fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
        v = (((c(i, i, i) * (1 - fx) + c(j, i, i) * fx) * (1 - fy) + (c(i, j, i) * (1 - fx) + c(j, j, i) * fx) * fy) * (1 - fz)
             + ((c(i, i, j) * (1 - fx) + c(j, i, j) * fx) * (1 - fy) + (c(i, j, j) * (1 - fx) + c(j, j, j) * fx) * fy) * fz)
        out += v * amp; tot += amp; amp *= 0.55
    return out / tot
def ramp(v, stops):
    v = np.clip(v, 0, 1); xs = [s[0] for s in stops]
    return np.stack([np.interp(v, xs, [s[1][k] for s in stops]) for k in range(3)], -1)
def craters(seed, n):
    """round pits with a bright rim, as a brightness map"""
    r = np.random.default_rng(seed); out = np.zeros((H, W))
    lo = np.linspace(-np.pi, np.pi, W, endpoint=False)[None, :]; la = np.radians(lat)
    P = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1)
    for _ in range(n):
        c = r.normal(size=3); c /= np.linalg.norm(c); size = 0.012 + 0.10 * r.random() ** 6
        d = np.arccos(np.clip(P @ c, -1, 1)) / size
        out += np.where(d < 1, -0.10 * (1 - d ** 4), 0) + 0.13 * np.exp(-((d - 1.05) / 0.16) ** 2)
    return out
def save(name, rgb):
    Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).save(OUT / f'{name}.jpg', quality=82, optimize=True)
def stretch01(v): lo, hi = np.percentile(v, [2, 98]); return (v - lo) / (hi - lo)

n = stretch01(noise(1)); save('moon', ramp(n, [(0, (86, 84, 82)), (0.45, (128, 126, 122)), (1, (176, 173, 167))]) * (1 + craters(11, 900))[..., None])
n = stretch01(noise(2)); save('mercury', ramp(n, [(0, (92, 84, 78)), (0.5, (134, 124, 115)), (1, (176, 164, 150))]) * (1 + craters(12, 1100))[..., None])
n = stretch01(noise(3, 2, 6, 5.0)); save('venus', ramp(n, [(0, (201, 170, 112)), (0.5, (226, 202, 150)), (1, (243, 228, 190))]))
n = stretch01(noise(4)); m = ramp(n, [(0, (104, 58, 40)), (0.35, (158, 86, 52)), (0.7, (196, 118, 72)), (1, (218, 152, 104))]) * (1 + 0.5 * craters(14, 260))[..., None]
cap = np.clip((np.abs(lat) + 10 * (noise(5) - 0.5) - np.where(lat > 0, 80, 83)) / 2.5, 0, 1)[..., None]; save('mars', m * (1 - cap) + np.array([238, 236, 232]) * cap)
def bands(seed, stops, wob, freq):
    r = np.random.default_rng(seed); ys = np.linspace(0, 1, 28); v = np.interp(np.clip((lat + 90) / 180 + wob * (noise(seed, 3, 5, 3.0) - 0.5), 0, 1), ys, r.random(28))
    return ramp(0.8 * v + 0.2 * noise(seed + 1, 3, 5, freq), stops)
j = bands(21, [(0, (150, 104, 72)), (0.4, (196, 158, 120)), (0.7, (226, 208, 180)), (1, (242, 234, 218))], 0.035, 14)
lo = np.linspace(-180, 180, W, endpoint=False)[None, :]; d = ((lo - 40) / 9) ** 2 + ((lat + 22) / 5.5) ** 2; k = np.clip(1.4 - d, 0, 1)[..., None]  # the Great Red Spot sits at 22 deg south
save('jupiter', j * (1 - k) + np.array([188, 92, 62]) * k)
save('saturn', bands(23, [(0, (196, 168, 120)), (0.5, (222, 200, 152)), (1, (238, 222, 184))], 0.012, 16))
save('uranus', bands(25, [(0, (150, 208, 214)), (1, (176, 226, 230))], 0.01, 10))
save('neptune', bands(27, [(0, (92, 140, 196)), (1, (134, 180, 222))], 0.02, 10))
n = stretch01(noise(29)); save('pluto', ramp(n, [(0, (88, 58, 42)), (0.45, (164, 130, 102)), (1, (226, 208, 184))]))
n = stretch01(noise(31, 9, 5)); save('sun', ramp(n, [(0, (238, 150, 40)), (0.5, (255, 196, 84)), (1, (255, 232, 160))]))

# Earth: real coastlines
def rings(topo):
    s, t = topo['transform']['scale'], topo['transform']['translate']; arcs = []
    for a in topo['arcs']:
        q = np.cumsum(np.array(a), 0); arcs.append(q * s + t)
    def ring(ids):
        pts = []
        for k in ids:
            a = arcs[k] if k >= 0 else arcs[~k][::-1]; pts.extend(a if not pts else a[1:])
        return pts
    for g in topo['objects']['land']['geometries']:
        for poly in (g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]): yield [ring(r) for r in poly]
S = 4; img = Image.new('L', (W * S, H * S)); dr = ImageDraw.Draw(img)
for poly in rings(json.loads((ATLAS / 'land-50m.json').read_text())):
    for i, r in enumerate(poly):
        q = np.array(r, float); q[:, 0] = np.degrees(np.unwrap(np.radians(q[:, 0])))  # rings that cross the date line
        if abs(q[0, 0] - q[-1, 0]) > 180: q = np.vstack([q, [q[-1, 0], -90], [q[0, 0], -90]])  # Antarctica goes round the pole
        for shift in (-360, 0, 360): dr.polygon([((x + shift + 180) / 360 * W * S, (90 - y) / 180 * H * S) for x, y in q], fill=0 if i else 255)
land = np.asarray(img.resize((W, H), Image.LANCZOS)) / 255.0
near = np.asarray(Image.fromarray((land * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(7))) / 255.0
n = stretch01(noise(33)); al = np.abs(lat)
dry = np.clip(1 - np.abs(al - 24) / 13, 0, 1) * 0.9 + 0.35 * (n - 0.5)
col = ramp(np.clip(dry, 0, 1), [(0, (52, 92, 46)), (0.45, (112, 122, 66)), (1, (204, 176, 124))])
cold = np.clip((al - 52) / 14, 0, 1)[..., None]; col = col * (1 - cold) + np.array([122, 122, 104]) * cold
greenland = (lat > 60) & (lo > -56) & (lo < -20); ice = np.clip((al + 8 * (n - 0.5) - 76) / 4, 0, 1); ice = np.where((lat < -62) | greenland, 1, ice)[..., None]
col = col * (1 - ice) + np.array([240, 244, 248]) * ice
sea = ramp(np.clip(near * 1.6, 0, 1), [(0, (12, 38, 86)), (1, (30, 92, 138))]); seaice = np.clip((lat - 80) / 5, 0, 1)[..., None]; sea = sea * (1 - seaice) + np.array([225, 233, 240]) * seaice
e = sea * (1 - land[..., None]) + col * land[..., None]
cl = np.clip((stretch01(noise(35, 3, 6, 1.8)) - 0.62) * 2.2, 0, 0.8)[..., None]; save('earth', e * (1 - cl) + 250 * cl)

# ---------------------------------------------------------------- the independent check: JPL DE421 through skyfield
from skyfield.api import Loader
from skyfield_data import get_skyfield_data_path
eph = Loader(get_skyfield_data_path())('de421.bsp')
from skyfield.api import load
ts = load.timescale(builtin=True)
NAMES = dict(mercury='mercury', venus='venus', earth='earth', mars='mars', jupiter='jupiter barycenter', saturn='saturn barycenter', uranus='uranus barycenter', neptune='neptune barycenter', pluto='pluto barycenter')
ref = {'source': 'JPL DE421 (de421.bsp) through skyfield, built by tools/space/build_data.py', 'frame': 'heliocentric, geometric, equator and equinox J2000 (ICRF), au', 'rows': []}
for y, mo, da in [(1969, 7, 20), (1986, 2, 9), (2012, 8, 6), (2026, 12, 30), (2029, 1, 1), (2045, 6, 15)]:
    t = ts.tt(y, mo, da)
    row = {'tt': f'{y}-{mo:02d}-{da:02d}T00:00:00Z', 'pos': {k: [round(float(v), 7) for v in (eph[n] - eph['sun']).at(t).position.au] for k, n in NAMES.items()}}
    row['moon'] = [round(float(v), 9) for v in (eph['moon'] - eph['earth']).at(t).position.au]
    ref['rows'].append(row)
(ROOT / 'tests/space/de421.json').write_text(json.dumps(ref, indent=1) + '\n')
