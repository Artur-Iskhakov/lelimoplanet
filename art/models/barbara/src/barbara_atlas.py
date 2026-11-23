"""Atlas generation for Barbara: 1024 body/visor palette atlas (+ ORM) and 512 emotion-glyph atlas.
Procedural, baked to PNG with Pillow. Pictograms only (no letters). Run directly to (re)write the PNGs.
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "build")
N_CELLS = 8          # 8 x 8 cells of 128 px in the 1024 atlas
CELL = 128


def hx(s, a=255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


# name: (kind, spec..., roughness, metallic)
SPEC = [
    ("suit",      "flat", hx("ECE8E2"), 0.42, 0.0),
    ("seam",      "flat", hx("C9C4BC"), 0.50, 0.0),
    ("glove",     "flat", hx("8C918D"), 0.65, 0.0),
    ("accent",    "flat", hx("F2B42E"), 0.55, 0.0),      # Barbara yellow (STYLE_LOCK palette)
    ("accent_dk", "flat", hx("E39A1E"), 0.55, 0.0),      # accent deep
    ("skin",      "flat", hx("E6B82C"), 0.75, 0.0),      # face fur
    ("throat",    "flat", hx("F2D26A"), 0.75, 0.0),
    ("eyewhite",  "flat", hx("0B0605"), 0.06, 0.0),      # eyeball: near-black, glossy
    ("pupil",     "flat", hx("000000"), 0.05, 0.0),
    ("glint",     "flat", hx("FFFFFF"), 0.10, 0.0),
    ("badge",     "flat", hx("6E6965"), 0.40, 0.0),
    ("metal",     "flat", hx("5A6064"), 0.35, 0.9),
    ("inner",     "flat", hx("FBFCFD"), 0.80, 0.0),      # near-white helmet interior (Finn lesson: lighter)
    ("nostril",   "flat", hx("3A241C"), 0.60, 0.0),
    ("lip",       "flat", hx("7A3A30"), 0.50, 0.0),
    ("skin_throat", "fur", 0.75, 0.0),                    # crown stripe (top) -> fur -> lighter chin
    ("mouth",     "vgrad", hx("A8434F"), hx("E8808A"), 0.35, 0.0),
    ("visor",     "flat", hx("E4F0F8", 30), 0.05, 0.0),
    ("visor_hl",  "radial", 0.92, 0.05, 0.0),
    ("antenna",   "noise", hx("6E6965"), 0.95, 0.0),
    ("antenna_tip", "noise", hx("4A3626"), 0.95, 0.0),
    ("wing",      "wing", 0.15, 0.0),                     # translucent membrane + veins (alpha)
    ("nose",      "flat", hx("4A3626"), 0.30, 0.0),
]
CELLS = {s[0]: i for i, s in enumerate(SPEC)}


def cell_rc(name):
    i = CELLS[name]
    return i % N_CELLS, i // N_CELLS  # col, row from top


def cell_uv(name, t=0.5):
    """UV (Blender convention, v up) of a point inside a cell. t = 0..1 top->bottom for gradient cells."""
    c, r = cell_rc(name)
    return ((c + 0.5) / N_CELLS, 1.0 - (r + 0.12 + 0.76 * t) / N_CELLS)


def cell_uv_box(name, x0, y0, x1, y1):
    """UV for a point at fractional (x, y-from-top) inside a cell, with a 6 % safety margin."""
    c, r = cell_rc(name)
    m = 0.06
    fx = m + (1 - 2 * m) * x0
    fy = m + (1 - 2 * m) * y0
    return ((c + fx) / N_CELLS, 1.0 - (r + fy) / N_CELLS)


def make_body_atlas():
    img = np.zeros((1024, 1024, 4), np.uint8)
    img[:] = hx("FF00FF", 0)
    orm = np.zeros((1024, 1024, 3), np.uint8)
    orm[:] = (255, 200, 0)
    for i, s in enumerate(SPEC):
        c, r = i % N_CELLS, i // N_CELLS
        y0, x0 = r * CELL, c * CELL
        kind = s[1]
        if kind == "flat":
            img[y0:y0 + CELL, x0:x0 + CELL] = s[2]
            rough, met = s[3], s[4]
        elif kind == "vgrad":
            a, b = np.array(s[2], float), np.array(s[3], float)
            for y in range(CELL):
                t = np.clip((y - 12) / (CELL - 24), 0, 1)
                t = t * t * (3 - 2 * t)
                img[y0 + y, x0:x0 + CELL] = (a + (b - a) * t).astype(np.uint8)
            rough, met = s[4], s[5]
        elif kind == "fur":
            stops = [(0.0, hx("4A3626")), (0.20, hx("4A3626")), (0.34, hx("E6B82C")), (0.78, hx("E6B82C")), (1.0, hx("F4D870"))]
            for y in range(CELL):
                t = np.clip((y - 8) / (CELL - 16), 0, 1)
                for k in range(len(stops) - 1):
                    if t <= stops[k + 1][0] or k == len(stops) - 2:
                        u = np.clip((t - stops[k][0]) / (stops[k + 1][0] - stops[k][0]), 0, 1)
                        u = u * u * (3 - 2 * u)
                        img[y0 + y, x0:x0 + CELL] = (np.array(stops[k][1], float) + (np.array(stops[k + 1][1], float) - np.array(stops[k][1], float)) * u).astype(np.uint8)
                        break
            rough, met = s[2], s[3]
        elif kind == "noise":
            rng = np.random.default_rng(7 + i)
            base = np.array(s[2][:3], float)
            n = rng.normal(0, 1, (CELL, CELL))
            n = np.asarray(Image.fromarray(((n * 40) + 128).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), float) - 128
            f = 1 + n / 128 * 1.6
            for ci in range(3):
                img[y0:y0 + CELL, x0:x0 + CELL, ci] = np.clip(base[ci] * f, 0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[3], s[4]
        elif kind == "wing":
            S4 = 4; W = CELL * S4
            rng = np.random.default_rng(11)
            # irregular membrane cells (Voronoi) + a few long veins from the root (left) to the tip (right); u along the wing, v across
            seeds = rng.uniform(0.02, 0.98, (30, 2)) * W
            yy, xx = np.mgrid[0:W, 0:W]
            dist = np.stack([(xx - sx) ** 2 + (yy - sy) ** 2 for sx, sy in seeds])
            srt = np.sort(dist, axis=0)
            edge = (np.sqrt(srt[1]) - np.sqrt(srt[0])) < W * 0.012
            im = Image.new("RGBA", (W, W), (244, 246, 248, 78))
            arr = np.asarray(im).copy()
            arr[edge] = (180, 174, 166, 150)
            im = Image.fromarray(arr, "RGBA")
            d = ImageDraw.Draw(im)
            for fy in (0.12, 0.30, 0.46, 0.62, 0.80):
                pts = [(0.0, 0.5 * W)] + [(W * t, W * (0.5 + (fy - 0.5) * min(1.0, t * 1.6) * (1 - 0.35 * t * t))) for t in np.linspace(0.08, 1, 10)]
                d.line(pts, fill=(160, 154, 146, 215), width=int(W * 0.011), joint="curve")
            im = im.resize((CELL, CELL), Image.LANCZOS)
            img[y0:y0 + CELL, x0:x0 + CELL] = np.asarray(im)
            rough, met = s[2], s[3]
        else:  # radial alpha blob
            yy, xx = np.mgrid[0:CELL, 0:CELL]
            d = np.hypot(xx - CELL / 2, yy - CELL / 2) / (CELL * 0.46)
            a = np.clip(1 - d, 0, 1) ** 1.6 * s[2]
            blob = np.zeros((CELL, CELL, 4), np.uint8)
            blob[..., :3] = 255
            blob[..., 3] = (a * 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL] = blob
            rough, met = s[3], s[4]
        orm[y0:y0 + CELL, x0:x0 + CELL] = (255, int(rough * 255), int(met * 255))  # R = AO (none baked), G = rough, B = metal
    # unused cells: neutral (suit colour) so mip bleed never shows magenta
    for i in range(len(SPEC), N_CELLS * N_CELLS):
        c, r = i % N_CELLS, i // N_CELLS
        img[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = hx("ECE8E2")
    face = make_face()
    img[512:768, 0:256] = np.asarray(face)
    orm[512:768, 0:256] = (255, 205, 0)
    return Image.fromarray(img, "RGBA"), Image.fromarray(orm, "RGB").resize((256, 256), Image.NEAREST)  # cells are flat: 256 px is enough, same UVs


FACE_BOX = (0, 512, 256, 768)   # pixel box of the planar face map in the 1024 atlas


def make_face(N=256):
    """planar (front) fur map of the head: fx = x across the head, fy = top -> bottom. Dark crown + V stripe, light muzzle, baked fur fuzz."""
    S2 = 2
    W = N * S2
    rng = np.random.default_rng(3)
    fur = np.array([230, 184, 44], float); light = np.array([244, 214, 112], float); dark = np.array([74, 54, 38], float)
    yy, xx = np.mgrid[0:W, 0:W] / W
    col = np.ones((W, W, 3)) * fur
    # light muzzle / chin
    m = np.clip(1 - (((xx - 0.5) / 0.26) ** 2 + ((yy - 0.74) / 0.18) ** 2), 0, 1)
    col = col + (light - fur) * (m ** 0.7)[..., None]
    # dark crown band + V stripe running down between the eyes
    band = (yy < 0.13 + 0.03 * np.sin(xx * 9)).astype(float)
    vh = np.clip(1 - np.abs(xx - 0.5) / (0.17 * np.clip(1 - (yy - 0.05) / 0.36, 0, 1) + 1e-6), 0, 1) * (yy > 0.05) * (yy < 0.41)
    stripe = np.maximum(band, (vh > 0).astype(float))
    stripe = np.asarray(Image.fromarray((stripe * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(W * 0.012)), float) / 255
    col = col + (dark - col) * stripe[..., None]
    # fuzz: per-pixel noise + short strands radiating from the face centre
    n = rng.normal(0, 1, (W, W))
    n = np.asarray(Image.fromarray((n * 40 + 128).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), float) - 128
    col = col * (1 + n[..., None] / 128 * 1.3)
    im = Image.fromarray(col.clip(0, 255).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(im)
    for _ in range(2600):
        x, y = rng.uniform(0, W, 2)
        ang = math.atan2(y - 0.45 * W, x - 0.5 * W) + rng.normal(0, 0.3)
        L = rng.uniform(5, 11) * S2 / 2
        k = rng.choice([0.86, 1.10])
        px = im.getpixel((int(x), int(y)))
        c = tuple(int(min(255, v * k)) for v in px[:3]) + (255,)
        d.line([(x, y), (x + L * math.cos(ang), y + L * math.sin(ang))], fill=c, width=2)
    return im.resize((N, N), Image.LANCZOS)


# ---------------- emotion glyph atlas (512 x 512, 3 x 2 cells of 170 x 256) ----------------
EMOTIONS = ["happy", "laugh", "surprised", "thinking", "sad", "determined"]
MINT = (125, 255, 190)
EMO_RGB = {"happy": (255, 200, 60), "laugh": (255, 170, 50), "surprised": (70, 225, 255), "thinking": (95, 215, 255),
           "sad": (95, 150, 255), "determined": (255, 90, 50)}
SS = 4


def _canvas(w, h):
    im = Image.new("L", (w * SS, h * SS), 0)
    return im, ImageDraw.Draw(im)


def _lw(w, f=0.10):
    return max(2, int(w * SS * f))


def _line(d, pts, w):
    d.line(pts, fill=255, width=w, joint="curve")
    for p in (pts[0], pts[-1]):
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=255)


def _arc(d, box, a0, a1, w):
    d.arc(box, a0, a1, fill=255, width=w)
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    rx, ry = (box[2] - box[0]) / 2, (box[3] - box[1]) / 2
    for a in (a0, a1):
        x, y = cx + (rx - w / 2) * math.cos(math.radians(a)), cy + (ry - w / 2) * math.sin(math.radians(a))
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=255)


def g_top(name, w, h):
    im, d = _canvas(w, h); W, H = w * SS, h * SS; lw = _lw(min(w, h), 0.17)
    cx, cy = W / 2, H / 2
    if name == "happy":      # smile arc
        _arc(d, [W * .2, H * .02, W * .8, H * 1.0], 25, 155, lw)
    elif name == "laugh":    # > smile <
        _line(d, [(W * .08, H * .22), (W * .26, H * .5), (W * .08, H * .78)], lw)
        _line(d, [(W * .92, H * .22), (W * .74, H * .5), (W * .92, H * .78)], lw)
        _arc(d, [W * .34, H * .15, W * .66, H * .85], 25, 155, lw)
    elif name == "surprised":  # exclamation mark
        _line(d, [(cx, H * .06), (cx, H * .56)], int(lw * 1.4))
        r = lw * 0.85; d.ellipse([cx - r, H * .86 - r, cx + r, H * .86 + r], fill=255)
    elif name == "thinking":   # question mark
        _arc(d, [cx - W * .16, H * .02, cx + W * .16, H * .52], 180, 450, lw)
        _line(d, [(cx + W * .0, H * .52), (cx, H * .66)], lw)
        r = lw * 0.85; d.ellipse([cx - r, H * .88 - r, cx + r, H * .88 + r], fill=255)
    elif name == "sad":        # tear drop
        r = H * .27; ccy = H * .66
        d.ellipse([cx - r, ccy - r, cx + r, ccy + r], fill=255)
        d.polygon([(cx, H * .04), (cx - r * .92, ccy - r * .35), (cx + r * .92, ccy - r * .35)], fill=255)
    else:                      # determined: brow chevron pointing down
        _line(d, [(W * .12, H * .22), (cx, H * .78), (W * .88, H * .22)], int(lw * 1.2))
    return im


def g_side(name, w, h, side):
    """side = -1 (left of face as seen by the viewer) or +1"""
    im, d = _canvas(w, h); W, H = w * SS, h * SS; lw = _lw(min(w, h), 0.20)
    cx, cy = W / 2, H / 2
    s = side
    if name == "happy":      # ( and )
        if s < 0: _arc(d, [W * .35, H * .1, W * 1.25, H * .9], 120, 240, lw)
        else:     _arc(d, [-W * .25, H * .1, W * .65, H * .9], -60, 60, lw)
    elif name == "laugh":    # three burst strokes pointing away from the face
        for ang in (-35, 0, 35):
            a = math.radians(ang)
            ix, iy = cx - s * W * .30, cy + H * .10 * math.sin(a)
            ox, oy = cx + s * W * .38 * math.cos(a), cy + H * .46 * math.sin(a)
            _line(d, [(ix, iy), (ox, oy)], lw)
    elif name == "surprised":  # ring with dot
        r = min(W, H) * .42
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=255, width=lw)
        r2 = lw * .75; d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=255)
    elif name == "thinking":   # three dots going up diagonally
        r = lw * .75
        for k in range(3):
            x = cx + s * (k - 1) * W * .20; y = cy + (1 - k) * H * .26
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    elif name == "sad":        # two falling dashes
        for k in range(2):
            x = cx + (k - .5) * W * .45
            _line(d, [(x - s * W * .12, cy - H * .38 + k * H * .12), (x + s * W * .12, cy + H * .05 + k * H * .12)], lw)
    else:                      # determined: down arrow
        _line(d, [(cx, H * .06), (cx, H * .92)], lw)
        _line(d, [(cx - W * .3, H * .64), (cx, H * .94), (cx + W * .3, H * .64)], lw)
    return im


def make_emotion_atlas():
    out = np.zeros((512, 512, 4), np.uint8)
    for k, name in enumerate(EMOTIONS):
        big = Image.new("L", (512, 512), 0)
        c, r = k % 3, k // 3
        x0, y0 = c * 171, r * 256
        cw, ch = 170, 256
        m = 4
        tw, th = int((cw - 2 * m) * 1.0), int(ch * .46)
        top = g_top(name, tw, th).resize((tw, th), Image.LANCZOS)
        sw, sh = int(cw * .44), int(ch * .44)
        lft = g_side(name, sw, sh, -1).resize((sw, sh), Image.LANCZOS)
        rgt = g_side(name, sw, sh, +1).resize((sw, sh), Image.LANCZOS)
        big.paste(top, (x0 + m, y0 + 6))
        big.paste(lft, (x0 + 4, y0 + int(ch * .52)))
        big.paste(rgt, (x0 + cw - 4 - sw, y0 + int(ch * .52)))
        core = np.asarray(big, float) / 255
        glow = np.asarray(big.filter(ImageFilter.GaussianBlur(3)), float) / 255
        a_ = np.clip(np.maximum(core, 0.40 * glow), 0, 1)
        hot = core ** 3
        col = EMO_RGB[name]
        cell = (slice(y0, y0 + ch), slice(x0, x0 + cw))
        for i in range(3):
            ch_ = np.clip(col[i] + (255 - col[i]) * hot * .55, 0, 255)
            out[..., i][cell] = ch_[cell].astype(np.uint8)
        out[..., 3][cell] = (a_[cell] * 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


# sub-region fractions (of the 170 x 256 cell) used for decal quad UVs (x0, y0, x1, y1; y from top)
GLYPH_REGIONS = {
    "top": (4 / 170, 6 / 256, 166 / 170, (6 + int(256 * .46)) / 256),
    "left": (4 / 170, int(256 * .52) / 256, (4 + int(170 * .44)) / 170, (int(256 * .52) + int(256 * .44)) / 256),
    "right": ((170 - 4 - int(170 * .44)) / 170, int(256 * .52) / 256, 166 / 170, (int(256 * .52) + int(256 * .44)) / 256),
}


def write_all(outdir=OUT):
    os.makedirs(outdir, exist_ok=True)
    body, orm = make_body_atlas()
    body.save(os.path.join(outdir, "barbara_atlas_1024.png"))
    orm.save(os.path.join(outdir, "barbara_orm_256.png"))
    make_emotion_atlas().save(os.path.join(outdir, "barbara_emote_512.png"))


if __name__ == "__main__":
    write_all(sys.argv[1] if len(sys.argv) > 1 else OUT)
