"""Stage 3a: register each concept view (front, back, side, mirrored side) to the model.
The TRELLIS mesh was generated from the front picture, so after the head-height fix (common.warp) outlines agree within a few pixels.
Per view: (1) similarity fit (scale + shift) by silhouette overlap, (2) a smooth displacement field (demons on soft material maps:
background, skin, hair, navy, white, dark) so hairline, braids, lapels and cuffs of the picture land on the model's own.
-> reg_<view>.npz (fit, ux, uy in concept px, background mask, depth buffer)
Run: python s3a_register.py
"""
import numpy as np, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from paintlib import *
from PIL import Image

m = np.load(b("maps.npz"))
co, T, TUV = m["co"].astype(np.float64), m["T"], m["TUV"]
tex = np.asarray(Image.open(b("bake.png")).convert("RGB")).astype(np.float32) / 255.0
cow = warp(co)
body = m["TM"] == 0
Tb, TUVb = T[body], TUV[body]

for name, view in VIEWS.items():
    con8 = load_view(view); con = con8.astype(np.float32) / 255.0
    CS = con.shape[0]
    flood = bg_mask(con8, 12)
    fg = ~flood
    ys, xs = np.where(fg)
    U = cow[:, 0] * view["u"][0] + cow[:, 1] * view["u"][1]
    S0 = (ys.max() - ys.min()) / (cow[:, 2].max() - cow[:, 2].min())
    Y00 = ys.min() - (0.5 - cow[:, 2].max()) * S0
    X00 = (xs.min() + xs.max()) / 2 - S0 * (U.min() + U.max()) / 2
    # (1) similarity fit by silhouette IoU, coarse search round the bounding-box guess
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
    ren, sil = render_front(tex, ti, bc, TUVb)
    # concept background: flood fill from the corners, but never inside the model silhouette core (one sleeve has the background's grey)
    sb = blur(sil.astype(np.float32), 4.0)
    conbg = (flood & ~(sb > 0.92)) | ~(sb > 0.08)
    mc = classify(ren, 0.104); mc[~sil] = 6
    cc = classify(con); cc[conbg] = 6
    h = 2
    def soft(cls):
        s = np.stack([(cls == k).astype(np.float32) for k in (SKIN, HAIR, NAVY, WHITE, DARK, 6)], -1)
        return blur(s, 3.0)[::h, ::h]
    F, M = soft(mc), soft(cc)
    wdata = np.ones(F.shape[:2], np.float32)
    if name == "front":
        yy, xx = np.mgrid[0:CS:h, 0:CS:h]
        fe = np.sqrt(((xx - FACE_PX[0]) / FACE_PX[2]) ** 2 + ((yy - FACE_PX[1]) / FACE_PX[3]) ** 2)
        wdata = smoothstep(0.55, 0.80, fe).astype(np.float32)      # eyes / nose / mouth are anchored by rows, not by colour classes
    ux, uy = demons(F, M, wdata, iters=150, sigma=4.0, umax=view["umax"] / h)
    err0 = np.abs(F - M).sum(-1).mean(); err1 = np.abs(F - warp_img(M, ux, uy)).sum(-1).mean()
    iou = (sil & ~conbg).sum() / (sil | ~conbg).sum()
    print("%-5s fit S %.1f X0 %.1f Y0 %.1f | silhouette IoU %.3f | class mismatch %.4f -> %.4f | |u| mean %.2f max %.2f px"
          % (name, fit[0], fit[1], fit[2], iou, err0, err1, np.hypot(ux, uy).mean() * h, np.hypot(ux, uy).max() * h))
    up = lambda a: np.asarray(Image.fromarray(a * h).resize((CS, CS), Image.BILINEAR))
    UX, UY = up(ux), up(uy)
    np.savez_compressed(b("reg_%s.npz" % name), ux=UX, uy=UY, conbg=conbg, zb=zb, sil=sil, fit=np.array(fit))
    cw = warp_img(con, UX, UY)
    g = np.gradient(sil.astype(np.float32)); edge = (np.abs(g[0]) + np.abs(g[1])) > 0
    ov = cw.copy(); ov[edge] = (1, 0, 0)
    Image.fromarray((ov * 255).astype(np.uint8)).save(b("dbg_overlay_%s.png" % name))
    Image.fromarray((ren * 255).astype(np.uint8)).save(b("dbg_model_%s.png" % name))
