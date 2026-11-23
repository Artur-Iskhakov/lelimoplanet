"""Finn the Frog: procedural geometry (numpy only). build(lod, pose) -> MB. Topology is identical for every pose of a LOD
(required for morph targets). Units: metres-ish, total height 2.0, Z up, character faces -Y, character LEFT = +X.
"""
import math
import numpy as np
from finn_lib import *
from finn_atlas import cell_uv, cell_uv_box, GLYPH_REGIONS

M_BODY, M_VISOR, M_EMOTE = 0, 1, 2
BONES = {  # name: (head, tail, parent)
    "Root": ((0, 0, 0), (0, 0, 0.10), None),
    "Hips": ((0, 0, 0.96), (0, 0, 1.06), "Root"),
    "Abdomen": ((0, 0, 1.06), (0, 0, 1.20), "Hips"),
    "Torso": ((0, 0, 1.20), (0, 0, 1.38), "Abdomen"),
    "Neck": ((0, 0, 1.38), (0, 0, 1.44), "Torso"),
    "Head": ((0, 0, 1.44), (0, 0, 2.00), "Neck"),
}
ARM_J = np.array([0.25, 0, 1.31])
ARM_D = np.array([math.sin(math.radians(20)), 0, -math.cos(math.radians(20))])
for s, sn in ((1, "L"), (-1, "R")):
    J = ARM_J * np.array([s, 1, 1]); D = ARM_D * np.array([s, 1, 1])
    BONES[f"Shoulder.{sn}"] = ((s * 0.05, 0, 1.34), tuple(J), "Torso")
    BONES[f"UpperArm.{sn}"] = (tuple(J), tuple(J + D * 0.2), f"Shoulder.{sn}")
    BONES[f"LowerArm.{sn}"] = (tuple(J + D * 0.2), tuple(J + D * 0.4), f"UpperArm.{sn}")
    BONES[f"Hand.{sn}"] = (tuple(J + D * 0.4), tuple(J + D * 0.58), f"LowerArm.{sn}")
    BONES[f"UpperLeg.{sn}"] = ((s * 0.094, 0, 0.96), (s * 0.094, 0, 0.50), "Hips")
    BONES[f"LowerLeg.{sn}"] = ((s * 0.094, 0, 0.50), (s * 0.094, 0, 0.13), f"UpperLeg.{sn}")
    BONES[f"Foot.{sn}"] = ((s * 0.094, 0, 0.13), (s * 0.094 + s * 0.035, -0.26, 0.03), f"LowerLeg.{sn}")

# ---------------- helmet / head constants ----------------
HC = np.array([0.0, 0.0, 1.69]); HR = np.array([0.375, 0.42, 0.31]); HT = 0.034; TAU = 0.12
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


# torso profile
TZ = np.array([0.94, 0.99, 1.06, 1.14, 1.22, 1.31, 1.37, 1.42])
TRX = np.array([0.140, 0.150, 0.125, 0.112, 0.15, 0.185, 0.14, 0.10])
TRY = np.array([0.085, 0.095, 0.085, 0.078, 0.092, 0.10, 0.085, 0.07])
trx = lambda z: float(np.interp(z, TZ, TRX))
tryy = lambda z: float(np.interp(z, TZ, TRY))


def w_torso(z):
    if z < 1.00: return blend("Hips", "Abdomen", (z - 0.96) / 0.08) if z > 0.96 else {"Hips": 1.0}
    if z < 1.12: return blend("Hips", "Abdomen", (z - 1.0) / 0.12)
    if z < 1.22: return blend("Abdomen", "Torso", (z - 1.12) / 0.10)
    if z < 1.36: return {"Torso": 1.0}
    return blend("Torso", "Neck", (z - 1.36) / 0.05)


def w_leg(z, sn):
    U, L, F = f"UpperLeg.{sn}", f"LowerLeg.{sn}", f"Foot.{sn}"
    if z > 1.0: return blend("Hips", U, (1.04 - z) / 0.08)
    if z > 0.57: return {U: 1.0}
    if z > 0.43: return blend(U, L, (0.57 - z) / 0.14)
    if z > 0.17: return {L: 1.0}
    return blend(L, F, (0.17 - z) / 0.08)


def w_arm(k, sn):
    S, U, L, H = "Torso", f"UpperArm.{sn}", f"LowerArm.{sn}", f"Hand.{sn}"
    if k < 0.04: return blend(S, U, k / 0.04)
    if k < 0.16: return {U: 1.0}
    if k < 0.24: return blend(U, L, (k - 0.16) / 0.08)
    if k < 0.36: return {L: 1.0}
    return blend(L, H, (k - 0.36) / 0.08)


def build(lod=0, pose=None):
    P = dict(NEUTRAL, **(pose or {}))
    mb = MB()
    hi = lod == 0
    U = cell_uv
    Hd = {"Head": 1.0}

    def add_ell(name, c, r, cell, w, e=1.0, e2=None, rot=None, nu=10, nv=6, mat=M_BODY, **kw):
        V, F, _ = ellipsoid(c, r, e, e2, rot, nu, nv)
        mb.add(name, V, F, U(cell) if isinstance(cell, str) else cell, w, mat, **kw)

    # ------------------------------------------------------------ torso
    zs = [0.94, 0.99, 1.06, 1.14, 1.22, 1.31, 1.37, 1.42]
    ns = 14 if hi else 8
    V, F, s = tube([(0, 0, z) for z in zs], [(trx(z), tryy(z)) for z in zs], ns, caps=(2 if hi else 1, 1), clen=(0.45, 0.6))
    mb.add("torso", V, F, U("suit"), lambda i, p: w_torso(p[2]))
    # collar ring (neck seal), green
    V, F, _ = torus((0, 0, 1.395), 0.118, 0.084, 0.021, nu=18 if hi else 10, nv=6 if hi else 4)
    mb.add("collar", V, F, U("accent"), "Neck")
    # chest unit, buttons, badge, zip
    add_ell("chest_unit", (0, -0.103, 1.285), (0.088, 0.02, 0.052), "seam", "Torso", e=0.5, nu=12 if hi else 8, nv=6 if hi else 4)
    add_ell("btn_bar", (-0.03, -0.121, 1.30), (0.042, 0.009, 0.013), "accent", "Torso", e=0.5, nu=8, nv=4)
    add_ell("btn_round", (0.052, -0.121, 1.30), (0.015, 0.01, 0.015), "accent", "Torso", e=0.8, nu=8, nv=4)
    if hi:
        add_ell("btn_small", (0.0, -0.121, 1.262), (0.036, 0.008, 0.008), "glove", "Torso", e=0.5, nu=8, nv=4)
    add_ell("badge", (0.115, -0.080, 1.29), (0.036, 0.012, 0.036), "badge", "Torso", e=0.6, nu=14 if hi else 8, nv=5 if hi else 3)
    add_ell("badge_dot", (0.115, -0.090, 1.285), (0.014, 0.007, 0.018), "accent", "Torso", e=0.9, nu=8, nv=4)
    zz = [1.245, 1.15, 1.05, 0.97]
    V, F, _ = tube([(0, -tryy(z) - 0.002, z) for z in zz], [0.0045] * len(zz), 4, caps=(0, 0))
    mb.add("zip", V, F, U("seam"), lambda i, p: w_torso(p[2]), orient=False)
    # hoses chest -> backpack (grey), both sides
    for s_ in (1, -1):
        pts, rr = [], []
        for a_deg, z in ((18, 1.236), (45, 1.19), (75, 1.20), (105, 1.245), (125, 1.26)):
            a = math.radians(a_deg)
            pts.append((s_ * (trx(z) + 0.013) * math.sin(a), -(tryy(z) + 0.013) * math.cos(a), z)); rr.append(0.0125)
        V, F, _ = tube(pts, rr, 6 if hi else 4, caps=(1, 1))
        mb.add(f"hose{s_}", V, F, U("glove"), lambda i, p: w_torso(p[2]))
    # backpack + green V
    add_ell("backpack", (0, 0.168, 1.235), (0.14, 0.075, 0.155), "suit", "Torso", e=0.45, nu=16 if hi else 10, nv=8 if hi else 5)
    yb = 0.168 + 0.075 - 0.004
    for sx, rz in ((1, -40), (-1, 40)):
        add_ell(f"vbar{sx}", (sx * 0.05, yb, 1.255), (0.056, 0.008, 0.016), "accent", "Torso", e=0.5, rot=(0, rz, 0), nu=8, nv=4)
    add_ell("vtop", (0, yb, 1.335), (0.04, 0.008, 0.012), "accent", "Torso", e=0.5, nu=8, nv=4)
    add_ell("vbot", (0, yb, 1.17), (0.03, 0.008, 0.012), "accent", "Torso", e=0.5, nu=8, nv=4)
    for s_ in (1, -1):
        add_ell(f"pack_pad{s_}", (s_ * 0.138, 0.205, 1.17), (0.012, 0.04, 0.032), "accent", "Torso", e=0.5, nu=8, nv=4)
        if hi:
            add_ell(f"pack_btn{s_}", (s_ * 0.143, 0.185, 1.30), (0.012, 0.022, 0.022), "glove", "Torso", e=0.6, rot=frame_z((s_, 0, 0)), nu=8, nv=4)

    # ------------------------------------------------------------ arms + hands
    for s_, sn in ((1, "L"), (-1, "R")):
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ks = [0.0, 0.1, 0.2, 0.3, 0.4]
        rad = [0.056, 0.049, 0.045, 0.042, 0.038]
        V, F, _ = tube([J + D * k for k in ks], rad, 10 if hi else 6, caps=(2 if hi else 1, 0))
        kk = lambda i, p, J=J, D=D: float(np.clip(np.dot(p - J, D), 0, 0.5))
        mb.add(f"arm{sn}", V, F, U("suit"), lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn))
        # shoulder pad
        add_ell(f"shoulder_pad{sn}", J + np.array([s_ * 0.012, 0, 0.035]), (0.066, 0.064, 0.05), "accent",
                {f"UpperArm.{sn}": 0.7, "Torso": 0.3}, e=0.62, nu=12 if hi else 8, nv=6 if hi else 4)
        # wrist cuffs (two rings), sealed glove
        for off in ((0.372, 0.40) if hi else (0.385,)):
            cpos = J + D * off
            V, F, _ = torus(cpos, 0.036, 0.036, 0.0125, rot=frame_z(D), nu=14 if hi else 8, nv=5 if hi else 4)
            mb.add(f"cuff{sn}{off}", V, F, U("accent"), f"LowerArm.{sn}")
        # glove: palm + fingers
        Rf = frame_z(D, up=(0, 1, 0))
        wrist = J + D * 0.405
        hw = f"Hand.{sn}"
        add_ell(f"palm{sn}", wrist + D * 0.032, (0.036, 0.022, 0.048), "glove", hw, rot=Rf, nu=10 if hi else 6, nv=6 if hi else 4)
        if hi:
            side = Rf[:, 0]
            lens = [0.10, 0.125, 0.12, 0.085]
            offs = [-0.028, -0.0095, 0.0095, 0.028]
            splay = [-12, -4, 4, 12]
            for fi in range(4):
                a = math.radians(splay[fi])
                dirf = unit(D * math.cos(a) + side * math.sin(a))
                dirf = unit(dirf + np.array([0, -0.10, 0]))      # fingers curl slightly forward
                base = wrist + D * 0.062 + side * offs[fi]
                tip = base + dirf * lens[fi]
                V, F, _ = tube([base, tip], [0.0145, 0.0130], 5, caps=(0, 1))
                mb.add(f"finger{sn}{fi}", V, F, U("glove"), hw)
                add_ell(f"pad{sn}{fi}", tip, (0.0170, 0.0170, 0.0155), "accent", hw, nu=6, nv=4)
        else:
            add_ell(f"mitt{sn}", wrist + D * 0.09, (0.032, 0.02, 0.06), "glove", hw, rot=Rf, nu=8, nv=5)
            add_ell(f"mittpad{sn}", wrist + D * 0.145, (0.028, 0.02, 0.02), "accent", hw, rot=Rf, nu=6, nv=4)

    # ------------------------------------------------------------ legs + boots
    for s_, sn in ((1, "L"), (-1, "R")):
        x0 = s_ * 0.094
        zl = [1.00, 0.86, 0.72, 0.58, 0.50, 0.40, 0.30, 0.20, 0.09]
        rl = [0.070, 0.066, 0.060, 0.052, 0.050, 0.054, 0.049, 0.038, 0.036]
        V, F, _ = tube([(x0, 0, z) for z in zl], [(r, r) for r in rl], 10 if hi else 6, caps=(0, 1))
        mb.add(f"leg{sn}", V, F, U("suit"), lambda i, p, sn=sn: w_leg(float(p[2]), sn))
        add_ell(f"knee{sn}", (x0, -0.052, 0.50), (0.058, 0.026, 0.066), "accent", lambda i, p, sn=sn: w_leg(float(p[2]), sn),
                e=0.55, nu=12 if hi else 8, nv=6 if hi else 4)
        for zr in ((0.150, 0.185) if hi else (0.17,)):
            V, F, _ = torus((x0, 0, zr), 0.037, 0.037, 0.0125, nu=14 if hi else 8, nv=5 if hi else 4)
            mb.add(f"ankle{sn}{zr}", V, F, U("accent"), f"LowerLeg.{sn}")
        # foot: sealed boot + 4 webbed toes
        yaw = s_ * 10.0
        Rz = rotmat((0, 0, yaw)); A = np.array([x0, 0, 0.14])
        fw = f"Foot.{sn}"
        add_ell(f"boot{sn}", A + Rz @ np.array([0, -0.065, -0.097]), (0.052, 0.12, 0.04), "suit", fw, e=0.8, rot=Rz,
                nu=12 if hi else 8, nv=7 if hi else 4)
        B = A + Rz @ np.array([0, -0.17, -0.115])
        angs = [-52, -18, 18, 52]; lens = [0.15, 0.21, 0.21, 0.15]
        tips = []
        for a_, l_ in zip(angs, lens):
            a = math.radians(a_)
            dv = Rz @ np.array([math.sin(a), -math.cos(a), 0.0])
            tips.append(B + dv * l_)
            V, F, _ = tube([B + dv * 0.02, B + dv * l_], [(0.0185, 0.0150)] * 2, 6 if hi else 4, caps=(0, 1), up=(0, 0, 1))
            mb.add(f"toe{sn}{a_}", V, F, U("accent"), fw)
            if hi:
                add_ell(f"toepad{sn}{a_}", B + dv * (l_ + 0.004), (0.0205, 0.0205, 0.0145), "accent", fw, nu=8, nv=4)
        # web: thin fan between toes
        outline = []
        for k in range(4):
            outline.append(B + (tips[k] - B) * 0.92)
            if k < 3:
                outline.append(B + ((tips[k] + tips[k + 1]) / 2 - B) * 0.72)
        for zoff, ref_dir in ((0.013, -1), (0.004, +1)):
            pts = np.zeros((3, len(outline), 3))
            for ci, o in enumerate(outline):
                for ri in range(3):
                    t = ri / 2.0
                    q = B + (o - B) * t
                    q[2] = zoff + 0.004 * 0
                    pts[ri, ci] = q
            V, F, _ = grid_surf(pts, wrap_u=False, wrap_v=False)
            mb.add(f"web{sn}{zoff}", V, F, U("throat"), fw, ref=np.array([x0, -0.3, zoff + ref_dir * 1.0]))

    # ------------------------------------------------------------ helmet shell, rim, inner
    nb = 32 if hi else 16
    na = 10 if hi else 6

    def outer(u, v, k=1.0, radii=None):
        b = 2 * math.pi * u; am = amax(b)
        return hpos(hdir(am + (math.pi - am) * v, b), radii, k)
    HRi = HR - HT
    V, F, _ = fn_surf(lambda u, v: outer(u, v), nb, na)
    mb.add("helmet", V, F, U("suit"), Hd, ref=HC)
    V, F, _ = fn_surf(lambda u, v: outer(u, v, 1.0, HRi), 16 if hi else 10, 6 if hi else 4)
    mb.add("helmet_inner", V, F, U("inner"), Hd, ref=HC, invert=True)

    def rimfn(u, v):
        return lerp(outer(u, 0.0), outer(u, 0.0, 1.0, HRi), v)
    V, F, _ = fn_surf(rimfn, nb, 1)
    mb.add("helmet_rim", V, F, U("seam"), Hd, ref=hpos(hdir(0, 0), None, 0.55), invert=True)
    # ear discs + inner buttons
    for s_ in (1, -1):
        add_ell(f"ear{s_}", (s_ * 0.364, -0.06, 1.70), (0.074, 0.074, 0.034), "accent", Hd, e=0.55, rot=frame_z((s_, 0, 0)), nu=14 if hi else 8, nv=5 if hi else 4)
        add_ell(f"ear_in{s_}", (s_ * 0.392, -0.06, 1.70), (0.046, 0.046, 0.014), "glove", Hd, e=0.7, rot=frame_z((s_, 0, 0)), nu=12 if hi else 8, nv=4)

    # ------------------------------------------------------------ head (opaque, inside the helmet), morphing face
    Cx, Cy, Cz = HEAD_C; Rx_, Ry_, Rz_ = HEAD_R

    def bump(x, zr):
        return 0.045 * math.exp(-((x / 0.13) ** 2 + ((zr - 0.015) / 0.085) ** 2))

    def face_y(x, z):
        zr = z - Cz
        q = max(0.02, 1 - (x / Rx_) ** 2 - (zr / Rz_) ** 2)
        return Cy - Ry_ * math.sqrt(q) - bump(x, zr)

    V, F, _ = ellipsoid(HEAD_C, HEAD_R, 1.0, None, None, 30 if hi else 14, 18 if hi else 8)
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
        add_ell(f"eye{s_}", E, (re, re, re), "eyewhite", Hd, nu=14 if hi else 8, nv=9 if hi else 6)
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
                      nb, 8 if hi else 5)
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
    V, F, _ = grid_surf(patch(unit((-0.55, -0.80, 0.35)), 0.34, 0.20, 2, 2, 0.008), False, False)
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
    glyph_quad("top", (0.0, -math.cos(0.70), math.sin(0.70)), 0.40, 0.27)
    glyph_quad("left", (-math.sin(0.86), -math.cos(0.86), -0.05), 0.24, 0.36)
    glyph_quad("right", (math.sin(0.86), -math.cos(0.86), -0.05), 0.24, 0.36)
    return mb
