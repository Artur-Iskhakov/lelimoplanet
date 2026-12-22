"""Stage 3: paint the atlas. No colour of the raw TRELLIS file is used.
  base.png (s3a: each region's concept colour, shaded by ambient occlusion) + labels.npz (s3a: region of every texel)
  -> camera projection of the concept views onto facing, visible texels (the face without conditions; elsewhere only where the concept
     pixel and the texel are the same region, so outlines that differ keep the region's own colour)
  -> rule-based clean-up of what no concept view shows (under the coat, sleeve undersides, neck, shoes), star badge, island padding
  -> atlas.png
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
tex = np.asarray(Image.open(b("base.png")).convert("RGB")).astype(np.float32) / 255.0
con8 = np.asarray(Image.open(CONCEPT_FRONT).convert("RGB"))
con = con8.astype(np.float32) / 255.0
CS = con.shape[0]
conbg = np.load(b("reg_front.npz"))["conbg"]
L = np.load(b("labels.npz"))
mcls = L["lab"].copy(); mcls[~valid] = OTHER
pal = dict(zip(L["reg"].tolist(), L["pal"]))

# ---------- 1. the rule-painted base (region colours) ----------
out = tex.copy()
hair_mu = pal[HAIR]
Pw0 = warp(P)
hz = valid & (MAT == 0) & (Pw0[..., 1] > HAIR_Y0 + 0.004) & (Pw0[..., 2] > -0.03) & (Pw0[..., 2] < 0.30)
LUMW = np.array([0.3, 0.5, 0.2], np.float32)
white_mu = pal[WHITE]
navy_mu = pal[NAVY]


def fill_from(img, src, r, fallback):
    """smooth colour field made only from the texels in src (normalised blur); fallback where none is near"""
    den = blur(src.astype(np.float32), r)
    f = blur(img * src[..., None], r) / np.maximum(den, 1e-6)[..., None]
    t = smoothstep(0.02, 0.10, den)[..., None]
    return f * t + np.asarray(fallback, np.float32) * (1 - t)


def soft(mask, r=1.0, k=2.0):
    return np.clip(nblur(mask.astype(np.float32), valid, r) * k, 0, 1)


# back hair below the shoulders: the hem panel and the tucked TRELLIS tips get the strand pattern of the hair right above them (same x),
# so nothing of the old speckled tips is left where the concept back view does not reach
lowz = smoothstep(0.195, 0.165, P[..., 2])
src = hz & (P[..., 2] > 0.19) & (P[..., 2] < 0.27) & (classify(out, 0.10) == HAIR) & (N[..., 1] > 0.3)
xb = np.clip(((P[..., 0] + 0.15) / 0.003).astype(int), 0, 99)
prof = np.zeros((100, 3)); cnt = np.zeros(100)
np.add.at(prof, xb[src], out[src]); np.add.at(cnt, xb[src], 1)
ok = cnt > 20
prof[ok] /= cnt[ok][:, None]
for ch in range(3): prof[:, ch] = np.interp(np.arange(100), np.arange(100)[ok], prof[ok, ch])
prof = 0.5 * prof + 0.5 * (np.roll(prof, 1, 0) + np.roll(prof, -1, 0)) / 2
strand = prof[xb] * (1 - 0.22 * smoothstep(-0.2, -0.8, N[..., 2]))[..., None]
a_h = (hz * lowz)[..., None]
out = out * (1 - a_h) + strand * a_h
mcls[hz & (lowz > 0.5)] = HAIR
# under the coat (TRELLIS filled the inside of the coat, the skirt hem lip and the underside of both hems with skin / brown / red texels):
# inside the skirt it becomes dark navy, everywhere else the shadowed white of the coat lining. Legs stay.
zc = P[..., 2]
leg_r = np.hypot(np.abs(P[..., 0]) - 0.054, P[..., 1] - 0.004)
leg = (leg_r < 0.040) & (zc < -0.198)
zone = valid & (MAT == 0) & (zc > -0.250) & (zc < -0.085) & (np.abs(P[..., 0]) < 0.125) & ~leg
skirt_side = (np.abs(P[..., 0]) < 0.058) & (P[..., 1] < np.where(N[..., 2] < -0.55, -0.050, -0.035))


def clean_under(img, hidden=None):
    """returns (image, junk mask). Navy exists only on the skirt side; everything else under the coat is white or lining shadow"""
    ocl = classify(img, 0.104)
    junk = zone & (np.where(skirt_side, ~np.isin(ocl, (WHITE, NAVY)), ocl != WHITE) | ((N[..., 2] < -0.55) & (zc < -0.150)))
    if hidden is not None: junk |= zone & hidden & ~skirt_side          # white texels no view ever sees = the lining
    js = (soft(junk, 1.0, 1.6) * zone)[..., None]
    shadow = np.where(skirt_side[..., None], navy_mu * 0.55, white_mu * (0.66 + 0.16 * smoothstep(-0.9, -0.2, N[..., 2]))[..., None])
    return img * (1 - js) + shadow * js, junk


out, junk = clean_under(out)
mcls[junk & skirt_side] = NAVY; mcls[junk & ~skirt_side] = WHITE
print("under-coat texels repainted:", int(junk.sum()))
# shoe zone: below SHOE_Z, plus the instep that rises in front of the leg
shoe = valid & (MAT == 0) & ((P[..., 2] <= SHOE_Z) | ((P[..., 1] < -0.016) & (P[..., 2] < -0.428)))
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
    gate = np.where(L["strict"] & (name != "front"), cmaj[iy, ix] == mmaj, grp[cmaj[iy, ix]] == grp[mmaj]).astype(np.float32)
    if name == "front":
        fe = np.sqrt(((mx_ - FACE_PX[0]) / FACE_PX[2]) ** 2 + ((my_ - FACE_PX[1]) / FACE_PX[3]) ** 2)
        face_in = (1 - smoothstep(0.86, 1.0, fe)) * (Pw[..., 1] < -0.03)
        force = np.zeros_like(gate)
        for x0, y0, x1, y1 in FORCE_BOXES:       # navy braid ties (rows < 300) and the cream top with its panels / skirt (the big box)
            box_ = ((cx > x0) & (cx < x1) & (cy > y0) & (cy < y1)).astype(np.float32)
            if y1 < 300: box_ = box_ * (grp[mmaj] == 0)  # the ties go on the braids (hair region), never on the collar behind them
            force = np.maximum(force, box_)
        gate = np.maximum(np.maximum(gate, face_in), force)
    # the concept's own star and its glow are not projected (the model has a star mesh; the lapel under it stays plain coat)
    if name == "front":
        skip = smoothstep(STAR_SKIP[2], STAR_SKIP[2] - 6, np.hypot(cx - STAR_SKIP[0], cy - STAR_SKIP[1]))
    else:
        yel = (vimg[..., 0] > 0.86) & (vimg[..., 1] > 0.70) & (vimg[..., 2] < 0.58) & (vimg[..., 0] - vimg[..., 2] > 0.34)
        yel[:315] = False; yel[400:] = False
        skip = np.clip(sample(blur(yel.astype(np.float32), 5.0), cx, cy) * 12, 0, 1)
        print("   star pixels masked in the %s view: %d" % (name, int(yel.sum())))
    gate = gate * (1 - skip) * ~shoe
    gate = gate * smoothstep(-0.80, -0.40, N[..., 2])      # not on down-facing texels (under the chin the picture row is the neck shadow)
    w = facing * vis * not_bg * gate * valid * (MAT == 0)
    w = np.clip(np.where(valid, blur(w, 1.0), 0), 0, 1) * PROJ_STRENGTH
    w = w * (1 - Wt)                                       # earlier views have priority
    out = out * (1 - w[..., None]) + samp * w[..., None]
    Wt = Wt + w
    if name == "front": Wf = Wt.copy()
    print("view %-5s painted %.1f %% of the island texels" % (name, 100 * (w > 0.5).sum() / valid.sum()))
print("projected in total: %.1f %%" % (100 * (Wt > 0.5).sum() / valid.sum()))
# seamless join: the rule-painted base takes the brightness of the projected picture around it (per region, ratio field smoothed in 3D)
VOX = 0.01
lo3 = P[valid].min(0) - VOX; dims = np.ceil((P[valid].max(0) - lo3) / VOX).astype(int) + 2
vi = np.clip(((P - lo3) / VOX).astype(int), 0, dims - 1)
lum_b = np.maximum(base @ LUMW, 1e-3); lum_o = out @ LUMW
gain = np.ones(valid.shape, np.float32)
for r in (SKIN, HAIR, NAVY, WHITE):
    src = valid & (MAT == 0) & (mcls == r) & (Wt > 0.8)
    acc = np.zeros(tuple(dims), np.float32); cnt = np.zeros(tuple(dims), np.float32)
    np.add.at(acc, tuple(vi[src].T), np.clip(lum_o[src] / lum_b[src], 0.6, 1.4)); np.add.at(cnt, tuple(vi[src].T), 1.0)
    glob = acc.sum() / max(cnt.sum(), 1)
    for _ in range(4):                                    # box blur, about 4 cm reach
        for ax in range(3):
            acc = acc + np.roll(acc, 1, ax) + np.roll(acc, -1, ax); cnt = cnt + np.roll(cnt, 1, ax) + np.roll(cnt, -1, ax)
    c_ = cnt[tuple(vi.reshape(-1, 3).T)].reshape(valid.shape); a_ = acc[tuple(vi.reshape(-1, 3).T)].reshape(valid.shape)
    g_ = np.where(c_ > 0, a_ / np.maximum(c_, 1e-6), glob)
    k = valid & (MAT == 0) & (mcls == r)
    gain[k] = np.clip(g_[k], 0.75, 1.15)
    print("   %s: base brightness x %.3f on average where projected" % ({SKIN: "skin", HAIR: "hair", NAVY: "navy", WHITE: "white"}[r], glob))
out = out + base * ((gain - 1) * (1 - np.clip(Wt, 0, 1)))[..., None]

# neck and under-chin: both sources are blotchy there (and the concept row under the chin is the dark neck) -> paint smooth shadowed skin
row = CON_Y0 + (0.5 - Pw[..., 2]) * CON_S
c_chin = con[246:254, 496:516].reshape(-1, 3).mean(0)
c_neck = 0.5 * c_chin + 0.5 * con[263:271, 496:516].reshape(-1, 3).mean(0)
ncl = classify(out, 0.15)
neck_r = np.hypot(P[..., 0], P[..., 1] - 0.004)
cyl = (neck_r < 0.052) & (row > 252) & (row < 296)                                   # the neck itself
jaw = (np.abs(P[..., 0]) < 0.088) & (row > 241) & (row < 262) & (N[..., 2] < -0.30) & (P[..., 1] > -0.092) & (P[..., 1] < 0.035)
neck = valid & (MAT == 0) & (cyl | jaw) & ~np.isin(ncl, (NAVY, WHITE))
# colour: the skin around, heavily smoothed (so the patch has the tone of its surroundings), slightly darker where it faces down
lum = out @ LUMW
near = valid & (MAT == 0) & (np.abs(P[..., 0]) < 0.10) & (row > 222) & (row < 300) & (P[..., 1] < 0.04) & (ncl == SKIN)
src = near & (lum > 0.9 * np.percentile(lum[neck], 60)) & (out[..., 0] - out[..., 1] < 0.30)
# (a model in 3D, not a blur in the atlas: the area is cut into many small UV islands and a UV blur would leave island-shaped patches)
F = np.stack([np.ones(valid.shape), np.abs(P[..., 0]), P[..., 1], P[..., 2], N[..., 2]], -1)
coef = np.linalg.lstsq(F[src], out[src].astype(np.float64), rcond=None)[0]
lo, hi = np.percentile(out[src], 3, axis=0), np.percentile(out[src], 97, axis=0)
ncol = np.clip(F @ coef, lo, hi)
# soft geometric edges: down-facing under the jaw, the whole neck cylinder; the front of the chin keeps the projected picture
w_jaw = smoothstep(-0.12, -0.45, N[..., 2]) * smoothstep(236, 246, row) * smoothstep(264, 258, row) * smoothstep(0.094, 0.078, np.abs(P[..., 0])) * ((P[..., 1] > -0.092) & (P[..., 1] < 0.035))
w_cyl = smoothstep(0.058, 0.048, neck_r) * smoothstep(249, 256, row) * (row < 296)
w_side = np.clip(nblur(L["strict"].astype(np.float32), valid, 2.0) * 1.6, 0, 1) * (1 - smoothstep(0.3, 0.9, Wf)) * 0.9   # jaw side the front view did not paint
wn = (np.maximum(np.maximum(w_jaw, w_cyl), w_side) * (valid & (MAT == 0) & ~np.isin(ncl, (NAVY, WHITE))))[..., None]
out = out * (1 - wn) + ncol * wn
print("neck / under-chin texels painted:", int(neck.sum()))

# second pass under the coat: what the projection brought there (dark gap pixels of the picture) and the never-seen white lining
hidden = ((Wt < 0.15) & (np.abs(P[..., 0]) < 0.10) & (N[..., 2] < 0.3) & (zc < -0.12) & (np.abs(N[..., 1]) < 0.85)) | ((P[..., 1] > 0.02) & (N[..., 1] < -0.3))
out, junk2 = clean_under(out, hidden=hidden)
# coat back, lower half: faint lilac / grey smudges -> the coat's own white with its shading kept
cb = valid & (MAT == 0) & (mmaj == WHITE) & (N[..., 1] > 0.2) & (zc > -0.235) & (zc < 0.06) & (np.abs(P[..., 0]) < 0.125) & (P[..., 1] > 0.02)
lum = out @ LUMW
lloc = fill_from(lum[..., None], cb, 6.0, [float(white_mu @ LUMW)])[..., 0]
lnew = np.maximum(lum, 0.97 * lloc)
wcb = (soft(cb, 1.0, 1.5) * cb * 0.85)[..., None]
out = out * (1 - wcb) + (lnew / float(white_mu @ LUMW))[..., None] * white_mu * wcb
# braids and the hair's inner side: white flecks on the braid tips and dark olive TRELLIS texels where the hair faces the coat -> hair
ocl = classify(out, 0.104)
hair_near = msoft[..., HAIR] + msoft[..., SKIN]
braid = valid & (MAT == 0) & (P[..., 1] < -0.02) & (zc > 0.09) & (zc < 0.27) & (np.abs(P[..., 0]) > 0.035) & (np.abs(P[..., 0]) < 0.115) & (hair_near > 0.40)
inner = valid & (MAT == 0) & (P[..., 1] > 0.02) & (zc > 0.0) & (zc < 0.33) & (hair_near > 0.35) & (np.abs(P[..., 0]) < 0.16)
hbad = (braid & np.isin(ocl, (WHITE, DARK, OTHER))) | (inner & np.isin(ocl, (DARK, OTHER)))
hfill = fill_from(out, (braid | inner) & (ocl == HAIR), 5.0, hair_mu) * (0.80 + 0.20 * smoothstep(-0.6, 0.1, -N[..., 1] * (P[..., 1] > 0.02) * -1 + 0))[..., None]
wh = (soft(hbad, 1.0, 2.2) * (braid | inner))[..., None]
out = out * (1 - wh) + hfill * wh
print("under-coat second pass:", int(junk2.sum()), "| hair flecks / inner side repainted:", int(hbad.sum()))
# sleeves: undersides and armpits had leftover TRELLIS browns (never seen by any concept view) -> the sleeve's own white, a bit shaded
ocl = classify(out, 0.104)
sa, sb, t_end, s_rad = SLEEVE
slv = np.zeros(valid.shape, bool)
for sg in (1, -1):
    A = np.array(sa) * (sg, 1, 1); B = np.array(sb) * (sg, 1, 1); ab = B - A
    tt_ = ((P - A) @ ab) / (ab @ ab)
    dist = np.linalg.norm(P - (A + np.clip(tt_, 0, 1)[..., None] * ab), axis=-1)
    slv |= (tt_ > -0.12) & (tt_ < t_end) & (dist < s_rad) & (P[..., 0] * sg > 0.088) & ~((P[..., 1] > 0.055) & (P[..., 0] * sg < 0.14))
slv &= valid & (MAT == 0)
sbad = slv & ~np.isin(ocl, (WHITE, NAVY)) & (mcls != SKIN)          # the wrist skin stays
sfill = fill_from(out, slv & (ocl == WHITE), 6.0, white_mu * 0.9) * (0.90 + 0.08 * smoothstep(-0.6, 0.2, N[..., 2]))[..., None]
ws = (soft(sbad, 1.2, 2.2) * slv)[..., None]
out = out * (1 - ws) + sfill * ws
print("sleeve texels repainted:", int(sbad.sum()))
# socks near the shoe: grey dashes (pieces of the concept strap landing on the leg) -> the sock's own smooth white
lum = out @ LUMW
sock = valid & (MAT == 0) & ~shoe & (P[..., 2] < -0.385) & (np.abs(P[..., 0]) > 0.02) & (np.abs(P[..., 0]) < 0.10)
loc = fill_from(out, sock, 4.0, white_mu) @ LUMW                    # thin dark lines stand out against their own neighbourhood
mark = sock & (lum < 0.93 * loc)
mark = soft(mark, 1.2, 3.0) > 0.5
sfill = fill_from(out, sock & ~mark, 4.0, white_mu)
wm = (soft(mark, 1.0, 2.5) * sock)[..., None]
out = out * (1 - wm) + sfill * wm
# shoes: black Mary-Janes painted by rule on the TRELLIS shoe shape: toe cap, a thin white opening (the sock), a strap across the instep
top = shoe & (N[..., 2] > 0.5) & (P[..., 2] > -0.472)
u_ = np.zeros(valid.shape)
for sg in (1, -1):
    k = top & (P[..., 0] * sg > 0)
    cf = np.polyfit(P[..., 1][k], P[..., 0][k], 1)                # centre line of the foot (the toes point a little outward)
    side = P[..., 0] * sg > 0
    u_[side] = (P[..., 0] - np.polyval(cf, P[..., 1]))[side]
    print("   foot centre line x = %.3f + %.3f y" % (cf[1], cf[0]))
yy = P[..., 1]
lumS = 0.080 + 0.075 * np.clip(N[..., 2], 0, 1) ** 1.5 + 0.030 * np.clip(-N[..., 1], 0, 1)
lumS = lumS * (1 - 0.30 * smoothstep(-0.484, -0.488, P[..., 2])) * (1 + 0.35 * smoothstep(0.0012, 0.0, np.abs(P[..., 2] + 0.4835)))   # sole + welt line
scol = lumS[..., None] * np.array([1.0, 1.0, 1.10])
e = 0.0015
opening = smoothstep(-e, e, yy - (-0.052 + 0.020 * (u_ / 0.021) ** 2)) * smoothstep(0.021 + e, 0.021 - e, np.abs(u_)) * (yy < 0.012)
opening = opening * (P[..., 2] > -0.474) * (N[..., 2] > 0.15)
strap = smoothstep(-0.0345 - e, -0.0345 + e, yy) * smoothstep(-0.0225 + e, -0.0225 - e, yy) * smoothstep(-0.472, -0.468, P[..., 2])
scol = scol * (1 - opening[..., None]) + (white_mu * 1.0) * opening[..., None]
strap_col = (lumS * 1.35 + 0.025)[..., None] * np.array([1.0, 1.0, 1.10])
scol = scol * (1 - strap[..., None]) + strap_col * strap[..., None]
out[shoe] = scol[shoe]
print("sock marks cleaned:", int(mark.sum()), "| shoe texels painted:", int(shoe.sum()))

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
rim = smoothstep(yl - 1.5, yl - 0.7, fy) * (1 - smoothstep(yl + 2.5, yl + 4.0, fy)) * onface      # starts just inside the cut line: the line itself is skin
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

# ---------- 3. star badge ----------
star = (MAT == 1)
sc = P[star & inside].mean(0)
dstar = np.linalg.norm(P - sc, axis=-1) / STAR_R
t = np.clip(dstar, 0, 1)[..., None]
star_col = np.array([1.0, 0.95, 0.62]) * (1 - t) + np.array([1.0, 0.80, 0.22]) * t
out[star] = star_col[star]

# ---------- 4. padding, save ----------
out[~valid] = 0
fill, got = dilate_fill(out, valid, 10)
fill[~got] = fill[got].mean(0)            # no black between islands: small mips stay clean
Image.fromarray((np.clip(fill, 0, 1) * 255 + 0.5).astype(np.uint8)).save(b("atlas.png"))
Image.fromarray((np.clip(Wt, 0, 1) * 255).astype(np.uint8)).save(b("dbg_weight.png"))
print("wrote", b("atlas.png"))
