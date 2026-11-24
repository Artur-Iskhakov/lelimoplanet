"""Molly v2: procedural geometry (numpy only). build(lod, pose) -> (body MB, goggles MB). Topology is identical for every pose of a LOD
(required for morph targets). Z up, character faces -Y, character LEFT = +X.
Canon: round4/03_molly_turn_v2.jpg + 03_molly_A-from-reference.jpg.
Three coordinate groups (see build): BODY (designed in "pre" units, then x,y * BX and z * BZ = thicker, chibi), HEAD (designed around HC, then scaled
HS about HC and lowered), FREE (long hair + braids, designed directly in final coordinates).
v2 changes (art-director FIX list): smaller, lower, softer eyes and a closed gentle smile as the neutral face, nose and cheek volume, head +15 %,
thicker body, open lab coat with lapels + real pleated skirt ring + polo, coat and skirt weighted to the legs, two front braids, hair locks behind
the shoulders, canon goggles (curved lens + strap), shoes with soles, laces and strap, rounder hands.
"""
import math
import numpy as np
from molly_lib import *
from molly_atlas import cell_uv, cell_uv_box, cell_uv_at

M_BODY, M_GLASS, M_GLOW = 0, 1, 2
BX, BZ, HS, HDROP = 1.14, 0.93, 1.15, 0.10

HIP_Z, KNEE_Z, ANKLE_Z, LEGX = 0.98, 0.58, 0.17, 0.105
ARM_J = np.array([0.27, 0.0, 1.94])
ARM_D = np.array([math.sin(math.radians(24)), 0, -math.cos(math.radians(24))])
UA, LA, HL = 0.36, 0.34, 0.34
HC = np.array([0.0, 0.0, 2.40]); HR = np.array([0.250, 0.240, 0.265])
HAIR_C = np.array([0.0, 0.018, 2.415]); HAIR_R = np.array([0.274, 0.268, 0.292])


def body_xf(V):
    V = np.asarray(V, float)
    return V * np.array([BX, BX, BZ])


def body_inv(V):
    return np.asarray(V, float) / np.array([BX, BX, BZ])


HS2 = 1.20


def head_xf2(V):    # v3c head: scale about the head centre (final coordinates in, final coordinates out)
    import molly_head as _H
    return (np.asarray(V, float) - _H.C) * HS2 + _H.C


def head_inv2(V):
    import molly_head as _H
    return (np.asarray(V, float) - _H.C) / HS2 + _H.C


def head_xf(V):
    return (np.asarray(V, float) - HC) * HS + HC + np.array([0, 0, -HDROP])


def head_inv(V):
    return (np.asarray(V, float) - HC - np.array([0, 0, -HDROP])) / HS + HC


_B = {
    "Root": ((0, 0, 0), (0, 0, 0.12), None),
    "Hips": ((0, 0, HIP_Z), (0, 0, 1.20), "Root"),
    "Abdomen": ((0, 0, 1.20), (0, 0, 1.50), "Hips"),
    "Torso": ((0, 0, 1.50), (0, 0, 2.00), "Abdomen"),
    "Neck": ((0, 0, 2.00), (0, 0, 2.13), "Torso"),
}
for s, sn in ((1, "L"), (-1, "R")):
    J = ARM_J * np.array([s, 1, 1]); D = ARM_D * np.array([s, 1, 1])
    _B[f"Shoulder.{sn}"] = ((s * 0.05, 0, 2.0), tuple(J), "Torso")
    _B[f"UpperArm.{sn}"] = (tuple(J), tuple(J + D * UA), f"Shoulder.{sn}")
    _B[f"LowerArm.{sn}"] = (tuple(J + D * UA), tuple(J + D * (UA + LA)), f"UpperArm.{sn}")
    _B[f"Hand.{sn}"] = (tuple(J + D * (UA + LA)), tuple(J + D * (UA + LA + HL)), f"LowerArm.{sn}")
    _B[f"UpperLeg.{sn}"] = ((s * LEGX, 0, HIP_Z), (s * LEGX, 0, KNEE_Z), "Hips")
    _B[f"LowerLeg.{sn}"] = ((s * LEGX, 0, KNEE_Z), (s * LEGX, 0, ANKLE_Z), f"UpperLeg.{sn}")
    _B[f"Foot.{sn}"] = ((s * LEGX, 0, ANKLE_Z), (s * LEGX, -0.36, 0.05), f"LowerLeg.{sn}")
BONES = {n: (tuple(body_xf(h)), tuple(body_xf(t)), p) for n, (h, t, p) in _B.items()}
_neck_top = float(body_xf((0, 0, 2.13))[2])
BONES["Head"] = ((0, 0, _neck_top), (0, 0, float(head_xf((0, 0, 2.715))[2])), "Neck")
CLIP_BONES = list(BONES)

EYE_K = 0.64          # eyes: final size = 0.64 * 1.15 = 0.74 of v1 in the head's frame (about 30 % smaller than v1 in absolute terms)
EYE_RX, EYE_RZ, EYE_X, EYE_DZ = 0.074 * EYE_K, 0.090 * EYE_K, 0.106, -0.040

NEUTRAL = dict(eye_s=1.0, pupil_s=1.0, look=(0.0, 0.0), lid_a=36.0, lid_tilt=0.0, lid_low=22.0,
               brow=(0.0, 0.0, 0.0, 0.0), mouth=(0.056, -0.158, 0.016, 0.005, 1.0, 0.0))
POSES = {   # brow = (inner dz, outer dz, arch, x shift)  | mouth = (half width, z0, corner lift, open h, shape p, x shift)
    "happy":      dict(NEUTRAL, lid_a=40, lid_low=30, brow=(0.012, 0.016, 0.006, 0), mouth=(0.072, -0.156, 0.032, 0.024, 0.9, 0.0)),
    "laugh":      dict(NEUTRAL, pupil_s=0.9, lid_a=62, lid_low=42, brow=(0.022, 0.022, 0.008, 0), mouth=(0.088, -0.150, 0.046, 0.078, 0.7, 0.0)),
    "surprised":  dict(NEUTRAL, eye_s=1.16, pupil_s=0.8, lid_a=10, lid_low=10, brow=(0.034, 0.034, 0.012, 0), mouth=(0.034, -0.168, 0.0, 0.070, 0.5, 0.0)),
    "thinking":   dict(NEUTRAL, look=(-0.50, 0.60), lid_a=34, lid_low=22, brow=(0.042, 0.002, 0.008, 0), mouth=(0.036, -0.158, 0.0, 0.010, 0.8, 0.045)),
    "sad":        dict(NEUTRAL, look=(0.0, -0.35), lid_a=44, lid_low=22, lid_tilt=-18, brow=(0.046, -0.022, 0.0, 0), mouth=(0.054, -0.164, -0.030, 0.010, 1.0, 0.0)),
    "determined": dict(NEUTRAL, lid_a=46, lid_low=24, lid_tilt=24, brow=(-0.030, 0.026, -0.004, 0), mouth=(0.062, -0.158, -0.008, 0.006, 1.0, 0.0)),
    "blink":      dict(NEUTRAL, pupil_s=0.02, lid_a=96, lid_low=64),
    "mouth_open": dict(NEUTRAL, mouth=(0.056, -0.158, 0.016, 0.064, 0.8, 0.0)),
}
import molly_head as _MH0
POSES = _MH0.POSES
EMOTION_ORDER = _MH0.EMOTION_ORDER

# coat: z, half width, half depth (pre units)
TZ = np.array([0.80, 0.95, 1.20, 1.50, 1.75, 1.92, 2.02, 2.09])
TRX = np.array([0.310, 0.280, 0.232, 0.208, 0.218, 0.250, 0.205, 0.115])
TRY = np.array([0.225, 0.200, 0.170, 0.150, 0.146, 0.142, 0.122, 0.086])
trx = lambda z: float(np.interp(z, TZ, TRX))
tryy = lambda z: float(np.interp(z, TZ, TRY))
gap_a = lambda z: math.radians(float(np.interp(z, [0.80, 1.2, 1.6, 2.0, 2.09], [34, 30, 28, 22, 15])))


def tfront(x, z, k=1.0):
    q = max(0.03, 1 - (x / (trx(z) * k)) ** 2)
    return -tryy(z) * k * math.sqrt(q)


def w_torso(z):
    if z < 0.95: return {"Hips": 1.0}
    if z < 1.25: return blend("Hips", "Abdomen", (z - 0.95) / 0.30)
    if z < 1.55: return blend("Abdomen", "Torso", (z - 1.25) / 0.30)
    if z < 2.02: return {"Torso": 1.0}
    return blend("Torso", "Neck", (z - 2.02) / 0.10)


def w_skirt(z, x):
    """coat / skirt below the hips: each side follows its own leg (up to 55 %), so the hem does not get cut by the swinging legs"""
    f = float(np.clip((0.98 - z) / 0.28, 0, 1)) * 0.55
    if f < 1e-3:
        return w_torso(z)
    wl = float(np.clip(0.5 + x / 0.24, 0, 1))
    d = {"Hips": 1 - f}
    if f * wl > 1e-3: d["UpperLeg.L"] = f * wl
    if f * (1 - wl) > 1e-3: d["UpperLeg.R"] = f * (1 - wl)
    return d


def w_leg(z, sn):
    U, L, F = f"UpperLeg.{sn}", f"LowerLeg.{sn}", f"Foot.{sn}"
    if z > 1.16: return {"Hips": 1.0}
    if z > 0.98: return blend(U, "Hips", (z - 0.98) / 0.18)
    if z > 0.66: return {U: 1.0}
    if z > 0.50: return blend(U, L, (0.66 - z) / 0.16)
    if z > 0.28: return {L: 1.0}
    return blend(L, F, (0.28 - z) / 0.10)


def w_arm(k, sn):
    Sh, U, L, H = "Torso", f"UpperArm.{sn}", f"LowerArm.{sn}", f"Hand.{sn}"
    if k < 0.06: return blend(Sh, U, k / 0.06)
    if k < 0.28: return {U: 1.0}
    if k < 0.44: return blend(U, L, (k - 0.28) / 0.16)
    if k < 0.62: return {L: 1.0}
    return blend(L, H, (k - 0.62) / 0.12)


def w_hair(z):   # final coordinates
    if z > 2.12: return {"Head": 1.0}
    if z > 1.92: return blend("Torso", "Head", (z - 1.92) / 0.20)
    return {"Torso": 1.0}


def star_mesh(c, ro, ri, th):
    V = [c + np.array([0, -th, 0])]
    ring_f, ring_b = [], []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5
        r = ro if k % 2 == 0 else ri
        p = np.array([r * math.cos(a), 0, r * math.sin(a)])
        ring_f.append(len(V)); V.append(c + p + np.array([0, -th, 0]))
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5
        r = ro if k % 2 == 0 else ri
        p = np.array([r * math.cos(a), 0, r * math.sin(a)])
        ring_b.append(len(V)); V.append(c + p)
    F = [(0, ring_f[k], ring_f[(k + 1) % 10]) for k in range(10)]
    for k in range(10):
        k2 = (k + 1) % 10
        F.append((ring_f[k], ring_b[k], ring_b[k2], ring_f[k2]))
    return np.array(V), F


def build(lod=0, pose=None):
    import molly_head as _MH
    P = dict(_MH.NEUTRAL, **(pose or {}))
    mb = MB()
    hi = lod == 0
    U = cell_uv
    Hd = {"Head": 1.0}
    G = {"inv": None}

    def group(g):
        mb.xf = {"body": body_xf, "head": head_xf, "head2": head_xf2, "free": None}[g]
        G["inv"] = {"body": body_inv, "head": head_inv, "head2": head_inv2, "free": None}[g]

    def ADD(name, V, F, uv, w, mat=M_BODY, **kw):
        inv = G["inv"]
        if inv is not None:
            if callable(w): w0 = w; w = (lambda i, p, w0=w0: w0(i, inv(p)))
            if callable(uv): u0 = uv; uv = (lambda i, p, u0=u0: u0(i, inv(p)))
        mb.add(name, V, F, uv, w, mat, **kw)

    def add_ell(name, c, r, cell, w, e=1.0, e2=None, rot=None, nu=10, nv=6, mat=M_BODY, **kw):
        V, F, _ = ellipsoid(c, r, e, e2, rot, nu, nv)
        ADD(name, V, F, U(cell) if isinstance(cell, str) else cell, w, mat, **kw)

    # ============================================================ BODY
    group("body")
    zs0, zs1 = 0.80, 2.09
    # open lab coat (front gap), flared hem
    def coat_fn(u, v):
        z = zs0 + (zs1 - zs0) * v
        g = gap_a(z)
        th = g + (2 * math.pi - 2 * g) * u
        return np.array([trx(z) * math.sin(th), -tryy(z) * math.cos(th), z])
    V, F, _ = fn_surf(coat_fn, 24 if hi else 12, 9 if hi else 6, wrap_u=False)
    ADD("coat", V, F, U("coat"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, 0, 1.5]))
    # edge rims along the opening and the hem (round, so the shell has thickness), lapel flaps
    zr = [0.80, 1.10, 1.45, 1.80, 2.07] if hi else [0.80, 1.45, 2.07]
    for s_ in (1, -1):
        pts = [np.array([s_ * trx(z) * math.sin(gap_a(z)), -tryy(z) * math.cos(gap_a(z)), z]) for z in zr]
        V, F, _ = tube(pts, [0.017] * len(pts), 5 if hi else 3, caps=(1, 1))
        ADD(f"rim{s_}", V, F, U("coat"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, 0, 1.4]))
        def lap(u, v, s_=s_):
            z = 2.06 - 0.58 * v
            w_ = 0.20 * (1 - v) + 0.02
            th = gap_a(z) + u * w_
            k = 1.02 + 0.018 * (1 - u) * 0
            return np.array([s_ * k * trx(z) * math.sin(th), -k * tryy(z) * math.cos(th), z])
        V, F, _ = fn_surf(lap, 3, 6 if hi else 3, wrap_u=False)
        ADD(f"lapel{s_}", V, F, U("coat_dk"), "Torso", ref=np.array([0, 0.3, 1.8]), invert=False)
    zh = [0.805] + [0.805]
    hem_pts = []
    for k in range(9 if hi else 5):
        th = gap_a(0.8) + (2 * math.pi - 2 * gap_a(0.8)) * k / (8 if hi else 4)
        hem_pts.append(np.array([(trx(0.8) + 0.004) * math.sin(th), -(tryy(0.8) + 0.004) * math.cos(th), 0.805]))
    V, F, _ = tube(hem_pts, [0.021] * len(hem_pts), 4 if hi else 3, caps=(1, 1))
    ADD("hem", V, F, U("coat"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, 0, 0.9]))
    # coat stand collar (round the neck)
    V, F, _ = torus((0, 0.012, 2.05), 0.134, 0.118, 0.030, nu=12 if hi else 8, nv=3)
    ADD("coat_collar", V, F, U("coat"), lambda i, p: w_torso(p[2]))
    # neck
    V, F, _ = tube([(0, 0.0, z) for z in (1.98, 2.10, 2.26)], [0.070, 0.066, 0.064], 10 if hi else 6, caps=(0, 0))
    ADD("neck", V, F, U("skin"), "Neck", ref=np.array([0, 0, 2.1]))
    # polo (inside the coat, visible in the opening) + collar + flaps
    pz = [1.30, 1.50, 1.75, 1.95, 2.02]
    V, F, _ = tube([(0, 0, z) for z in pz], [(trx(z) * 0.92, tryy(z) * 0.92) for z in pz], 18 if hi else 8, caps=(0, 0))
    ADD("polo", V, F, U("navy"), lambda i, p: w_torso(p[2]), ref=np.array([0, 0, 1.6]))
    V, F, _ = torus((0, -0.004, 2.03), 0.112, 0.102, 0.024, nu=16 if hi else 8, nv=4 if hi else 3)
    ADD("collar", V, F, U("navy"), lambda i, p: w_torso(p[2]))
    if True:
        for s_ in (1, -1):
            add_ell(f"flap{s_}", (s_ * 0.050, tfront(s_ * 0.05, 1.98, 0.92) - 0.008, 1.965), (0.046, 0.012, 0.050), "navy_lt", "Torso", e=0.7, nu=8 if hi else 6, nv=4 if hi else 3,
                    rot=(0, 0, s_ * -28.0))
    # pleated skirt ring (real ring, not a front panel): 12 box pleats, flared, under the coat
    PL = 12

    def pleat_tri(u):
        fr = (u * PL) % 1.0
        return 1.0 - abs(2 * fr - 1.0)

    def skirt_fn(u, v):
        z = 1.34 - (1.34 - 0.86) * v
        th = 2 * math.pi * u
        rx_ = float(np.interp(z, [0.86, 1.0, 1.34], [0.282, 0.250, 0.195]))
        ry_ = float(np.interp(z, [0.86, 1.0, 1.34], [0.205, 0.182, 0.145]))
        pf = float(np.clip((1.34 - z) / 0.30, 0, 1))
        m = 1 + 0.12 * pf * (pleat_tri(u) - 0.5)
        return np.array([rx_ * m * math.sin(th), -ry_ * m * math.cos(th), z])
    nsk = 4 * PL if hi else 2 * PL
    V, F, uvs_ = fn_surf(skirt_fn, nsk, 3 if hi else 2, wrap_u=True)
    uvl = [cell_uv_at("skirt", pleat_tri(float(q[0])), float(q[1])) for q in uvs_]
    ADD("skirt", V, F, uvl, lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, 0, 1.1]))
    V, F, _ = torus((0, 0, 1.325), 0.204, 0.152, 0.013, nu=16 if hi else 8, nv=3)
    ADD("polo_hem", V, F, U("navy"), lambda i, p: w_skirt(p[2], p[0]))
    V, F, _ = torus((0, 0, 0.865), 0.274, 0.202, 0.011, nu=24 if hi else 8, nv=3)
    ADD("skirt_hem", V, F, U("navy_lt"), lambda i, p: w_skirt(p[2], p[0]))
    # crest emblem (no letters) on the polo, viewer's right = character's left (+X)
    ez_ = 1.74; ex_ = 0.062
    ey_ = tfront(ex_, ez_, 0.92) - 0.012
    V, F, _ = torus((ex_, ey_, ez_), 0.030, 0.030, 0.0065, rot=frame_z((0, -1, 0)), nu=14 if hi else 8, nv=4)
    ADD("emblem_ring", V, F, U("gold"), "Torso")
    add_ell("emblem_disc", (ex_, ey_ - 0.001, ez_), (0.026, 0.026, 0.005), "navy_lt", "Torso", e=0.9, rot=frame_z((0, -1, 0)), nu=10 if hi else 6, nv=3)
    if False:
        add_ell("emblem_dot", (ex_, ey_ - 0.006, ez_), (0.011, 0.011, 0.004), "gold", "Torso", e=0.9, rot=frame_z((0, -1, 0)), nu=8, nv=3)
    # star badge (emissive) on the coat lapel, viewer's left = character's right (-X)
    sx, sz = -0.160, 1.78
    V, F = star_mesh(np.array([sx, tfront(sx, sz, 1.0) - 0.030, sz]), 0.052, 0.024, 0.014)
    ADD("star", V, F, U("star"), "Torso", mat=M_GLOW, ref=np.array([sx, tfront(sx, sz) + 0.1, sz]))
    if hi:
        for s_ in (1, -1):
            px, pz_ = s_ * 0.245, 1.00
            add_ell(f"pocket{s_}", (px, tfront(px, pz_) - 0.004, pz_), (0.070, 0.013, 0.078), "coat_dk", lambda i, p: w_skirt(p[2], p[0]), e=0.40, nu=10, nv=4,
                    rot=(0, 0, s_ * 22.0))

    # ------------------------------------------------------------ arms: coat sleeves, rolled cuffs, round hands
    for s_, sn in ((1, "L"), (-1, "R")):
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ks = [-0.02, 0.10, 0.22, 0.36, 0.50, 0.60]
        rad = [0.090, 0.086, 0.082, 0.078, 0.074, 0.072]
        V, F, _ = tube([J + D * k for k in ks], rad, 12 if hi else 6, caps=(2 if hi else 1, 0))
        ADD(f"sleeve{sn}", V, F, U("coat"), lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn), ref=J + D * 0.3)
        V, F, _ = torus(J + D * 0.60, 0.086, 0.086, 0.028, rot=frame_z(D), nu=12 if hi else 8, nv=4)
        ADD(f"rollcuff{sn}", V, F, U("coat_dk"), f"LowerArm.{sn}")
        V, F, _ = torus(J + D * 0.655, 0.066, 0.066, 0.024, rot=frame_z(D), nu=12 if hi else 8, nv=4)
        ADD(f"knitcuff{sn}", V, F, U("navy"), f"LowerArm.{sn}")
        Rf = frame_z(D, up=(1, 0, 0))
        wrist = J + D * 0.70
        hw = f"Hand.{sn}"
        side = Rf[:, 0]
        add_ell(f"palm{sn}", wrist + D * 0.066, (0.080, 0.050, 0.084), "skin", hw, rot=Rf, nu=10 if hi else 7, nv=6 if hi else 4)
        if hi:
            lens = [0.100, 0.125, 0.120, 0.094]
            offs = [-0.052, -0.018, 0.017, 0.050]
            for fi in range(4):
                base = wrist + D * 0.13 + side * offs[fi]
                mid = base + D * lens[fi] * 0.55 + np.array([s_ * -0.012, 0, 0])
                tip = base + D * lens[fi] * 0.98 + np.array([s_ * -0.030, 0, 0.0])
                V, F, _ = tube([base, mid, tip], [0.031, 0.030, 0.026], 5, caps=(0, 1))
                ADD(f"finger{sn}{fi}", V, F, U("skin"), hw)
            tb = wrist + D * 0.05 + np.array([s_ * -0.02, -0.052, 0.0])
            td = unit(D * 0.8 + np.array([s_ * -0.12, -0.55, 0.0]))
            V, F, _ = tube([tb, tb + td * 0.055, tb + td * 0.11], [0.038, 0.035, 0.030], 6, caps=(0, 1))
            ADD(f"thumb{sn}", V, F, U("skin"), hw)
        else:
            add_ell(f"mitt{sn}", wrist + D * 0.19, (0.066, 0.040, 0.082), "skin", hw, rot=Rf, nu=7, nv=5)
            add_ell(f"thumb{sn}", wrist + D * 0.10 + np.array([s_ * -0.02, -0.055, 0]), (0.034, 0.034, 0.055), "skin", hw, rot=frame_z(unit(D + np.array([0, -0.5, 0]))), nu=6, nv=4)

    # ------------------------------------------------------------ legs: leggings, socks, shoes with soles, laces and a strap
    hi0 = hi
    hi = False   # v3c: legs use the light settings (shoes use hi0)
    for s_, sn in ((1, "L"), (-1, "R")):
        x0 = s_ * LEGX
        zl = [1.04, 0.95, 0.85, 0.72, 0.58, 0.44, 0.32, 0.22]
        rl = [0.104, 0.101, 0.096, 0.089, 0.081, 0.073, 0.067, 0.064]
        sel = list(range(len(zl))) if hi else [0, 2, 4, 6, 7]
        V, F, _ = tube([(x0, 0, zl[k]) for k in sel], [rl[k] for k in sel], 12 if hi else 6, caps=(0, 0))
        ADD(f"leg{sn}", V, F, U("navy"), lambda i, p, sn=sn: w_leg(float(p[2]), sn), ref=np.array([x0, 0, 0.7]))
        V, F, _ = tube([(x0, 0, z) for z in (0.31, 0.24, 0.16)], [0.072, 0.071, 0.074], 10 if hi else 6, caps=(0, 0))
        ADD(f"sock{sn}", V, F, U("sock"), lambda i, p, sn=sn: w_leg(float(p[2]), sn), ref=np.array([x0, 0, 0.24]))
        fw = f"Foot.{sn}"
        A = np.array([x0, 0, ANKLE_Z])
        Rz = rotmat((0, 0, s_ * 6.0))
        add_ell(f"shoe{sn}", A + Rz @ np.array([0, -0.110, -0.050]), (0.104, 0.215, 0.086), "shoe", fw, e=0.74, rot=Rz, nu=12 if hi0 else 8, nv=7 if hi0 else 5)
        add_ell(f"sole{sn}", A + Rz @ np.array([0, -0.115, -0.140]), (0.112, 0.234, 0.030), "sole", fw, e=0.55, rot=Rz, nu=12 if hi0 else 8, nv=4 if hi0 else 3)
        # Mary-Jane: a strap across the instep with a button on the outer side
        add_ell(f"strap{sn}", A + Rz @ np.array([0, -0.078, 0.034]), (0.098, 0.021, 0.015), "navy_lt", fw, e=0.6, rot=Rz, nu=10 if hi0 else 6, nv=4 if hi0 else 3)
        if hi0:
            add_ell(f"buckle{sn}", A + Rz @ np.array([s_ * 0.092, -0.078, 0.034]), (0.013, 0.012, 0.013), "gold", fw, e=0.8, rot=Rz, nu=6, nv=3)

    hi = lod == 0
    # ============================================================ HEAD (v3c: sculpted-style skin + overlays, final coordinates)
    group("head2")
    import molly_head as MH
    MH.build_head(ADD, P, lod)
    HC2 = MH.C + np.array([0.0, 0.012, 0.014])
    HRH = np.array([0.250, 0.272, 0.309])
    NX = MH.NEXP

    def hair_pt(d, k=1.0):
        d = np.asarray(d, float)
        nn = (abs(d[0]) ** NX + abs(d[1]) ** NX + abs(d[2]) ** NX) ** (1.0 / NX)
        return HC2 + HRH * (d / nn) * k

    def cap_pt(th, phi, k=1.0):     # th: azimuth from the front (+ = character left), phi: polar angle from the crown (radians)
        return hair_pt((math.sin(phi) * math.sin(th), -math.sin(phi) * math.cos(th), math.cos(phi)), k)

    # hairline (polar angle from the crown) by azimuth: centre part high, a diagonal sweep down to the temple (where the plait starts),
    # then up and over the ear so the ears stay free, then the back
    ang_pts = [0, 10, 22, 34, 46, 56, 64, 72, 80, 92, 106, 125, 180]
    phi_pts = [56, 58, 66, 78, 92, 100, 100, 94, 86, 82, 84, 98, 128]

    def phi_b(th):
        a = abs((math.degrees(th) + 180) % 360 - 180)
        return math.radians(float(np.interp(a, ang_pts, phi_pts)))
    wH = lambda i, p: w_hair(p[2])

    def smooth01(t):
        t = min(1.0, max(0.0, t))
        return t * t * (3 - 2 * t)

    def lock_mesh(name, groups, vs, ptfn, cell, w, ref):
        """hair as separate 'lock' strips (own vertices at the valleys -> a crisp groove + per-lock UV).
        groups: list of lists of azimuth values (one list per lock); vs: row parameters; ptfn(th, v, f) -> point; f = position across the lock 0..1."""
        VV, FF, UU = [], [], []
        for g in groups:
            m = len(g) - 1
            pts = np.zeros((len(vs), m + 1, 3))
            for j, v in enumerate(vs):
                for i, th in enumerate(g):
                    pts[j, i] = ptfn(th, v, i / m)
            V_, F_, rc_ = grid_surf(pts, False, False)
            off = len(VV)
            VV += [tuple(p) for p in V_]
            FF += [tuple(off + a_ for a_ in f) for f in F_]
            UU += [cell_uv_at(cell, rc_[k][1] / m, vs[rc_[k][0]]) for k in range(len(rc_))]
        ADD(name, np.array(VV), FF, UU, w, ref=ref)

    # ---- hair cap: centre part (a lock boundary), strands fan out from the part and sweep to the temples, crisp grooves between locks,
    # rolled soft edge at the hairline, no helmet: side puff for volume
    SW = 34.0       # sweep (degrees of azimuth at the hairline)

    def cap_ptfn(thd, v, f):
        t = ((thd + 180) % 360) - 180
        a = abs(t)
        sgn = 1.0 if t >= 0 else -1.0
        sh = SW * (v ** 1.2) * math.sin(math.pi * min(a / 100.0, 1.0)) ** 0.8
        te = math.radians(t + sgn * sh)
        a2 = abs(t + sgn * sh)
        back = 1.0 - smooth01((a - 92.0) / 16.0)
        g = math.sin(math.pi * f) ** 0.6
        env = smooth01((v - 0.05) / 0.25) * back
        k = 1.0 - (0.013 if hi else 0.0) * (1 - g) * env
        k -= 0.010 * math.exp(-(a / 3.0) ** 2) * smooth01((v - 0.15) / 0.2)             # the parting itself is a bit deeper
        k += 0.016 * math.sin(math.pi * min(1.0, a2 / 100.0)) * smooth01(v * 1.4)       # side puff
        k += 0.020 * math.sin(math.pi * min(1.0, v * 1.15)) ** 1.5 * back                 # crown volume (round, not a flat helmet)
        k -= 0.012 * smooth01((v - 0.93) / 0.07)                                         # tucked / rolled hairline edge
        return cap_pt(te, phi_b(te) * v, k)
    front = [[12.5 * m, 12.5 * m + 6.25, 12.5 * m + 12.5] for m in range(-8, 8)]
    backg = [[100 + 40 * j, 120 + 40 * j, 140 + 40 * j] for j in range(4)]
    if not hi:
        front = [[25 * m, 25 * m + 12.5, 25 * m + 25] for m in range(-4, 4)]
        backg = [[100 + 80 * j, 140 + 80 * j, 180 + 80 * j] for j in range(2)]
    vs_cap = [0.0, 0.16, 0.34, 0.52, 0.69, 0.83, 0.93, 1.0] if hi else [0.0, 0.4, 0.8, 1.0]
    lock_mesh("hair_cap", front + backg, vs_cap, cap_ptfn, "hair", Hd, HC2)

    # ---- headband: thick flat navy band over the top, ear to ear, sitting just behind the hairline / in front of the ears
    hb = []
    NHB = 11 if hi else 6
    for k in range(NHB):
        t = math.radians(-80 + 160 * k / (NHB - 1))
        hb.append(hair_pt((math.sin(t), -0.55, math.cos(t)), 1.012))
    V, F, _ = tube(hb, [(0.0105, 0.027)] * len(hb), 6 if hi else 4, caps=(1, 1), up=(0, -1, 0))
    ADD("headband", V, F, U("navy"), Hd)

    # ---- bow: two soft ribbon loops (pinched at the knot, fanned and rounded at the far end, arched) + a knot with a wrap
    tb = math.radians(40.0)
    bw = hair_pt((math.sin(tb), -0.55, math.cos(tb)), 1.012)
    nrm = unit((math.sin(tb), -0.25, math.cos(tb)))
    knot = bw + nrm * 0.016
    T0 = np.array([math.cos(tb), 0.0, -math.sin(tb)])
    LB, WB, TB = 0.120, 0.050, 0.026
    NP = 8 if hi else 4
    for s_, nm in ((1, "a"), (-1, "b")):
        adir = unit(T0 * s_ + nrm * 0.12 + np.array([0, 0, 0.10]))
        path, rads = [], []
        for k in range(NP):
            s = k / (NP - 1)
            p = knot + adir * (0.020 + LB * s) + nrm * (0.016 * math.sin(math.pi * s))
            Wk = WB * (0.26 + 0.74 * smooth01(s / 0.55)) * (1 - 0.30 * smooth01((s - 0.80) / 0.20)) * (1 - 0.16 * math.exp(-((s - 0.50) / 0.13) ** 2))
            Tk = TB * (0.40 + 0.60 * math.sin(math.pi * min(1.0, 0.15 + 0.85 * s)))
            path.append(p); rads.append((Wk, Tk))
        V, F, sv = tube(path, rads, 10 if hi else 6, caps=(0, 2 if hi else 1), up=(0, 1, 0))
        lat = [(float(np.dot(V[q] - path[min(int(sv[q] * (NP - 1) + 0.5), NP - 1)], unit(np.cross(adir, (0, 1, 0))))) / max(rads[min(int(sv[q] * (NP - 1) + 0.5), NP - 1)][0], 1e-4)) for q in range(len(V))]
        uvb = [cell_uv_at("ribbon", 0.5 + 0.5 * float(np.clip(lat[q], -1, 1)), 0.5) for q in range(len(V))]
        ADD(f"bow{nm}", V, F, uvb, Hd, ref=knot)
    add_ell("bow_knot", knot + nrm * 0.004, (0.028, 0.024, 0.030), "ribbon", Hd, e=0.85, nu=8 if hi else 6, nv=5 if hi else 4,
            rot=frame_z(unit(T0 + nrm * 0.2)))

    group("free")
    # neck (short) + coat collar sits around its base
    V, F, _ = tube([(0, 0.012, z) for z in (1.96, 2.04, 2.12)], [(0.072, 0.074), (0.068, 0.070), (0.066, 0.068)], 10 if hi else 6, caps=(0, 0))
    ADD("neck", V, F, U("skin"), "Neck", ref=np.array([0, 0, 2.0]))

    # ------------------------------------------------------------ goggles (separate mesh; ONE primitive: Molly_Glass; frame cells are opaque)
    gb = MB()
    gb.xf = head_xf2

    def gadd(name, Vv, Ff, cell, **kw):
        gb.add(name, Vv, Ff, U(cell), Hd, M_GLASS, **kw)
    th0, th1 = math.radians(-40), math.radians(40)
    ph0, ph1 = math.radians(25), math.radians(41)

    def lens_pt(u, v, k):
        return cap_pt(th0 + (th1 - th0) * u, ph0 + (ph1 - ph0) * v, k)
    for k, nm, inv_ in ((1.082, "front", False), (1.070, "back", True)):
        Vv, Ff, _ = fn_surf(lambda u, v, k=k: lens_pt(u, v, k), 8 if hi else 5, 1, wrap_u=False)
        gadd(f"glens_{nm}", Vv, Ff, "lens", ref=HC2 if not inv_ else HC2 + np.array([0, -1.0, 2.0]), invert=inv_)
    for nm, pp in (("top", [lens_pt(u / 6, 0, 1.086) for u in range(7)]), ("bot", [lens_pt(u / 6, 1, 1.086) for u in range(7)]),
                   ("l", [lens_pt(0, v / 1, 1.086) for v in range(2)]), ("r", [lens_pt(1, v / 1, 1.086) for v in range(2)])):
        sel = pp if hi else pp[::2] + ([pp[-1]] if len(pp) % 2 == 0 else [])
        if not hi and nm in ("l", "r"):
            continue
        Vv, Ff, _ = tube(sel, [0.0062] * len(sel), 4, caps=(1, 1))
        gadd(f"gframe_{nm}", Vv, Ff, "frame")
    strap = []
    for k in range(0, 11 if hi else 7):
        a = 40 + 280 * k / (10 if hi else 6)
        ph = math.radians(float(np.interp(a, [40, 120, 180, 240, 320], [38, 46, 49, 46, 38])))
        strap.append(cap_pt(math.radians(a), ph, 1.024))
    Vv, Ff, _ = tube(strap, [(0.0055, 0.011)] * len(strap), 4, caps=(1, 1), up=(0, 0, 1))
    gadd("gstrap", Vv, Ff, "frame")

    # ============================================================ back hair (cloak): long, voluminous, one lock strip per ~13 degrees
    zt = [2.20, 2.05, 1.90, 1.70, 1.50, 1.30]
    cyt = [0.014, 0.085, 0.175, 0.215, 0.222, 0.220]
    cxt = [0.292, 0.318, 0.332, 0.322, 0.304, 0.284]
    cdt = [0.292, 0.235, 0.125, 0.098, 0.092, 0.090]
    rng_h = np.random.default_rng(21)
    NLC = 12 if hi else 7
    A0, A1 = 104.0, 256.0
    lock_w = (A1 - A0) / NLC
    stag = rng_h.normal(0, 0.016, NLC)
    NRL = 6 if hi else 4

    def cloak_ptfn(thd, v, f, li):
        th = math.radians(thd)
        a = abs(thd - 180)
        zb_pcap = head_xf2(cap_pt(th, phi_b(th), 0.988))
        zend = 1.25 + 0.30 * (a / 76.0) ** 2.0 + stag[li]
        z = zb_pcap[2] + (zend - zb_pcap[2]) * v ** 0.95
        cy = float(np.interp(-z, [-x for x in zt], cyt)); cx = float(np.interp(-z, [-x for x in zt], cxt)); cd = float(np.interp(-z, [-x for x in zt], cdt))
        g = math.sin(math.pi * f) ** 0.6
        rip = 1.0 - (0.030 if hi else 0.0) * (1 - g) * smooth01(v * 3.0)
        x = cx * math.sin(th) * rip
        y = cy - cd * math.cos(th) * rip
        bt = smooth01(v * 3.2)
        return np.array([zb_pcap[0] + (x - zb_pcap[0]) * bt, zb_pcap[1] + (y - zb_pcap[1]) * bt, z])
    VV, FF, UU = [], [], []
    for li in range(NLC):
        g0 = A0 + lock_w * li
        angs = [g0, g0 + lock_w / 3, g0 + 2 * lock_w / 3, g0 + lock_w]
        vs_ = [j / NRL for j in range(NRL + 1)]
        pts = np.zeros((NRL + 1, 4, 3))
        for j, v in enumerate(vs_):
            for i, thd in enumerate(angs):
                pts[j, i] = cloak_ptfn(thd, v, i / 3.0, li)
        V_, F_, rc_ = grid_surf(pts, False, False)
        off = len(VV)
        VV += [tuple(p) for p in V_]
        FF += [tuple(off + q for q in f) for f in F_]
        UU += [cell_uv_at("hairB", rc_[k][1] / 3.0, vs_[rc_[k][0]]) for k in range(len(rc_))]
    ADD("hair_cloak", np.array(VV), FF, UU, wH, ref=np.array([0, 0.12, 2.0]))

    # ============================================================ two real three-strand plaits with tapered lobes + navy ties
    root = head_xf2(cap_pt(math.radians(64.0), math.radians(100.0), 1.0))
    for s_ in (1, -1):
        bpts = [(0.2657, -0.126, 2.267), (0.300, -0.145, 2.150), (0.306, -0.158, 2.010), (0.290, -0.180, 1.860), (0.268, -0.200, 1.720),
                (0.252, -0.208, 1.590), (0.246, -0.208, 1.490)]
        bp = [np.array([s_ * x, y, z]) for x, y, z in bpts]
        seg = [np.linalg.norm(bp[k + 1] - bp[k]) for k in range(len(bp) - 1)]
        cum = np.concatenate([[0], np.cumsum(seg)])
        tot_len = cum[-1]

        def P_at(sv):
            d = sv * tot_len
            j = min(int(np.searchsorted(cum, d, side="right")) - 1, len(bp) - 2)
            q = (d - cum[j]) / (cum[j + 1] - cum[j])
            return bp[j] + (bp[j + 1] - bp[j]) * q

        def T_at(sv):
            return unit(P_at(min(1.0, sv + 0.02)) - P_at(max(0.0, sv - 0.02)))
        K = 11 if hi else 6
        step = 1.0 / K
        r0, r1 = 0.042, 0.029
        # inner core (dark, so no light shows between the lobes)
        npc = 7 if hi else 4
        cp = [P_at(k / (npc - 1)) for k in range(npc)]
        cr = [(r0 + (r1 - r0) * k / (npc - 1)) * 0.62 for k in range(npc)]
        Vb, Fb, _ = tube(cp, cr, 4, caps=(0, 0), up=(1, 0, 0))
        ADD(f"braidcore{s_}", Vb, Fb, cell_uv_at("lobe", 0.93, 0.5), wH, ref=bp[3] + np.array([0, 0.1, 0]))
        VV, FF, UU = [], [], []
        for k in range(K):
            sv = (k + 0.5) * step
            c = P_at(sv); T = T_at(sv)
            r = r0 + (r1 - r0) * sv
            L_ = unit(np.cross(T, (0, -1, 0)))
            sig = 1.0 if k % 2 == 0 else -1.0
            ang = math.radians(40.0)
            d = unit(T * math.cos(ang) - sig * L_ * math.sin(ang))
            e1 = unit(L_ - d * np.dot(L_, d)); e2 = np.cross(d, e1)
            Rm = np.stack([e1, e2, d], axis=1)
            cc = c + sig * L_ * 0.30 * r + np.array([0, -0.006 * (1 if k % 2 else 0.4), 0])
            radii = (0.78 * r, 0.66 * r, 1.55 * step * tot_len * 0.62)
            V_, F_, uv_ = ellipsoid(cc, radii, 1.0, None, Rm, 6 if hi else 5, 3 if hi else 3)
            off = len(VV)
            VV += [tuple(p) for p in V_]
            FF += [tuple(off + q for q in f) for f in F_]
            for p, uvq in zip(V_, uv_):
                lat = float(np.dot(p - cc, e1)) / radii[0]
                UU.append(cell_uv_at("lobe", 0.5 + 0.5 * float(np.clip(lat, -1, 1)), float(uvq[1])))
        ADD(f"braid{s_}", np.array(VV), FF, UU, wH, ref=bp[3] + np.array([0, 0.1, 0]), orient=False)
        # navy tie: a short flat band with a small knot
        pe = bp[-1] + np.array([0, 0, 0.012])
        Vt, Ft, _ = tube([pe + np.array([0, 0, 0.026]), pe, pe - np.array([0, 0, 0.026])], [(0.034, 0.034)] * 3, 6 if hi else 5, caps=(1, 1), up=(1, 0, 0))
        ADD(f"tie{s_}", Vt, Ft, U("navy_lt"), wH, ref=pe)
    return mb, gb
