"""Shared paths and small helpers for the Molly v3 build (see ../README.md)."""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
INPUT = os.path.join(ROOT, "input")
# big intermediate files stay out of the repo: set MOLLY_BUILD to choose the folder (default ../build, git-ignored)
BUILD = os.environ.get("MOLLY_BUILD", os.path.join(ROOT, "build"))
os.makedirs(BUILD, exist_ok=True)
RAW_GLB = os.path.join(INPUT, "molly_trellis_v1.glb")
CONCEPT_FRONT = os.path.join(INPUT, "molly_front.png")
SRC_CLIPS = os.path.abspath(os.path.join(ROOT, "..", "_sources", "astro_frog.glb"))

ATLAS = 1024
V2_HEIGHT = 2.6656      # bounding-box height of molly_v2.glb (measured with three.js Box3: 2.66564)
TARGET_LOD0 = 9960      # triangles, star included (limit 10,000)
TARGET_LOD1 = 3950      # limit 4,000

# landmarks in the raw TRELLIS frame (Blender axes: +Z up, -Y front, +X = her left; height 1.0, z in -0.5..0.5)
FACE_C = (0.0, 0.335)            # x, z of the face centre
FACE_R = (0.090, 0.100)          # ellipse radii of the "face" region kept dense


def b(path):
    return os.path.join(BUILD, path)


def smoothstep(a, b_, x):
    t = np.clip((x - a) / (b_ - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)

# concept front (1024 px) <-> raw model frame: x_px = CON_X0 + x * CON_S, y_px = CON_Y0 + (0.5 - z) * CON_S (first guess from the two bounding boxes)
CON_S, CON_X0, CON_Y0 = 970.0, 506.0, 23.0
STAR_XZ = ((446 - CON_X0) / CON_S, 0.5 - (356 - CON_Y0) / CON_S)    # concept pixel (446, 356)
STAR_R = 0.021
FACE_TEXEL_BOOST = 2.2

# ---- head proportion fix (geometry): the TRELLIS face is shorter below the eyes than the concept's.
# Anchors are rows of the concept front image: (model row before, concept row) for bow top, hairline, eyes, nose tip, mouth, chin, collar, chest.
WARP_ROWS = [(-500, -500), (40, 40), (100, 100), (163, 172), (196, 200), (213, 221), (243, 258), (272, 276), (300, 300), (2000, 2000)]


def warp_z(z):
    """vertical remap of the head (a function of height only, so nothing shears): raw z -> z that matches the concept rows"""
    src = np.array([0.5 - (a - CON_Y0) / CON_S for a, _ in WARP_ROWS])[::-1]
    dst = np.array([0.5 - (c - CON_Y0) / CON_S for _, c in WARP_ROWS])[::-1]
    return np.interp(z, src, dst)


# ---- back hair: TRELLIS swept it backwards like wind; in the concept side view it hangs straight. Everything behind the coat's back
# surface (y > HAIR_Y0) between waist and nape is hair, so a purely positional squeeze toward the back is safe.
HAIR_Y0, HAIR_SQUEEZE = 0.075, 0.5


def warp(P):
    """raw TRELLIS position(s) -> corrected raw position(s): head rows as in the concept, back hair hanging straight"""
    P = np.array(P, dtype=np.float64, copy=True)
    P[..., 2] = warp_z(P[..., 2])
    y, z = P[..., 1], P[..., 2]
    s = 1 - HAIR_SQUEEZE * smoothstep(0.30, 0.16, z)
    P[..., 1] = np.where(y > HAIR_Y0, HAIR_Y0 + (y - HAIR_Y0) * s, y)
    return P


def to_concept_px(P):
    """warped model position(s) -> concept front pixel (x, y)"""
    return CON_X0 + P[..., 0] * CON_S, CON_Y0 + (0.5 - P[..., 2]) * CON_S

# ---- concept projection (paint stage) ----
FACE_PX = (506.0, 188.0, 60.0, 70.0)   # concept px: centre x, y and radii of the face interior that is always taken from the concept
PROJ_ROW_MAX = 2000                    # project down to this concept row (head, braids, collar); below it the TRELLIS colours stay
PROJ_STRENGTH = 1.0
FORCE_BOXES = [(426, 271, 454, 292), (566, 270, 594, 291)]   # concept px boxes projected without the material test (navy braid ties)
STAR_GLOW = 0.25    # extra warm tint painted on the coat round the star (the projected concept already carries its own glow)

# ---- concept views used for projection. u = screen-right axis, d = viewing direction (away from the camera), in model axes.
# 'left' is the side view mirrored (her left side was never drawn); material gating keeps the asymmetric parts (bow, star) out.
VIEWS = {
    "front": dict(img="molly_front.png", u=(1, 0, 0), d=(0, 1, 0), flip=False, umax=7.0),
    "back": dict(img="molly_back.png", u=(-1, 0, 0), d=(0, -1, 0), flip=False, umax=10.0),
    "right": dict(img="molly_side.png", u=(0, -1, 0), d=(1, 0, 0), flip=False, umax=10.0),
    "left": dict(img="molly_side.png", u=(0, 1, 0), d=(-1, 0, 0), flip=True, umax=10.0),
}


def view_px(P, view, fit):
    """warped model position(s) -> pixel in the concept view (fit = S, X0, Y0)"""
    S, X0, Y0 = fit
    U = P[..., 0] * view["u"][0] + P[..., 1] * view["u"][1]
    return X0 + U * S, Y0 + (0.5 - P[..., 2]) * S


def view_depth(P, view):
    return P[..., 0] * view["d"][0] + P[..., 1] * view["d"][1]


def load_view(view):
    from PIL import Image
    im = Image.open(os.path.join(INPUT, view["img"])).convert("RGB")
    if view["flip"]:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return np.asarray(im)

# ---- game frame: feet on z = 0, v2's height. raw (warped) -> game: (P - [0, 0, RAW_ZMIN]) * GAME_K
RAW_ZMIN, RAW_ZMAX = -0.4999, 0.4993
GAME_K = V2_HEIGHT / (RAW_ZMAX - RAW_ZMIN)


def to_game(P):
    P = warp(P)
    P[..., 2] -= RAW_ZMIN
    return P * GAME_K


# ---- skeleton (same 20 bones / names / hierarchy as Molly v2), joints placed on this body. Raw warped units (x, y, z); L = +X.
def _bones():
    B = {
        "Root": ((0, 0, -0.4999), (0, 0, -0.455), None),
        "Hips": ((0, 0.005, -0.135), (0, 0.005, -0.050), "Root"),
        "Abdomen": ((0, 0.005, -0.050), (0, 0.005, 0.050), "Hips"),
        "Torso": ((0, 0.005, 0.050), (0, 0.005, 0.200), "Abdomen"),
        "Neck": ((0, 0.005, 0.200), (0, 0.0, 0.248), "Torso"),
        "Head": ((0, 0.0, 0.248), (0, 0.0, 0.4993), "Neck"),
    }
    for s, sn in ((1, "L"), (-1, "R")):
        sh, el, wr, tip = (s * 0.095, 0.020, 0.175), (s * 0.150, 0.018, 0.068), (s * 0.197, 0.005, -0.028), (s * 0.222, 0.005, -0.100)
        B[f"Shoulder.{sn}"] = ((s * 0.020, 0.005, 0.200), sh, "Torso")
        B[f"UpperArm.{sn}"] = (sh, el, f"Shoulder.{sn}")
        B[f"LowerArm.{sn}"] = (el, wr, f"UpperArm.{sn}")
        B[f"Hand.{sn}"] = (wr, tip, f"LowerArm.{sn}")
        hip, kn, an = (s * 0.052, 0.008, -0.135), (s * 0.053, 0.008, -0.275), (s * 0.058, 0.025, -0.445)
        B[f"UpperLeg.{sn}"] = (hip, kn, "Hips")
        B[f"LowerLeg.{sn}"] = (kn, an, f"UpperLeg.{sn}")
        B[f"Foot.{sn}"] = (an, (s * 0.062, -0.090, -0.488), f"LowerLeg.{sn}")
    return B


BONES_RAW = _bones()
CLIPS = ("Idle", "Walk", "Run", "Jump_Idle", "Wave", "Punch", "Death", "HitReact")


def unwarp_z(z):
    """inverse of warp_z (corrected z -> raw TRELLIS z)"""
    src = np.array([0.5 - (a - CON_Y0) / CON_S for a, _ in WARP_ROWS])[::-1]
    dst = np.array([0.5 - (c - CON_Y0) / CON_S for _, c in WARP_ROWS])[::-1]
    return np.interp(z, dst, src)


def px_to_raw(px, py):
    """concept front pixel -> raw TRELLIS (x, z) (before the head fix)"""
    return (np.asarray(px, float) - CON_X0) / CON_S, unwarp_z(0.5 - (np.asarray(py, float) - CON_Y0) / CON_S)


# ---- face landmarks, read off the concept front view at 10x (pixels of molly_front.png). Viewer's left eye first.
EYES = [dict(cx=469.5, a=19.5), dict(cx=543.0, a=19.0)]       # centre x and half width of the eye opening
EYE_Y = 172.5                                                    # row of the eye corners
EYE_UP, EYE_LOW = 6.5, 11.0                                      # opening above / below the corner row at the centre (under the lash band)
LASH = 4.0                                                       # thickness of the dark upper lash band (moves rigidly with the lid)
EYE_CLOSED = 6.0                                                 # the closed lid line sags this far below the corner row
BROW_Y = 148.0
MOUTH = dict(lx=480.0, rx=533.0, cy=218.0, mid=222.5, cx=506.0)  # corners, corner row, centre of the lip line


def eye_curves(px):
    """for pixel columns px: (eye index or -1, u in -1..1, upper edge row, lower edge row, closed-line row)"""
    px = np.asarray(px, float)
    idx = -np.ones(px.shape, int); u = np.zeros(px.shape)
    for i, e in enumerate(EYES):
        ui = (px - e["cx"]) / e["a"]
        m = np.abs(ui) < 1.0
        idx[m] = i; u[m] = ui[m]
    k = 1 - u ** 2
    kl = 1 - np.abs(u) ** 3                       # the lower lid is rounder than a parabola
    return idx, u, EYE_Y - EYE_UP * k, EYE_Y + EYE_LOW * kl, EYE_Y + EYE_CLOSED * k


def mouth_line(px):
    """row of the lip line at pixel columns px (a shallow smile: corners higher than the middle)"""
    t = np.clip((np.asarray(px, float) - MOUTH["lx"]) / (MOUTH["rx"] - MOUTH["lx"]), 0, 1)
    return MOUTH["cy"] + (MOUTH["mid"] - MOUTH["cy"]) * 4 * t * (1 - t)
