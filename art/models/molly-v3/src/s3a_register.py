"""Stage 3a: region map, rule-painted base, and registration of each concept view (front, back, side, mirrored side) to the model.
No colour of the raw TRELLIS file is used: the colours come from the concept views and from rules only.
  (1) per view: similarity fit (scale + shift) by silhouette overlap (geometry only)
  (2) region map of the atlas (skin, hair, navy, white, dark): the concept class seen at each visible, facing texel; rules by position and
      normal where the picture cannot decide (shoes, back hair, neck, sleeves, face); every texel no view sees takes the region of the
      nearest labelled surface in 3D
  (3) base.png: each region's concept colour, shaded by ambient occlusion and a soft top light (what no view shows keeps this)
  (4) per view: a smooth displacement field (demons on soft region maps) so hairline, braids, lapels and cuffs of the picture land on the
      model's own regions
-> labels.npz, base.png, reg_<view>.npz (fit, ux, uy in concept px, background mask, depth buffer)
Run: python s3a_register.py
"""
import numpy as np, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from paintlib import *
from PIL import Image

m = np.load(b("maps.npz"))
co, T, TUV = m["co"].astype(np.float64), m["T"], m["TUV"]
tid, P, N, MAT, inside = m["tid"], m["pos"].astype(np.float64), m["nor"], m["mat"], m["inside"]
valid = tid >= 0
cow = warp(co)
Pw = warp(P)
body = m["TM"] == 0
Tb, TUVb = T[body], TUV[body]
S_AT = valid.shape[0]

# ---------- (1) similarity fit per view (silhouette only) ----------
views = {}
for name, view in VIEWS.items():
    con8 = load_view(view)
    CS = con8.shape[0]
    flood = bg_mask(con8, 12)
    fg = ~flood
    ys, xs = np.where(fg)
    U = cow[:, 0] * view["u"][0] + cow[:, 1] * view["u"][1]
    S0 = (ys.max() - ys.min()) / (cow[:, 2].max() - cow[:, 2].min())
    Y00 = ys.min() - (0.5 - cow[:, 2].max()) * S0
    X00 = (xs.min() + xs.max()) / 2 - S0 * (U.min() + U.max()) / 2
    dep = view_depth(cow, view).astype(np.float32)
    px, py = view_px(cow, view, (S0, X00, Y00))
    ti, bc, zb = raster_front(px, py, dep, Tb, CS)
    my, mx = np.where(ti >= 0)
    um = (mx + 0.5 - X00) / S0; zm = (my + 0.5 - Y00) / S0          # silhouette pixels back in model units
    nfg = fg.sum(); best = (-1, S0, X00, Y00)
    if name == "front":
        best = (0, CON_S, CON_X0, CON_Y0)                            # hand-checked on eye / mouth rows, keep
    else:
        for ks in np.arange(0.97, 1.0301, 0.005):
            S = S0 * ks
            for dy in range(-8, 9, 2):
                for dx in range(-24, 25, 2):
                    qx = np.clip((X00 + dx + um * S).astype(int), 0, CS - 1); qy = np.clip((Y00 + dy + zm * S).astype(int), 0, CS - 1)
                    inter = fg[qy, qx].sum() * ks * ks
                    iou = inter / (nfg + len(um) * ks * ks - inter)
                    if iou > best[0]: best = (iou, S, X00 + dx, Y00 + dy)
    fit = best[1:]
    px, py = view_px(cow, view, fit)
    ti, bc, zb = raster_front(px, py, dep, Tb, CS)
    sil = ti >= 0
    # concept background: flood fill from the corners, but never inside the model silhouette core (one sleeve has the background's grey)
    sb = blur(sil.astype(np.float32), 4.0)
    conbg = (flood & ~(sb > 0.92)) | ~(sb > 0.08)
    views[name] = dict(view=view, con8=con8, fit=fit, ti=ti, bc=bc, zb=zb, sil=sil, conbg=conbg, CS=CS)
    print("%-5s fit S %.1f X0 %.1f Y0 %.1f" % (name, *fit))

# ---------- (2) region map of the atlas ----------
REG = (SKIN, HAIR, NAVY, WHITE, DARK)
lab = np.full(valid.shape, -1, np.int8)
best_w = np.zeros(valid.shape, np.float32)
best_v = np.full(valid.shape, -1, np.int8)                        # which view decided (0 front, 1 back, 2 right, 3 left)
for vk, name in enumerate(("front", "back", "right", "left")):
    v = views[name]; view = v["view"]; CS = v["CS"]
    con = v["con8"].astype(np.float32) / 255.0
    ccl = classify(con); ccl[v["conbg"]] = OTHER
    cmaj = soft_classes(ccl, ~v["conbg"], 2.0).argmax(-1)
    mx_, my_ = view_px(Pw, view, v["fit"])
    dep = view_depth(Pw, view)
    ix = np.clip(mx_.astype(int), 0, CS - 1); iy = np.clip(my_.astype(int), 0, CS - 1)
    vis = dep <= np.maximum(sample(v["zb"], mx_, my_), v["zb"][iy, ix]) + 0.008
    nd = -(N[..., 0] * view["d"][0] + N[..., 1] * view["d"][1])
    w = smoothstep(0.15, 0.55, nd) * vis * valid * (MAT == 0) * (~v["conbg"][iy, ix])
    if name == "left": w = w * 0.98                                  # the mirrored side view never wins a tie
    c = cmaj[iy, ix]
    take = (w > 0.25) & (w > best_w) & np.isin(c, REG)
    lab[take] = c[take]; best_w[take] = w[take]; best_v[take] = vk
print("region map from the concept views: %.1f %% of the island texels" % (100 * (lab >= 0).sum() / valid.sum()))

# rules (position and normal, raw units after the head fix where noted)
zc = P[..., 2]
thick = (m["thick"][T[np.clip(tid, 0, None)]] * m["bary"].astype(np.float32)).sum(-1)     # inward thickness (s2)
neck_r = np.hypot(P[..., 0], P[..., 1] - 0.004)
row = CON_Y0 + (0.5 - Pw[..., 2]) * CON_S
neck = (neck_r < 0.052) & (row > 252) & (row < 296)
fe = np.sqrt(((CON_X0 + Pw[..., 0] * CON_S - FACE_PX[0]) / FACE_PX[2]) ** 2 + ((row - FACE_PX[1]) / FACE_PX[3]) ** 2)
face = (fe < 0.86) & (Pw[..., 1] < -0.03) & (N[..., 1] < -0.2)
backhair = (Pw[..., 1] > HAIR_Y0 + 0.004) & (zc > -0.03) & (zc < 0.30)            # behind the coat's back surface: hair (see common.warp)
head_back = (zc > 0.22) & (P[..., 1] > 0.01)                                         # back of the head, behind the ears: hair
shoe = (zc <= SHOE_Z) | ((P[..., 1] < -0.016) & (zc < -0.428))
sa, sb_, t_end, s_rad = SLEEVE
slv = np.zeros(valid.shape, bool)
for sg in (1, -1):
    A = np.array(sa) * (sg, 1, 1); B = np.array(sb_) * (sg, 1, 1); ab = B - A
    tt_ = ((P - A) @ ab) / (ab @ ab)
    dist = np.linalg.norm(P - (A + np.clip(tt_, 0, 1)[..., None] * ab), axis=-1)
    slv |= (tt_ > -0.12) & (tt_ < t_end - 0.08) & (dist < s_rad) & (P[..., 0] * sg > 0.088) & ~((P[..., 1] > 0.055) & (P[..., 0] * sg < 0.14))
lab[(backhair | head_back) & ((lab == -1) | ((lab == SKIN) & (best_v == 1)))] = HAIR      # the back view's hair shadows read as skin
lab[slv & ~np.isin(lab, (WHITE, NAVY))] = WHITE                                      # sleeve undersides and armpits
seen = lab >= 0

tarm = np.zeros(valid.shape); darm = np.ones(valid.shape)
for sg in (1, -1):
    A = np.array(sa) * (sg, 1, 1); B = np.array(sb_) * (sg, 1, 1); ab = B - A
    t_ = ((P - A) @ ab) / (ab @ ab)
    tarm = np.where(P[..., 0] * sg > 0, t_, tarm)
    darm = np.where(P[..., 0] * sg > 0, np.linalg.norm(P - (A + t_[..., None] * ab), axis=-1), darm)   # distance to the arm axis
onarm = (darm < s_rad * 1.05) & (tarm > -0.10) & (np.abs(P[..., 0]) > 0.088)          # sleeve, cuff and hand

# every texel no view sees: the region of the nearest labelled surface in 3D (voxel grid, grown outward one voxel at a time).
# Arm and body are filled separately: the coat side under the arm must not inherit the cuff or the hand next to it.
VOX = 0.004
lo = P[valid].min(0) - VOX; dims = np.ceil((P[valid].max(0) - lo) / VOX).astype(int) + 2
vi = np.clip(((P - lo) / VOX).astype(int), 0, dims - 1)
for part in (onarm, ~onarm):
    votes = np.zeros(tuple(dims) + (len(REG),), np.float32)
    for k, r in enumerate(REG):
        s_ = seen & valid & part & (lab == r)
        np.add.at(votes, (vi[s_][:, 0], vi[s_][:, 1], vi[s_][:, 2], k), best_w[s_])
    grid = np.where(votes.sum(-1) > 0, votes.argmax(-1), -1).astype(np.int8)
    for it in range(80):
        need = (grid[vi[..., 0], vi[..., 1], vi[..., 2]] < 0) & valid & ~seen & part
        if not need.any(): break
        g2 = grid.copy()
        for ax in range(3):
            for sh in (1, -1):
                nb = np.roll(grid, sh, ax)
                put = (g2 < 0) & (nb >= 0)
                g2[put] = nb[put]
        grid = g2
    fill = grid[vi[..., 0], vi[..., 1], vi[..., 2]]
    tgt = ~seen & valid & part
    lab[tgt] = np.where(fill >= 0, np.array(REG, np.int8)[np.clip(fill, 0, None)], WHITE)[tgt]
# specks: a texel whose region has less than a quarter of the votes in its 12 mm neighbourhood takes the neighbourhood's region
votes = np.zeros(tuple(dims) + (len(REG),), np.float32)
for k, r in enumerate(REG):
    s_ = valid & (MAT == 0) & (lab == r)
    np.add.at(votes, (vi[s_][:, 0], vi[s_][:, 1], vi[s_][:, 2], k), 1.0)
for ax in range(3):
    votes = votes + np.roll(votes, 1, ax) + np.roll(votes, -1, ax)
vt = votes[vi[..., 0], vi[..., 1], vi[..., 2]]
li = np.searchsorted(np.array(REG), np.clip(lab, 0, None))
own = np.take_along_axis(vt, li[..., None], -1)[..., 0] / np.maximum(vt.sum(-1), 1e-6)
speck = valid & (MAT == 0) & ((own < 0.25) | ((lab == NAVY) & (own < 0.45)))     # navy flecks on the white coat: stricter
lab[speck] = np.array(REG, np.int8)[vt.argmax(-1)][speck]
print("speck texels given the neighbourhood's region:", int(speck.sum()))
# hard rules last: these places are known from the geometry whatever the pictures or the neighbours say
# skin exists only on the body: face and head front, ears, neck, hands past the sleeve, legs below the coat. Elsewhere a concept
# pixel of skin is the hand or the arm of the picture lying over the coat (the model's arms hang differently) -> neighbourhood region
skin_ok = ((Pw[..., 1] < -0.02) & (zc > 0.25)) | ((np.abs(P[..., 0]) > 0.07) & (zc > 0.24) & (zc < 0.37) & (np.abs(P[..., 1]) < 0.05)) \
    | neck | ((tarm > t_end - 0.06) & (darm < s_rad * 0.9)) | ((zc < -0.17) & (np.abs(P[..., 0]) < 0.12))
def neighbourhood(exclude):
    v_ = vt.copy()
    v_[..., REG.index(WHITE)] *= 3.0                       # off the body the coat is by far the most likely: navy must clearly dominate
    for e in exclude: v_[..., REG.index(e)] = -1
    return np.array(REG, np.int8)[v_.argmax(-1)]
bad = valid & (MAT == 0) & (lab == SKIN) & ~skin_ok
lab[bad] = neighbourhood([SKIN])[bad]
# hair exists only on the head, in the back hair (behind the coat's back) and on the two braids in front of the chest
hair_ok = (zc > 0.25) | ((Pw[..., 1] > HAIR_Y0 - 0.025) & (zc > -0.03)) \
    | ((P[..., 1] < -0.015) & (zc > 0.05) & (zc < 0.27) & (np.abs(P[..., 0]) > 0.03) & (np.abs(P[..., 0]) < 0.125) & ((zc > 0.22) | (thick < 0.05)))
bad = valid & (MAT == 0) & (lab == HAIR) & ~hair_ok
lab[bad] = neighbourhood([HAIR, SKIN])[bad]
print("skin / hair texels off the body / head moved to their neighbourhood's region:", int(bad.sum()))
# below the head navy exists only on the top and skirt between the coat's front edges, and on the cuffs
navy_ok = (zc > 0.27) | ((np.abs(P[..., 0]) < np.where(zc > 0.17, 0.058, 0.075)) & ((P[..., 1] < 0.02) | (zc < 0.0))) | (onarm & (tarm > 0.35))
# (the top's neck ring is at most 0.054 wide each side in the concept front view; its side panels lower down reach 0.075)
bad = valid & (MAT == 0) & (lab == NAVY) & ~navy_ok
lab[bad] = neighbourhood([NAVY, SKIN, HAIR])[bad]
print("navy texels off the skirt / cuffs moved to the coat:", int(bad.sum()))
bad = valid & (MAT == 0) & (lab == WHITE) & (zc > 0.30)                             # above the collar white is only highlights
lab[bad] = neighbourhood([WHITE])[bad]
lab[(P[..., 0] > 0.035) & (zc > 0.445) & valid & (MAT == 0)] = NAVY                # the bow above the head (her left)
# braids on the chest: thin hanging tubes in front of the coat (the picture's braids sit a few px off the model's, so their label can
# be coat); a thin part (inward thickness < 4 cm) in the braid zone is hair. The navy ties come from the front projection (FORCE_BOXES)
braid = (np.abs(P[..., 0]) > 0.03) & (np.abs(P[..., 0]) < 0.125) & (zc > 0.135) & (zc < 0.262) & (P[..., 1] < 0.045) & (thick < 0.04)
lab[braid & valid & (MAT == 0)] = HAIR
# the TRELLIS locks lying on the sleeves at the back (s2 tucks their tips): behind the coat, facing the body
locks = (P[..., 1] > 0.025) & (np.abs(P[..., 0]) > 0.095) & (np.abs(P[..., 0]) < HEM_XW + 0.02) & (zc > -0.05) & (zc < 0.21) & (N[..., 1] < -0.5)
lab[locks & valid & (MAT == 0)] = HAIR

lab[onarm & (tarm > 0.86) & valid & (MAT == 0)] = SKIN                    # the hand: past the navy cuff (0.70 to 0.85 of the arm axis)
lab[neck & ~np.isin(lab, (NAVY, WHITE))] = SKIN
lab[face] = SKIN
# side of the jaw and top of the neck, close to the neck axis: skin (in the side view the braid hangs over it; the model's braid is
# further out). The projection treats skin and hair as different regions here (see "strict" in s3_paint)
jaw_side = (row > 228) & (row < 266) & (np.hypot(P[..., 0], P[..., 1] + 0.01) < 0.078) & (P[..., 1] < 0.035) & ~backhair
lab[jaw_side & (lab == HAIR)] = SKIN
lab[shoe] = DARK
lab[MAT != 0] = OTHER
lab[~valid] = OTHER
print("regions (% of island texels): " + ", ".join("%s %.1f" % (nm, 100 * ((lab == r) & valid).sum() / valid.sum())
      for nm, r in (("skin", SKIN), ("hair", HAIR), ("navy", NAVY), ("white", WHITE), ("dark", DARK))))

# ---------- (3) rule-painted base: region colour from the concept, shaded by ambient occlusion and a soft top light ----------
LUMW = np.array([0.3, 0.5, 0.2], np.float32)
pal = {}
for r in REG:
    px_ = []
    for name in ("front", "back", "right"):
        v = views[name]; con = v["con8"].astype(np.float32) / 255.0
        ccl = classify(con); ccl[v["conbg"]] = OTHER
        c_ = con[ccl == r]
        if len(c_): px_.append(c_)
    c_ = np.concatenate(px_)
    l_ = c_ @ LUMW
    mid = (l_ > np.percentile(l_, 35)) & (l_ < np.percentile(l_, 85))           # the lit middle tones, not the shadows or highlights
    pal[r] = c_[mid].mean(0)
bary = m["bary"].astype(np.float32)
ao = (m["ao"][T[np.clip(tid, 0, None)]] * bary).sum(-1)
shade = (0.62 + 0.38 * ao) * (0.90 + 0.10 * np.clip(N[..., 2], -1, 1))
shade = np.maximum(shade / np.median(shade[valid & inside]), 0.62)
base = np.zeros(valid.shape + (3,), np.float32)
for r in REG:
    k = lab == r
    c_ = pal[r][None, :] * shade[k][:, None]
    l_ = (c_ @ LUMW)[:, None]
    c_ = l_ + (c_ - l_) * (1 + 0.8 * np.clip(1 - shade[k], 0, 1))[:, None]   # shadows keep the region's hue (no grey or olive)
    base[k] = np.clip(c_, 0, 1)
    print("palette %-5s %s" % ({SKIN: "skin", HAIR: "hair", NAVY: "navy", WHITE: "white", DARK: "dark"}[r], (pal[r] * 255).round().astype(int)))
base[MAT == 1] = (1.0, 0.85, 0.35)
base[MAT == 2] = (0.36, 0.11, 0.13)
np.savez_compressed(b("labels.npz"), lab=lab, strict=jaw_side & valid, shade=shade.astype(np.float32), pal=np.array([pal[r] for r in REG]), reg=np.array(REG))
Image.fromarray((np.clip(base, 0, 1) * 255 + 0.5).astype(np.uint8)).save(b("base.png"))

# ---------- (4) registration of each view to the region map ----------
onehot = np.stack([(lab == r).astype(np.float32) for r in REG], -1)
for name, v in views.items():
    view, CS, fit, ti, bc, zb, sil, conbg = v["view"], v["CS"], v["fit"], v["ti"], v["bc"], v["zb"], v["sil"], v["conbg"]
    con = v["con8"].astype(np.float32) / 255.0
    ren = np.concatenate([render_front(onehot[..., :3], ti, bc, TUVb)[0], render_front(np.concatenate([onehot[..., 3:], onehot[..., :1] * 0], -1), ti, bc, TUVb)[0][..., :2]], -1)
    mc = np.array(REG)[ren.argmax(-1)]; mc[~sil] = 6
    cc = classify(con); cc[conbg] = 6
    h = 2
    def soft(cls):
        s = np.stack([(cls == k).astype(np.float32) for k in (SKIN, HAIR, NAVY, WHITE, DARK, 6)], -1)
        s[..., 0] += s[..., 1]; s[..., 1] = 0                      # skin and blonde hair are one class here (colour cannot tell them apart)
        return blur(s, 3.0)[::h, ::h]
    F, M = soft(mc), soft(cc)
    wdata = np.ones(F.shape[:2], np.float32)
    if name == "front":
        yy, xx = np.mgrid[0:CS:h, 0:CS:h]
        fe_ = np.sqrt(((xx - FACE_PX[0]) / FACE_PX[2]) ** 2 + ((yy - FACE_PX[1]) / FACE_PX[3]) ** 2)
        wdata = smoothstep(0.55, 0.80, fe_).astype(np.float32)      # eyes / nose / mouth are anchored by rows, not by colour classes
    ux, uy = demons(F, M, wdata, iters=150, sigma=4.0, umax=view["umax"] / h)
    if name == "front":
        ramp = np.interp(yy, [r for r, _ in FACE_ROW_SHIFT], [d for _, d in FACE_ROW_SHIFT]).astype(np.float32) / h
        ux, uy = ux * wdata, uy * wdata + ramp * (1 - wdata)     # face core: only the hand-set row offset (common.FACE_ROW_SHIFT)
    err0 = np.abs(F - M).sum(-1).mean(); err1 = np.abs(F - warp_img(M, ux, uy)).sum(-1).mean()
    iou = (sil & ~conbg).sum() / (sil | ~conbg).sum()
    print("%-5s silhouette IoU %.3f | class mismatch %.4f -> %.4f | |u| mean %.2f max %.2f px"
          % (name, iou, err0, err1, np.hypot(ux, uy).mean() * h, np.hypot(ux, uy).max() * h))
    up = lambda a: np.asarray(Image.fromarray(a * h).resize((CS, CS), Image.BILINEAR))
    UX, UY = up(ux), up(uy)
    np.savez_compressed(b("reg_%s.npz" % name), ux=UX, uy=UY, conbg=conbg, zb=zb, sil=sil, fit=np.array(fit))
    cw = warp_img(con, UX, UY)
    g = np.gradient(sil.astype(np.float32)); edge = (np.abs(g[0]) + np.abs(g[1])) > 0
    ov = cw.copy(); ov[edge] = (1, 0, 0)
    Image.fromarray((ov * 255).astype(np.uint8)).save(b("dbg_overlay_%s.png" % name))
    bren, _ = render_front(base, ti, bc, TUVb)
    Image.fromarray((np.clip(bren, 0, 1) * 255).astype(np.uint8)).save(b("dbg_model_%s.png" % name))
