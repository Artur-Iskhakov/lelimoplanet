"""Face morph targets for Molly_LOD0.
The eyes, brows and mouth are texture on a smooth face, so the morphs are displacement fields written in the pixel frame of the concept
front view (where the landmarks were read): lids slide over the eye and the eye interior collapses to a zero-area line, mouth corners and
brows move as soft fields. Moved vertices are put back on the neutral face surface (ray along the view axis), so nothing floats.
Same 8 names as v2: happy, laugh, surprised, thinking, sad, determined, blink, mouth_open.
"""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from common import *

ORDER = ["happy", "laugh", "surprised", "thinking", "sad", "determined", "blink", "mouth_open"]
g = lambda d, s: np.exp(-(d / s) ** 2)


def lids(px, py, closed=1.0, line=None, upper_only=0.0, lower_up=0.0):
    """row displacement that closes the eyes by `closed` (0..1). line: closed-line row offset function of u (default: sagging lid)."""
    idx, u, yu, yl, yc = eye_curves(px)
    if line is not None: yc = line(u)
    inside = idx >= 0
    dy = np.zeros(px.shape)
    yb = BROW_Y + 4.0                                # the skin between brow and lash stretches; the brow itself stays
    ybot = yl + 12.0                                 # below the eye the cheek gives a little
    top_band = yu - LASH
    new = py.copy()
    # eye interior -> the closed line
    m = inside & (py >= yu) & (py <= yl)
    new[m] = yc[m]
    # lash band: rigid, ends on the closed line
    m = inside & (py >= top_band) & (py < yu)
    new[m] = yc[m] - (yu[m] - py[m])
    # lid skin above the lash: stretched
    m = inside & (py >= yb) & (py < top_band)
    new[m] = yb + (py[m] - yb) * (yc[m] - LASH - yb) / np.maximum(top_band[m] - yb, 1e-6)
    # under the eye: compressed / stretched toward the closed line
    m = inside & (py > yl) & (py < ybot)
    new[m] = ybot[m] - (ybot[m] - py[m]) * (ybot[m] - yc[m]) / np.maximum(ybot[m] - yl[m], 1e-6)
    return (new - py) * closed


def squint(px, py, up=0.0, down=0.0):
    """partial lid moves without closing: lower lid up by `up` px, upper lid down by `down` px (both scale with the opening)"""
    idx, u, yu, yl, yc = eye_curves(px)
    inside = idx >= 0; k = (1 - u ** 2)
    dy = np.zeros(px.shape)
    # upper lid: everything from brow to mid-eye slides down, fading inside the eye
    w_up = np.where(py < yu, smoothstep(BROW_Y + 2, yu - LASH, py), 1 - smoothstep(yu, EYE_Y + 3, py))
    w_lo = np.where(py > yl, 1 - smoothstep(yl, yl + 12, py), smoothstep(EYE_Y + 1, yl, py))
    dy += inside * k * (down * w_up - up * w_lo)
    return dy


def brows(px, py, inner=0.0, outer=0.0, side=0):
    """brow rows move: inner / outer ends by so many px (positive = up). side: 0 both, -1 viewer-left only, +1 viewer-right only"""
    dy = np.zeros(px.shape)
    for i, e in enumerate(EYES):
        if side == -1 and i == 1: continue
        if side == 1 and i == 0: continue
        s = 1 if i == 0 else -1                           # inner end is toward the nose
        t = np.clip((px - (e["cx"] - 22)) / 44.0, 0, 1)   # 0 at viewer-left end .. 1 at viewer-right end
        tin = t if i == 0 else 1 - t
        amt = outer + (inner - outer) * tin
        w = g(py - (BROW_Y - 1), 7.5) * (np.abs(px - e["cx"]) < 30) * smoothstep(30, 20, np.abs(px - e["cx"]))
        dy -= amt * w
    return dy


def mouth(px, py, corner_up=0.0, corner_out=0.0, open_=0.0, shift=0.0, pucker=0.0):
    M = MOUTH; up, lo = FLAGS["mouth_up"], FLAGS["mouth_lo"]
    dx = np.zeros(px.shape); dy = np.zeros(px.shape)
    for cx_, sgn in ((M["lx"], -1), (M["rx"], 1)):
        w = g(np.hypot(px - cx_, py - M["cy"]), 10.0)
        dy -= corner_up * w; dx += sgn * corner_out * w
        dx -= sgn * pucker * g(np.hypot(px - cx_, py - M["cy"]), 12.0)
    # cheeks follow the corners a little
    for cx_ in (M["lx"] - 14, M["rx"] + 14):
        dy -= 0.45 * corner_up * g(np.hypot(px - cx_, py - (M["cy"] - 14)), 15.0)
    # opening: everything under the lip line drops (jaw), strongest at the lips, fading to the jaw sides
    ml = mouth_line(px)
    inm = smoothstep(M["lx"] - 3, M["lx"] + 6, px) * smoothstep(M["rx"] + 3, M["rx"] - 6, px)
    below = np.where(lo, 1.0, np.where(up, 0.0, (py > ml).astype(float)))      # the slit: lower lip edge drops, upper stays
    jaw = below * (inm * 0.75 + 0.25) * g(px - M["cx"], 42.0) * smoothstep(262, 244, py) + below * smoothstep(244, 262, py) * 0.25 * g(px - M["cx"], 42.0)
    dy += open_ * jaw
    w = g(np.hypot((px - M["cx"]) / 1.6, py - M["mid"]), 13.0)
    dx += shift * w
    return dx, dy


def fields(px, py):
    Z = np.zeros(px.shape)
    F = {}
    dx, dy = mouth(px, py, corner_up=4.0, corner_out=2.5)
    F["happy"] = (dx, dy + squint(px, py, up=3.0) + brows(px, py, 1.5, 2.0))
    dx, dy = mouth(px, py, corner_up=5.0, corner_out=3.5, open_=7.0)
    F["laugh"] = (dx, dy + lids(px, py, 1.0, line=lambda u: EYE_Y - 3.5 * (1 - u ** 2)) + brows(px, py, 3.0, 3.0))
    dx, dy = mouth(px, py, pucker=5.0, open_=7.5)
    F["surprised"] = (dx, dy + squint(px, py, up=-2.0, down=-2.5) + brows(px, py, 6.0, 5.0))
    dx, dy = mouth(px, py, shift=4.0, pucker=2.0, corner_up=-0.5)
    F["thinking"] = (dx, dy + brows(px, py, 6.0, 4.0, side=1) + brows(px, py, -1.5, 0.0, side=-1) + squint(px, py, down=1.5))
    dx, dy = mouth(px, py, corner_up=-6.0, corner_out=-1.5)
    F["sad"] = (dx, dy + brows(px, py, 5.5, -2.5) + squint(px, py, down=3.0))
    dx, dy = mouth(px, py, corner_up=-1.5, corner_out=1.0)
    F["determined"] = (dx, dy + brows(px, py, -5.5, 2.0) + squint(px, py, down=3.0, up=2.0))
    F["blink"] = (Z, lids(px, py, 1.0))
    dx, dy = mouth(px, py, open_=8.0)
    F["mouth_open"] = (dx, dy)
    return F


FLAGS = {}


def add_shape_keys(ob, raw, flags):
    """ob: LOD0 object already in game units; raw: its vertices in raw TRELLIS units (same order)"""
    FLAGS.update(flags)
    me = ob.data
    n = len(me.vertices)
    rw = warp(raw)
    px, py = to_concept_px(rw)
    nrm = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", nrm); nrm = nrm.reshape(-1, 3)
    fe = np.sqrt(((px - FACE_PX[0]) / (FACE_PX[2] * 1.08)) ** 2 + ((py - FACE_PX[1]) / (FACE_PX[3] * 1.10)) ** 2)
    face = (rw[:, 1] < -0.035) & (fe < 1.0) & (nrm[:, 1] < -0.15)
    wface = (1 - smoothstep(0.85, 1.0, fe)) * face
    G = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", G); G = G.reshape(-1, 3).astype(np.float64)
    me.calc_loop_triangles()
    tris = [tuple(t.vertices) for t in me.loop_triangles]
    bvh = BVHTree.FromPolygons([tuple(v) for v in G], tris)
    kpx = GAME_K / CON_S                              # one concept pixel in game units
    ob.shape_key_add(name="Basis", from_mix=False)
    F = fields(px, py)
    for name in ORDER:
        dx, dy = F[name]
        dx = dx * wface; dy = dy * wface
        N = G.copy()
        mv = np.where((np.abs(dx) + np.abs(dy)) > 0.02)[0]
        N[mv, 0] += dx[mv] * kpx; N[mv, 2] -= dy[mv] * kpx
        for i in mv:                                  # back onto the neutral face surface
            hit = bvh.ray_cast(Vector((N[i, 0], G[i, 1] - 0.25, N[i, 2])), Vector((0, 1, 0)), 0.5)
            if hit[0] is not None and abs(hit[0].y - G[i, 1]) < 0.06:
                N[i, 1] = hit[0].y - 0.0015           # a hair in front, so collapsed lids do not z-fight
        k = ob.shape_key_add(name=name, from_mix=False)
        k.slider_min, k.slider_max = 0.0, 1.0
        k.data.foreach_set("co", N.astype(np.float32).ravel())
    return ORDER
