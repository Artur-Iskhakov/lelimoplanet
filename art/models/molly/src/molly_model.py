"""Molly v1: procedural geometry (numpy only). build(lod, pose) -> (body MB, goggles MB). Topology is identical for every pose of a LOD
(required for morph targets). Z up, character faces -Y, character LEFT = +X. Height 2.75 = 1.05 x Finn (2.6), about 5.2 heads.
Canon: round4/03_molly_turn_v2.jpg + 03_molly_A-from-reference.jpg: long blonde hair, two braids, navy headband with bow, safety goggles on the
head (separate mesh), navy polo + pleated skirt + leggings, white lab coat, star badge (emissive), closed navy shoes with white straps.
"""
import math
import numpy as np
from molly_lib import *
from molly_atlas import cell_uv, cell_uv_box

M_BODY, M_GLASS, M_GLOW = 0, 1, 2

HIP_Z, KNEE_Z, ANKLE_Z, LEGX = 0.98, 0.58, 0.17, 0.105
ARM_J = np.array([0.27, 0.0, 1.94])
ARM_D = np.array([math.sin(math.radians(24)), 0, -math.cos(math.radians(24))])
UA, LA, HL = 0.36, 0.34, 0.34
BONES = {
    "Root": ((0, 0, 0), (0, 0, 0.12), None),
    "Hips": ((0, 0, HIP_Z), (0, 0, 1.20), "Root"),
    "Abdomen": ((0, 0, 1.20), (0, 0, 1.50), "Hips"),
    "Torso": ((0, 0, 1.50), (0, 0, 2.00), "Abdomen"),
    "Neck": ((0, 0, 2.00), (0, 0, 2.13), "Torso"),
    "Head": ((0, 0, 2.13), (0, 0, 2.75), "Neck"),
}
for s, sn in ((1, "L"), (-1, "R")):
    J = ARM_J * np.array([s, 1, 1]); D = ARM_D * np.array([s, 1, 1])
    BONES[f"Shoulder.{sn}"] = ((s * 0.05, 0, 2.0), tuple(J), "Torso")
    BONES[f"UpperArm.{sn}"] = (tuple(J), tuple(J + D * UA), f"Shoulder.{sn}")
    BONES[f"LowerArm.{sn}"] = (tuple(J + D * UA), tuple(J + D * (UA + LA)), f"UpperArm.{sn}")
    BONES[f"Hand.{sn}"] = (tuple(J + D * (UA + LA)), tuple(J + D * (UA + LA + HL)), f"LowerArm.{sn}")
    BONES[f"UpperLeg.{sn}"] = ((s * LEGX, 0, HIP_Z), (s * LEGX, 0, KNEE_Z), "Hips")
    BONES[f"LowerLeg.{sn}"] = ((s * LEGX, 0, KNEE_Z), (s * LEGX, 0, ANKLE_Z), f"UpperLeg.{sn}")
    BONES[f"Foot.{sn}"] = ((s * LEGX, 0, ANKLE_Z), (s * LEGX, -0.36, 0.05), f"LowerLeg.{sn}")
CLIP_BONES = list(BONES)

# head
HC = np.array([0.0, 0.0, 2.40]); HR = np.array([0.250, 0.240, 0.265])
HAIR_C = np.array([0.0, 0.018, 2.415]); HAIR_R = np.array([0.274, 0.268, 0.292])
EYE_RX, EYE_RZ, EYE_X, EYE_DZ = 0.074, 0.090, 0.108, -0.012

NEUTRAL = dict(eye_s=1.0, pupil_s=1.0, look=(0.0, 0.0), lid_a=30.0, lid_tilt=0.0, lid_low=20.0,
               brow=(0.0, 0.0, 0.0, 0.0), mouth=(0.062, -0.150, 0.016, 0.014, 1.0, 0.0))
POSES = {   # brow = (inner dz, outer dz, arch, x shift)  | mouth = (half width, z0, corner lift, open h, shape p, x shift)
    "happy":      dict(NEUTRAL, lid_a=36, lid_low=28, brow=(0.012, 0.016, 0.006, 0), mouth=(0.082, -0.148, 0.034, 0.030, 0.9, 0.0)),
    "laugh":      dict(NEUTRAL, pupil_s=0.9, lid_a=60, lid_low=40, brow=(0.022, 0.022, 0.008, 0), mouth=(0.098, -0.140, 0.046, 0.082, 0.7, 0.0)),
    "surprised":  dict(NEUTRAL, eye_s=1.14, pupil_s=0.8, lid_a=6, lid_low=8, brow=(0.036, 0.036, 0.012, 0), mouth=(0.040, -0.165, 0.0, 0.080, 0.5, 0.0)),
    "thinking":   dict(NEUTRAL, look=(-0.50, 0.60), lid_a=30, lid_low=20, brow=(0.045, 0.002, 0.008, 0), mouth=(0.040, -0.150, 0.0, 0.016, 0.8, 0.045)),
    "sad":        dict(NEUTRAL, look=(0.0, -0.35), lid_a=40, lid_low=20, lid_tilt=-18, brow=(0.050, -0.022, 0.0, 0), mouth=(0.060, -0.158, -0.032, 0.014, 1.0, 0.0)),
    "determined": dict(NEUTRAL, lid_a=42, lid_low=22, lid_tilt=24, brow=(-0.034, 0.030, -0.004, 0), mouth=(0.070, -0.150, -0.006, 0.010, 1.0, 0.0)),
    "blink":      dict(NEUTRAL, pupil_s=0.02, lid_a=96, lid_low=60),
    "mouth_open": dict(NEUTRAL, mouth=(0.062, -0.150, 0.016, 0.070, 0.8, 0.0)),
}
EMOTION_ORDER = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]

# coat (also the body block): z, half width, half depth
TZ = np.array([0.80, 0.95, 1.20, 1.50, 1.75, 1.92, 2.02, 2.09])
TRX = np.array([0.290, 0.268, 0.228, 0.208, 0.218, 0.250, 0.205, 0.115])
TRY = np.array([0.205, 0.190, 0.166, 0.150, 0.146, 0.142, 0.122, 0.086])
trx = lambda z: float(np.interp(z, TZ, TRX))
tryy = lambda z: float(np.interp(z, TZ, TRY))


def tfront(x, z):
    q = max(0.03, 1 - (x / trx(z)) ** 2)
    return -tryy(z) * math.sqrt(q)


def w_torso(z):
    if z < 0.95: return {"Hips": 1.0}
    if z < 1.25: return blend("Hips", "Abdomen", (z - 0.95) / 0.30)
    if z < 1.55: return blend("Abdomen", "Torso", (z - 1.25) / 0.30)
    if z < 2.02: return {"Torso": 1.0}
    return blend("Torso", "Neck", (z - 2.02) / 0.10)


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


def w_hair(z):
    if z > 2.12: return {"Head": 1.0}
    if z > 1.95: return blend("Torso", "Head", (z - 1.95) / 0.17)
    return {"Torso": 1.0}


def star_mesh(c, ro, ri, th):
    """5-point star plate in the XZ plane facing -Y, centre c, thickness th (towards +Y)."""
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
    P = dict(NEUTRAL, **(pose or {}))
    mb = MB()
    hi = lod == 0
    U = cell_uv
    Hd = {"Head": 1.0}

    def add_ell(name, c, r, cell, w, e=1.0, e2=None, rot=None, nu=10, nv=6, mat=M_BODY, **kw):
        V, F, _ = ellipsoid(c, r, e, e2, rot, nu, nv)
        mb.add(name, V, F, U(cell) if isinstance(cell, str) else cell, w, mat, **kw)

    # ------------------------------------------------------------ coat + body block
    zs = [float(z) for z in TZ]
    V, F, s = tube([(0, 0, z) for z in zs], [(trx(z), tryy(z)) for z in zs], 20 if hi else 8, caps=(0, 1), clen=(0.4, 0.5))
    mb.add("coat", V, F, U("coat"), lambda i, p: w_torso(p[2]), ref=np.array([0, 0, 1.5]))
    V, F, _ = torus((0, 0, 0.805), trx(0.805) - 0.004, tryy(0.805) - 0.004, 0.014, nu=20 if hi else 10, nv=4)
    mb.add("hem", V, F, U("coat_dk"), lambda i, p: w_torso(p[2]))
    # neck
    V, F, _ = tube([(0, 0.0, z) for z in (1.98, 2.08, 2.20)], [0.072, 0.066, 0.064], 10 if hi else 6, caps=(0, 0))
    mb.add("neck", V, F, U("skin"), "Neck", ref=np.array([0, 0, 2.08]))
    # polo collar (navy) + front panel (polo + pleated skirt) proud of the coat
    V, F, _ = torus((0, -0.004, 2.03), 0.118, 0.108, 0.026, nu=18 if hi else 10, nv=5 if hi else 4)
    mb.add("collar", V, F, U("navy"), lambda i, p: w_torso(p[2]))
    zt, zb_ = 2.00, 0.86
    PL = 7

    def wp(z):
        return float(np.interp(z, [0.86, 1.3, 1.6, 2.0], [0.205, 0.140, 0.108, 0.080]))

    def panel(u, v):
        z = zt + (zb_ - zt) * v
        x = wp(z) * (2 * u - 1)
        pleat = 0.0
        if z < 1.32:
            pleat = 0.009 * (0.5 + 0.5 * math.cos(2 * math.pi * PL * (u))) * min(1, (1.32 - z) / 0.2)
        return np.array([x, tfront(x, z) - 0.013 - pleat, z])
    V, F, _ = fn_surf(panel, 28 if hi else 14, 10 if hi else 6, wrap_u=False)
    mb.add("polo_skirt", V, F, U("navy"), lambda i, p: w_torso(p[2]), ref=np.array([0, 0.5, 1.4]))
    # lapels (white strips along the panel edge)
    for s_ in (1, -1):
        pts = [np.array([s_ * (wp(z) + 0.012), tfront(s_ * (wp(z) + 0.012), z) - 0.016, z]) for z in (2.04, 1.85, 1.65, 1.45, 1.25, 1.05, 0.88)]
        V, F, _ = tube(pts, [0.017, 0.019, 0.019, 0.019, 0.02, 0.02, 0.02], 6 if hi else 4, caps=(1, 1))
        mb.add(f"lapel{s_}", V, F, U("coat"), lambda i, p: w_torso(p[2]))
    # crest emblem (no letters) on the polo, viewer's right = character's left (+X)
    ez_ = 1.80; ex_ = 0.062
    ey_ = tfront(ex_, ez_) - 0.019
    V, F, _ = torus((ex_, ey_, ez_), 0.030, 0.030, 0.0065, rot=frame_z((0, -1, 0)), nu=14 if hi else 8, nv=4)
    mb.add("emblem_ring", V, F, U("gold"), "Torso")
    add_ell("emblem_disc", (ex_, ey_ - 0.001, ez_), (0.026, 0.026, 0.005), "navy_lt", "Torso", e=0.9, rot=frame_z((0, -1, 0)), nu=10 if hi else 6, nv=3)
    if hi:
        add_ell("emblem_dot", (ex_, ey_ - 0.006, ez_), (0.011, 0.011, 0.004), "gold", "Torso", e=0.9, rot=frame_z((0, -1, 0)), nu=8, nv=3)
    # star badge (emissive) on the coat lapel, viewer's left = character's right (-X)
    sx, sz = -0.128, 1.80
    V, F = star_mesh(np.array([sx, tfront(sx, sz) - 0.020, sz]), 0.052, 0.024, 0.014)
    mb.add("star", V, F, U("star"), "Torso", mat=M_GLOW, ref=np.array([sx, tfront(sx, sz) + 0.1, sz]))
    # coat pockets
    if hi:
        for s_ in (1, -1):
            px, pz = s_ * 0.150, 1.07
            add_ell(f"pocket{s_}", (px, tfront(px, pz) - 0.004, pz), (0.068, 0.014, 0.075), "coat_dk", lambda i, p: w_torso(p[2]), e=0.55, nu=10, nv=4)

    # ------------------------------------------------------------ arms: coat sleeves, rolled cuffs, hands
    for s_, sn in ((1, "L"), (-1, "R")):
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ks = [-0.02, 0.10, 0.22, 0.36, 0.50, 0.60]
        rad = [0.088, 0.083, 0.078, 0.074, 0.070, 0.069]
        V, F, _ = tube([J + D * k for k in ks], rad, 12 if hi else 6, caps=(2 if hi else 1, 0))
        mb.add(f"sleeve{sn}", V, F, U("coat"), lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn), ref=J + D * 0.3)
        V, F, _ = torus(J + D * 0.60, 0.082, 0.082, 0.026, rot=frame_z(D), nu=12 if hi else 8, nv=4)
        mb.add(f"rollcuff{sn}", V, F, U("coat_dk"), f"LowerArm.{sn}")
        V, F, _ = torus(J + D * 0.655, 0.062, 0.062, 0.022, rot=frame_z(D), nu=12 if hi else 8, nv=4)
        mb.add(f"knitcuff{sn}", V, F, U("navy"), f"LowerArm.{sn}")
        Rf = frame_z(D, up=(1, 0, 0))
        wrist = J + D * 0.70
        hw = f"Hand.{sn}"
        side = Rf[:, 0]
        add_ell(f"palm{sn}", wrist + D * 0.062, (0.068, 0.040, 0.078), "skin", hw, rot=Rf, nu=12 if hi else 7, nv=7 if hi else 4)
        if hi:
            lens = [0.115, 0.145, 0.138, 0.108]
            offs = [-0.045, -0.015, 0.015, 0.045]
            for fi in range(4):
                base = wrist + D * 0.125 + side * offs[fi]
                mid = base + D * lens[fi] * 0.55 + np.array([s_ * -0.012, 0, 0])
                tip = base + D * lens[fi] * 0.98 + np.array([s_ * -0.034, 0, 0.0])
                V, F, _ = tube([base, mid, tip], [0.025, 0.024, 0.021], 6, caps=(0, 1))
                mb.add(f"finger{sn}{fi}", V, F, U("skin"), hw)
            tb = wrist + D * 0.05 + np.array([s_ * -0.02, -0.048, 0.0])
            td = unit(D * 0.8 + np.array([s_ * -0.12, -0.55, 0.0]))
            V, F, _ = tube([tb, tb + td * 0.06, tb + td * 0.12], [0.030, 0.028, 0.025], 6, caps=(0, 1))
            mb.add(f"thumb{sn}", V, F, U("skin"), hw)
        else:
            add_ell(f"mitt{sn}", wrist + D * 0.19, (0.058, 0.032, 0.088), "skin", hw, rot=Rf, nu=7, nv=5)
            add_ell(f"thumb{sn}", wrist + D * 0.10 + np.array([s_ * -0.02, -0.05, 0]), (0.028, 0.028, 0.055), "skin", hw, rot=frame_z(unit(D + np.array([0, -0.5, 0]))), nu=6, nv=4)

    # ------------------------------------------------------------ legs: navy leggings, white socks, navy shoes with white straps
    for s_, sn in ((1, "L"), (-1, "R")):
        x0 = s_ * LEGX
        zl = [1.04, 0.95, 0.85, 0.72, 0.58, 0.44, 0.32, 0.22]
        rl = [0.100, 0.097, 0.092, 0.085, 0.077, 0.069, 0.063, 0.060]
        sel = list(range(len(zl))) if hi else [0, 2, 4, 6, 7]
        V, F, _ = tube([(x0, 0, zl[k]) for k in sel], [rl[k] for k in sel], 12 if hi else 6, caps=(0, 0))
        mb.add(f"leg{sn}", V, F, U("navy"), lambda i, p, sn=sn: w_leg(float(p[2]), sn), ref=np.array([x0, 0, 0.7]))
        V, F, _ = tube([(x0, 0, z) for z in (0.31, 0.24, 0.16)], [0.068, 0.067, 0.070], 10 if hi else 6, caps=(0, 0))
        mb.add(f"sock{sn}", V, F, U("sock"), lambda i, p, sn=sn: w_leg(float(p[2]), sn), ref=np.array([x0, 0, 0.24]))
        fw = f"Foot.{sn}"
        A = np.array([x0, 0, ANKLE_Z])
        yaw = s_ * 6.0
        Rz = rotmat((0, 0, yaw))
        add_ell(f"shoe{sn}", A + Rz @ np.array([0, -0.115, -0.060]), (0.100, 0.215, 0.082), "shoe", fw, e=0.78, rot=Rz, nu=14 if hi else 8, nv=8 if hi else 5)
        add_ell(f"sole{sn}", A + Rz @ np.array([0, -0.120, -0.147]), (0.106, 0.228, 0.024), "sole", fw, e=0.7, rot=Rz, nu=14 if hi else 8, nv=4 if hi else 3)
        if hi:
            for k, yy in enumerate((-0.06, -0.14)):
                add_ell(f"strap{sn}{k}", A + Rz @ np.array([0, yy, 0.012 + 0.002 * k]), (0.084, 0.017, 0.016), "sole", fw, e=0.7, rot=Rz, nu=8, nv=4)
        else:
            add_ell(f"strap{sn}", A + Rz @ np.array([0, -0.10, 0.014]), (0.084, 0.030, 0.016), "sole", fw, e=0.7, rot=Rz, nu=7, nv=3)

    # ------------------------------------------------------------ head
    Cx, Cy, Cz = HC; Rx_, Ry_, Rz_ = HR

    def face_y(x, z):
        zr = z - Cz
        q = max(0.02, 1 - (x / Rx_) ** 2 - (zr / Rz_) ** 2)
        return Cy - Ry_ * math.sqrt(q)
    add_ell("head", HC, HR, "skin", Hd, e=1.0, nu=22 if hi else 10, nv=14 if hi else 7)
    for s_ in (1, -1):
        add_ell(f"ear{s_}", (s_ * 0.243, 0.01, Cz - 0.02), (0.020, 0.034, 0.047), "skin", Hd, nu=8 if hi else 6, nv=5 if hi else 4)
        add_ell(f"blush{s_}", (s_ * 0.150, face_y(s_ * 0.150, Cz - 0.085) + 0.004, Cz - 0.085), (0.050, 0.010, 0.030), "blush", Hd,
                rot=frame_z((s_ * 0.3, -1, 0)), nu=10 if hi else 6, nv=4 if hi else 3)
    zn = Cz - 0.075
    add_ell("nose", (0, face_y(0, zn) - 0.004, zn), (0.020, 0.020, 0.018), "skin", Hd, nu=8, nv=5)

    ES = P["eye_s"]
    rx = EYE_RX * ES; rz = EYE_RZ * ES; kz = rz / rx
    ez = Cz + EYE_DZ
    for s_ in (1, -1):
        ex = s_ * EYE_X
        E = np.array([ex, face_y(ex, ez) + 0.016, ez])
        dep = 0.040 * ES
        Uax = unit((s_ * 0.05, 0.0, 1.0)); g0 = unit((s_ * 0.08, -1.0, 0.0))
        lk = np.array([P["look"][0], 0.0, P["look"][1]]) * 0.5
        g = unit(g0 + lk)

        Rl = frame_z(Uax)          # local axes of the eyeball: x (depth), y (side), z (up)

        def on_eye(d, k=0.985, E=E, Rl=Rl, dep=dep):
            q = Rl.T @ d
            return E + d * k / math.sqrt((q[0] / dep) ** 2 + (q[1] / rx) ** 2 + (q[2] / rz) ** 2)
        add_ell(f"eye{s_}", E, (dep, rx, rz), "sclera", Hd, rot=Rl, nu=14 if hi else 8, nv=8 if hi else 6)
        ps = P["pupil_s"]
        irr = 0.058 * ES
        add_ell(f"iris{s_}", on_eye(g, 0.99), (irr, irr, 0.012), "iris", Hd, rot=frame_z(g), nu=14 if hi else 8, nv=4 if hi else 3)
        add_ell(f"pupil{s_}", on_eye(g, 1.0) + g * 0.002, (0.034 * ps * ES, 0.034 * ps * ES, 0.010), "pupil", Hd, rot=frame_z(g), nu=10 if hi else 6, nv=3)
        if hi:
            gd = unit(g + np.array([0.22, 0, 0.32]))
            gk = min(1.0, ps * 2.2)
            add_ell(f"glint{s_}", on_eye(gd, 1.0) + gd * 0.004, (0.016 * ES * gk, 0.016 * ES * gk, 0.006 * gk), "glint", Hd, rot=frame_z(gd), nu=8, nv=3)
            Fax = unit(g0 - Uax * np.dot(g0, Uax)); Sax = unit(np.cross(Uax, Fax))
            if Sax[0] * s_ < 0: Sax = -Sax
            rl = rx * 1.10

            def lid_pt(pole, a, b, rr, E=E, Fax=Fax, Sax=Sax, Uax=Uax, Rl=Rl, dep=dep):
                o = rr * (math.sin(a) * math.cos(b) * Fax + math.sin(a) * math.sin(b) * Sax + math.cos(a) * pole)
                q = Rl.T @ o
                return E + Rl @ np.array([q[0] * dep / rx, q[1], q[2] * kz])
            ab_up = lambda b: math.radians(max(3.0, P["lid_a"] - P["lid_tilt"] * math.sin(b)))
            ab_lo = lambda b: math.radians(max(3.0, P["lid_low"]))
            for nm, pole, ab, rimcell in (("lidU", Uax, ab_up, "lash"), ("lidL", -Uax, ab_lo, "skin")):
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lid_pt(pole, ab(2 * math.pi * u) * v, 2 * math.pi * u, rl), 12, 3)
                mb.add(f"{nm}{s_}", V, F, U("skin"), Hd, ref=E)
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lerp(lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, rl),
                                                                       lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, rx * 0.985), v), 12, 1)
                mb.add(f"{nm}rim{s_}", V, F, U(rimcell), Hd, ref=E)
        # brows
        bi, bo, arch, bx = P["brow"]
        zb0 = ez + EYE_RZ * 1.32
        xs_ = [ex - s_ * 0.052 + bx * s_, ex + bx * s_, ex + s_ * 0.058 + bx * s_]
        zs_ = [zb0 + bi, zb0 + arch + (bi + bo) * 0.5, zb0 + bo]
        pts = [np.array([x, face_y(x, z) - 0.008, z]) for x, z in zip(xs_, zs_)]
        V, F, _ = tube(pts, [0.0145, 0.0155, 0.0125], 6 if hi else 4, caps=(1, 1))
        mb.add(f"brow{s_}", V, F, U("brow"), Hd)

    # mouth: lip rim + interior (morphs: width, corner lift, opening)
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
    V, F, _ = fn_surf(mouth_fn(Wd + 0.006, 0.0070, 0.0030), nm_u, nm_v, wrap_u=False)
    mb.add("lip", V, F, U("lip"), Hd, ref=np.array([0, 1.0, Cz]))
    V, F, uvp = fn_surf(mouth_fn(Wd, 0.0, 0.0055), nm_u, nm_v, wrap_u=False)
    mb.add("mouth", V, F, [U("mouth", float(v)) for (_, v) in uvp], Hd, ref=np.array([0, 1.0, Cz]))

    # ------------------------------------------------------------ hair (solid mass, no alpha cards), braids, headband + bow
    def huv(i, p):
        return cell_uv_box("hair", float(np.clip(p[0] / 0.6 + 0.5, 0, 1)), float(np.clip((2.72 - p[2]) / 0.9, 0, 1)))
    ang_pts = [0, 30, 55, 80, 110, 180]; phi_pts = [49, 62, 95, 113, 122, 128]

    def phi_b(th):
        a = abs((math.degrees(th) + 180) % 360 - 180)
        return math.radians(float(np.interp(a, ang_pts, phi_pts)))

    def hair_cap(u, v):
        th = 2 * math.pi * u
        phi = phi_b(th) * v
        d = np.array([math.sin(phi) * math.sin(th), -math.sin(phi) * math.cos(th), math.cos(phi)])
        return HAIR_C + HAIR_R * d
    V, F, _ = fn_surf(hair_cap, 26 if hi else 12, 8 if hi else 4)
    mb.add("hair_cap", V, F, huv, Hd, ref=HAIR_C)
    # long back hair (flattened tube) + side curtains beside the face
    bh_z = [2.46, 2.30, 2.10, 1.90, 1.72, 1.56, 1.47]
    bh_y = [0.080, 0.150, 0.172, 0.180, 0.182, 0.180, 0.172]
    bh_r = [(0.236, 0.15), (0.250, 0.11), (0.250, 0.085), (0.246, 0.075), (0.240, 0.072), (0.228, 0.070), (0.200, 0.064)]
    V, F, _ = tube([(0, y, z) for y, z in zip(bh_y, bh_z)], bh_r, 18 if hi else 8, caps=(0, 2 if hi else 1), up=(0, 1, 0))
    mb.add("hair_back", V, F, huv, lambda i, p: w_hair(p[2]), ref=np.array([0, 0.1, 2.0]))
    for s_ in (1, -1):
        pts = [np.array([s_ * x, y, z]) for x, y, z in ((0.262, -0.02, 2.40), (0.268, 0.00, 2.22), (0.268, 0.03, 2.06), (0.250, 0.06, 1.94), (0.230, 0.08, 1.86))]
        V, F, _ = tube(pts, [(0.032, 0.085), (0.036, 0.090), (0.038, 0.095), (0.034, 0.080), (0.020, 0.05)], 8 if hi else 4, caps=(1, 2 if hi else 1), up=(0, 1, 0))
        mb.add(f"hair_side{s_}", V, F, huv, lambda i, p: w_hair(p[2]), ref=np.array([s_ * 0.2, 0.05, 2.0]))
        # braid: bumpy tube from the temple down the chest, navy tie at the end
        bp = [np.array([s_ * x, y, z]) for x, y, z in ((0.250, -0.060, 2.26), (0.240, -0.100, 2.06), (0.200, -0.140, 1.88), (0.185, -0.152, 1.74),
                                                        (0.182, -0.154, 1.62), (0.180, -0.152, 1.52), (0.180, -0.150, 1.43))]
        br = [0.034, 0.042, 0.032, 0.043, 0.031, 0.042, 0.033] if hi else [0.036, 0.04, 0.04, 0.038, 0.034]
        sel = list(range(7)) if hi else [0, 2, 3, 5, 6]
        V, F, _ = tube([bp[k] for k in sel], br, 7 if hi else 4, caps=(1, 1), up=(1, 0, 0))
        mb.add(f"braid{s_}", V, F, huv, lambda i, p: w_hair(p[2]), ref=np.array([s_ * 0.2, -0.1, 1.7]))
        V, F, _ = torus(bp[-1] + np.array([0, 0, 0.012]), 0.034, 0.034, 0.012, nu=8 if hi else 6, nv=4)
        mb.add(f"tie{s_}", V, F, U("navy"), lambda i, p: w_hair(p[2]))
    # headband: arc from ear to ear over the top, lying on the hair cap
    hb = []
    for k in range(13):
        t = math.radians(-96 + 192 * k / 12)
        dd = unit(np.array([math.sin(t), -0.30, math.cos(t)]))
        hb.append(HAIR_C + HAIR_R * dd * 1.012)
    V, F, _ = tube(hb, [(0.012, 0.033)] * len(hb), 6 if hi else 4, caps=(1, 1), up=(0, -1, 0))
    mb.add("headband", V, F, U("navy"), Hd)
    bw = hb[9]   # bow on the character's left (+X)
    for s_, nm in ((1, "a"), (-1, "b")):
        add_ell(f"bow{nm}", bw + np.array([s_ * 0.050, -0.012, 0.030]), (0.058, 0.020, 0.036), "navy", Hd, e=0.9,
                rot=(0, s_ * 22, s_ * -10), nu=10 if hi else 6, nv=5 if hi else 4)
    add_ell("bow_knot", bw + np.array([0, -0.014, 0.034]), (0.024, 0.022, 0.024), "navy_lt", Hd, nu=8 if hi else 6, nv=5 if hi else 4)

    # ------------------------------------------------------------ goggles (separate mesh, one primitive: Molly_Glass, frame cells are opaque)
    gb = MB()
    gU = cell_uv

    def gadd(name, V, F, cell, **kw):
        gb.add(name, V, F, gU(cell), Hd, M_GLASS, **kw)
    nrm = unit(np.array([0, -0.60, 0.80]))
    Rg = frame_z(nrm, up=(0, 0, 1))
    gc = np.array([0, -0.172, 2.652])
    for s_ in (1, -1):
        cc = gc + np.array([s_ * 0.080, 0, 0])
        V, F, _ = torus(cc, 0.078, 0.056, 0.011, rot=Rg, nu=16 if hi else 10, nv=4)
        gadd(f"gframe{s_}", V, F, "frame")
        V, F, _ = ellipsoid(cc + nrm * 0.004, (0.077, 0.055, 0.007), 1.0, None, Rg, 14 if hi else 8, 4)
        gadd(f"glens{s_}", V, F, "lens")
    V, F, _ = tube([gc + np.array([-0.04, 0, 0.0]), gc, gc + np.array([0.04, 0, 0.0])], [0.010] * 3, 5, caps=(1, 1))
    gadd("gbridge", V, F, "frame")
    V, F, _ = torus(np.array([0, 0.022, 2.60]), 0.228, 0.226, 0.011, rot=(-10, 0, 0), nu=22 if hi else 12, nv=4)
    gadd("gstrap", V, F, "frame")
    return mb, gb
