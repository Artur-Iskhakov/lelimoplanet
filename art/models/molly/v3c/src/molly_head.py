"""Molly v3c head: sculpted-style procedural head (numpy only, no base mesh).

The skull/face skin is ONE grid (azimuth x latitude, dense on the face, coarse on the back) shaped by
  1. a tapered ellipsoid (skull + jaw),
  2. a list of anisotropic gaussian "proportional edit" brushes pushed along the face normal (-Y): brow ridge, eye sockets,
     nose bridge / tip / alae, cheeks, lip pads, chin, philtrum, nasolabial folds ...
Everything that moves (lids, lips, mouth cavity, brows, eyes) is a separate overlay built on the SAME analytic surface y_surf(x, z),
so every pose has identical topology (morph targets) and overlays always sit on the skin.
Coordinates: final world, Z up, face looks to -Y, character LEFT = +X. Head centre C.
"""
import math
import numpy as np
from molly_lib import *
from molly_atlas import cell_uv, cell_uv_box, face_uv

C = np.array([0.0, 0.0, 2.355])
A_, B_, RZT, RZB = 0.220, 0.250, 0.282, 0.282
NEXP = 2.4      # half width, half depth, half height above / below C
EYE_X, EYE_Z = 0.097, -0.036                       # eye centre (relative to C)
RE = 0.0610                                        # eyeball radius


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def taper(z):
    return 1.0 - 0.095 * smooth((-z - 0.08) / 0.22)


# (cx, cz, sx, sz, amp)  amp > 0 = forward (-Y). Mirrored in x (x>0 given). sx/sz are gaussian sigmas.
BRUSH = [
    (0.000, 0.120, 0.150, 0.080, 0.006),   # forehead
    (0.100, 0.058, 0.056, 0.014, 0.0100),  # brow ridge
    (0.000, 0.052, 0.040, 0.016, 0.0050),  # glabella
    (0.094, -0.034, 0.054, 0.046, -0.012), # eye socket
    (0.150, -0.030, 0.026, 0.050, -0.006), # outer orbit
    (0.000, -0.020, 0.012, 0.050, 0.0100), # nose bridge
    (0.000, -0.080, 0.019, 0.034, 0.0190), # nose body
    (0.000, -0.113, 0.0185, 0.0150, 0.0200), # nose tip
    (0.026, -0.118, 0.0120, 0.0110, 0.0100), # alae
    (0.000, -0.138, 0.018, 0.008, -0.0070), # under nose / columella shadow
    (0.115, -0.100, 0.074, 0.066, 0.0190), # apple cheeks (fuller, rounder lower face)
    (0.118, -0.168, 0.058, 0.050, 0.0090), # lower cheek / jowl fullness
    (0.112, -0.050, 0.050, 0.018, 0.0050), # cheekbone
    (0.000, -0.150, 0.010, 0.016, -0.0040), # philtrum
    (0.000, -0.162, 0.062, 0.016, 0.0070), # upper lip pad
    (0.000, -0.198, 0.055, 0.016, 0.0070), # lower lip pad
    (0.000, -0.222, 0.050, 0.012, -0.0080), # mentolabial sulcus
    (0.000, -0.250, 0.052, 0.040, 0.0140), # chin (rounder, fuller)
    (0.055, -0.150, 0.012, 0.040, -0.0035), # nasolabial fold
    (0.160, -0.150, 0.045, 0.075, -0.0020), # jaw side
]


def pose_brushes(P):
    out = list(BRUSH)
    wm, zc, corner, op = P["mouth"][0], P["mouth"][1], P["mouth"][2], P["mouth"][3]
    if op > 0.006:
        out.append((0.000, zc - op * 0.45, wm * 0.80, op * 0.75 + 0.006, -min(0.030, 0.35 * op + 0.004)))   # cavity dent
        out.append((0.000, zc - op * 1.6 - 0.030, 0.050, 0.030, min(0.010, op * 0.15)))                    # jaw drop (chin pushes down: soft)
    # smile: cheeks rise, mouth corners dimple
    out.append((0.112, -0.108, 0.060, 0.044, P["cheek"]))
    out.append((0.074, -0.172, 0.020, 0.026, P["cheek"] * 0.7))      # cheek pushed up beside the mouth corner (smile)
    return out


def disp_at(x, z, P, brushes=None):
    """forward displacement (positive = toward -Y) at face-plane position (x, z relative to C)"""
    br = brushes if brushes is not None else pose_brushes(P)
    d = 0.0
    ax = abs(x)
    for cx, cz, sx, sz, amp in br:
        if cx == 0.0:
            gx = math.exp(-(x / sx) ** 2 * 0.5)
        else:       # mirrored brush: distance to the nearer of the pair (smooth max of the two)
            gx = math.exp(-((x - cx) / sx) ** 2 * 0.5) + math.exp(-((x + cx) / sx) ** 2 * 0.5)
        d += amp * gx * math.exp(-((z - cz) / sz) ** 2 * 0.5)
    return d


def base_y(x, z):
    w = taper(z)
    rz = RZT if z >= 0 else RZB
    q = 1 - (abs(x) / (A_ * w)) ** NEXP - (abs(z) / rz) ** NEXP
    return -B_ * w * max(q, 0.0) ** (1.0 / NEXP)


def y_surf(x, z, P, brushes=None):
    """skin height (y relative to C) at the face plane point (x, z)"""
    y0 = base_y(x, z)
    w = taper(z)
    front = np.clip((-y0 / (B_ * w) - 0.12) / 0.30, 0, 1)
    return y0 - disp_at(x, z, P, brushes) * front


def P_world(x, z, P, off=0.0, brushes=None):
    return np.array([x, C[1] + y_surf(x, z, P, brushes) + off, C[2] + z])


# ----------------------------------------------------------------------------------------------------------------- poses
NEUTRAL = dict(up=46.0, low=25.0, tilt=0.0, look=(0.0, 0.0), pupil=1.0, cheek=0.005,
               brow=(0.0, 0.0, 0.0, 0.0),                 # inner dz, outer dz, arch dz, inner dx (towards the centre)
               mouth=(0.058, -0.181, 0.021, 0.0036, 0.0))  # half width, z centre, corner lift, open, x shift
POSES = {
    "happy":      dict(NEUTRAL, up=38, low=17, cheek=0.009, brow=(0.004, 0.006, 0.003, 0), mouth=(0.056, -0.180, 0.022, 0.0036, 0.0)),
    "laugh":      dict(NEUTRAL, up=30, low=8, cheek=0.012, pupil=0.95, brow=(0.012, 0.014, 0.004, 0), mouth=(0.062, -0.176, 0.026, 0.050, 0.0)),
    "surprised":  dict(NEUTRAL, up=56, low=28, pupil=0.75, brow=(0.026, 0.026, 0.010, 0), mouth=(0.026, -0.186, 0.0, 0.046, 0.0)),
    "thinking":   dict(NEUTRAL, up=34, low=24, look=(-0.55, 0.65), brow=(0.026, 0.002, 0.004, 0), mouth=(0.030, -0.180, -0.002, 0.004, 0.026)),
    "sad":        dict(NEUTRAL, up=30, low=24, tilt=-14, look=(0.0, -0.35), brow=(0.026, -0.016, 0.0, 0.0), mouth=(0.038, -0.184, -0.014, 0.004, 0.0)),
    "determined": dict(NEUTRAL, up=28, low=22, tilt=16, brow=(-0.022, 0.014, -0.003, 0.004), mouth=(0.046, -0.180, -0.004, 0.004, 0.0)),
    "blink":      dict(NEUTRAL, up=-9, low=8, pupil=0.0),
    "mouth_open": dict(NEUTRAL, mouth=(0.043, -0.178, 0.006, 0.040, 0.0)),
}
EMOTION_ORDER = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]


# ----------------------------------------------------------------------------------------------------------------- builders
def azimuths(step_f, step_c, fine=72.0):
    th = list(np.arange(-fine, fine + 1e-6, step_f))
    n = int(round((180 - fine) / step_c))
    right = [fine + (180 - fine) * k / n for k in range(1, n)]
    left = [-a for a in right][::-1]
    pos = left + th + right + [180.0]
    return [-180.0] + [a for a in pos if a > -180 + 1e-6 and a < 180 - 1e-6][:0] + pos if False else sorted(set([round(a, 4) for a in ([-180.0] + left + th + right + [180.0])]))


def lat_rows(step_f, step_c):
    top = [0.0, 20.0, 40.0, 58.0]
    f0 = 66.0
    fine = list(np.arange(f0, 130.01, step_f))
    bot = [138.0, 150.0, 166.0, 180.0] if step_c < 10 else [142.0, 162.0, 180.0]
    if step_c >= 10:
        top = [0.0, 30.0, 56.0]
    return top + fine + bot


def build_head(ADD, P, lod, hairless=False):
    """adds skin + overlays through ADD(name, V, F, uv, w, mat=0, **kw) in final coordinates. Weights 'Head'."""
    hi = lod == 0
    Hd = {"Head": 1.0}
    sf, sc = (4.0, 17.0) if hi else (8.0, 30.0)
    cols = sorted(set(round(a, 4) for a in list(np.arange(-72, 72.01, sf)) + [-72 - (108) * k / (round(108 / sc)) for k in range(1, round(108 / sc))] +
                      [72 + 108 * k / round(108 / sc) for k in range(1, round(108 / sc))] + [-180.0, 180.0]))
    rows = lat_rows(4.0 if hi else 8.0, 17.0 if hi else 30.0)
    brushes = pose_brushes(P)

    # ---- skin grid (wrap in azimuth: -180 and +180 are the same column -> drop the last)
    th_list = cols[:-1]
    pts = np.zeros((len(rows), len(th_list), 3))
    for j, ph in enumerate(rows):
        for i, th in enumerate(th_list):
            t, p = math.radians(th), math.radians(ph)
            dx, dy, dz = math.sin(p) * math.sin(t), -math.sin(p) * math.cos(t), math.cos(p)
            nn = (abs(dx) ** NEXP + abs(dy) ** NEXP + abs(dz) ** NEXP) ** (1.0 / NEXP)
            dx, dy, dz = dx / nn, dy / nn, dz / nn
            rz = RZT if dz >= 0 else RZB
            z = rz * dz
            w = taper(z)
            x, y0 = A_ * w * dx, B_ * w * dy
            front = float(np.clip((-y0 / (B_ * w) - 0.12) / 0.30, 0, 1)) if w > 0 else 0.0
            y = y0 - disp_at(x, z, P, brushes) * front
            pts[j, i] = C + np.array([x, y, z])
    V, F, rc = grid_surf(pts, True, False)
    # drop faces that are always under the hair (crown, back, nape): saves ~35 % of the skin triangles
    def covered(j, i):
        th = abs(th_list[i]); ph = rows[j]
        return (ph <= 52.0) or (th >= 110.0 and ph <= 118.0) or (th >= 62.0 and ph <= 72.0 and th < 100.0)
    keep = []
    for f in F:
        if not all(covered(*rc[k]) for k in f):
            keep.append(f)
    F = keep
    uvs = [face_uv(V[k][0] - C[0], V[k][2] - C[2]) for k in range(len(V))]
    ADD("head", V, F, uvs, Hd, ref=C)

    # ---- ears (disc surfaces with rim + concha)
    for s in (1, -1):
        ec = np.array([s * 0.2105, 0.018, C[2] - 0.062])
        nrows, ncols = (5, 10) if hi else (3, 8)
        rr = [0.0, 0.45, 0.78, 0.93, 1.0] if hi else [0.0, 0.6, 1.0]
        pe = np.zeros((len(rr), ncols, 3))
        yaw = math.radians(-s * 16)        # flares outward a bit at the top-front
        for j, r in enumerate(rr):
            for i in range(ncols):
                a = 2 * math.pi * i / ncols
                u_ = r * math.cos(a) * 0.033        # front/back (y)
                v_ = r * math.sin(a) * 0.050        # up (z)
                h = 0.006 + 0.0105 * math.exp(-((r - 0.80) / 0.15) ** 2) - 0.0045 * math.exp(-(r / 0.46) ** 2)
                h *= float(np.clip((1.0 - r) / 0.10, 0, 1)) ** 0.6 if r > 0.9 else 1.0
                pe[j, i] = ec + np.array([s * (h - 0.003) - s * (u_ * 0.0) , u_ * 1.0, v_ + 0.0])
                pe[j, i][0] += s * 0.0035 * (-u_ / 0.026)  # slight tilt: front edge nearer the head
        Ve, Fe, _ = grid_surf(pe, True, False)
        ADD(f"ear{s}", Ve, Fe, cell_uv("ear"), Hd, ref=C)

    # ---- eyes
    for s in (1, -1):
        build_eye(ADD, P, lod, s, brushes)
    # ---- brows
    for s in (1, -1):
        build_brow(ADD, P, lod, s, brushes)
    # ---- nose nostrils are painted; lips + mouth
    build_mouth(ADD, P, lod, brushes)


def eye_frame(s, P):
    f = unit((s * 0.12, -1.0, 0.0))
    u = np.array([0.0, 0.0, 1.0])
    sd = unit(np.cross(u, f))                  # side axis (points to -x for s=+... normalised below)
    if sd[0] * s < 0:
        sd = -sd                               # outward
    u = unit(np.cross(f, -sd)) if False else u
    return f, u, sd


def eye_center(s, P, brushes):
    x = s * EYE_X
    z = EYE_Z
    y_und = base_y(x, z)
    return np.array([x, C[1] + y_und + RE * 0.74, C[2] + z])


def build_eye(ADD, P, lod, s, brushes):
    hi = lod == 0
    Hd = {"Head": 1.0}
    E = eye_center(s, P, brushes)
    f, u, sd = eye_frame(s, P)
    # local axes of a rotated frame to put points: d = a*u + b*f + c*sd
    def dirv(alpha, beta, pole):      # alpha from pole, beta around pole from forward towards outward side
        side = f * math.cos(beta) + sd * math.sin(beta)
        return pole * math.cos(alpha) + side * math.sin(alpha)
    gx, gz = P["look"]
    g = unit(f + np.array([gx * 0.16, 0.0, gz * 0.16]))
    # sclera cap around f
    ang_max = math.radians(104)
    n_ang, n_ring = (12, 3) if hi else (8, 2)
    Rg = frame_z(f)
    pc = np.zeros((n_ring + 1, n_ang, 3))
    for j in range(n_ring + 1):
        a = ang_max * j / n_ring
        for i in range(n_ang):
            b = 2 * math.pi * i / n_ang
            d = Rg @ np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)])
            pc[j, i] = E + d * RE
    V, F, _ = grid_surf(pc, True, False)
    ADD(f"sclera{s}", V, F, cell_uv("sclera"), Hd, ref=E)
    # iris dome (cornea bulge) around the gaze direction g
    Rgz = frame_z(g)
    ri_ang = math.radians(42.0)
    nr = 3 if hi else 2
    ni = 14 if hi else 8
    pi_ = np.zeros((nr + 1, ni, 3))
    uvi = []
    for j in range(nr + 1):
        a = ri_ang * j / nr
        bulge = 1.0 + 0.085 * (1 - (j / nr) ** 2)
        for i in range(ni):
            b = 2 * math.pi * i / ni
            d = Rgz @ np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)])
            pi_[j, i] = E + d * RE * 1.003 * bulge
    V, F, rc = grid_surf(pi_, True, False)
    uvl = []
    for (j, i) in rc:
        a = j / nr
        b = 2 * math.pi * i / ni
        uvl.append(cell_uv_box("iris", 0.5 + 0.5 * a * math.cos(b), 0.5 - 0.5 * a * math.sin(b)))
    ADD(f"iris{s}", V, F, uvl, Hd, ref=E)
    # pupil
    ps = P["pupil"]
    if ps > 0.02 or True:
        pr = math.radians(15.0 * max(ps, 0.02))
        pp = np.zeros((2, 10, 3))
        for j in range(2):
            a = pr * j
            for i in range(10):
                b = 2 * math.pi * i / 10
                d = Rgz @ np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)])
                pp[j, i] = E + d * RE * (1.0035 + 0.085)
        V, F, _ = grid_surf(pp, True, False)
        ADD(f"pupil{s}", V, F, cell_uv("pupil"), Hd, ref=E)
    # glint: small disc up/out of the pupil on the cornea (always, shrinks with pupil)
    gd = unit(g + sd * 0.20 + u * 0.28)
    gk = 0.5 + 0.5 * min(1.0, ps)
    Rd = frame_z(gd)
    pg = np.zeros((2, 8, 3))
    for j in range(2):
        a = math.radians(6.5 * gk) * j
        for i in range(8):
            b = 2 * math.pi * i / 8
            d = Rd @ np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)])
            pg[j, i] = E + d * RE * 1.092
    V, F, _ = grid_surf(pg, True, False)
    ADD(f"glint{s}", V, F, cell_uv("glint"), Hd, ref=E)

    # lids: shells about the up / down poles; margin angle from the pole = 90 - A(beta)
    rl = RE * 1.13
    tilt = P["tilt"]

    def A_up(b):    # b in radians, 0 = forward, +ve = outward
        c = max(0.0, math.cos(b * 90.0 / 82.0)) ** 0.80
        return math.radians(P["up"] - tilt * math.sin(b)) * c
    def A_lo(b):
        c = max(0.0, math.cos(b * 90.0 / 82.0)) ** 0.80
        return math.radians(P["low"] + tilt * 0.3 * math.sin(b)) * c
    nb = 14 if hi else 8
    bs = [math.radians(-86 + 172 * k / nb) for k in range(nb + 1)]
    for nm, pole, A, wid, rows_n in (("up", u, A_up, 52.0, 3), ("lo", -u, A_lo, 44.0, 2)):
        tpos = ({"up": [0, .52, .82, 1.0] if hi else [0, .86, 1.0], "lo": [0, .7, 1.0] if hi else [0, 1.0]})[nm]
        rows_n = len(tpos) - 1
        pl = np.zeros((rows_n + 1, nb + 1, 3))
        lashrow = np.zeros((nb + 1, 3))
        for k, b in enumerate(bs):
            am = math.radians(90.0) - A(b)                # margin angle from pole
            if nm == "up":
                bb = b
            else:
                bb = b
            for j in range(rows_n + 1):
                t = tpos[j]
                w_ = math.radians(wid) * (0.35 + 0.65 * max(0.0, math.cos(b)) ** 0.5)
                a = am - w_ * (1 - t)  if False else am - w_ * (1 - t)
                # row 0 = far (crease), last = margin
                pl[j, k] = E + dirv(max(a, 0.01), bb, pole) * rl * (1.0 + 0.012 * t)
        V, F, rc = grid_surf(pl, False, False)
        uvl = []
        for kk, (j, i) in enumerate(rc):
            t = tpos[j]
            uvl.append(cell_uv("lidgrad", 1.0 - t) if nm == "up" else face_uv(V[kk][0] - C[0], V[kk][2] - C[2]))
        # orient: normals away from eye centre
        ADD(f"lid{nm}{s}", V, F, uvl, Hd, ref=E)
        # margin rim strip (lid thickness): from shell margin edge inwards onto the eyeball
        rim = np.zeros((2, nb + 1, 3))
        for k, b in enumerate(bs):
            am = math.radians(90.0) - A(b)
            rim[0, k] = E + dirv(am, b, pole) * rl * 1.012
            rim[1, k] = E + dirv(am + math.radians(3.0), b, pole) * RE * 1.004
        V, F, _ = grid_surf(rim, False, False)
        ADD(f"rim{nm}{s}", V, F, cell_uv("lash") if nm == "up" else cell_uv("lidrim"), Hd, ref=E)
    # lashes: a few curved cards at the upper margin, longer at the outer end
    if hi:
        nl = 6
        V, F = [], []
        for k in range(nl):
            t = (k + 0.5) / nl
            b = math.radians(-30 + 106 * t)
            am = math.radians(90.0) - A_up(b)
            p0 = E + dirv(am, b, u) * rl * 1.012
            out = unit(p0 - E)
            ln = 0.0075 + 0.0075 * t
            tang = unit(np.cross(out, f)) * (0.0022 - 0.0008 * 0)
            tipdir = unit(out * 1.0 + sd * 0.35 * t + u * 0.4 + f * -0.25)
            p1 = p0 + tipdir * ln
            n0 = len(V)
            V += [p0 - tang, p0 + tang, p1]
            F.append((n0, n0 + 1, n0 + 2))
        ADD(f"lash{s}", np.array(V), F, cell_uv("lash"), Hd, ref=E, orient=False)


def build_brow(ADD, P, lod, s, brushes):
    hi = lod == 0
    bi, bo, arch, dx = P["brow"]
    ex = EYE_X
    n = 7 if hi else 4
    pts = []
    for k in range(n):
        t = k / (n - 1)
        x = ex - 0.056 + dx + 0.116 * t
        base = 0.0495
        z = base + bi * (1 - t) + bo * t + arch * math.sin(math.pi * t) + 0.010 * math.sin(math.pi * t) - 0.003 * t ** 2
        hw = 0.0150 * (1.0 - 0.10 * (1 - t) - 0.50 * t ** 2.4)
        pts.append((x, z, hw, t))
    rows = []
    for off in (-1.0, -0.5, 0.0, 0.5, 1.0):
        row = []
        for (x, z, hw, t) in pts:
            zz = z + off * hw
            lift = 0.0050 * (1 - abs(off) ** 2)
            p = P_world(s * x, zz, P, 0.0, brushes)
            p[1] -= 0.0012 + lift
            row.append(p)
        rows.append(row)
    V, F, _ = grid_surf(np.array(rows), False, False)
    ADD(f"brow{s}", V, F, cell_uv("brow"), {"Head": 1.0}, ref=C)


def build_mouth(ADD, P, lod, brushes):
    hi = lod == 0
    Hd = {"Head": 1.0}
    wm, zc, corner, op, xs = P["mouth"]
    nx = 15 if hi else 9
    xsamp = [wm * math.sin(math.pi * 0.5 * (2 * k / (nx - 1) - 1)) for k in range(nx)]     # denser at the corners
    def zline(x):
        return zc + corner * (abs(x) / wm) ** 2 - 0.0016 * math.exp(-(x / 0.010) ** 2) * 0
    def lipcap(x):
        return max(0.0, 1 - (x / wm) ** 2) ** 0.7
    def cupid(x):
        return 0.0032 * math.exp(-((abs(x) - 0.0105) / 0.007) ** 2) - 0.0018 * math.exp(-(x / 0.0045) ** 2)
    def lowz(x):    # lower inner edge
        return zline(x) - op * max(0.0, 1 - (x / wm) ** 2) ** 0.7 - 0.0012 * 0
    def yy(x, z, off):
        p = P_world(x + xs * (1 - (abs(x) / wm) ** 2) * 0 + 0.0, z, P, 0.0, brushes)
        p[1] -= off
        return p
    # upper lip: outer edge (t=0) -> inner edge (t=1)
    tprof = [0.0, 0.30, 0.62, 0.86, 1.0] if hi else [0.0, 0.55, 1.0]
    bulge = lambda t: 0.0075 * math.sin(math.pi * min(1.0, t * 0.92)) ** 0.9
    for nm, up in (("lipU", True), ("lipL", False)):
        rows = []
        for t in tprof:
            row = []
            for x in xsamp:
                xx = x + xs * (1 - (abs(x) / wm) ** 2)
                if up:
                    zin = zline(x)
                    zout = zin + 0.0105 * lipcap(x) + cupid(x) * 1.0 + 0.0030 * lipcap(x)
                else:
                    zin = lowz(x)
                    zout = zin - (0.0160 * lipcap(x) + 0.001)
                z = zout + (zin - zout) * t
                p = yy(xx, z, 0.0004 + bulge(t) * (0.8 + 0.5 * lipcap(x)) * (1.1 if not up else 0.85))
                if t >= 1.0 and op > 0.006:
                    p[1] += 0.006 * (1 if True else 0)       # inner edge curls back into the opening
                row.append(p)
            rows.append(row)
        V, F, rc = grid_surf(np.array(rows), False, False)
        ADD(nm, V, F, cell_uv("lip"), Hd, ref=C)
    # cavity patch (between the two inner edges) + teeth strip + tongue colouring
    nr = 3 if hi else 2
    rows = []
    uvr = []
    for j in range(nr + 1):
        t = j / nr
        row = []
        for x in xsamp:
            xx = x + xs * (1 - (abs(x) / wm) ** 2)
            z = zline(x) + (lowz(x) - zline(x)) * t
            row.append(yy(xx, z, -0.0012 + 0.002))
        rows.append(row)
    V, F, rc = grid_surf(np.array(rows), False, False)
    ADD("mouth", V, F, [cell_uv("mouth", min(1.0, rj / nr)) for (rj, ri) in rc], Hd, ref=C)
    if hi:
        th = min(0.011, op * 0.40) if op > 0.012 else 0.0
        rows = []
        for t in (0.0, 1.0):
            row = []
            for x in xsamp:
                xx = x + xs * (1 - (abs(x) / wm) ** 2)
                z = zline(x) - th * t * max(0.0, 1 - (x / wm) ** 2) ** 0.4
                row.append(yy(xx * 0.94, z, 0.0035 - 0.0))
            rows.append(row)
        V, F, rc = grid_surf(np.array(rows), False, False)
        ADD("teeth", V, F, [cell_uv("teeth", rj) for (rj, ri) in rc], Hd, ref=C)
