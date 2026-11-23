"""Mesh-building helpers for Barbara (pure numpy, no bpy). Modelling in code: surfaces from functions.

Coordinates: Blender (Z up, character faces -Y, character LEFT = +X).
"""
import math
import numpy as np


def rotmat(deg=(0, 0, 0)):
    ax, ay, az = [math.radians(a) for a in deg]
    cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def unit(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def frame_z(g, up=(0, 0, 1)):
    """Rotation matrix whose local +Z maps to direction g."""
    z = unit(g)
    x = np.cross(up, z)
    if np.linalg.norm(x) < 1e-6:
        x = np.cross((0, 1, 0), z)
    x = unit(x)
    y = np.cross(z, x)
    return np.stack([x, y, z], axis=1)


def sq(w, m):
    return math.copysign(abs(w) ** m, w)


def grid_surf(pts, wrap_u=True, wrap_v=False):
    """pts[rows, cols, 3] -> (V, F, rowcol) ; rows that collapse to a point become one vertex (poles)."""
    rows, cols, _ = pts.shape
    ids = np.zeros((rows, cols), int)
    V, rc = [], []
    for j in range(rows):
        row = pts[j]
        if np.max(np.abs(row - row[0])) < 1e-9:
            V.append(row[0]); rc.append((j, 0)); ids[j, :] = len(V) - 1
        else:
            for i in range(cols):
                V.append(row[i]); rc.append((j, i)); ids[j, i] = len(V) - 1
    F = []
    jr = rows if wrap_v else rows - 1
    ic = cols if wrap_u else cols - 1
    for j in range(jr):
        j2 = (j + 1) % rows
        for i in range(ic):
            i2 = (i + 1) % cols
            q = [ids[j, i], ids[j, i2], ids[j2, i2], ids[j2, i]]
            u = []
            for a in q:
                if not u or u[-1] != a:
                    u.append(a)
            if len(u) > 1 and u[0] == u[-1]:
                u.pop()
            if len(u) >= 3 and len(set(u)) == len(u):
                F.append(tuple(int(a) for a in u))
    return np.array(V), F, rc


def fn_surf(fn, nu, nv, wrap_u=True, wrap_v=False):
    cols = nu if wrap_u else nu + 1
    rows = nv if wrap_v else nv + 1
    pts = np.zeros((rows, cols, 3))
    for j in range(rows):
        for i in range(cols):
            pts[j, i] = fn(i / nu, j / nv)
    V, F, rc = grid_surf(pts, wrap_u, wrap_v)
    uv = np.array([(i / nu, j / nv) for (j, i) in rc])
    return V, F, uv


def ellipsoid(center, radii, e=1.0, e2=None, rot=None, nu=12, nv=8):
    R = rotmat(rot) if rot is not None and np.ndim(rot) == 1 else (rot if rot is not None else np.eye(3))
    e2 = e if e2 is None else e2
    c = np.asarray(center, float)

    def fn(u, v):
        ph, th = math.pi * v, 2 * math.pi * u
        p = np.array([radii[0] * sq(math.sin(ph), e) * sq(math.cos(th), e2),
                      radii[1] * sq(math.sin(ph), e) * sq(math.sin(th), e2),
                      radii[2] * sq(math.cos(ph), e)])
        return R @ p + c
    return fn_surf(fn, nu, nv)


def torus(center, Rx, Ry, r, rot=None, nu=14, nv=6):
    R = rotmat(rot) if rot is not None and np.ndim(rot) == 1 else (rot if rot is not None else np.eye(3))
    c = np.asarray(center, float)

    def fn(u, v):
        a, b = 2 * math.pi * u, 2 * math.pi * v
        p = np.array([(Rx + r * math.cos(b)) * math.cos(a), (Ry + r * math.cos(b)) * math.sin(a), r * math.sin(b)])
        return R @ p + c
    return fn_surf(fn, nu, nv, wrap_u=True, wrap_v=True)


def tube(path, radii, nseg=8, caps=(2, 2), up=(0, 1, 0), clen=(1.0, 1.0)):
    """Lofted tube along a polyline. radii: list of (rx, ry) or float per path point.
    caps: number of round-cap rings at each end (0 = open/none, 1..2). Returns V, F, s (0..1 along the path per vertex)."""
    path = [np.asarray(p, float) for p in path]
    n = len(path)
    rad = [(r, r) if np.isscalar(r) else tuple(r) for r in radii]
    T = []
    for k in range(n):
        a = path[max(k - 1, 0)]; b = path[min(k + 1, n - 1)]
        T.append(unit(b - a))
    length = np.cumsum([0] + [np.linalg.norm(path[k + 1] - path[k]) for k in range(n - 1)])
    s_of = length / length[-1] if length[-1] > 0 else length
    Nv = unit(np.cross(T[0], up))
    if np.linalg.norm(Nv) < 1e-6:
        Nv = unit(np.cross(T[0], (1, 0, 0)))
    frames = []
    for k in range(n):
        if k > 0:
            Nv = Nv - T[k] * np.dot(Nv, T[k]); Nv = unit(Nv)
        Bv = np.cross(T[k], Nv)
        frames.append((Nv.copy(), Bv.copy()))
    rings = []  # (center, rx, ry, N, B, s)

    def capring(k, sign, angs):
        out = []
        cl = clen[0] if k == 0 else clen[1]
        for a in angs:
            ra = math.radians(a)
            c = path[k] + sign * T[k] * max(rad[k]) * cl * math.sin(ra)
            out.append((c, rad[k][0] * math.cos(ra), rad[k][1] * math.cos(ra), frames[k][0], frames[k][1], s_of[k]))
        return out
    angs_for = {0: [], 1: [60], 2: [35, 70]}
    if caps[0]:
        pole = capring(0, -1, [90])[0]
        rings += [pole] + capring(0, -1, angs_for[caps[0]])[::-1]
    for k in range(n):
        rings.append((path[k], rad[k][0], rad[k][1], frames[k][0], frames[k][1], s_of[k]))
    if caps[1]:
        rings += capring(n - 1, +1, angs_for[caps[1]]) + [capring(n - 1, +1, [90])[0]]
    pts = np.zeros((len(rings), nseg, 3)); sv = []
    for j, (c, rx, ry, N, B, s) in enumerate(rings):
        for i in range(nseg):
            a = 2 * math.pi * i / nseg
            pts[j, i] = c + N * rx * math.cos(a) + B * ry * math.sin(a)
        sv.append(s)
    V, F, rc = grid_surf(pts, True, False)
    s_arr = np.array([sv[j] for (j, i) in rc])
    return V, F, s_arr


def lerp(a, b, t):
    return a + (b - a) * t


def blend(a, b, t):
    t = float(np.clip(t, 0, 1))
    d = {}
    if 1 - t > 1e-3: d[a] = 1 - t
    if t > 1e-3: d[b] = t
    return d


class MB:
    """Mesh accumulator: positions, per-vertex uv + weights, faces with material index."""

    def __init__(self):
        self.v, self.uv, self.w, self.f, self.fm = [], [], [], [], []
        self.ranges = {}
        self.xf = None   # optional vertex transform applied in add() (used for the helmet group)

    def add(self, name, V, F, uv, w, mat=0, ref=None, invert=False, orient=True):
        V = np.asarray(V, float)
        if self.xf is not None:
            V = self.xf(V)
            if ref is not None: ref = self.xf(np.asarray(ref, float))
        off = len(self.v)
        n = len(V)
        if orient and len(F):
            ctr = np.asarray(ref, float) if ref is not None else V.mean(axis=0)
            tot = 0.0
            for f in F:
                p = V[list(f)]
                nrm = np.cross(p[1] - p[0], p[2] - p[0])
                tot += float(np.dot(nrm, p.mean(axis=0) - ctr))
            if (tot < 0) != invert:
                F = [tuple(reversed(f)) for f in F]
        for i in range(n):
            self.v.append(tuple(V[i]))
            self.uv.append(tuple(uv(i, V[i]) if callable(uv) else (uv[i] if isinstance(uv, (list, np.ndarray)) else uv)))
            ww = w(i, V[i]) if callable(w) else (w[i] if isinstance(w, (list, np.ndarray)) else w)
            if isinstance(ww, str):
                ww = {ww: 1.0}
            self.w.append(ww)
        for f in F:
            self.f.append(tuple(off + a for a in f)); self.fm.append(mat)
        self.ranges[name] = (off, off + n)
        return off

    def tris(self):
        return sum(len(f) - 2 for f in self.f)
