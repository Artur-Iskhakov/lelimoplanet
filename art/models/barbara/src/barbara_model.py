"""Barbara the Bee v2: procedural geometry (numpy only). build(lod, pose) -> MB. Topology is identical for every pose of a LOD
(required for morph targets). Units: designed in "pre" units (helmet top 2.6), then everything is scaled by S = 0.8 so that Barbara is
0.8 x Finn (STYLE_LOCK Barbara). Z up, character faces -Y, character LEFT = +X. Reuses barbara_lib (= finn_lib) and the Finn shared-suit language.
Canon: round3/02_turn_barbara.jpg (round pear body, big helmet, 2 + 2 wings, antennae), sealed collars at antennae and wings.
"""
import math
import numpy as np
from barbara_lib import *
from barbara_atlas import cell_uv, cell_uv_box, GLYPH_REGIONS, FACE_BOX

M_BODY, M_VISOR, M_EMOTE = 0, 1, 2
S = 0.8
T_TOTAL = 2.6
_BP = {  # pre-scale bones: name: (head, tail, parent)
    "Root": ((0, 0, 0), (0, 0, 0.12), None),
    "Hips": ((0, 0, 0.66), (0, 0, 0.84), "Root"),
    "Abdomen": ((0, 0, 0.84), (0, 0, 1.12), "Hips"),
    "Torso": ((0, 0, 1.12), (0, 0, 1.50), "Abdomen"),
    "Neck": ((0, 0, 1.50), (0, 0, 1.66), "Torso"),
    "Head": ((0, 0, 1.66), (0, 0, 2.60), "Neck"),
}
ARM_J = np.array([0.33, 0, 1.46])
ARM_D = np.array([math.sin(math.radians(34)), 0, -math.cos(math.radians(34))])
UA, LA, HL = 0.27, 0.25, 0.22
LEGX, HIP_Z, KNEE_Z, ANKLE_Z = 0.22, 0.66, 0.36, 0.13
WING_ROOT = {1: np.array([0.25, 0.150, 1.46]), -1: np.array([-0.25, 0.150, 1.46])}
for s, sn in ((1, "L"), (-1, "R")):
    J = ARM_J * np.array([s, 1, 1]); D = ARM_D * np.array([s, 1, 1])
    _BP[f"Shoulder.{sn}"] = ((s * 0.08, 0, 1.50), tuple(J), "Torso")
    _BP[f"UpperArm.{sn}"] = (tuple(J), tuple(J + D * UA), f"Shoulder.{sn}")
    _BP[f"LowerArm.{sn}"] = (tuple(J + D * UA), tuple(J + D * (UA + LA)), f"UpperArm.{sn}")
    _BP[f"Hand.{sn}"] = (tuple(J + D * (UA + LA)), tuple(J + D * (UA + LA + HL)), f"LowerArm.{sn}")
    _BP[f"UpperLeg.{sn}"] = ((s * LEGX, 0, HIP_Z), (s * LEGX, 0, KNEE_Z), "Hips")
    _BP[f"LowerLeg.{sn}"] = ((s * LEGX, 0, KNEE_Z), (s * LEGX, 0, ANKLE_Z), f"UpperLeg.{sn}")
    _BP[f"Foot.{sn}"] = ((s * LEGX, 0, ANKLE_Z), (s * LEGX + s * 0.03, -0.40, 0.04), f"LowerLeg.{sn}")
    w = WING_ROOT[s]
    _BP[f"Wing.{sn}"] = (tuple(w), tuple(w + np.array([s * 0.10, 0.05, 0.06])), "Torso")
BONES = {n: (tuple(np.array(h) * S), tuple(np.array(t) * S), p) for n, (h, t, p) in _BP.items()}
CLIP_BONES = [n for n in BONES if not n.startswith("Wing.")]   # bones driven by the retargeted clips (wings: own flutter, see build script)

# ---------------- helmet / head constants (designed in the "old" frame, then scaled by FS and lifted: see build()) ----------------
HC = np.array([0.0, 0.0, 1.69]); HR = np.array([0.40, 0.40, 0.38]); HT = 0.034; TAU = 0.10
FS = 1.30; HC_NEW = np.array([0.0, 0.0, 2.10])
AX, AZ = 1.16, 1.02
BULGE = 0.11
HEAD_C = np.array([0.0, -0.03, 1.67]); HEAD_R = np.array([0.325, 0.315, 0.325])
EYE_RX, EYE_RZ = 0.150, 0.188

NEUTRAL = dict(eye_s=1.0, pupil_s=1.0, look=(0.0, 0.0), lid_a=32.0, lid_tilt=0.0, lid_low=4.0,
               mouth=(0.17, -0.175, 0.035, 0.05, 1.0, 0.0))
POSES = {
    "happy":      dict(NEUTRAL, lid_a=44, lid_low=20, mouth=(0.20, -0.175, 0.05, 0.08, 1.0, 0.0)),
    "laugh":      dict(NEUTRAL, pupil_s=0.6, lid_a=88, lid_low=52, mouth=(0.23, -0.15, 0.07, 0.11, 0.7, 0.0)),
    "surprised":  dict(NEUTRAL, eye_s=1.08, pupil_s=0.78, lid_a=6, lid_low=4, mouth=(0.085, -0.18, 0.0, 0.12, 0.5, 0.0)),
    "thinking":   dict(NEUTRAL, look=(0.42, 0.55), lid_a=34, mouth=(0.05, -0.18, 0.0, 0.05, 0.6, 0.08)),
    "sad":        dict(NEUTRAL, look=(0.0, -0.35), lid_a=58, lid_tilt=-24, mouth=(0.15, -0.17, -0.06, 0.02, 1.0, 0.0)),
    "determined": dict(NEUTRAL, lid_a=54, lid_tilt=30, mouth=(0.17, -0.18, -0.012, 0.03, 1.0, 0.0)),
    "blink":      dict(NEUTRAL, pupil_s=0.02, lid_a=100, lid_low=56),
    "mouth_open": dict(NEUTRAL, mouth=(0.17, -0.175, 0.035, 0.10, 0.8, 0.0)),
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
    d = np.asarray(d_local, float)
    alpha = math.acos(max(-1, min(1, -d[1])))
    beta = math.atan2(d[2], d[0])
    q = min(1.0, alpha / amax(beta))
    f = 1.0 + BULGE * (1 - q * q) + extra
    return HC + HR * (RT @ d) * f


def head_xf(V):
    return (np.asarray(V, float) - HC) * FS + HC_NEW


# pear torso profile (z, half width, half depth): round, widest low, no waist
TZ = np.array([0.54, 0.64, 0.84, 1.04, 1.24, 1.42, 1.56, 1.66, 1.70])
TRX = np.array([0.28, 0.46, 0.56, 0.54, 0.44, 0.34, 0.27, 0.21, 0.17])
TRY = np.array([0.22, 0.36, 0.42, 0.40, 0.34, 0.27, 0.21, 0.17, 0.14])
trx = lambda z: float(np.interp(z, TZ, TRX))
tryy = lambda z: float(np.interp(z, TZ, TRY))


def tfront(x, z):
    q = max(0.03, 1 - (x / trx(z)) ** 2)
    return -tryy(z) * math.sqrt(q)


def w_torso(z):
    if z < 0.66: return {"Hips": 1.0}
    if z < 0.84: return blend("Hips", "Abdomen", (z - 0.66) / 0.18)
    if z < 1.12: return blend("Abdomen", "Torso", (z - 0.84) / 0.28)
    if z < 1.52: return {"Torso": 1.0}
    return blend("Torso", "Neck", (z - 1.52) / 0.14)


def w_leg(z, sn):
    U, L, F = f"UpperLeg.{sn}", f"LowerLeg.{sn}", f"Foot.{sn}"
    if z > 0.84: return {"Hips": 1.0}
    if z > 0.66: return blend(U, "Hips", (z - 0.66) / 0.18)
    if z > 0.42: return {U: 1.0}
    if z > 0.30: return blend(U, L, (0.42 - z) / 0.12)
    if z > 0.20: return {L: 1.0}
    return blend(L, F, (0.20 - z) / 0.07)


def w_arm(k, sn):
    Sh, U, L, H = "Torso", f"UpperArm.{sn}", f"LowerArm.{sn}", f"Hand.{sn}"
    if k < 0.05: return blend(Sh, U, k / 0.05)
    if k < 0.17: return {U: 1.0}
    if k < 0.33: return blend(U, L, (k - 0.17) / 0.16)
    if k < 0.45: return {L: 1.0}
    return blend(L, H, (k - 0.45) / 0.12)


def wing_mesh(mb, name, root, L, length, width, sn, a_rows, trail, lead, ncol, cell="wing"):
    """flat angular wing in two layers (front and back) so a culled BLEND material shows from both sides. Rows run root -> tip,
    each row spans from the trailing to the leading edge (tables in units of `width`). Weighted to Wing.<sn>."""
    L = unit(L)
    A = unit(np.array([0, 0, 1.0]) - L * L[2])
    N = unit(np.cross(L, A))
    pts = np.zeros((len(a_rows), ncol, 3))
    for j, a in enumerate(a_rows):
        for i in range(ncol):
            pts[j, i] = root + L * length * a + A * width * (trail[j] + (lead[j] - trail[j]) * i / (ncol - 1))
    V, F, rc = grid_surf(pts, wrap_u=False, wrap_v=False)
    uvs = [cell_uv_box(cell, 0.02 + 0.96 * a_rows[j], 0.02 + 0.96 * (i / (ncol - 1)), 0, 0) for (j, i) in rc]
    ctr = root + L * length * 0.45
    w = {f"Wing.{sn}": 1.0}
    mb.add(f"{name}_a", V + N * 0.0015, F, uvs, w, M_VISOR, ref=ctr - N * 1.0)
    mb.add(f"{name}_b", V - N * 0.0015, F, uvs, w, M_VISOR, ref=ctr + N * 1.0)


def build(lod=0, pose=None):
    P = dict(NEUTRAL, **(pose or {}))
    mb = MB()
    hi = lod == 0
    U = cell_uv
    Hd = {"Head": 1.0}

    def add_ell(name, c, r, cell, w, e=1.0, e2=None, rot=None, nu=10, nv=6, mat=M_BODY, **kw):
        V, F, _ = ellipsoid(c, r, e, e2, rot, nu, nv)
        mb.add(name, V, F, U(cell) if isinstance(cell, str) else cell, w, mat, **kw)

    # ------------------------------------------------------------ torso (chubby pear)
    zs = [float(z) for z in TZ]
    V, F, s = tube([(0, 0, z) for z in zs], [(trx(z), tryy(z)) for z in zs], 18 if hi else 8, caps=(2 if hi else 1, 1), clen=(0.4, 0.5))
    mb.add("torso", V, F, U("suit"), lambda i, p: w_torso(p[2]))
    zc = 1.66
    V, F, _ = torus((0, 0, zc), 0.215, 0.185, 0.042, nu=18 if hi else 10, nv=5 if hi else 4)
    mb.add("collar", V, F, U("accent"), "Neck")
    # thick belt piping (+ a second ring over the pelvis), two big front pouches, two side pockets
    zb = 1.06
    V, F, _ = torus((0, 0, zb), trx(zb) + 0.008, tryy(zb) + 0.008, 0.042, nu=22 if hi else 12, nv=4)
    mb.add("belt", V, F, U("accent_dk"), lambda i, p: w_torso(p[2]))
    if hi:
        zh = 0.70
        V, F, _ = torus((0, 0, zh), trx(zh) + 0.006, tryy(zh) + 0.006, 0.034, nu=18, nv=4)
        mb.add("hipring", V, F, U("accent_dk"), lambda i, p: w_torso(p[2]))
    for s_ in (1, -1):
        px = s_ * 0.27; pz = 1.15
        py = tfront(px, pz) - 0.030
        add_ell(f"pouch{s_}", (px, py, pz), (0.140, 0.074, 0.112), "accent", "Abdomen", e=0.66, nu=12 if hi else 8, nv=6 if hi else 4)
        if hi:
            add_ell(f"flap{s_}", (px, py - 0.026, pz + 0.062), (0.142, 0.052, 0.040), "accent_dk", "Abdomen", e=0.6, nu=10, nv=3)
            add_ell(f"pbtn{s_}", (px, py - 0.064, pz + 0.030), (0.020, 0.012, 0.020), "glove", "Abdomen", e=0.8, nu=6, nv=4)
            sx = s_ * (trx(0.80) + 0.004)
            add_ell(f"side{s_}", (sx, -0.04, 0.80), (0.052, 0.125, 0.145), "accent", lambda i, p: w_torso(p[2]), e=0.62, nu=10, nv=5)
            add_ell(f"sideflap{s_}", (sx + s_ * 0.010, -0.04, 0.80 + 0.085), (0.056, 0.128, 0.040), "accent_dk", lambda i, p: w_torso(p[2]), e=0.6, nu=8, nv=3)
    # chest unit + yellow buttons + zip
    yu = tfront(0, 1.38)
    add_ell("chest_unit", (0, yu - 0.008, 1.38), (0.135, 0.036, 0.082), "seam", "Torso", e=0.6, nu=14 if hi else 8, nv=6 if hi else 4)
    add_ell("btn_bar", (-0.045, yu - 0.038, 1.405), (0.062, 0.013, 0.020), "accent", "Torso", e=0.6, nu=8, nv=4)
    add_ell("btn_round", (0.075, yu - 0.038, 1.405), (0.024, 0.015, 0.024), "accent", "Torso", e=0.85, nu=8, nv=4)
    if hi:
        add_ell("btn_small", (0.0, yu - 0.036, 1.345), (0.055, 0.011, 0.012), "glove", "Torso", e=0.6, nu=8, nv=4)
    zz = [1.28, 1.20, 1.00, 0.80]
    V, F, _ = tube([(0, tfront(0, z) - 0.002, z) for z in zz], [0.008] * len(zz), 4, caps=(0, 0))
    mb.add("zip", V, F, U("seam"), lambda i, p: w_torso(p[2]), orient=False)
    # backpack: white pack with the yellow stripe (vertical bar + lower bar)
    pcy = tryy(1.30) + 0.075
    add_ell("backpack", (0, pcy, 1.30), (0.175, 0.115, 0.255), "suit", "Torso", e=0.5, nu=14 if hi else 8, nv=7 if hi else 5)
    yb = pcy + 0.115 - 0.008
    add_ell("stripe_v", (0, yb, 1.36), (0.058, 0.013, 0.135), "accent", "Torso", e=0.5, nu=10, nv=5)
    add_ell("stripe_low", (0, yb, 1.08), (0.115, 0.013, 0.034), "accent_dk", "Torso", e=0.5, nu=10, nv=4)

    # ------------------------------------------------------------ wings: sealed collars on the suit back + 2 angular forewings + 2 hindwings
    for s_, sn in ((1, "L"), (-1, "R")):
        wr = WING_ROOT[s_]
        nrm = unit(np.array([wr[0] / trx(wr[2]) ** 2, wr[1] / tryy(wr[2]) ** 2, 0.0]))
        Rf = frame_z(nrm, up=(0, 0, 1))
        V, F, _ = torus(wr + nrm * 0.004, 0.088, 0.088, 0.030, rot=Rf, nu=12 if hi else 8, nv=4)
        mb.add(f"wing_collar{sn}", V, F, U("accent"), "Torso")
        V, F, _ = torus(wr + nrm * 0.024, 0.054, 0.054, 0.016, rot=Rf, nu=10 if hi else 6, nv=4)
        mb.add(f"wing_seal{sn}", V, F, U("glove"), "Torso")
        wing_mesh(mb, f"fore{sn}", wr + nrm * 0.02, (s_ * 0.78, 0.30, 0.55), 0.98, 0.64, sn,
                  [0, 0.22, 0.5, 0.72, 0.9, 1.0], [0, -0.50, -0.62, -0.45, -0.20, 0], [0, 0.22, 0.36, 0.34, 0.14, 0], 5 if hi else 3)
        wing_mesh(mb, f"hind{sn}", wr + nrm * 0.02 + np.array([0, 0, -0.03]), (s_ * 0.90, 0.40, -0.05), 0.66, 0.40, sn,
                  [0, 0.35, 0.7, 1.0], [0, -0.45, -0.40, 0], [0, 0.25, 0.30, 0], 4 if hi else 3)

    # ------------------------------------------------------------ arms + hands (chunky, large white gloves with grey fingers and a thumb)
    for s_, sn in ((1, "L"), (-1, "R")):
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ks = [0.0, 0.13, 0.26, 0.39, 0.52]
        rad = [0.125, 0.118, 0.112, 0.105, 0.096]
        V, F, _ = tube([J + D * k for k in ks], rad, 12 if hi else 6, caps=(2 if hi else 1, 0))
        mb.add(f"arm{sn}", V, F, U("suit"), lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn))
        add_ell(f"shoulder_pad{sn}", J + np.array([s_ * 0.03, 0, 0.065]), (0.135, 0.125, 0.115), "accent",
                {f"UpperArm.{sn}": 0.7, "Torso": 0.3}, e=0.74, nu=12 if hi else 6, nv=6 if hi else 4)
        for off in ((0.44, 0.50) if hi else (0.47,)):
            V, F, _ = torus(J + D * off, 0.108, 0.108, 0.036, rot=frame_z(D), nu=10 if hi else 8, nv=4)
            mb.add(f"cuff{sn}{off}", V, F, U("accent"), f"LowerArm.{sn}")
        Rf = frame_z(D, up=(0, 1, 0))
        wrist = J + D * 0.55
        hw = f"Hand.{sn}"
        add_ell(f"palm{sn}", wrist + D * 0.07, (0.115, 0.072, 0.122), "suit", hw, rot=Rf, nu=12 if hi else 6, nv=7 if hi else 4)
        inner = np.array([-s_, 0.0, 0.0]); inner = unit(inner - D * np.dot(inner, D))
        if hi:
            side = Rf[:, 0]
            lens = [0.12, 0.155, 0.15, 0.115]
            offs = [-0.068, -0.023, 0.023, 0.068]
            splay = [-10, -3, 3, 10]
            for fi in range(4):
                a = math.radians(splay[fi])
                dirf = unit(D * math.cos(a) + side * math.sin(a))
                base = wrist + D * 0.14 + side * offs[fi]
                mid = base + dirf * lens[fi] * 0.55 + np.array([0, -0.010, 0])
                tip = base + dirf * lens[fi] * 0.95 + np.array([0, -0.040, 0])
                V, F, _ = tube([base, mid, tip], [0.033, 0.032, 0.029], 5, caps=(0, 1))
                mb.add(f"finger{sn}{fi}", V, F, U("glove"), hw)
            tb = wrist + D * 0.07 + inner * 0.095 + np.array([0, -0.03, 0])
            td = unit(D * 0.55 + inner * 0.55 + np.array([0, -0.35, 0]))
            V, F, _ = tube([tb, tb + td * 0.065, tb + td * 0.13], [0.040, 0.037, 0.033], 5, caps=(0, 1))
            mb.add(f"thumb{sn}", V, F, U("glove"), hw)
        else:
            add_ell(f"mitt{sn}", wrist + D * 0.18, (0.085, 0.05, 0.10), "glove", hw, rot=Rf, nu=8, nv=5)
            add_ell(f"thumb{sn}", wrist + D * 0.09 + inner * 0.11 + np.array([0, -0.03, 0]), (0.04, 0.04, 0.06), "glove", hw, rot=frame_z(unit(D + inner)), nu=6, nv=4)

    # ------------------------------------------------------------ legs: short and thick, chunky boots
    for s_, sn in ((1, "L"), (-1, "R")):
        x0 = s_ * LEGX
        zl = [0.76, 0.70, 0.60, 0.50, 0.40, 0.30, 0.22, 0.15, 0.10]
        rl = [0.210, 0.205, 0.190, 0.175, 0.160, 0.150, 0.140, 0.132, 0.128]
        sel = list(range(len(zl))) if hi else [0, 2, 4, 6, 8]
        V, F, _ = tube([(x0, 0, zl[k]) for k in sel], [(rl[k], rl[k] * (1.08 if zl[k] > 0.6 else 1.0)) for k in sel], 12 if hi else 6, caps=(0, 1))
        mb.add(f"leg{sn}", V, F, U("suit"), lambda i, p, sn=sn: w_leg(float(p[2]), sn))
        add_ell(f"knee{sn}", (x0, -0.165, KNEE_Z), (0.135, 0.062, 0.140), "accent", lambda i, p, sn=sn: w_leg(float(p[2]), sn),
                e=0.68, nu=12 if hi else 8, nv=6 if hi else 4)
        V, F, _ = torus((x0, 0, 0.215), 0.138, 0.138, 0.036, nu=12 if hi else 8, nv=4)
        mb.add(f"ankle{sn}", V, F, U("accent"), f"LowerLeg.{sn}")
        yaw = s_ * 8.0
        Rz = rotmat((0, 0, yaw)); A = np.array([x0, 0, ANKLE_Z])
        fw = f"Foot.{sn}"
        add_ell(f"boot{sn}", A + Rz @ np.array([0, -0.10, -0.030]), (0.155, 0.245, 0.100), "suit", fw, e=0.8, rot=Rz,
                nu=14 if hi else 8, nv=8 if hi else 5)
        add_ell(f"sole{sn}", A + Rz @ np.array([0, -0.11, -0.112]), (0.163, 0.262, 0.032), "glove", fw, e=0.7, rot=Rz, nu=14 if hi else 8, nv=5 if hi else 3)
        add_ell(f"toecap{sn}", A + Rz @ np.array([0, -0.27, -0.065]), (0.135, 0.112, 0.088), "accent", fw, e=0.85, rot=Rz, nu=12 if hi else 8, nv=6 if hi else 4)

    # ------------------------------------------------------------ helmet group (old frame, scaled + lifted by head_xf)
    mb.xf = head_xf
    nb = 24 if hi else 14
    na = 8 if hi else 6

    def outer(u, v, k=1.0, radii=None):
        b = 2 * math.pi * u; am = amax(b); v = v ** 1.35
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
    # ear discs (yellow) + inner buttons
    for s_ in (1, -1):
        add_ell(f"ear{s_}", (s_ * 0.390, -0.06, 1.68), (0.118, 0.118, 0.044), "accent", Hd, e=0.62, rot=frame_z((s_, 0, 0)), nu=14 if hi else 8, nv=5 if hi else 4)
        add_ell(f"ear_in{s_}", (s_ * 0.428, -0.06, 1.68), (0.074, 0.074, 0.018), "glove", Hd, e=0.75, rot=frame_z((s_, 0, 0)), nu=12 if hi else 8, nv=4)
    # one raised seam ring around the back half of the helmet (stops at the visor)
    if hi:
        ring = []
        for k in range(15):
            th = math.radians(-15 + 210 * k / 14)
            el = math.radians(-6)
            ring.append(HC + HR * 1.004 * np.array([math.cos(el) * math.cos(th), math.cos(el) * math.sin(th), math.sin(el)]))
        V, F, _ = tube(ring, [(0.0065, 0.013)] * len(ring), 4, caps=(1, 1), up=(0, 0, 1))
        mb.add("seam_h", V, F, U("seam"), Hd)
    # antennae: each leaves the helmet shell through a visible sealed collar (yellow rim + grey seal ring); thick, matte, mottled, rounded tip
    for s_ in (1, -1):
        d = unit(np.array([s_ * 0.30, -0.18, 0.93]))
        B = HC + HR * (RT @ d)
        nrm = unit((RT @ d) / HR)
        Rf = frame_z(nrm, up=(0, 1, 0))
        V, F, _ = torus(B + nrm * 0.004, 0.068, 0.068, 0.025, rot=Rf, nu=12 if hi else 8, nv=4)
        mb.add(f"ant_collar{s_}", V, F, U("accent"), Hd)
        V, F, _ = torus(B + nrm * 0.022, 0.044, 0.044, 0.014, rot=Rf, nu=10 if hi else 6, nv=4)
        mb.add(f"ant_seal{s_}", V, F, U("glove"), Hd)
        path = [B + np.array([s_ * (0.045 * t + 0.13 * t * t), -0.015 * t, 0.31 * t]) for t in (-0.05, 0.25, 0.5, 0.75, 1.0)]
        V, F, _ = tube(path, [0.036, 0.034, 0.035, 0.042, 0.060], 7 if hi else 5, caps=(0, 1))
        mb.add(f"antenna{s_}", V, F, lambda i, p: cell_uv_box("antenna", ((i * 53) % 97) / 97, ((i * 31) % 89) / 89, 0, 0), Hd)
        add_ell(f"ant_tip{s_}", path[-1] + np.array([s_ * 0.004, 0, 0.012]), (0.066, 0.066, 0.060), "antenna_tip", Hd, nu=8 if hi else 6, nv=5 if hi else 4)

    # ------------------------------------------------------------ head (fur, inside the helmet), morphing face
    Cx, Cy, Cz = HEAD_C; Rx_, Ry_, Rz_ = HEAD_R

    def bump(x, zr):   # round, soft muzzle
        return 0.050 * math.exp(-((x / 0.19) ** 2 + ((zr + 0.13) / 0.12) ** 2))

    def face_y(x, z):
        zr = z - Cz
        q = max(0.02, 1 - (x / Rx_) ** 2 - (zr / Rz_) ** 2)
        return Cy - Ry_ * math.sqrt(q) - bump(x, zr)

    V, F, _ = ellipsoid(HEAD_C, HEAD_R, 1.0, None, None, 22 if hi else 12, 14 if hi else 8)
    V = V.copy()
    for i, p in enumerate(V):
        if p[1] < Cy:
            V[i, 1] -= bump(p[0], p[2] - Cz)
    CzN = (Cz - HC[2]) * FS + HC_NEW[2]; RzN = Rz_ * FS; RxN = Rx_ * FS   # vertices reach the callback already transformed by head_xf
    FX0, FY0, FX1, FY1 = FACE_BOX

    def face_uv(i, p):   # planar front projection into the painted fur map (V stripe, muzzle, fuzz)
        fx = float(np.clip((p[0] + RxN) / (2 * RxN), 0, 1)); fy = float(np.clip((CzN + RzN - p[2]) / (2 * RzN), 0, 1))
        m = 6
        return ((FX0 + m + (FX1 - FX0 - 2 * m) * fx) / 1024.0, 1.0 - (FY0 + m + (FY1 - FY0 - 2 * m) * fy) / 1024.0)
    mb.add("head", V, F, face_uv, Hd, ref=HEAD_C)
    zn = Cz - 0.09
    add_ell("nose", (0, face_y(0, zn) + 0.004, zn), (0.056, 0.046, 0.040), "nose", Hd, e=0.85, nu=8, nv=5)
    # eyes: big tall ovals, near-black, glossy, with a white catch-light
    ES = P["eye_s"]; rx = EYE_RX * ES; rz = EYE_RZ * ES; kz = rz / rx
    for s_ in (1, -1):
        ex, ez = s_ * 0.175, Cz + 0.08
        E = np.array([ex, face_y(ex, ez) + 0.060, ez])
        Uax = unit((s_ * 0.15, 0.0, 1.0)); g0 = unit((s_ * 0.12, -1.0, 0.0))
        g = unit(g0 + np.array([P["look"][0], 0.0, P["look"][1]]) * 0.55)

        def on_eye(d, k=0.985):
            dz = float(np.dot(d, Uax)); dp = float(np.linalg.norm(d - dz * Uax))
            return E + d * k / math.sqrt((dp / rx) ** 2 + (dz / rz) ** 2)
        add_ell(f"eye{s_}", E, (rx, rx, rz), "eyewhite", Hd, rot=frame_z(Uax), nu=12 if hi else 8, nv=8 if hi else 6)
        ps = P["pupil_s"]
        add_ell(f"pupil{s_}", on_eye(g, 0.99), (0.075 * ps * ES, 0.075 * ps * ES, 0.020 * ps), "pupil", Hd, rot=frame_z(g), nu=10 if hi else 8, nv=5 if hi else 4)
        if hi:
            gd = unit(g + np.array([-0.26, 0, 0.34]))
            gk = min(1.0, ps * 3)
            add_ell(f"glint{s_}", on_eye(gd, 0.99), (0.040 * ES * gk, 0.040 * ES * gk, 0.014 * gk), "glint", Hd, rot=frame_z(gd), nu=8, nv=4)
            Fax = unit(g0 - Uax * np.dot(g0, Uax)); Sax = unit(np.cross(Uax, Fax))
            if Sax[0] * s_ < 0: Sax = -Sax
            rl = rx * 1.075

            def lid_pt(pole, a, b, rr):
                o = rr * (math.sin(a) * math.cos(b) * Fax + math.sin(a) * math.sin(b) * Sax + math.cos(a) * pole)
                return E + o + (kz - 1) * float(np.dot(o, Uax)) * Uax
            ab_up = lambda b: math.radians(max(3.0, P["lid_a"] - P["lid_tilt"] * math.sin(b)))
            ab_lo = lambda b: math.radians(max(3.0, P["lid_low"] + 0.0 * b))
            for nm, pole, ab in (("lidU", Uax, ab_up), ("lidL", -Uax, ab_lo)):
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lid_pt(pole, ab(2 * math.pi * u) * v, 2 * math.pi * u, rl), 12, 3)
                mb.add(f"{nm}{s_}", V, F, U("skin"), Hd, ref=E)
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lerp(lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, rl),
                                                                       lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, rx * 0.985), v), 12, 1)
                mb.add(f"{nm}rim{s_}", V, F, U("antenna_tip"), Hd, ref=E)
    # mouth (decal-like mesh on the face): lip rim + interior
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
    V, F, _ = fn_surf(mouth_fn(Wd + 0.009, 0.0085, 0.0030), nm_u, nm_v, wrap_u=False)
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
    V, F, _ = grid_surf(patch(unit((-0.50, -0.78, 0.38)), 0.60, 0.34, 2, 2, 0.008), False, False)
    uvh = []
    for j in range(3):
        for i in range(3):
            uvh.append(cell_uv_box("visor_hl", i / 2, j / 2, 0, 0))
    mb.add("visor_hl", V, F, [(a, b) for (a, b) in uvh], Hd, mat=M_VISOR, ref=HC)

    def glyph_quad(name, d0, wid, hgt):
        pts = patch(d0, wid, hgt, 2, 2, 0.011)
        x0, y0, x1, y1 = GLYPH_REGIONS[name]
        uvs = []
        for j in range(3):
            for i in range(3):
                uvs.append((((x0 + (x1 - x0) * (i / 2)) * 170 / 512), 1.0 - (y0 + (y1 - y0) * (j / 2)) * 256 / 512))
        V, F, _ = grid_surf(pts, False, False)
        mb.add(f"decal_{name}", V, F, uvs, Hd, mat=M_EMOTE, ref=HC)
    glyph_quad("top", (0.0, -math.cos(0.76), math.sin(0.76)), 0.82, 0.54)
    glyph_quad("left", (-math.sin(0.86), -math.cos(0.86), -0.10), 0.50, 0.72)
    glyph_quad("right", (math.sin(0.86), -math.cos(0.86), -0.10), 0.50, 0.72)
    mb.xf = None
    mb.v = [tuple(np.array(p) * S) for p in mb.v]
    return mb
