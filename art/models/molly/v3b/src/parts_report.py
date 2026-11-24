import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import v3b_model as fm
lod = int(sys.argv[1]) if len(sys.argv) > 1 else 0
mb, gb = fm.build(lod)
rows = []
for n, (a, b) in mb.ranges.items():
    t = sum(len(f) - 2 for f in mb.f if a <= f[0] < b)
    rows.append((t, n))
groups = {}
for t, n in rows:
    k = ''.join(c for c in n if not c.isdigit() and c not in '-').rstrip('LR_')
    groups[k] = groups.get(k, 0) + t
print("total", mb.tris(), "goggles", gb.tris())
print(sorted(groups.items(), key=lambda x: -x[1]))
