"""Finn the Frog v2: procedural geometry (numpy only). build(lod, pose) -> MB. Topology is identical for every pose of a LOD
(required for morph targets). Units: total height 2.6, Z up, character faces -Y, character LEFT = +X.
Proportions follow the approved sheet (round3/02_turn_finn views 1-4), art-director FIX list 2026-11-23.
"""
import math
import numpy as np
from finn_lib import *
from finn_atlas import cell_uv, cell_uv_box, GLYPH_REGIONS

M_BODY, M_VISOR, M_EMOTE = 0, 1, 2
T_TOTAL = 2.6
BONES = {  # name: (head, tail, parent)
    "Root": ((0, 0, 0), (0, 0, 0.12), None),
    "Hips": ((0, 0, 1.18), (0, 0, 1.34), "Root"),
    "Abdomen": ((0, 0, 1.34), (0, 0, 1.52), "Hips"),
    "Torso": ((0, 0, 1.52), (0, 0, 1.90), "Abdomen"),
    "Neck": ((0, 0, 1.90), (0, 0, 1.98), "Torso"),
    "Head": ((0, 0, 1.98), (0, 0, 2.60), "Neck"),
}
ARM_J = np.array([0.30, 0, 1.80])
ARM_D = np.array([math.sin(math.radians(15)), 0, -math.cos(math.radians(15))])
UA, LA, HL = 0.34, 0.34, 0.26                 # upper arm, forearm, hand lengths
LEGX, HIP_Z, KNEE_Z, ANKLE_Z = 0.13, 1.18, 0.62, 0.17
for s, sn in ((1, "L"), (-1, "R")):
    J = ARM_J * np.array([s, 1, 1]); D = ARM_D * np.array([s, 1, 1])
    BONES[f"Shoulder.{sn}"] = ((s * 0.08, 0, 1.82), tuple(J), "Torso")
    BONES[f"UpperArm.{sn}"] = (tuple(J), tuple(J + D * UA), f"Shoulder.{sn}")
    BONES[f"LowerArm.{sn}"] = (tuple(J + D * UA), tuple(J + D * (UA + LA)), f"UpperArm.{sn}")
    BONES[f"Hand.{sn}"] = (tuple(J + D * (UA + LA)), tuple(J + D * (UA + LA + HL)), f"LowerArm.{sn}")
    BONES[f"UpperLeg.{sn}"] = ((s * LEGX, 0, HIP_Z), (s * LEGX, 0, KNEE_Z), "Hips")
    BONES[f"LowerLeg.{sn}"] = ((s * LEGX, 0, KNEE_Z), (s * LEGX, 0, ANKLE_Z), f"UpperLeg.{sn}")
    BONES[f"Foot.{sn}"] = ((s * LEGX, 0, ANKLE_Z), (s * LEGX + s * 0.05, -0.40, 0.04), f"LowerLeg.{sn}")

# ---------------- helmet / head constants (designed in the "old" frame, then scaled by FS and lifted: see build()) ----------------
HC = np.array([0.0, 0.0, 1.69]); HR = np.array([0.375, 0.40, 0.31]); HT = 0.034; TAU = 0.12
FS = 1.06; HC_NEW = np.array([0.0, 0.0, 2.27])
AX, AZ = 1.10, 0.95            # visor half-angles (rad): horizontal, vertical
BULGE = 0.11
HEAD_C = np.array([0.0, -0.03, 1.60]); HEAD_R = np.array([0.28, 0.27, 0.20])
EYE_R = 0.108

NEUTRAL = dict(eye_s=1.0, pupil_s=1.0, look=(0.0, 0.0), lid_a=42.0, lid_tilt=0.0, lid_low=4.0,
               mouth=(0.17, -0.085, 0.018, 0.0, 1.0, 0.0))
POSES = {
    "happy":      dict(NEUTRAL, lid_a=52, lid_low=24, mouth=(0.20, -0.094, 0.052, 0.042, 1.0, 0.0)),
    "laugh":      dict(NEUTRAL, pupil_s=0.02, lid_a=98, lid_low=60, mouth=(0.222, -0.072, 0.075, 0.108, 0.7, 0.0)),
    "surprised":  dict(NEUTRAL, eye_s=1.13, pupil_s=0.78, lid_a=6, lid_low=4, mouth=(0.075, -0.095, 0.0, 0.118, 0.5, 0.0)),
    "thinking":   dict(NEUTRAL, look=(0.42, 0.55), lid_a=40, mouth=(0.045, -0.092, 0.0, 0.05, 0.6, 0.07)),
    "sad":        dict(NEUTRAL, look=(0.0, -0.35), lid_a=64, lid_tilt=-24, mouth=(0.15, -0.09, -0.05, 0.0, 1.0, 0.0)),
    "determined": dict(NEUTRAL, lid_a=60, lid_tilt=30, mouth=(0.165, -0.09, -0.01, 0.0, 1.0, 0.0)),
    "blink":      dict(NEUTRAL, pupil_s=0.02, lid_a=100, lid_low=56),
    "mouth_open": dict(NEUTRAL, mouth=(0.17, -0.08, 0.012, 0.07, 0.8, 0.0)),
}
EMOTION_ORDER = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]


def Rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


RT = Rx(TAU)


def amax(beta):
    return 1.0 / math.sqrt((math.cos(beta) / AX) ** 2 + (math.sin(beta) / AZ) ** 2)


def hdir(alpha, beta):
    return RT @ np.array([math.sin(alpha) * math.cos(beta), -math.cos(alpha), math.sin(alpha) * math.sin(beta)])


def hpos(d, radii=None, k=1.0):
    return HC + (HR if radii is None else radii) * d * k


def visor_pt(d_local, extra=0.0):
    """point on the bulged visor for a direction in the un-tilted helmet frame"""
    d = np.asarray(d_local, float)
    alpha = math.acos(max(-1, min(1, -d[1])))
    beta = math.atan2(d[2], d[0])
    q = min(1.0, alpha / amax(beta))
    f = 1.0 + BULGE * (1 - q * q) + extra
    return HC + HR * (RT @ d) * f


def head_xf(V):
    return (np.asarray(V, float) - HC) * FS + HC_NEW


# torso profile (z, half width, half depth): torso width 0.55, depth 0.40 at the chest
TZ = np.array([1.14, 1.20, 1.30, 1.46, 1.60, 1.72, 1.84, 1.93, 2.00])
TRX = np.array([0.17, 0.25, 0.255, 0.20, 0.235, 0.275, 0.25, 0.17, 0.12])
TRY = np.array([0.11, 0.135, 0.15, 0.15, 0.17, 0.20, 0.185, 0.14, 0.11])
trx = lambda z: float(np.interp(z, TZ, TRX))
tryy = lambda z: float(np.interp(z, TZ, TRY))


def tfront(x, z):
    """y of the torso front surface at (x, z) (negative = front)"""
    q = max(0.03, 1 - (x / trx(z)) ** 2)
    return -tryy(z) * math.sqrt(q)


def w_torso(z):
    if z < 1.30: return {"Hips": 1.0}
    if z < 1.46: return blend("Hips", "Abdomen", (z - 1.30) / 0.16)
    if z < 1.62: return blend("Abdomen", "Torso", (z - 1.46) / 0.16)
    if z < 1.90: return {"Torso": 1.0}
    return blend("Torso", "Neck", (z - 1.90) / 0.10)


def w_leg(z, sn):
    U, L, F = f"UpperLeg.{sn}", f"LowerLeg.{sn}", f"Foot.{sn}"
    if z > 1.34: return {"Hips": 1.0}
    if z > 1.18: return blend(U, "Hips", (z - 1.18) / 0.16)
    if z > 0.70: return {U: 1.0}
    if z > 0.54: return blend(U, L, (0.70 - z) / 0.16)
    if z > 0.26: return {L: 1.0}
    return blend(L, F, (0.26 - z) / 0.10)


def w_arm(k, sn):
    S, U, L, H = "Torso", f"UpperArm.{sn}", f"LowerArm.{sn}", f"Hand.{sn}"
    if k < 0.05: return blend(S, U, k / 0.05)
    if k < 0.26: return {U: 1.0}
    if k < 0.42: return blend(U, L, (k - 0.26) / 0.16)
    if k < 0.60: return {L: 1.0}
    return blend(L, H, (k - 0.60) / 0.12)


def build(lod=0, pose=None):
    P = dict(NEUTRAL, **(pose or {}))
    mb = MB()
    hi = lod == 0
    U = cell_uv
    Hd = {"Head": 1.0}

    def add_ell(name, c, r, cell, w, e=1.0, e2=None, rot=None, nu=10, nv=6, mat=M_BODY, **kw):
        V, F, _ = ellipsoid(c, r, e, e2, rot, nu, nv)
        mb.add(name, V, F, U(cell) if isinstance(cell, str) else cell, w, mat, **kw)

    # ------------------------------------------------------------ torso + pelvis (one volume that blends into the thighs)
    zs = [float(z) for z in TZ]
    V, F, s = tube([(0, 0, z) for z in zs], [(trx(z), tryy(z)) for z in zs], 16 if hi else 8, caps=(2 if hi else 1, 1), clen=(0.4, 0.5))
    mb.add("torso", V, F, U("suit"), lambda i, p: w_torso(p[2]))
    # collar ring (neck seal) with 8 rivets
    zc = 1.975
    V, F, _ = torus((0, 0, zc), 0.14, 0.125, 0.032, nu=20 if hi else 12, nv=6 if hi else 4)
    mb.add("collar", V, F, U("accent"), "Neck")
    if hi:
        for k in range(8):
            a = 2 * math.pi * (k + 0.5) / 8
            add_ell(f"rivet{k}", (0.14 * math.cos(a), 0.125 * math.sin(a), zc + 0.030), (0.012, 0.012, 0.008), "metal", "Neck", nu=5, nv=3)
    # chest unit, buttons, badge, zip
    yu = tfront(0, 1.70)
    add_ell("chest_unit", (0, yu - 0.008, 1.70), (0.13, 0.034, 0.078), "seam", "Torso", e=0.5, nu=14 if hi else 8, nv=6 if hi else 4)
    add_ell("btn_bar", (-0.045, yu - 0.036, 1.725), (0.06, 0.012, 0.018), "accent", "Torso", e=0.5, nu=8, nv=4)
    add_ell("btn_round", (0.07, yu - 0.036, 1.725), (0.022, 0.014, 0.022), "accent", "Torso", e=0.8, nu=8, nv=4)
    if hi:
        add_ell("btn_small", (0.0, yu - 0.034, 1.665), (0.05, 0.010, 0.011), "glove", "Torso", e=0.5, nu=8, nv=4)
    yb_ = tfront(0.195, 1.72)
    add_ell("badge", (0.195, yb_ - 0.004, 1.72), (0.052, 0.018, 0.052), "badge", "Torso", e=0.6, nu=14 if hi else 8, nv=5 if hi else 3)
    add_ell("badge_dot", (0.195, yb_ - 0.016, 1.715), (0.02, 0.009, 0.026), "accent", "Torso", e=0.9, nu=8, nv=4)
    zz = [1.60, 1.46, 1.32, 1.22]
    V, F, _ = tube([(0, tfront(0, z) - 0.002, z) for z in zz], [0.007] * len(zz), 4, caps=(0, 0))
    mb.add("zip", V, F, U("seam"), lambda i, p: w_torso(p[2]), orient=False)
    # fat looped hoses chest unit -> backpack, both sides
    for s_ in (1, -1):
        pts, rr = [], []
        for a_deg, z in ((14, 1.62), (40, 1.52), (70, 1.50), (100, 1.58), (122, 1.66)):
            a = math.radians(a_deg)
            pts.append((s_ * (trx(z) + 0.034) * math.sin(a), -(tryy(z) + 0.034) * math.cos(a), z)); rr.append(0.030)
        V, F, _ = tube(pts, rr, 8 if hi else 5, caps=(1, 1))
        mb.add(f"hose{s_}", V, F, U("glove"), lambda i, p: w_torso(p[2]))
    # backpack: frame plate + pack + green V + lower green panel
    by = tryy(1.64) + 0.11
    add_ell("pack_frame", (0, tryy(1.64) + 0.03, 1.63), (0.245, 0.04, 0.29), "seam", "Torso", e=0.35, nu=16 if hi else 10, nv=6 if hi else 4)
    add_ell("backpack", (0, by, 1.63), (0.21, 0.11, 0.25), "suit", "Torso", e=0.45, nu=18 if hi else 10, nv=9 if hi else 5)
    yb = by + 0.11 - 0.006
    for sx, rz in ((1, -40), (-1, 40)):
        add_ell(f"vbar{sx}", (sx * 0.085, yb, 1.69), (0.10, 0.012, 0.026), "accent", "Torso", e=0.5, rot=(0, rz, 0), nu=8, nv=4)
    add_ell("vtop", (0, yb, 1.83), (0.07, 0.012, 0.02), "accent", "Torso", e=0.5, nu=8, nv=4)
    add_ell("vlow", (0, yb, 1.52), (0.15, 0.012, 0.05), "accent", "Torso", e=0.5, nu=10, nv=4)
    for s_ in (1, -1):
        add_ell(f"pack_pad{s_}", (s_ * 0.205, by + 0.03, 1.55), (0.016, 0.055, 0.045), "accent", "Torso", e=0.5, nu=8, nv=4)
        if hi:
            add_ell(f"pack_btn{s_}", (s_ * 0.212, by + 0.02, 1.76), (0.018, 0.03, 0.03), "glove", "Torso", e=0.6, rot=frame_z((s_, 0, 0)), nu=8, nv=4)

    # ------------------------------------------------------------ arms + hands (thick, mitten-like)
    for s_, sn in ((1, "L"), (-1, "R")):
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ks = [0.0, 0.17, 0.34, 0.51, 0.68]
        rad = [0.088, 0.078, 0.072, 0.066, 0.056]
        V, F, _ = tube([J + D * k for k in ks], rad, 12 if hi else 7, caps=(2 if hi else 1, 0))
        mb.add(f"arm{sn}", V, F, U("suit"), lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn))
        add_ell(f"shoulder_pad{sn}", J + np.array([s_ * 0.025, 0, 0.06]), (0.092, 0.088, 0.078), "accent",
                {f"UpperArm.{sn}": 0.7, "Torso": 0.3}, e=0.62, nu=12 if hi else 6, nv=6 if hi else 4)
        for off in ((0.585, 0.64) if hi else (0.61,)):
            V, F, _ = torus(J + D * off, 0.064, 0.064, 0.02, rot=frame_z(D), nu=12 if hi else 8, nv=5 if hi else 4)
            mb.add(f"cuff{sn}{off}", V, F, U("accent"), f"LowerArm.{sn}")
        Rf = frame_z(D, up=(0, 1, 0))
        wrist = J + D * 0.69
        hw = f"Hand.{sn}"
        add_ell(f"palm{sn}", wrist + D * 0.055, (0.076, 0.046, 0.090), "glove", hw, rot=Rf, nu=12 if hi else 6, nv=7 if hi else 4)
        if hi:
            side = Rf[:, 0]
            lens = [0.14, 0.175, 0.17, 0.13]
            offs = [-0.060, -0.020, 0.020, 0.060]
            splay = [-10, -3, 3, 10]
            for fi in range(4):
                a = math.radians(splay[fi])
                dirf = unit(D * math.cos(a) + side * math.sin(a))
                base = wrist + D * 0.125 + side * offs[fi]
                mid = base + dirf * lens[fi] * 0.55 + np.array([0, -0.010, 0])
                tip = base + dirf * lens[fi] * 0.95 + np.array([0, -0.045, 0])   # slight forward curl
                V, F, _ = tube([base, mid, tip], [0.025, 0.0245, 0.0225], 6, caps=(0, 1))
                mb.add(f"finger{sn}{fi}", V, F, U("glove"), hw)
                add_ell(f"pad{sn}{fi}", tip + dirf * 0.003, (0.029, 0.029, 0.027), "accent", hw, nu=6, nv=4)
        else:
            add_ell(f"mitt{sn}", wrist + D * 0.15, (0.058, 0.036, 0.085), "glove", hw, rot=Rf, nu=8, nv=5)
            add_ell(f"mittpad{sn}", wrist + D * 0.225, (0.05, 0.034, 0.03), "accent", hw, rot=Rf, nu=6, nv=4)

    # ------------------------------------------------------------ legs + boots
    for s_, sn in ((1, "L"), (-1, "R")):
        x0 = s_ * LEGX
        zl = [1.24, 1.18, 1.00, 0.82, 0.66, 0.54, 0.42, 0.30, 0.21, 0.13]
        rl = [0.120, 0.117, 0.106, 0.094, 0.080, 0.080, 0.077, 0.064, 0.052, 0.047]
        sel = list(range(len(zl))) if hi else [0, 2, 4, 6, 8, 9]
        V, F, _ = tube([(x0, 0, zl[k]) for k in sel], [(rl[k], rl[k] * (1.14 if zl[k] > 0.9 else 1.0)) for k in sel], 10 if hi else 6, caps=(0, 1))
        mb.add(f"leg{sn}", V, F, U("suit"), lambda i, p, sn=sn: w_leg(float(p[2]), sn))
        add_ell(f"knee{sn}", (x0, -0.082, KNEE_Z), (0.088, 0.040, 0.098), "accent", lambda i, p, sn=sn: w_leg(float(p[2]), sn),
                e=0.55, nu=12 if hi else 8, nv=6 if hi else 4)
        for zr in ((0.255, 0.305) if hi else (0.28,)):
            V, F, _ = torus((x0, 0, zr), 0.059, 0.059, 0.019, nu=12 if hi else 8, nv=5 if hi else 4)
            mb.add(f"ankle{sn}{zr}", V, F, U("accent"), f"LowerLeg.{sn}")
        # foot: sealed white boot with rounded toe cap + 4 fat toes with webbing
        yaw = s_ * 10.0
        Rz = rotmat((0, 0, yaw)); A = np.array([x0, 0, ANKLE_Z])
        fw = f"Foot.{sn}"
        add_ell(f"boot{sn}", A + Rz @ np.array([0, -0.11, -0.09]), (0.092, 0.215, 0.080), "suit", fw, e=0.85, rot=Rz,
                nu=14 if hi else 8, nv=8 if hi else 4)
        B = A + Rz @ np.array([0, -0.27, -0.145])
        angs = [-50, -17, 17, 50]; lens = [0.22, 0.31, 0.31, 0.22]
        tips = []
        for a_, l_ in zip(angs, lens):
            a = math.radians(a_)
            dv = Rz @ np.array([math.sin(a), -math.cos(a), 0.0])
            tips.append(B + dv * l_)
            V, F, _ = tube([B + dv * 0.02, B + dv * l_], [(0.036, 0.028)] * 2, 6 if hi else 4, caps=(0, 1), up=(0, 0, 1))
            mb.add(f"toe{sn}{a_}", V, F, U("accent"), fw)
        # web: thick fan between the toes (0.025), closed rim so it reads from the side
        outline = []
        for k in range(4):
            outline.append(B + (tips[k] - B) * 0.90)
            if k < 3:
                outline.append(B + ((tips[k] + tips[k + 1]) / 2 - B) * 0.70)
        zt, zb = 0.030, 0.005
        for zoff, ref_dir in ((zt, -1), (zb, +1)):
            pts = np.zeros((3, len(outline), 3))
            for ci, o in enumerate(outline):
                for ri in range(3):
                    q = B + (o - B) * (ri / 2.0); q[2] = zoff
                    pts[ri, ci] = q
            V, F, _ = grid_surf(pts, wrap_u=False, wrap_v=False)
            mb.add(f"web{sn}{zoff}", V, F, U("throat"), fw, ref=np.array([x0, -0.5, zoff + ref_dir * 1.0]))
        rim = np.zeros((2, len(outline), 3))
        for ci, o in enumerate(outline):
            rim[0, ci] = (o[0], o[1], zt); rim[1, ci] = (o[0], o[1], zb)
        V, F, _ = grid_surf(rim, wrap_u=False, wrap_v=False)
        mb.add(f"webrim{sn}", V, F, U("throat"), fw, ref=B + np.array([0, -0.12, 0.015]))

    # ------------------------------------------------------------ helmet group: designed in the old frame, scaled + lifted by head_xf
    mb.xf = head_xf
    nb = 28 if hi else 16
    na = 8 if hi else 6
    def outer(u, v, k=1.0, radii=None):
        b = 2 * math.pi * u; am = amax(b); v = v ** 1.35   # denser near the visor, sparse at the back of the egg
        return hpos(hdir(am + (math.pi - am) * v, b), radii, k)
    HRi = HR - HT
    V, F, _ = fn_surf(lambda u, v: outer(u, v), nb, na)
    mb.add("helmet", V, F, U("suit"), Hd, ref=HC)
    V, F, _ = fn_surf(lambda u, v: outer(u, v, 1.0, HRi), 16 if hi else 10, 5 if hi else 4)
    mb.add("helmet_inner", V, F, U("inner"), Hd, ref=HC, invert=True)

    def rimfn(u, v):
        return lerp(outer(u, 0.0), outer(u, 0.0, 1.0, HRi), v)
    V, F, _ = fn_surf(rimfn, nb, 1)
    mb.add("helmet_rim", V, F, U("suit"), Hd, ref=hpos(hdir(0, 0), None, 0.55), invert=True)
    # ear discs + inner buttons
    for s_ in (1, -1):
        add_ell(f"ear{s_}", (s_ * 0.364, -0.06, 1.70), (0.096, 0.096, 0.040), "accent", Hd, e=0.55, rot=frame_z((s_, 0, 0)), nu=14 if hi else 8, nv=5 if hi else 4)
        add_ell(f"ear_in{s_}", (s_ * 0.398, -0.06, 1.70), (0.062, 0.062, 0.016), "glove", Hd, e=0.7, rot=frame_z((s_, 0, 0)), nu=12 if hi else 8, nv=4)


    # raised helmet seams: one horizontal ring (back half, stops at the visor) + one vertical band over the top
    ring = []
    for k in range(15):
        th = math.radians(-15 + 210 * k / 14)
        el = math.radians(-6)
        ring.append(HC + HR * 1.004 * np.array([math.cos(el) * math.cos(th), math.cos(el) * math.sin(th), math.sin(el)]))
    if hi:
        V, F, _ = tube(ring, [(0.0065, 0.013)] * len(ring), 4, caps=(1, 1), up=(0, 0, 1))
        mb.add("seam_h", V, F, U("seam"), Hd)
    band = []
    for k in range(17):
        ps = math.radians(64 + 186 * k / 16)
        band.append(HC + HR * 1.004 * np.array([0.0, -math.cos(ps), math.sin(ps)]))
    if hi:
        V, F, _ = tube(band, [(0.0065, 0.013)] * len(band), 4, caps=(1, 1), up=(1, 0, 0))
        mb.add("seam_v", V, F, U("seam"), Hd)

    # ------------------------------------------------------------ head (opaque, inside the helmet), morphing face
    Cx, Cy, Cz = HEAD_C; Rx_, Ry_, Rz_ = HEAD_R

    def bump(x, zr):
        return 0.045 * math.exp(-((x / 0.13) ** 2 + ((zr - 0.015) / 0.085) ** 2))

    def face_y(x, z):
        zr = z - Cz
        q = max(0.02, 1 - (x / Rx_) ** 2 - (zr / Rz_) ** 2)
        return Cy - Ry_ * math.sqrt(q) - bump(x, zr)

    V, F, _ = ellipsoid(HEAD_C, HEAD_R, 1.0, None, None, 26 if hi else 14, 16 if hi else 8)
    V = V.copy()
    for i, p in enumerate(V):
        if p[1] < Cy:
            V[i, 1] -= bump(p[0], p[2] - Cz)
    tt = lambda i, p: U("skin_throat", float(np.clip((Cz - 0.10 - p[2]) / 0.09, 0, 1)))
    mb.add("head", V, F, tt, Hd, ref=HEAD_C)
    # nostrils
    for s_ in (1, -1):
        add_ell(f"nostril{s_}", (s_ * 0.04, face_y(s_ * 0.04, Cz + 0.04) + 0.002, Cz + 0.04), (0.012, 0.007, 0.008), "nostril", Hd, nu=6, nv=4)
    # eyes
    ES = P["eye_s"]; re = EYE_R * ES
    for s_ in (1, -1):
        E = np.array([s_ * 0.165, -0.115, Cz + 0.135])
        Uax = unit((s_ * 0.15, 0.0, 1.0)); g0 = unit((s_ * 0.12, -1.0, 0.0))
        g = unit(g0 + np.array([P["look"][0], 0.0, P["look"][1]]) * 0.55)
        add_ell(f"eye{s_}", E, (re, re, re), "eyewhite", Hd, nu=12 if hi else 8, nv=8 if hi else 6)
        ps = P["pupil_s"]
        add_ell(f"pupil{s_}", E + g * re * 0.90, (0.040 * ps * ES, 0.040 * ps * ES, 0.020 * ps), "pupil", Hd, rot=frame_z(g), nu=12 if hi else 8, nv=5 if hi else 4)
        if hi:
            gd = unit(g + np.array([-0.24 * s_ * 0 - 0.22, 0, 0.30]))
            add_ell(f"glint{s_}", E + gd * re * 0.99, (0.0125 * ES * min(1.0, ps * 4), 0.0125 * ES * min(1.0, ps * 4), 0.006 * min(1.0, ps * 4)), "glint", Hd, rot=frame_z(gd), nu=6, nv=3)
            # eyelids (skin caps) with a dark lid line
            Fax = unit(g0 - Uax * np.dot(g0, Uax)); Sax = unit(np.cross(Uax, Fax))
            if Sax[0] * s_ < 0: Sax = -Sax
            rl = re * 1.075

            def lid_pt(pole, a, b, rr):
                return E + rr * (math.sin(a) * math.cos(b) * Fax + math.sin(a) * math.sin(b) * Sax + math.cos(a) * pole)
            ab_up = lambda b: math.radians(max(3.0, P["lid_a"] - P["lid_tilt"] * math.sin(b)))
            ab_lo = lambda b: math.radians(max(3.0, P["lid_low"] + 0.0 * b))
            for nm, pole, ab, mkind in (("lidU", Uax, ab_up, 0), ("lidL", -Uax, ab_lo, 1)):
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lid_pt(pole, ab(2 * math.pi * u) * v, 2 * math.pi * u, rl), 12, 3)
                mb.add(f"{nm}{s_}", V, F, U("skin"), Hd, ref=E)
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lerp(lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, rl),
                                                                       lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, re * 0.985), v), 12, 1)
                mb.add(f"{nm}rim{s_}", V, F, U("accent_dk"), Hd, ref=E)
    # mouth (decal-like mesh lying on the face): lip rim + interior
    Wd, z0, c, h, p_, xs = P["mouth"]
    nm_u, nm_v = (14, 3) if hi else (10, 2)

    def mouth_fn(wid, extra_t, off):
        def fn(u, v):
            uu = 2 * u - 1
            x = xs + wid * uu
            zu = Cz + z0 + c * uu * uu + extra_t * (1 - uu ** 4)
            zl = Cz + z0 + c * uu * uu - h * max(0.0, 1 - uu * uu) ** p_ - extra_t * (1 - uu ** 4)
            z = zu + (zl - zu) * v
            return np.array([x, face_y(x, z) - off, z])
        return fn
    V, F, _ = fn_surf(mouth_fn(Wd + 0.008, 0.0075, 0.0030), nm_u, nm_v, wrap_u=False)
    mb.add("lip", V, F, U("lip"), Hd, ref=np.array([0, 1.0, Cz]), invert=False)
    V, F, uvp = fn_surf(mouth_fn(Wd, 0.0, 0.0060), nm_u, nm_v, wrap_u=False)
    mb.add("mouth", V, F, [U("mouth", float(v)) for (_, v) in uvp], Hd, ref=np.array([0, 1.0, Cz]))

    # ------------------------------------------------------------ visor glass (material 2) + highlight + emotion decal (material 3)
    V, F, _ = fn_surf(lambda u, v: visor_pt(np.array([math.sin(amax(2 * math.pi * u) * (1 - v)) * math.cos(2 * math.pi * u),
                                                      -math.cos(amax(2 * math.pi * u) * (1 - v)),
                                                      math.sin(amax(2 * math.pi * u) * (1 - v)) * math.sin(2 * math.pi * u)]), 0.004),
                      nb, 6 if hi else 4)
    mb.add("visor", V, F, U("visor"), Hd, mat=M_VISOR, ref=HC)

    def patch(d0, wid, hgt, nx=2, ny=2, extra=0.006):
        d0 = unit(d0)
        H_ = unit(np.cross((0, 0, 1), d0)) if abs(d0[2]) < 0.99 else np.array([1.0, 0, 0])
        V_ = unit(np.cross(d0, H_))
        pts = np.zeros((ny + 1, nx + 1, 3))
        for j in range(ny + 1):
            for i in range(nx + 1):
                dd = unit(d0 + H_ * (i / nx - 0.5) * wid + V_ * (0.5 - j / ny) * hgt)
                pts[j, i] = visor_pt(dd, extra)
        return pts
    # sort so that H_ points to character right/left consistently: H_ = d0 x Z -> for d0=(0,-1,0): (1,0,0)... checked in render
    V, F, _ = grid_surf(patch(unit((-0.50, -0.78, 0.38)), 0.55, 0.30, 2, 2, 0.008), False, False)
    uvh = []
    for j in range(3):
        for i in range(3):
            uvh.append(cell_uv_box("visor_hl", i / 2, j / 2, 0, 0))
    mb.add("visor_hl", V, F, [(a, b) for (a, b) in uvh], Hd, mat=M_VISOR, ref=HC)
    # emotion decal quads: top glyph + left/right glyph on the visor rim (cell 0 of the 512 atlas = default UVs; game shifts texture.offset)
    def glyph_quad(name, d0, wid, hgt):
        pts = patch(d0, wid, hgt, 2, 2, 0.011)
        x0, y0, x1, y1 = GLYPH_REGIONS[name]
        # patch H_ axis: for these directions H_ = d0 x Z points to the character's LEFT? flip so that u increases to the viewer's right
        uvs = []
        for j in range(3):
            for i in range(3):
                uvs.append((((x0 + (x1 - x0) * (i / 2)) * 170 / 512), 1.0 - (y0 + (y1 - y0) * (j / 2)) * 256 / 512))
        V, F, _ = grid_surf(pts, False, False)
        mb.add(f"decal_{name}", V, F, uvs, Hd, mat=M_EMOTE, ref=HC)
    glyph_quad("top", (0.0, -math.cos(0.74), math.sin(0.74)), 0.64, 0.42)
    glyph_quad("left", (-math.sin(0.84), -math.cos(0.84), -0.10), 0.40, 0.58)
    glyph_quad("right", (math.sin(0.84), -math.cos(0.84), -0.10), 0.40, 0.58)
    mb.xf = None
    return mb
