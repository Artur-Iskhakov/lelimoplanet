#!/usr/bin/env python3
"""Space Map data. Run by hand; the results are committed. Needs numpy, skyfield, skyfield-data (JPL DE421).

  python3 tools/space/build_data.py <d3-celestial package dir>
  (surface maps: tools/space/surfaces.py)

Writes
  client/public/space/stars.bin   Int16 x 4 per star: ecliptic lon, lat (J2000, 0.01 deg), magnitude and B-V (0.01)
  tests/space/de421.json          positions from the JPL ephemeris DE421: the independent check of astronomy-engine
"""
import json, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'client/public/space'
CEL = Path(sys.argv[1])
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
