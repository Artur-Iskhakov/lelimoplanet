#!/usr/bin/env python3
"""Worm Lab data: builds client/public/worm/worm.json (wiring + neuron shapes of the adult hermaphrodite C. elegans).

    pip download cect==0.3.5 c302==0.12.1 --no-deps -d /tmp/worm && cd /tmp/worm && for f in *.whl; do unzip -qo $f -d x; done
    pip install xlrd && python3 -I tools/worm/build_data.py /tmp/worm/x client/public/worm/worm.json

Sources (both wheels are MIT, OpenWorm):
- wiring: cect/data/NeuronConnect.xls = the wiring diagram of Varshney, Chen, Paniagua, Hall & Chklovskii (2011),
  PLoS Comput Biol 7:e1001066 (CC BY), a corrected and extended version of White et al. (1986): 279 neurons.
- shapes, soma positions, cell kind and transmitter: c302/NeuroML2/*.cell.nml and c302/data/owmeta_cache.json (OpenWorm): 302 neurons.
We do NOT use the Cook 2019 / Witvliet 2021 tables: they have no explicit licence (docs/research/J2_animal_zoo.md, section 6).

Output units: t = place along the body (0 = nose, 1 = tail tip), u = towards the back (dorsal, +) or belly (ventral, -), v = left (+) / right (-), um.
"""
import collections, glob, hashlib, json, math, os, re, sys
import xlrd

SRC, OUT = sys.argv[1], sys.argv[2]
XLS = os.path.join(SRC, 'cect/data/NeuronConnect.xls')
CACHE = os.path.join(SRC, 'c302/data/owmeta_cache.json')
Y0, Y1 = -352.0, 470.0  # nose and tail tip on the model's long axis (the tail spike has no neurons)

name = lambda n: re.sub(r'^([A-Z]+)0(\d)$', r'\1\2', n)

# ---- shapes
def read_cell(path):
    t = open(path).read()
    segs, end = [], {}
    P = lambda s: tuple(float(re.search(k + r'="([-\d.eE]+)"', s).group(1)) for k in 'xyz')
    for m in re.finditer(r'<segment id="(\d+)"(.*?)</segment>', t, re.S):
        i, b = m.group(1), m.group(2)
        d = P(re.search(r'<distal[^>]*>', b).group(0))
        pr = re.search(r'<proximal[^>]*>', b); pa = re.search(r'<parent segment="(\d+)"', b)
        a = P(pr.group(0)) if pr else end[pa.group(1)]
        end[i] = d
        segs.append((a, d))
    return segs

cells = {}
for f in sorted(glob.glob(os.path.join(SRC, 'c302/NeuroML2/*.cell.nml'))):
    n = os.path.basename(f)[:-9]
    if n == 'GenericNeuronCell' or not re.match(r'^[A-Z]+\d*[A-Z]*$', n): continue
    s = read_cell(f)
    if s: cells[n] = s
info = json.load(open(CACHE))['neuron_info']
cells = {n: s for n, s in cells.items() if n in info}
assert len(cells) == 302, len(cells)

# the OpenWorm body is slightly bent: subtract its middle line, so the lab can bend the straight worm itself
raw = collections.defaultdict(list)
for s in cells.values():
    for a, b in s:
        k = max(1, int(abs(b[1] - a[1]) // 10))
        for i in range(k + 1):
            f = i / k; raw[int((a[1] + (b[1] - a[1]) * f) // 20)].append(a[2] + (b[2] - a[2]) * f)
mid = {k: (min(z) + max(z)) / 2 for k, z in raw.items()}
def centre(y):
    num = den = 0
    for k, m in mid.items():
        w = math.exp(-(((k + .5) * 20 - y) / 45) ** 2); num += w * m; den += w
    return num / den
def body(p):
    return [round((p[1] - Y0) / (Y1 - Y0), 4), round(p[2] - centre(p[1]), 1), round(p[0], 1)]

def simplify(pts, eps=0.7):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; L = math.dist(a, b); far, at = 0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        if L == 0: d = math.dist(a, p)
        else:
            q = max(0, min(1, sum((p[j] - a[j]) * (b[j] - a[j]) for j in range(3)) / L ** 2))
            d = math.dist(p, [a[j] + q * (b[j] - a[j]) for j in range(3)])
        if d > far: far, at = d, i
    return [a, b] if far <= eps else simplify(pts[:at + 1], eps)[:-1] + simplify(pts[at:], eps)

def lines(segs):
    out, cur = [], None
    for a, b in segs:
        if a == b: continue
        if cur and cur[-1] == a: cur.append(b)
        else:
            if cur: out.append(cur)
            cur = [a, b]
    if cur: out.append(cur)
    return [[c for p in simplify(l) for c in body(p)] for l in out]

order = sorted(cells, key=lambda n: (cells[n][0][0][1], n))  # nose to tail
ix = {n: i for i, n in enumerate(order)}
KIND = {'sensory': 's', 'interneuron': 'i', 'motor': 'm'}
neurons = []
for n in order:
    _, kinds, _, nt, *_ = info[n]
    neurons.append({'n': n, 'k': ''.join(sorted({KIND[k] for k in kinds if k in KIND})) or 'i', 'nt': [x for x in nt], 'p': body(cells[n][0][0]), 'l': lines(cells[n])})

# ---- wiring
sheet = xlrd.open_workbook(XLS).sheets()[0]
chem, gap, nmj = collections.Counter(), collections.Counter(), collections.Counter()
for r in range(1, sheet.nrows):
    a, b, ty, k = sheet.row_values(r); a, b, k = name(a), name(b), int(k)
    if ty in ('S', 'Sp'): chem[ix[a], ix[b]] += k          # Send / Send-poly; R and Rp are the same synapses seen from the other side
    elif ty == 'EJ' and ix[a] <= ix[b]: gap[ix[a], ix[b]] += k  # listed in both directions: keep one
    elif ty == 'NMJ': nmj[ix[a if a != 'NMJ' else b]] += k
flat = lambda c: [x for (a, b), k in sorted(c.items()) for x in (a, b, k)]
wired = {i for c in (chem, gap) for e in c for i in e}
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()[:16]
out = {
    'about': 'C. elegans, adult hermaphrodite. Wiring: Varshney et al. 2011 (CC BY), after White et al. 1986. Shapes: OpenWorm c302 (MIT). Built by tools/worm/build_data.py',
    'src': {'NeuronConnect.xls': sha(XLS), 'owmeta_cache.json': sha(CACHE), 'cect': '0.3.5', 'c302': '0.12.1'},
    'counts': {'neurons': len(neurons), 'wired': len(wired), 'chem': sum(chem.values()), 'gap': sum(gap.values()), 'nmj': sum(nmj.values())},
    'neurons': neurons, 'chem': flat(chem), 'gap': flat(gap), 'nmj': [x for i, k in sorted(nmj.items()) for x in (i, k)],
}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(out['counts'], sum(len(l) // 3 - 1 for n in neurons for l in n['l']), 'segments', os.path.getsize(OUT) // 1024, 'KB')
