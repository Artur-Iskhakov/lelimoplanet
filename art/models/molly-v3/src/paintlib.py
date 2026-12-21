"""numpy/PIL helpers for the paint stage."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def hsv(rgb):
    r, g, b_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rc = np.where(m, (mx - r) / np.where(m, d, 1), 0); gc = np.where(m, (mx - g) / np.where(m, d, 1), 0); bc = np.where(m, (mx - b_) / np.where(m, d, 1), 0)
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2 + rc - bc, 4 + gc - rc))
    h = (h / 6.0) % 1.0 * 360
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


SKIN, HAIR, NAVY, WHITE, DARK, OTHER = 0, 1, 2, 3, 4, 5


def classify(rgb, gb_thr=0.122):
    """rough material classes from colour (float rgb 0..1). Skin and blonde hair share a hue; (G-B)/R separates them (skin ~0.08, hair ~0.16)."""
    h, s, v = hsv(rgb)
    gb = (rgb[..., 1] - rgb[..., 2]) / np.maximum(rgb[..., 0], 1e-3)
    c = np.full(rgb.shape[:-1], OTHER, np.int8)
    warm = ((h < 60) | (h > 340)) & (s > 0.10) & (v > 0.25)
    c[warm & (gb < gb_thr)] = SKIN
    c[warm & (gb >= gb_thr)] = HAIR
    c[(s <= 0.10) & (v > 0.55)] = WHITE
    c[(h > 200) & (h < 275) & (s > 0.18) & (v > 0.12)] = NAVY
    c[(h > 200) & (h < 275) & (s > 0.08) & (v > 0.4) & (v < 0.68)] = NAVY       # lit headband
    c[v <= 0.25] = np.where((h[v <= 0.25] > 200) & (h[v <= 0.25] < 275) & (s[v <= 0.25] > 0.2), NAVY, DARK)
    return c


def blur(a, r):
    """separable gaussian blur of a float array (H,W) or (H,W,C), edge-clamped"""
    a = np.asarray(a, np.float32)
    n = max(1, int(np.ceil(r * 3)))
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / max(r, 1e-6)) ** 2); k /= k.sum()
    for ax in (0, 1):
        pad = [(0, 0)] * a.ndim; pad[ax] = (n, n)
        ap = np.pad(a, pad, mode="edge")
        acc = np.zeros_like(a)
        for i, w in enumerate(k):
            sl = [slice(None)] * a.ndim; sl[ax] = slice(i, i + a.shape[ax])
            acc += ap[tuple(sl)] * w
        a = acc
    return a


def sample(img, x, y):
    """bilinear sample of float image (H,W,C) at pixel-centre coordinates x, y (arrays)"""
    H, W = img.shape[:2]
    fx = np.clip(x - 0.5, 0, W - 1.001); fy = np.clip(y - 0.5, 0, H - 1.001)
    x0 = np.floor(fx).astype(int); y0 = np.floor(fy).astype(int)
    tx = (fx - x0)[..., None]; ty = (fy - y0)[..., None]
    if img.ndim == 2:
        tx = tx[..., 0]; ty = ty[..., 0]
    return (img[y0, x0] * (1 - tx) + img[y0, x0 + 1] * tx) * (1 - ty) + (img[y0 + 1, x0] * (1 - tx) + img[y0 + 1, x0 + 1] * tx) * ty


def raster_depth(co, T, px, py, depth, size, k):
    """z-buffer of triangles in an image frame. px, py: per-vertex pixel coords (already multiplied by k); depth: per-vertex (smaller = nearer)"""
    zb = np.full((size * k, size * k), 1e9, np.float32)
    A = np.stack([px[T], py[T]], -1)      # (nt,3,2)
    D = depth[T]
    for t in range(len(T)):
        a, b_, c = A[t]
        x0 = max(int(np.floor(min(a[0], b_[0], c[0]))), 0); x1 = min(int(np.ceil(max(a[0], b_[0], c[0]))), size * k - 1)
        y0 = max(int(np.floor(min(a[1], b_[1], c[1]))), 0); y1 = min(int(np.ceil(max(a[1], b_[1], c[1]))), size * k - 1)
        if x1 < x0 or y1 < y0: continue
        d = (b_[1] - c[1]) * (a[0] - c[0]) + (c[0] - b_[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        w0 = ((b_[1] - c[1]) * (xs - c[0]) + (c[0] - b_[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        w2 = 1 - w0 - w1
        m = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not m.any(): continue
        z = w0 * D[t, 0] + w1 * D[t, 1] + w2 * D[t, 2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        mm = m & (z < sub)
        sub[mm] = z[mm]
    return zb


def dilate_fill(img, valid, iters=12):
    """grow colours into empty texels (island padding)"""
    img = img.copy(); valid = valid.copy()
    for _ in range(iters):
        acc = np.zeros_like(img); cnt = np.zeros(valid.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            sv = np.roll(np.roll(valid, dy, 0), dx, 1); si = np.roll(np.roll(img, dy, 0), dx, 1)
            acc += si * sv[..., None]; cnt += sv
        new = (~valid) & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        valid |= new
    return img, valid


def bg_mask(con_u8, thresh=14):
    """background of the concept image: flood fill from the four corners"""
    im = Image.fromarray(con_u8).convert("RGB")
    W, H = im.size
    for xy in ((0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1), (W // 2, 2)):
        ImageDraw.floodfill(im, xy, (255, 0, 255), thresh=thresh)
    a = np.asarray(im)
    return (a[..., 0] == 255) & (a[..., 1] == 0) & (a[..., 2] == 255)


def nblur(a, mask, r):
    """blur that ignores texels outside mask (normalised convolution)"""
    mk = mask.astype(np.float32)
    num = blur(a * (mk[..., None] if a.ndim == 3 else mk), r); den = blur(mk, r)
    return num / np.maximum(den[..., None] if a.ndim == 3 else den, 1e-6)


def soft_classes(cls, mask, r, n=6):
    """per-class membership maps, smoothed (so single-pixel class noise disappears); returns (H,W,n)"""
    return np.stack([nblur((cls == k).astype(np.float32), mask, r) for k in range(n)], -1)


def raster_front(px, py, depth, T, size):
    """z-buffered triangle raster in an image frame -> (tri index map (-1 = empty), barycentrics). px, py, depth are per vertex."""
    zb = np.full((size, size), 1e9, np.float32)
    ti = -np.ones((size, size), np.int32)
    bc = np.zeros((size, size, 3), np.float32)
    A = np.stack([px[T], py[T]], -1); D = depth[T]
    for t in range(len(T)):
        a, b_, c = A[t]
        x0 = max(int(np.floor(min(a[0], b_[0], c[0]))), 0); x1 = min(int(np.ceil(max(a[0], b_[0], c[0]))), size - 1)
        y0 = max(int(np.floor(min(a[1], b_[1], c[1]))), 0); y1 = min(int(np.ceil(max(a[1], b_[1], c[1]))), size - 1)
        if x1 < x0 or y1 < y0: continue
        d = (b_[1] - c[1]) * (a[0] - c[0]) + (c[0] - b_[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        w0 = ((b_[1] - c[1]) * (xs - c[0]) + (c[0] - b_[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        w2 = 1 - w0 - w1
        z = w0 * D[t, 0] + w1 * D[t, 1] + w2 * D[t, 2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        mm = (w0 >= 0) & (w1 >= 0) & (w2 >= 0) & (z < sub)
        if not mm.any(): continue
        sub[mm] = z[mm]
        ti[y0:y1 + 1, x0:x1 + 1][mm] = t
        bc[y0:y1 + 1, x0:x1 + 1][mm] = np.stack([w0, w1, w2], -1)[mm]
    return ti, bc, zb


def render_front(tex, ti, bc, TUV):
    """colour image of the model in the raster frame: texture lookup through the per-pixel triangle + barycentrics"""
    H = tex.shape[0]
    ok = ti >= 0
    uv = (TUV[ti[ok]] * bc[ok][:, :, None]).sum(1)
    out = np.zeros(ti.shape + (3,), np.float32)
    out[ok] = sample(tex, uv[:, 0] * H, (1 - uv[:, 1]) * H)
    return out, ok


def warp_img(img, ux, uy):
    """img sampled at p + u(p)"""
    H, W = img.shape[:2]
    xs, ys = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    return sample(img, xs + ux, ys + uy)


def demons(F, M, wdata, iters=120, sigma=5.0, umax=12.0):
    """displacement u so that M(p + u(p)) ~ F(p), for multi-channel soft maps F, M (H,W,C). wdata (H,W): where the data term counts."""
    H, W = F.shape[:2]
    ux = np.zeros((H, W), np.float32); uy = np.zeros((H, W), np.float32)
    for it in range(iters):
        Mw = warp_img(M, ux, uy)
        gy, gx = np.gradient(Mw, axis=(0, 1))
        diff = F - Mw
        den = (gx ** 2 + gy ** 2).sum(-1) + (diff ** 2).sum(-1) + 1e-4
        dx = (diff * gx).sum(-1) / den * wdata; dy = (diff * gy).sum(-1) / den * wdata
        ux = blur(np.clip(ux + dx, -umax, umax), sigma); uy = blur(np.clip(uy + dy, -umax, umax), sigma)
    return ux, uy
