"""Stage 3b: the approved outfit. s3_paint paints Molly in the clothes of the first concept (cream top, bare knees, black shoes); the outfit
Artur approved is the crew clothes of docs/art/concepts/round4/03_molly_turn_v2.jpg: navy polo with a crest, leggings, short white socks,
navy shoes with white soles and laces (STYLE_LOCK, Molly). Only the clothes are repainted: face, hair, hands, coat and skirt keep the texels of atlas.png.
  polo      projection of the approved sheet's front view (one scale and shift: the coat opening of sheet and model have the same width)
  crest     by rule: a gold planet with a ring, no letters (the sheet has pseudo-text there)
  leggings, socks, shoes   by rule: colours measured on the sheet, shaded by ambient occlusion
-> atlas_outfit.png (atlas.png stays: the hair test of s4_rig reads it, so skin weights do not depend on the clothes)
Run: python s3b_outfit.py
"""
import numpy as np, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from paintlib import *
from PIL import Image

m = np.load(b("maps.npz")); L = np.load(b("labels.npz"))
tid, P, N, MAT = m["tid"], m["pos"].astype(np.float64), m["nor"], m["mat"]
valid = tid >= 0; body = valid & (MAT == 0)
shade = L["shade"]
src = np.asarray(Image.open(b("atlas.png")).convert("RGB")).astype(np.float32) / 255.0
out = src.copy()
sheet = np.asarray(Image.open(OUTFIT_FRONT).convert("RGB")).astype(np.float32) / 255.0
x, y, z = P[..., 0], P[..., 1], P[..., 2]


def patch(box):
    """median colour of a box of the sheet"""
    x0, y0, x1, y1 = box
    return np.median(sheet[y0:y1, x0:x1].reshape(-1, 3), 0)


def put(mask, col, r=0.7):
    """paint col where mask is, with a soft edge that stays on the UV islands"""
    global out
    a = np.clip(nblur(mask.astype(np.float32), valid, r), 0, 1)[..., None] * body[..., None]
    out = out * (1 - a) + np.asarray(col, np.float32) * a


navy, legging, white, shoe_navy = (patch(OUTFIT_PATCH[k]) for k in ("polo", "legging", "sock", "shoe"))
print("sheet colours: polo %s legging %s white %s shoe %s" % tuple((c * 255).round().astype(int) for c in (navy, legging, white, shoe_navy)))
white_mu = L["pal"][L["reg"].tolist().index(WHITE)]

# ---------- 1. coat: navy flecks of the old top on the lapels ----------
ocl = classify(src, 0.104)
fleck = body & (np.abs(x) > 0.060) & (np.abs(x) < 0.12) & (y < 0) & (z > 0.05) & (z < 0.20) & np.isin(ocl, (NAVY, DARK, OTHER))
put(nblur(fleck.astype(np.float32), valid, 2.0) > 0.12, white_mu * 0.97, 1.0)

# ---------- 2. polo ----------
cream = (src[..., 0] - src[..., 2] > 0.035) & ~np.isin(L["lab"], (SKIN, HAIR))
top = body & (np.abs(x) < 0.066) & (y < 0.03) & (z > POLO_HEM_Z) & (z < 0.245) & (cream | (ocl == NAVY) | (L["lab"] == NAVY))
top |= body & (np.abs(x) < 0.037) & (y < 0) & (z > 0.05) & (z < 0.20) & (N[..., 1] < -0.3)      # the star's masked glow bit into the opening
top = body & (nblur(top.astype(np.float32), valid, 1.5) > 0.5) & (np.abs(x) < 0.066) & (z > POLO_HEM_Z)
S, X0, Y0, Z0 = POLO_FIT
px, py = X0 + x * S, Y0 + (Z0 - z) * S
scl = classify(sheet)
ok = (scl == NAVY) & (sheet.max(-1) < 0.62)
cx, cy, cr = CREST
gy, gx = np.mgrid[0:sheet.shape[0], 0:sheet.shape[1]] + 0.5
ok &= np.hypot(gx - CREST_SHEET[0], gy - CREST_SHEET[1]) > CREST_SHEET[2]                  # the sheet's crest (pseudo-text) is not copied
ok = blur(ok.astype(np.float32), 1.0) > 0.93                                                 # not the mixed pixels on outlines
den = sample(blur(ok.astype(np.float32), 1.0), px, py)
pic = sample(blur(sheet * ok[..., None], 0.5) / np.maximum(blur(ok.astype(np.float32), 0.5), 1e-3)[..., None], px, py)
a = smoothstep(0.5, 0.95, den)[..., None]
put(top, pic * a + navy * np.clip(shade, 0.7, 1.08)[..., None] * (1 - a))
# collar edge on the neck: one clean line instead of the ragged one (navy below, neck skin above)
ring_ = body & (np.hypot(x, y - 0.004) < 0.062) & (y < 0.02) & (z > 0.205) & (z < 0.249)
line = COLLAR_Z + 0.10 * np.abs(x)
skin_src = body & (z > 0.225) & (z < 0.25) & (np.hypot(x, y - 0.004) < 0.052) & (ocl == SKIN)
put(ring_ & (z > line) & (np.hypot(x, y - 0.004) < 0.050), np.median(src[skin_src], 0) * 0.98, 0.5)
put(ring_ & (z <= line) & (z > line - 0.016) & np.isin(classify(out, 0.104), (SKIN, OTHER, DARK, HAIR)) & (np.abs(x) < 0.05), navy * 0.80, 0.5)
d = np.hypot(px - cx, py - cy) / cr
gold = np.array([0.86, 0.66, 0.30]); deep = navy * 0.72
on = top & (N[..., 1] < 0)
put(on & (d < 1.0), gold); put(on & (d < 0.84), deep)
qx, qy = (px - cx) / cr, (py - cy) / cr
c_, s_ = np.cos(-0.42), np.sin(-0.42); rx, ry = qx * c_ - qy * s_, qx * s_ + qy * c_
put(on & (np.hypot(qx, qy) < 0.46), gold, 0.4)                                               # planet
put(on & (np.abs(rx) < 0.76) & (np.abs(ry) < 0.12), [0.97, 0.90, 0.72], 0.4)                # its ring, a lighter bar across it

# ---------- 3. skirt hem: light flecks ----------
hem = body & (np.abs(x) < 0.034) & (y < -0.02) & (z > -0.215) & (z < -0.18) & (N[..., 1] < 0.2) & (ocl != NAVY) & (ocl != DARK)
put(hem, navy * 0.62, 1.0)

band_ = body & (np.abs(x) < 0.040) & (y < 0) & (z > -0.046) & (z <= POLO_HEM_Z + 0.001) & (out.max(-1) > 0.30)
put(band_, navy * 0.50, 0.5)                                                                 # light line between waistband and skirt

# ---------- 4. leggings and socks ----------
r_leg = np.hypot(np.abs(x) - 0.054, y - np.interp(z, [-0.445, -0.275], [0.025, 0.008]))
shoe = body & ((z <= SHOE_Z) | ((y < -0.016) & (z < -0.428)))
leg = body & ~shoe & (((z < -0.226)) | ((z < -0.150) & (r_leg < 0.040) & (np.abs(N[..., 2]) < 0.6)) | ((z < -0.120) & (np.abs(x) < 0.105) & np.isin(ocl, (SKIN, HAIR))))
nx = np.abs(N[..., 1])
put(leg & (z > SOCK_Z), legging * (np.clip(shade, 0.65, 1.05) * (0.86 + 0.26 * nx))[..., None], 0.7)
sock = leg & (z <= SOCK_Z)
rib = 1 - 0.16 * smoothstep(0.0035, 0.0, np.abs(z - SOCK_Z + 0.001))                       # contact shadow under the legging edge
put(sock, white * (np.clip(shade, 0.80, 1.05) * rib)[..., None], 0.7)

# ---------- 5. shoes: navy, white sole, three white laces, a strap ----------
u = np.zeros(valid.shape); k_top = shoe & (N[..., 2] > 0.5) & (z > -0.472)
for sg in (1, -1):
    k = k_top & (x * sg > 0); cf = np.polyfit(y[k], x[k], 1); side = x * sg > 0
    u[side] = (x - np.polyval(cf, y))[side]
lit = 0.80 + 0.30 * np.clip(N[..., 2], 0, 1) ** 1.5 + 0.08 * np.clip(-N[..., 1], 0, 1)
col = shoe_navy * lit[..., None]
e = 0.0012
box = lambda v, lo, hi: smoothstep(lo - e, lo + e, v) * smoothstep(hi + e, hi - e, v)
upper = (N[..., 2] > 0.15) * (z > -0.476)


def over(col, a, c): return col * (1 - a[..., None]) + np.asarray(c) * a[..., None]


arch = y + 9.0 * u ** 2 * -1                                                                   # laces bow toward the toes at the sides
tongue = box(arch, LACES[0] - 0.001, LACES[-1] + LACE_W + 0.001) * box(u, -0.0185, 0.0185) * upper
col = over(col, tongue, shoe_navy * 0.50)
for l0 in LACES: col = over(col, box(arch, l0, l0 + LACE_W - 0.0016) * box(u, -0.0175, 0.0175) * upper, white * 1.02)
col = over(col, box(y, -0.0225, 0.012) * box(u, -0.021, 0.021) * upper, white * 0.92)           # the sock in the shoe opening
strap = box(y, STRAP[0], STRAP[1]) * (z > -0.474)
col = over(col, box(y, STRAP[0] - 0.0018, STRAP[1] + 0.0018) * (z > -0.475), shoe_navy * 0.55)
col = over(col, strap, shoe_navy * 1.12 * np.clip(lit, 0.9, 1.1)[..., None])
sole = smoothstep(SOLE_Z + 0.0008, SOLE_Z - 0.0008, z)
col = over(col, smoothstep(SOLE_Z + 0.0030, SOLE_Z + 0.0010, z), shoe_navy * 0.60)
col = over(col, sole, white[None, None] * np.where(z < -0.4992, 0.62, 0.97)[..., None])
put(shoe, col, 0.5)

# ---------- padding, save ----------
changed = body & (np.abs(out - src).max(-1) > 1 / 255)
face = body & (z > 0.25)
print("clothes texels repainted: %.1f %% of the islands | texels changed above the chin line: %d" % (100 * changed.sum() / valid.sum(), int((changed & face).sum())))
out[~valid] = 0
fill, got = dilate_fill(out, valid, 10)
fill[~got] = fill[got].mean(0)
Image.fromarray((np.clip(fill, 0, 1) * 255 + 0.5).astype(np.uint8)).save(b("atlas_outfit.png"))
print("wrote", b("atlas_outfit.png"))
