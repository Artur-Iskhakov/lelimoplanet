import sys, re, bisect, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import molly_model as fm
from collections import defaultdict
lod = int(sys.argv[1]) if len(sys.argv) > 1 else 0
mb, gb = fm.build(lod)
rng = sorted((a, b, n) for n, (a, b) in mb.ranges.items()); starts = [r[0] for r in rng]
tri = defaultdict(int)
for f in mb.f:
    k = bisect.bisect_right(starts, f[0]) - 1
    tri[re.sub(r'-?[0-9_.]*$', '', rng[k][2]).rstrip('_')] += len(f) - 2
for k, v in sorted(tri.items(), key=lambda x: -x[1])[:int(sys.argv[2]) if len(sys.argv) > 2 else 30]: print(k, v)
print("total", sum(tri.values()), "goggles", gb.tris())
