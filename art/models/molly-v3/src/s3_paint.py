"""Stage 3: paint the atlas.
  bake.png (TRELLIS colours on the new UVs)
  -> per-material colour match to the concept palette (skin, hair, navy, white, shoes)
  -> camera projection of the concept front view onto front-facing, visible texels (the face without conditions; elsewhere only where
     the concept pixel and the model texel are the same material, so outlines that differ keep the model's own colour)
  -> star badge + its warm glow on the coat, island padding  -> atlas.png
Run: python s3_paint.py
"""
import numpy as np, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from paintlib import *
from PIL import Image

m = np.load(b("maps.npz"))
tid, P, N, MAT, inside, co, T = m["tid"], m["pos"].astype(np.float64), m["nor"], m["mat"], m["inside"], m["co"].astype(np.float64), m["T"]
valid = tid >= 0
tex = np.asarray(Image.open(b("bake.png")).convert("RGB")).astype(np.float32) / 255.0
con8 = np.asarray(Image.open(CONCEPT_FRONT).convert("RGB"))
con = con8.astype(np.float32) / 255.0
CS = con.shape[0]
conbg = np.load(b("reg_front.npz"))["conbg"]
ccls = classify(con); ccls[conbg] = OTHER
mcls = classify(tex, 0.104); mcls[~valid] = OTHER      # the TRELLIS blonde is paler than the concept's: lower threshold

# ---------- 1. palette match ----------
out = tex.copy()
for cls, name in ((SKIN, "skin"), (HAIR, "hair"), (NAVY, "navy"), (WHITE, "white"), (DARK, "dark")):
    a = tex[(mcls == cls) & inside]; c = con[(ccls == cls)]
    if len(a) < 100 or len(c) < 100: continue
    mu_a, sd_a, mu_c, sd_c = a.mean(0), a.std(0) + 1e-4, c.mean(0), c.std(0) + 1e-4
    k = np.clip(sd_c / sd_a, 0.75, 1.25)
    sel = (mcls == cls) & valid
    out[sel] = np.clip((tex[sel] - mu_a) * k + mu_c, 0, 1)
    print("palette %-5s model %s -> concept %s" % (name, (mu_a * 255).round().astype(int), (mu_c * 255).round().astype(int)))
# navy: TRELLIS made the headband and bow a saturated royal blue; the concept navy is greyer -> keep the shading, take the concept's chroma
nv = (mcls == NAVY) & valid
navy_con = con[ccls == NAVY].mean(0)
lum = out @ np.array([0.3, 0.5, 0.2], np.float32)
tgt = navy_con[None, None, :] * (lum / (navy_con @ np.array([0.3, 0.5, 0.2])))[..., None]
out[nv] = np.clip(0.15 * out + 0.85 * tgt, 0, 1)[nv]
# skin: TRELLIS baked dark saturated red into the creases (neck, under the hem, between fingers) -> soften toward a plain skin shadow
sk = (mcls == SKIN) & valid
skin_mu = out[sk & inside].mean(0); lmu = float(skin_mu @ np.array([0.3, 0.5, 0.2]))
t = smoothstep(0.92 * lmu, 0.62 * lmu, lum)[..., None] * 0.7
out[sk] = (out * (1 - t) + (skin_mu * 0.80) * t)[sk]
# white leak on the head behind the headband (TRELLIS artefact): it is hair in the concept side view
hair_mu = out[(mcls == HAIR) & inside].mean(0)
leak = (mcls == WHITE) & valid & (P[..., 2] > 0.33)
leak_s = nblur(leak.astype(np.float32), valid, 2.0)[..., None] * valid[..., None] * (P[..., 2] > 0.33)[..., None]
leak_s = np.clip(leak_s * 2.5, 0, 1)
out = out * (1 - leak_s) + hair_mu * 1.04 * leak_s
print("white leak texels recoloured as hair:", int(leak.sum()))
# back hair: behind the coat's back surface everything is hair (see common.warp); TRELLIS left white / grey specks on the tips
Pw0 = warp(P)
hz = valid & (MAT == 0) & (Pw0[..., 1] > HAIR_Y0 + 0.004) & (Pw0[..., 2] > -0.03) & (Pw0[..., 2] < 0.30)
bad = hz & ~np.isin(classify(out, 0.10), (HAIR, SKIN))
bad_s = np.clip(nblur(bad.astype(np.float32), valid, 1.5) * 2.5, 0, 1)[..., None] * hz[..., None]
out = out * (1 - bad_s) + hair_mu * 0.97 * bad_s
# underside of the coat and skirt hem (seen from below / between the legs): TRELLIS left random reddish texels -> plain shadow
under = valid & (MAT == 0) & (P[..., 2] > -0.245) & (P[..., 2] < -0.150) & (N[..., 2] < -0.55) & (np.abs(P[..., 0]) < 0.14)
us = np.clip(nblur(under.astype(np.float32), valid, 1.0) * 1.5, 0, 1)[..., None] * (N[..., 2] < -0.3)[..., None] * valid[..., None] * (MAT == 0)[..., None] * ((P[..., 2] > -0.245) & (P[..., 2] < -0.150))[..., None]
out = out * (1 - us) + np.array([0.20, 0.21, 0.28]) * us
print("hair-tip specks fixed:", int(bad.sum()), "| hem underside texels:", int(under.sum()))
base = out.copy()

# ---------- 2. project the concept views (front first, then back and sides fill what the front did not reach) ----------
Pw = warp(P)
msoft = soft_classes(mcls, valid, 2.5); mmaj = msoft.argmax(-1)
# skin and blonde hair count as one material for the test: colour cannot tell them apart reliably, and the registration already put the
# hairline / braid edges of the picture on the model's own
grp = np.array([0, 0, 2, 3, 4, 5])
out = base.copy()
Wt = np.zeros(valid.shape, np.float32)
for name in ("front", "back", "right", "left"):
    view = VIEWS[name]; reg = np.load(b("reg_%s.npz" % name)); fit = reg["fit"]
    v8 = load_view(view); vimg = v8.astype(np.float32) / 255.0
    vbg = reg["conbg"]
    vcls = classify(vimg); vcls[vbg] = OTHER
    mx_, my_ = view_px(Pw, view, fit)                     # texel in the picture frame (model side)
    dep = view_depth(Pw, view)
    zs = sample(reg["zb"], mx_, my_)
    zn = reg["zb"][np.clip(my_.astype(int), 0, CS - 1), np.clip(mx_.astype(int), 0, CS - 1)]
    vis = dep <= np.maximum(zs, zn) + 0.008
    nd = -(N[..., 0] * view["d"][0] + N[..., 1] * view["d"][1])
    facing = smoothstep(0.12, 0.50, nd) if name == "front" else smoothstep(0.30, 0.75, nd)
    cx = mx_ + sample(reg["ux"], mx_, my_)                # registered picture pixel
    cy = my_ + sample(reg["uy"], mx_, my_)
    v_up = np.asarray(Image.fromarray(v8).resize((CS * 4, CS * 4), Image.LANCZOS)).astype(np.float32) / 255.0
    samp = sample(v_up, cx * 4, cy * 4)
    ix = np.clip(cx.astype(int), 0, CS - 1); iy = np.clip(cy.astype(int), 0, CS - 1)
    not_bg = 1 - smoothstep(0.02, 0.25, sample(blur(vbg.astype(np.float32), 1.5), cx, cy))
    cmaj = soft_classes(vcls, ~vbg, 2.0).argmax(-1)
    gate = (grp[cmaj[iy, ix]] == grp[mmaj]).astype(np.float32)
    if name == "front":
        fe = np.sqrt(((mx_ - FACE_PX[0]) / FACE_PX[2]) ** 2 + ((my_ - FACE_PX[1]) / FACE_PX[3]) ** 2)
        face_in = (1 - smoothstep(0.86, 1.0, fe)) * (Pw[..., 1] < -0.03)
        force = np.zeros_like(gate)
        for x0, y0, x1, y1 in FORCE_BOXES:       # braid ties: navy in the concept, plain hair in the TRELLIS texture
            force = np.maximum(force, ((cx > x0) & (cx < x1) & (cy > y0) & (cy < y1)).astype(np.float32))
        gate = np.maximum(np.maximum(gate, face_in), force)
    gate = gate * smoothstep(-0.80, -0.40, N[..., 2])      # not on down-facing texels (under the chin the picture row is the neck shadow)
    w = facing * vis * not_bg * gate * valid * (MAT == 0)
    w = np.clip(np.where(valid, blur(w, 1.0), 0), 0, 1) * PROJ_STRENGTH
    w = w * (1 - Wt)                                       # earlier views have priority
    out = out * (1 - w[..., None]) + samp * w[..., None]
    Wt = Wt + w
    print("view %-5s painted %.1f %% of the island texels" % (name, 100 * (w > 0.5).sum() / valid.sum()))
print("projected in total: %.1f %%" % (100 * (Wt > 0.5).sum() / valid.sum()))

# neck and under-chin: both sources are blotchy there (and the concept row under the chin is the dark neck) -> paint smooth shadowed skin
row = CON_Y0 + (0.5 - Pw[..., 2]) * CON_S
c_chin = con[246:254, 496:516].reshape(-1, 3).mean(0)
c_neck = 0.5 * c_chin + 0.5 * con[263:271, 496:516].reshape(-1, 3).mean(0)
neck = valid & (MAT == 0) & (np.abs(P[..., 0]) < 0.060) & (row > 240) & (row < 296) & (P[..., 1] > -0.090) & (classify(base, 0.15) == SKIN)
tsh = np.maximum(smoothstep(252, 266, row), smoothstep(-0.25, -0.75, N[..., 2]))[..., None]
ncol = c_chin * (1 - tsh) + c_neck * tsh
wn = (neck * (1 - Wt))[..., None]
wn = nblur(wn, valid, 1.2) * valid[..., None]
out = out * (1 - wn) + ncol * wn
print("neck / under-chin texels painted:", int(neck.sum()))

# ---------- 2b. eyes: paint the upper lash band exactly between the two cut lines of the mesh (s1), so a closing lid shows a clean lash
fm = np.load(b("reg_front.npz"))["fit"]
fx, fy = view_px(Pw, VIEWS["front"], fm)
idx, uu, yu, yl, yc = eye_curves(fx)
onface = valid & (MAT == 0) & (Pw[..., 1] < -0.035) & (N[..., 1] < -0.2) & (idx >= 0)
band = smoothstep(yu - LASH - 0.6, yu - LASH + 0.4, fy) * (1 - smoothstep(yu - 0.25, yu + 0.75, fy))
outer = np.where(idx == 0, -uu, uu)                       # +1 at the outer corner of each eye
lash_dark = np.array([0.27, 0.17, 0.16]); lash_soft = np.array([0.55, 0.36, 0.30])
tcol = smoothstep(-1.0, 0.2, outer)[..., None]
lash_col = lash_soft * (1 - tcol) + lash_dark * tcol
# keep the concept's own lash drawing; only texels in the band that still show eye (white of the eye, blue iris) become lash colour
hh_, ss_, vv_ = hsv(out)
eyeish = ((ss_ < 0.16) & (vv_ > 0.55)) | ((hh_ > 170) & (hh_ < 270) & (ss_ > 0.10))
eyeish = np.clip(nblur(eyeish.astype(np.float32), valid, 0.8) * 2.0, 0, 1)
edge = smoothstep(yu - 2.6, yu - 1.4, fy)                 # the 2 px next to the eye: always a continuous lash line
a_l = (band * onface * smoothstep(1.0, 0.93, np.abs(uu)) * np.maximum(eyeish, 0.22 + 0.60 * edge))[..., None]
out = out * (1 - a_l) + lash_col * a_l
# lower lid rim: 2.5 px of lid skin right under the lower cut line (colour from 5 px lower in the concept), so no eye-white is dragged
# along when a morph lifts the lower lid
rim = smoothstep(yl - 0.3, yl + 0.5, fy) * (1 - smoothstep(yl + 2.0, yl + 3.2, fy)) * onface * smoothstep(1.0, 0.9, np.abs(uu))
rim_col = sample(con, fx, yl + 5.5)
out = out * (1 - rim[..., None]) + rim_col * rim[..., None]
print("lash band texels:", int((a_l[..., 0] > 0.5).sum()), "| lower rim texels:", int((rim > 0.5).sum()))

# ---------- 2c. mouth interior strip (hidden until a morph opens the lips) ----------
strip = MAT == 2
if strip.any():
    bary = m["bary"].astype(np.float32); vflag = m["vflag"]
    tt = (bary * vflag[T[np.clip(tid, 0, None)]]).sum(-1)              # 0 at the upper lip edge .. 1 at the lower
    ss = (fx - MOUTH["lx"]) / (MOUTH["rx"] - MOUTH["lx"])
    inner = np.array([0.36, 0.11, 0.13]); teeth = np.array([0.97, 0.95, 0.92]); tongue = np.array([0.80, 0.40, 0.42])
    col = np.broadcast_to(inner, out.shape).copy()
    wt = (1 - smoothstep(0.30, 0.42, tt)) * smoothstep(0.10, 0.20, ss) * smoothstep(0.90, 0.80, ss)
    col = col * (1 - wt[..., None]) + teeth * wt[..., None]
    wg = smoothstep(0.62, 0.80, tt) * smoothstep(0.22, 0.38, ss) * smoothstep(0.78, 0.62, ss)
    col = col * (1 - wg[..., None]) + tongue * wg[..., None]
    out[strip] = col[strip]

# ---------- 3. star badge and its glow ----------
star = (MAT == 1)
sc = P[star & inside].mean(0)
dstar = np.linalg.norm(P - sc, axis=-1) / STAR_R
t = np.clip(dstar, 0, 1)[..., None]
star_col = np.array([1.0, 0.95, 0.62]) * (1 - t) + np.array([1.0, 0.80, 0.22]) * t
out[star] = star_col[star]
glow = np.exp(-(np.maximum(dstar - 0.55, 0) / 0.85) ** 2) * STAR_GLOW * (MAT == 0) * (N[..., 1] < 0.2)
out = out * (1 - glow[..., None]) + np.array([1.0, 0.90, 0.55]) * glow[..., None]

# ---------- 4. padding, save ----------
out[~valid] = 0
fill, got = dilate_fill(out, valid, 10)
fill[~got] = fill[got].mean(0)            # no black between islands: small mips stay clean
Image.fromarray((np.clip(fill, 0, 1) * 255 + 0.5).astype(np.uint8)).save(b("atlas.png"))
Image.fromarray((np.clip(Wt, 0, 1) * 255).astype(np.uint8)).save(b("dbg_weight.png"))
print("wrote", b("atlas.png"))
