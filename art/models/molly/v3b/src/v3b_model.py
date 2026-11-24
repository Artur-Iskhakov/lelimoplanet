"""Molly v3b: MakeHuman CC0 child (head, hands, legs; decimated in skin_build.py) + procedural clothes, hair, eyes, goggles.
build(lod, pose) -> (body MB, goggles MB). Topology is identical for every pose of a LOD (needed for morph targets).
Z up, character faces -Y, character LEFT = +X, final height about 2.55 (skull top 2.50).
Face: skin from MakeHuman; eyeballs, lids, brows and the mouth overlay are procedural and conformed to the skin surface by ray casting.
"""
import math, os
import numpy as np
from molly_lib import *
import v3b_atlas as A

HERE = os.path.dirname(os.path.abspath(__file__))
SK = np.load(os.path.join(HERE, "..", "build", "skin_parts.npz"))
S = float(SK["S"])
M_BODY, M_GLASS, M_GLOW = 0, 1, 2

# ------------------------------------------------------------------ landmarks (final coordinates, measured on the decimated head)
EX, EZ = 0.064, 2.292         # eye centre x, z (left eye = +x)
RE = 0.037                   # eyeball radius
LM = dict(eye_x=EX, eye_z=EZ, chin_z=2.088, cheek_x=0.100, cheek_z=2.212, nostril_x=0.016, nostril_z=2.200, nose_z=2.217, lip_z=2.169, lip_w=0.044)

HIP_Z, KNEE_Z, ANKLE_Z = 1.14, 0.65, 0.17
ARM_J = np.array([0.314, -0.045, 1.77])
ARM_D = np.array([0.62, 0.0, -0.785]); ARM_D /= np.linalg.norm(ARM_D)
UA, LA, HL = 0.23, 0.23, 0.25
LEGX, LEGY = 0.135, -0.075
CY = -0.045

BONES = {
    "Root": ((0, CY, 0), (0, CY, 0.12), None),
    "Hips": ((0, CY, HIP_Z), (0, CY, 1.30), "Root"),
    "Abdomen": ((0, CY, 1.30), (0, CY, 1.52), "Hips"),
    "Torso": ((0, CY, 1.52), (0, CY, 1.90), "Abdomen"),
    "Neck": ((0, -0.02, 1.90), (0, -0.02, 2.02), "Torso"),
    "Head": ((0, -0.02, 2.02), (0, -0.04, 2.50), "Neck"),
}
for s, sn in ((1, "L"), (-1, "R")):
    J = ARM_J * np.array([s, 1, 1]); D = ARM_D * np.array([s, 1, 1])
    BONES[f"Shoulder.{sn}"] = ((s * 0.06, CY, 1.86), tuple(J), "Torso")
    BONES[f"UpperArm.{sn}"] = (tuple(J), tuple(J + D * UA), f"Shoulder.{sn}")
    BONES[f"LowerArm.{sn}"] = (tuple(J + D * UA), tuple(J + D * (UA + LA)), f"UpperArm.{sn}")
    BONES[f"Hand.{sn}"] = (tuple(J + D * (UA + LA)), tuple(J + D * (UA + LA + HL)), f"LowerArm.{sn}")
    BONES[f"UpperLeg.{sn}"] = ((s * LEGX, LEGY, HIP_Z), (s * LEGX, LEGY, KNEE_Z), "Hips")
    BONES[f"LowerLeg.{sn}"] = ((s * LEGX, LEGY, KNEE_Z), (s * LEGX, LEGY, ANKLE_Z), f"UpperLeg.{sn}")
    BONES[f"Foot.{sn}"] = ((s * LEGX, LEGY, ANKLE_Z), (s * LEGX, LEGY - 0.36, 0.05), f"LowerLeg.{sn}")
CLIP_BONES = list(BONES)

NEUTRAL = dict(eye_s=1.0, look=(0.0, 0.0), lid_a=62.0, lid_tilt=0.0, lid_low=56.0, brow=(0.0, 0.0, 0.006, 0.0),
               mouth=(0.044, 0.012, 0.0014, 1.0, 0.0, 0.0))     # half width, corner lift, open height, shape p, x shift, dz
POSES = {
    "happy":      dict(NEUTRAL, lid_a=70, lid_low=50, brow=(0.005, 0.008, 0.004, 0), mouth=(0.042, 0.013, 0.010, 0.9, 0.0, 0.0)),
    "laugh":      dict(NEUTRAL, lid_a=78, lid_low=42, brow=(0.012, 0.012, 0.004, 0), mouth=(0.050, 0.018, 0.034, 0.7, 0.0, -0.003)),
    "surprised":  dict(NEUTRAL, eye_s=1.08, lid_a=48, lid_low=66, brow=(0.020, 0.020, 0.007, 0), mouth=(0.019, 0.0, 0.032, 0.5, 0.0, -0.005)),
    "thinking":   dict(NEUTRAL, look=(-0.50, 0.60), lid_a=62, brow=(0.024, 0.0, 0.005, 0), mouth=(0.020, 0.0, 0.004, 0.8, 0.020, 0.0)),
    "sad":        dict(NEUTRAL, look=(0.0, -0.35), lid_a=72, lid_tilt=-14, brow=(0.026, -0.012, 0.0, 0), mouth=(0.030, -0.011, 0.004, 1.0, 0.0, -0.003)),
    "determined": dict(NEUTRAL, lid_a=72, lid_low=54, lid_tilt=20, brow=(-0.018, 0.012, -0.002, 0), mouth=(0.035, -0.003, 0.003, 1.0, 0.0, 0.0)),
    "blink":      dict(NEUTRAL, lid_a=106, lid_low=88),
    "mouth_open": dict(NEUTRAL, mouth=(0.034, 0.007, 0.028, 0.8, 0.0, -0.003)),
}
EMOTION_ORDER = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]

# coat / polo profile (final coordinates): z, half width, half depth
TZ = np.array([0.82, 1.18, 1.37, 1.52, 1.675, 1.79, 1.90, 1.97, 2.03, 2.08])
TRX = np.array([0.315, 0.30, 0.275, 0.25, 0.265, 0.31, 0.27, 0.195, 0.135, 0.115])
TRY = np.array([0.215, 0.20, 0.18, 0.165, 0.17, 0.165, 0.15, 0.13, 0.11, 0.10])
trx = lambda z: float(np.interp(z, TZ, TRX))
tryy = lambda z: float(np.interp(z, TZ, TRY))
gap_a = lambda z: math.radians(float(np.interp(z, [0.82, 1.3, 1.7, 2.0, 2.08], [34, 30, 28, 22, 15])))


def tfront(x, z, k=1.0):
    q = max(0.03, 1 - (x / (trx(z) * k)) ** 2)
    return CY - tryy(z) * k * math.sqrt(q)


def w_torso(z):
    if z < 1.18: return {"Hips": 1.0}
    if z < 1.40: return blend("Hips", "Abdomen", (z - 1.18) / 0.22)
    if z < 1.60: return blend("Abdomen", "Torso", (z - 1.40) / 0.20)
    if z < 2.00: return {"Torso": 1.0}
    return blend("Torso", "Neck", (z - 2.00) / 0.10)


def w_skirt(z, x):
    f = float(np.clip((1.14 - z) / 0.30, 0, 1)) * 0.55
    if f < 1e-3: return w_torso(z)
    wl = float(np.clip(0.5 + x / 0.24, 0, 1))
    d = {"Hips": 1 - f}
    if f * wl > 1e-3: d["UpperLeg.L"] = f * wl
    if f * (1 - wl) > 1e-3: d["UpperLeg.R"] = f * (1 - wl)
    return d


def w_leg(z, sn):
    U, L, F = f"UpperLeg.{sn}", f"LowerLeg.{sn}", f"Foot.{sn}"
    if z > 1.30: return {"Hips": 1.0}
    if z > 1.14: return blend(U, "Hips", (z - 1.14) / 0.16)
    if z > 0.78: return {U: 1.0}
    if z > 0.52: return blend(U, L, (0.78 - z) / 0.26)
    if z > 0.30: return {L: 1.0}
    return blend(L, F, (0.30 - z) / 0.14)


def w_leg_any(p):
    sn = "L" if p[0] >= 0 else "R"
    return w_leg(float(p[2]), sn)


def w_arm(k, sn):
    Sh, U, L, H = "Torso", f"UpperArm.{sn}", f"LowerArm.{sn}", f"Hand.{sn}"
    if k < 0.06: return blend(Sh, U, k / 0.06)
    if k < 0.16: return {U: 1.0}
    if k < 0.30: return blend(U, L, (k - 0.16) / 0.14)
    if k < 0.40: return {L: 1.0}
    return blend(L, H, (k - 0.40) / 0.10)


def w_head_skin(z):
    if z > 2.08: return {"Head": 1.0}
    if z > 1.96: return blend("Neck", "Head", (z - 1.96) / 0.12)
    return blend("Torso", "Neck", (z - 1.86) / 0.10)


def w_hair(z):
    if z > 2.26: return {"Head": 1.0}
    if z > 2.00: return blend("Torso", "Head", (z - 2.00) / 0.26)
    return {"Torso": 1.0}


# ------------------------------------------------------------------ surface helper: ray casts against the decimated head
class Surf:
    def __init__(self, V, F):
        self.V, self.F = V, F
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        self.a, self.e1, self.e2 = a, b - a, c - a
        self.n = np.cross(self.e1, self.e2)

    def hit(self, o, d):
        """all ray hits (t values) for one ray o + t d (Moller-Trumbore, vectorised over triangles)"""
        p = np.cross(d, self.e2)
        det = np.einsum("ij,ij->i", self.e1, p)
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1.0 / np.where(ok, det, 1), 0)
        tv = o - self.a
        u = np.einsum("ij,ij->i", tv, p) * inv
        q = np.cross(tv, self.e1)
        v = (q @ d) * inv
        t = np.einsum("ij,ij->i", self.e2, q) * inv
        m = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
        return t[m]

    def front_y(self, x, z):
        t = self.hit(np.array([x, -1.0, z]), np.array([0.0, 1.0, 0.0]))
        return (-1.0 + t.min()) if len(t) else -0.2

    def radial(self, c, d, tmax=1.0):
        t = self.hit(np.asarray(c, float), np.asarray(d, float))
        t = t[t < tmax]
        return t.max() if len(t) else None


def build(lod=0, pose=None):
    P = dict(NEUTRAL, **(pose or {}))
    mb = MB()
    hi = lod == 0
    U = A.uv_flat
    Hd = {"Head": 1.0}
    hv, hf = SK[f"lod{lod}_head_V"], SK[f"lod{lod}_head_F"]
    surf = Surf(*(SK["lod0_head_V"], SK["lod0_head_F"]))     # same reference surface for every LOD and pose

    def ADD(name, V, F, uv, w, mat=M_BODY, **kw):
        mb.add(name, V, F, uv, w, mat, **kw)

    def add_ell(name, c, r, cell, w, e=1.0, e2=None, rot=None, nu=10, nv=6, mat=M_BODY, **kw):
        V, F, _ = ellipsoid(c, r, e, e2, rot, nu, nv)
        ADD(name, V, F, U(cell) if isinstance(cell, str) else cell, w, mat, **kw)

    face_uv_p = lambda i, p: A.face_uv(p[0], p[2])

    # ============================================================ skin: head (MakeHuman), hands, legs
    ADD("head_skin", hv, [tuple(int(a) for a in f) for f in hf], face_uv_p, lambda i, p: w_head_skin(p[2]), orient=False)
    for s_, sn in ((1, "L"), (-1, "R")):
        V, F = SK[f"lod{lod}_hand{sn}_V"], SK[f"lod{lod}_hand{sn}_F"]
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ADD(f"hand{sn}", V, [tuple(int(a) for a in f) for f in F], U("skin"),
            lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn), orient=False)
    V, F = SK[f"lod{lod}_legs_V"], SK[f"lod{lod}_legs_F"]
    ADD("legs", V, [tuple(int(a) for a in f) for f in F], U("leg"), lambda i, p: w_leg_any(p), orient=False)

    # ============================================================ coat, polo, skirt
    zs0, zs1 = 0.82, 2.08

    def coat_fn(u, v):
        z = zs0 + (zs1 - zs0) * v
        g = gap_a(z)
        th = g + (2 * math.pi - 2 * g) * u
        return np.array([trx(z) * math.sin(th), CY - tryy(z) * math.cos(th), z])
    V, F, _ = fn_surf(coat_fn, 20 if hi else 12, 8 if hi else 5, wrap_u=False)
    ADD("coat", V, F, U("coat"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, CY, 1.5]))
    zr = [0.82, 1.20, 1.55, 1.85, 2.06] if hi else [0.82, 1.50, 2.06]
    for s_ in (1, -1):
        pts = [np.array([s_ * trx(z) * math.sin(gap_a(z)), CY - tryy(z) * math.cos(gap_a(z)), z]) for z in zr]
        V, F, _ = tube(pts, [0.016] * len(pts), 4 if hi else 3, caps=(1, 1))
        ADD(f"rim{s_}", V, F, U("coat"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, CY, 1.4]))

        def lap(u, v, s_=s_):
            z = 2.06 - 0.62 * v
            w_ = 0.20 * (1 - v) + 0.02
            th = gap_a(z) + u * w_
            return np.array([s_ * 1.02 * trx(z) * math.sin(th), CY - 1.02 * tryy(z) * math.cos(th), z])
        V, F, _ = fn_surf(lap, 2, 5 if hi else 3, wrap_u=False)
        ADD(f"lapel{s_}", V, F, U("coat_dk"), "Torso", ref=np.array([0, 0.3, 1.8]))
    hem_pts = []
    for k in range(9 if hi else 5):
        th = gap_a(0.82) + (2 * math.pi - 2 * gap_a(0.82)) * k / (8 if hi else 4)
        hem_pts.append(np.array([(trx(0.82) + 0.004) * math.sin(th), CY - (tryy(0.82) + 0.004) * math.cos(th), 0.825]))
    V, F, _ = tube(hem_pts, [0.019] * len(hem_pts), 4 if hi else 3, caps=(1, 1))
    ADD("hem", V, F, U("coat"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, CY, 0.9]))
    V, F, _ = torus((0, -0.012, 2.075), 0.128, 0.112, 0.026, nu=10 if hi else 7, nv=3)
    ADD("coat_collar", V, F, U("coat"), lambda i, p: w_torso(p[2]))
    # polo under the coat (visible in the opening) + collar + flaps + crest
    pz = [1.30, 1.52, 1.75, 1.95, 2.04]
    V, F, _ = tube([(0, CY, z) for z in pz], [(trx(z) * 0.93, tryy(z) * 0.93) for z in pz], 16 if hi else 8, caps=(0, 0))
    ADD("polo", V, F, U("navy"), lambda i, p: w_torso(p[2]), ref=np.array([0, CY, 1.6]))
    V, F, _ = torus((0, -0.012, 2.05), 0.115, 0.100, 0.022, nu=10 if hi else 7, nv=3)
    ADD("collar", V, F, U("navy"), lambda i, p: w_torso(p[2]))
    if hi:
        for s_ in (1, -1):
            add_ell(f"flap{s_}", (s_ * 0.050, tfront(s_ * 0.05, 1.99, 0.93) - 0.008, 1.96), (0.040, 0.010, 0.040), "navy_lt", "Torso", e=0.7, nu=7, nv=4,
                    rot=(0, 0, s_ * -28.0))
    PL = 12

    def skirt_fn(u, v):
        z = 1.36 - (1.36 - 0.92) * v
        th = 2 * math.pi * u
        rx_ = float(np.interp(z, [0.92, 1.1, 1.36], [0.262, 0.245, 0.215]))
        ry_ = float(np.interp(z, [0.92, 1.1, 1.36], [0.190, 0.178, 0.155]))
        pf = float(np.clip((1.36 - z) / 0.30, 0, 1))
        m = 1 + 0.075 * pf * math.cos(PL * th)
        return np.array([rx_ * m * math.sin(th), CY - ry_ * m * math.cos(th), z])
    V, F, _ = fn_surf(skirt_fn, 3 * PL if hi else 2 * PL, 2 if hi else 1, wrap_u=True)
    ADD("skirt", V, F, U("navy_sk"), lambda i, p: w_skirt(p[2], p[0]), ref=np.array([0, CY, 1.1]))
    # crest on the polo (character's left = +X), star badge on the coat lapel (character's right = -X, emissive)
    ez_, ex_ = 1.70, 0.062
    ey_ = tfront(ex_, ez_, 0.93) - 0.010
    V, F, _ = torus((ex_, ey_, ez_), 0.028, 0.028, 0.006, rot=frame_z((0, -1, 0)), nu=9 if hi else 6, nv=3)
    ADD("emblem_ring", V, F, U("gold"), "Torso")
    add_ell("emblem_disc", (ex_, ey_ - 0.001, ez_), (0.024, 0.024, 0.005), "navy_lt", "Torso", e=0.9, rot=frame_z((0, -1, 0)), nu=9 if hi else 6, nv=3)
    sx, sz = -0.165, 1.74
    Vs, Fs = star_mesh(np.array([sx, tfront(sx, sz, 1.0) - 0.028, sz]), 0.050, 0.023, 0.013)
    ADD("star", Vs, Fs, U("star"), "Torso", mat=M_GLOW, ref=np.array([sx, tfront(sx, sz) + 0.1, sz]))
    if hi:
        for s_ in (1, -1):
            px, pz_ = s_ * 0.235, 1.12
            add_ell(f"pocket{s_}", (px, tfront(px, pz_) - 0.004, pz_), (0.062, 0.012, 0.072), "coat_dk", lambda i, p: w_skirt(p[2], p[0]), e=0.55, nu=8, nv=3,
                    rot=(0, 0, s_ * 22.0))

    # ------------------------------------------------------------ sleeves with rolled cuffs (hands are MakeHuman)
    for s_, sn in ((1, "L"), (-1, "R")):
        J = ARM_J * np.array([s_, 1, 1]); D = ARM_D * np.array([s_, 1, 1])
        ks = [-0.02, 0.08, 0.20, 0.32, 0.43]
        rad = [0.095, 0.088, 0.082, 0.078, 0.076]
        V, F, _ = tube([J + D * k for k in ks], rad, 10 if hi else 6, caps=(2 if hi else 1, 0))
        ADD(f"sleeve{sn}", V, F, U("coat"), lambda i, p, J=J, D=D, sn=sn: w_arm(float(np.dot(p - J, D)), sn), ref=J + D * 0.3)
        V, F, _ = torus(J + D * 0.43, 0.088, 0.088, 0.026, rot=frame_z(D), nu=8 if hi else 5, nv=3)
        ADD(f"rollcuff{sn}", V, F, U("coat_dk"), f"LowerArm.{sn}")
        V, F, _ = torus(J + D * 0.475, 0.066, 0.066, 0.020, rot=frame_z(D), nu=8 if hi else 5, nv=3)
        ADD(f"knitcuff{sn}", V, F, U("navy"), f"LowerArm.{sn}")

    # ------------------------------------------------------------ socks + shoes (Mary Janes: low cut, round toe, strap)
    for s_, sn in ((1, "L"), (-1, "R")):
        x0 = s_ * LEGX
        fw = f"Foot.{sn}"
        V, F, _ = tube([(x0, LEGY, z) for z in (0.33, 0.23, 0.13)], [0.081, 0.079, 0.084], 9 if hi else 6, caps=(0, 0))
        ADD(f"sock{sn}", V, F, U("sock"), lambda i, p, sn=sn: w_leg(float(p[2]), sn), ref=np.array([x0, LEGY, 0.24]))
        Ap = np.array([x0, LEGY, ANKLE_Z])
        Rz = rotmat((0, 0, s_ * 6.0))
        add_ell(f"shoe{sn}", Ap + Rz @ np.array([0, -0.115, -0.045]), (0.112, 0.232, 0.092), "shoe", fw, e=0.78, rot=Rz, nu=12 if hi else 8, nv=7 if hi else 5)
        add_ell(f"sole{sn}", Ap + Rz @ np.array([0, -0.120, -0.130]), (0.118, 0.246, 0.032), "sole", fw, e=0.62, rot=Rz, nu=14 if hi else 8, nv=4 if hi else 3)
        add_ell(f"strap{sn}", Ap + Rz @ np.array([0, -0.010, 0.040]), (0.116, 0.026, 0.020), "shoe", fw, e=0.7, rot=Rz, nu=9 if hi else 6, nv=3)
        if hi:
            add_ell(f"buckle{sn}", Ap + Rz @ np.array([s_ * 0.090, -0.012, 0.044]), (0.014, 0.012, 0.018), "gold", fw, e=0.8, rot=Rz, nu=6, nv=3)

    # ============================================================ eyes (procedural, in the MakeHuman sockets), lids, brows, mouth
    ES = P["eye_s"]
    for s_ in (1, -1):
        ex = s_ * EX
        r = RE * ES
        yfl = 0.5 * (surf.front_y(ex, EZ + 0.052) + surf.front_y(ex, EZ - 0.050))
        E = np.array([ex, yfl + RE * 1.085 - 0.004, EZ])
        Uax = unit((s_ * 0.05, 0.0, 1.0)); g0 = unit((s_ * 0.10, -1.0, 0.0))
        lk = np.array([P["look"][0], 0.0, P["look"][1]]) * 0.5
        g = unit(g0 + lk)
        Rl = frame_z(Uax)
        add_ell(f"eye{s_}", E, (r, r, r), "sclera", Hd, rot=Rl, nu=10 if hi else 7, nv=6 if hi else 4)
        irr = 0.66 * RE * ES
        ic = E + g * r * 0.985
        gg = frame_z(g)

        def iris_uv(i, p, ic=ic, gg=gg, irr=irr):
            q = gg.T @ (p - ic)
            return A.uv_reg("iris", float(np.clip(0.5 + 0.5 * q[0] / (irr * 1.0), 0, 1)), float(np.clip(0.5 - 0.5 * q[1] / (irr * 1.0), 0, 1)), m=0.0)
        add_ell(f"iris{s_}", ic, (irr, irr, 0.006), iris_uv, Hd, rot=gg, nu=12 if hi else 8, nv=2)
        # lids: spherical caps over the eyeball, textured from the face atlas by position so they match the skin
        if hi:
            Fax = unit(g0 - Uax * np.dot(g0, Uax)); Sax = unit(np.cross(Uax, Fax))
            if Sax[0] * s_ < 0: Sax = -Sax
            rl = r * 1.085

            def lid_pt(pole, a, b, rr, E=E, Fax=Fax, Sax=Sax):
                return E + rr * (math.sin(a) * math.cos(b) * Fax + math.sin(a) * math.sin(b) * Sax + math.cos(a) * pole)
            ab_up = lambda b: math.radians(max(3.0, P["lid_a"] - P["lid_tilt"] * math.sin(b)))
            ab_lo = lambda b: math.radians(max(3.0, P["lid_low"]))
            for nm, pole, ab, rimcell in (("lidU", Uax, ab_up, "lash"), ("lidL", -Uax, ab_lo, "lip")):
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lid_pt(pole, ab(2 * math.pi * u) * v, 2 * math.pi * u, rl), 12, 3)
                ADD(f"{nm}{s_}", V, F, lambda i, p: A.face_uv(p[0], p[2]), Hd, ref=E)
                V, F, _ = fn_surf(lambda u, v, pole=pole, ab=ab: lerp(lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, rl),
                                                                       lid_pt(pole, ab(2 * math.pi * u), 2 * math.pi * u, r * 0.99), v), 12, 1)
                ADD(f"{nm}rim{s_}", V, F, U(rimcell), Hd, ref=E)
        # brow ribbon, conformed to the brow ridge
        bi, bo, arch, bx = P["brow"]
        zb0 = EZ + 0.060
        xs_ = [ex - s_ * 0.050 + bx * s_, ex + bx * s_, ex + s_ * 0.056 + bx * s_]
        zs_ = [zb0 + bi, zb0 + arch + (bi + bo) * 0.5, zb0 + bo - 0.004]
        nb = 7 if hi else 4
        rows = []
        for k in range(nb):
            t = k / (nb - 1)
            x = (1 - t) ** 2 * xs_[0] + 2 * t * (1 - t) * xs_[1] + t * t * xs_[2]
            z = (1 - t) ** 2 * zs_[0] + 2 * t * (1 - t) * zs_[1] + t * t * zs_[2]
            h = 0.0072 * math.sin(math.pi * (0.04 + 0.92 * t)) ** 0.7 * (1.0 - 0.35 * t) + 0.0012
            rows.append([(x, z + h, 0.0016), (x, z, 0.0055), (x, z - h, 0.0016)])
        Vb = []
        for row in rows:
            for (x, z, off) in row:
                Vb.append((x, surf.front_y(x, z) - off, z))
        Fb = []
        for k in range(nb - 1):
            for c in range(2):
                a_ = k * 3 + c; b_ = (k + 1) * 3 + c
                Fb.append((a_, b_, b_ + 1, a_ + 1))
        ADD(f"brow{s_}", np.array(Vb), Fb, U("brow"), Hd, ref=np.array([0, 1.0, EZ]))
        # make the ribbon face the viewer (-y)
        i0 = mb.ranges[f"brow{s_}"][0]
    Wd, lift, h, p_, xs, dz = P["mouth"]
    z0 = LM["lip_z"] + dz
    nm_u, nm_v = (14, 3) if hi else (8, 2)

    def mouth_fn(wid, extra_t, off, v_rng=(0.0, 1.0)):
        def fn(u, v):
            uu = 2 * u - 1
            x = xs + wid * uu
            zu = z0 + lift * uu * uu + extra_t * (1 - uu ** 4)
            zl = z0 + lift * uu * uu - h * max(0.0, 1 - uu * uu) ** p_ - extra_t * (1 - uu ** 4)
            vv = v_rng[0] + (v_rng[1] - v_rng[0]) * v
            z = zu + (zl - zu) * vv
            return np.array([x, surf.front_y(x, z) - off, z])
        return fn
    V, F, _ = fn_surf(mouth_fn(Wd + 0.003, 0.0032, 0.0015), nm_u, nm_v, wrap_u=False)
    ADD("lip", V, F, U("lip"), Hd, ref=np.array([0, 1.0, EZ]))
    if hi:
        V, F, _ = fn_surf(mouth_fn(Wd, 0.0, 0.0030, (0.0, 0.3)), nm_u, 1, wrap_u=False)
        ADD("teeth", V, F, U("tooth"), Hd, ref=np.array([0, 1.0, EZ]))
        V, F, _ = fn_surf(mouth_fn(Wd, 0.0, 0.0030, (0.3, 1.0)), nm_u, 2, wrap_u=False)
        ADD("mouth", V, F, U("mouth"), Hd, ref=np.array([0, 1.0, EZ]))
    else:
        V, F, _ = fn_surf(mouth_fn(Wd, 0.0, 0.0030), nm_u, 2, wrap_u=False)
        ADD("mouth", V, F, U("mouth"), Hd, ref=np.array([0, 1.0, EZ]))

    # ============================================================ hair: cap conformed to the skull, rolled hairline, headband, bow
    HC = np.array([0.0, -0.045, 2.27])
    ang_pts = [0, 30, 55, 80, 100, 115, 180]; phi_pts = [44, 58, 80, 86, 86, 118, 130]

    def phi_b(th):
        a = abs((math.degrees(th) + 180) % 360 - 180)
        return math.radians(float(np.interp(a, ang_pts, phi_pts)))

    cap_cache = {}

    def cap_r(th, phi):
        key = (round(th, 4), round(phi, 4))
        if key not in cap_cache:
            d = np.array([math.sin(phi) * math.sin(th), -math.sin(phi) * math.cos(th), math.cos(phi)])
            t = surf.radial(HC, d, 0.5)
            if t is None: t = 0.19
            hit = HC + d * t
            if abs(hit[0]) > 0.165:                       # ears stick out: cap follows the skull, not the ear
                t = min(t, 0.165 / max(abs(d[0]), 1e-3))
            vol = 0.016 + 0.020 * max(0.0, math.cos(phi)) ** 1.5     # hair thickness, more volume on top
            cap_cache[key] = t + vol
        return cap_cache[key]

    def cap_pt(th, phi, k=1.0):
        d = np.array([math.sin(phi) * math.sin(th), -math.sin(phi) * math.cos(th), math.cos(phi)])
        return HC + d * (cap_r(th, phi) * k) if k == 1.0 else HC + d * (cap_r(th, phi) + (k - 1.0) * 0.2)

    hair_uv = lambda i, p: A.uv_reg("hair", float(np.clip(p[0] / 0.7 + 0.5, 0, 1)), float(np.clip((2.62 - p[2]) / 0.6, 0, 1)))

    def hair_cap(u, v):
        th = 2 * math.pi * u
        return cap_pt(th, phi_b(th) * v)
    V, F, _ = fn_surf(hair_cap, 24 if hi else 12, 8 if hi else 4)
    ADD("hair_cap", V, F, hair_uv, Hd, ref=HC)
    for s_ in (1, -1):
        angs = (4, 28, 54, 78, 98) if hi else (4, 54, 98)
        pts = [cap_pt(s_ * math.radians(a), phi_b(math.radians(a)) * 0.99, 1.0) + np.array([0, 0, 0.0]) for a in angs]
        V, F, _ = tube(pts, [0.016, 0.020, 0.021, 0.018, 0.014][:len(pts)] if hi else [0.016, 0.021, 0.014], 5 if hi else 3, caps=(1, 1))
        ADD(f"hairline{s_}", V, F, hair_uv, Hd)
    pts = [cap_pt(math.radians(-5), math.radians(a)) for a in (49, 38, 26, 14, 4)]
    V, F, _ = tube([p + np.array([0, -0.002, 0.002]) for p in pts], [0.0065] * 5, 4, caps=(1, 1))
    ADD("parting", V, F, U("hair_dk"), Hd)
    hb = []
    NHB = 11 if hi else 7
    for k in range(NHB):
        t = math.radians(-92 + 184 * k / (NHB - 1))
        th = math.radians(8 * math.copysign(1, t)) if False else 0.0
        d = unit(np.array([math.sin(t), -0.34, math.cos(t)]))
        ph = math.acos(d[2]); tha = math.atan2(d[0], -d[1])
        hb.append(HC + d * (cap_r(tha, ph) + 0.010))
    V, F, _ = tube(hb, [(0.010, 0.026)] * len(hb), 5 if hi else 3, caps=(1, 1), up=(0, -1, 0))
    ADD("headband", V, F, U("navy"), Hd)
    bw = hb[8 if hi else 5]
    for s_, nm in ((1, "a"), (-1, "b")):
        add_ell(f"bow{nm}", bw + np.array([s_ * 0.055, -0.010, 0.032]), (0.066, 0.020, 0.042), "navy", Hd, e=0.9,
                rot=(0, s_ * 22, s_ * -10), nu=9 if hi else 6, nv=4)
    add_ell("bow_knot", bw + np.array([0, -0.014, 0.036]), (0.025, 0.022, 0.025), "navy_lt", Hd, nu=7 if hi else 6, nv=4)
    if hi:
        for s_, nm in ((1, "a"), (-1, "b")):
            add_ell(f"bowtail{nm}", bw + np.array([s_ * 0.028, -0.010, -0.020]), (0.018, 0.010, 0.046), "navy", Hd, e=0.8, rot=(0, s_ * 14, s_ * -8), nu=6, nv=3)

    # ------------------------------------------------------------ goggles (separate mesh, one primitive)
    gb = MB()
    gU = lambda cell: A.uv_flat(cell)

    def gadd(name, V, F, cell, **kw):
        gb.add(name, V, F, gU(cell), Hd, M_GLASS, **kw)
    th0, th1 = math.radians(-38), math.radians(38)
    ph0, ph1 = math.radians(14), math.radians(36)

    def lens_pt(u, v, k):
        th = th0 + (th1 - th0) * u; ph = ph0 + (ph1 - ph0) * v
        return cap_pt(th, ph) + unit(cap_pt(th, ph) - HC) * (k - 1.0) * 0.2
    for k, nm, inv_ in ((1.15, "front", False), (1.09, "back", True)):
        V, F, _ = fn_surf(lambda u, v, k=k: lens_pt(u, v, k), 12 if hi else 7, 2, wrap_u=False)
        gadd(f"glens_{nm}", V, F, "lens", ref=HC if not inv_ else HC + np.array([0, -1.0, 2.0]), invert=inv_)
    for nm, pts in (("top", [lens_pt(u / 10, 0, 1.14) for u in range(11)]), ("bot", [lens_pt(u / 10, 1, 1.14) for u in range(11)]),
                    ("l", [lens_pt(0, v / 3, 1.14) for v in range(4)]), ("r", [lens_pt(1, v / 3, 1.14) for v in range(4)])):
        if not hi and nm in ("l", "r"): continue
        sel = pts if hi else pts[::2] + ([pts[-1]] if len(pts) % 2 == 0 else [])
        V, F, _ = tube(sel, [0.0095 if nm in ("top", "bot") else 0.0085] * len(sel), 5 if hi else 4, caps=(1, 1))
        gadd(f"gframe_{nm}", V, F, "frame")
    strap = []
    for k in range(0, 15 if hi else 9):
        a = 46 + 268 * k / (14 if hi else 8)
        ph = math.radians(float(np.interp(a, [46, 120, 180, 240, 314], [42, 56, 68, 56, 42])))
        strap.append(cap_pt(math.radians(a), ph) + unit(cap_pt(math.radians(a), ph) - HC) * 0.008)
    V, F, _ = tube(strap, [(0.009, 0.015)] * len(strap), 4, caps=(1, 1), up=(0, 0, 1))
    gadd("gstrap", V, F, "frame")
    for s_ in (1, -1):
        add = lens_pt(0.0 if s_ > 0 else 1.0, 0.5, 1.14)
        V, F, _ = ellipsoid(add, (0.020, 0.020, 0.022), 0.8, None, None, 6, 4)
        gadd(f"gclip{s_}", V, F, "frame")

    # ============================================================ long hair behind the shoulders + two braids (free, final coordinates)
    huvf = hair_uv
    for nm, x0, z_end, rx_, dy in (("c", 0.0, 1.30, 0.225, 0.0),):
        zz = [2.22, 2.08, 1.92, 1.72, 1.52, z_end]
        yy = [0.150, 0.165, 0.165, 0.160, 0.160, 0.155]
        rr = [(rx_ * 0.80, 0.030), (rx_ * 1.06, 0.040), (rx_ * 1.1, 0.040), (rx_ * 1.08, 0.038), (rx_ * 1.0, 0.036), (rx_ * 0.62, 0.030)]
        V, F, _ = tube([(x0, y + dy, z) for y, z in zip(yy, zz)], rr, 10 if hi else 5, caps=(2 if hi else 1, 2 if hi else 1), up=(0, 1, 0))
        ADD(f"hair_{nm}", V, F, huvf, lambda i, p: w_hair(p[2]), ref=np.array([x0, 0.1, 2.0]))
    for s_ in (1, -1):
        bp = [np.array([s_ * x, y, z]) for x, y, z in ((0.190, -0.060, 2.26), (0.200, -0.100, 2.10), (0.215, -0.150, 1.98), (0.225, -0.200, 1.88), (0.230, -0.236, 1.76),
                                                        (0.232, -0.246, 1.66), (0.232, -0.248, 1.56), (0.230, -0.247, 1.47), (0.228, -0.245, 1.41))]
        if hi:
            V, F, _ = tube([bp[k] for k in range(9)], [0.022] * 9, 5, caps=(1, 1), up=(1, 0, 0))
            ADD(f"braidcore{s_}", V, F, lambda i, p, s_=s_: A.uv_reg("braid", 0.5, float(np.clip((2.30 - p[2]) / 0.9, 0, 1))),
                lambda i, p: w_hair(p[2]), ref=np.array([s_ * 0.25, -0.1, 1.7]))
            for k in range(8):
                side = 1 if k % 2 == 0 else -1
                c = bp[k] + (bp[k + 1] - bp[k]) * 0.5 + np.array([side * 0.011, 0, 0])
                add_ell(f"blink{s_}_{k}", c, (0.036, 0.031, 0.072), lambda i, p, s_=s_: A.uv_reg("braid", float(np.clip(0.5 + p[0] * s_ * 0.4, 0, 1)), float(np.clip((2.30 - p[2]) / 0.9, 0, 1))),
                        lambda i, p: w_hair(p[2]), rot=(0, side * 24, 0), nu=6, nv=3, ref=bp[k])
        else:
            V, F, _ = tube([bp[k] for k in (0, 2, 4, 6, 8)], [0.020, 0.032, 0.020, 0.030, 0.018], 4, caps=(1, 1), up=(1, 0, 0))
            ADD(f"braid{s_}", V, F, lambda i, p, s_=s_: A.uv_reg("braid", float(np.clip(0.5 + p[0] * s_ * 0.4, 0, 1)), float(np.clip((2.30 - p[2]) / 0.9, 0, 1))),
                lambda i, p: w_hair(p[2]), ref=np.array([s_ * 0.25, -0.1, 1.7]))
        V, F, _ = torus(bp[-1] + np.array([0, 0, 0.004]), 0.024, 0.024, 0.009, nu=8 if hi else 5, nv=3)
        ADD(f"tie{s_}", V, F, U("navy"), lambda i, p: w_hair(p[2]))
    return mb, gb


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
