"""Atlas generation for Molly: 1024 palette atlas (+ 256 ORM). Procedural, baked with Pillow. No letters anywhere.
Cells are 128 px in an 8 x 8 grid. The star badge (emissive) and the goggle lens (alpha) live in the same atlas."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "build")
N_CELLS, CELL = 8, 128


def hx(s, a=255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


# name: (kind, spec..., roughness, metallic)   colours from STYLE_LOCK §Molly palette
SPEC = [
    ("skin",     "flat", hx("F3C9B4"), 0.70, 0.0),
    ("blush",    "flat", hx("F2AFA2"), 0.75, 0.0),
    ("hair",     "hair", 0.62, 0.0),
    ("navy",     "flat", hx("26305C"), 0.80, 0.0),
    ("navy_lt",  "flat", hx("3A4780"), 0.75, 0.0),
    ("coat",     "flat", hx("F2F3F7"), 0.78, 0.0),
    ("coat_dk",  "flat", hx("DADDE6"), 0.80, 0.0),
    ("sclera",   "flat", hx("F7F5F2"), 0.55, 0.0),   # matte, not glossy
    ("iris",     "iris", 0.22, 0.0),                   # #6E8FA8 with a darker rim ring, matte
    ("pupil",    "flat", hx("12141A"), 0.18, 0.0),
    ("glint",    "flat", hx("FFFFFF"), 0.50, 0.0),
    ("brow",     "flat", hx("9A7544"), 0.85, 0.0),
    ("lash",     "flat", hx("5B4334"), 0.80, 0.0),
    ("lip",      "flat", hx("E0907F"), 0.50, 0.0),
    ("mouth",    "vgrad", hx("8E3A44"), hx("C8666E"), 0.45, 0.0),
    ("shoe",     "flat", hx("20284E"), 0.55, 0.0),
    ("sole",     "flat", hx("F2F3F7"), 0.70, 0.0),
    ("sock",     "flat", hx("F5F5F8"), 0.85, 0.0),
    ("gold",     "flat", hx("DDB647"), 0.40, 0.5),
    ("star",     "flat", hx("FFD23A"), 0.40, 0.0),   # used with emissive (material Molly_Glow)
    ("frame",    "flat", hx("3B4250"), 0.45, 0.0),   # goggle frame + strap (opaque inside the BLEND material)
    ("lens",     "flat", hx("E4F0F8", 38), 0.05, 0.0),
    ("hair_dk",  "flat", hx("BE9A63"), 0.70, 0.0),   # parting line
    ("braid",    "braid", 0.65, 0.0),                 # plait segments as horizontal bands
    ("navy_sk",  "flat", hx("2B3668"), 0.80, 0.0),
    ("lidgrad",  "lidg", 0.70, 0.0),                  # upper lid: dark lash line at the margin (t=0) fading to skin by t~0.3
    ("lidrim",   "flat", hx("E2A296"), 0.65, 0.0),    # lower lid margin (moist pink)
    ("teeth",    "vgrad", hx("FBF9F4"), hx("D9D5D2"), 0.40, 0.0),
    ("hairB",    "hairB", 0.60, 0.0),                 # back hair: one lock per cell width, sheen high, golden tips
    ("skirt",    "skirt", 0.82, 0.0),                 # pleat: lit face + dark crease (u across one pleat)
    ("ear",      "flat", hx("EDB9A2"), 0.65, 0.0),    # warmer than the face (thin tissue, blood showing)
    ("lobe",     "lobe", 0.62, 0.0),                  # plait lobe: AO edges, strand lines along the lobe
    ("ribbon",   "ribbon", 0.78, 0.0),                # bow / headband: soft light centre, darker folds
]
# the 512 x 512 face map owns rows 4-7 x cols 0-3 of the 8 x 8 grid; every other cell is free
FREE = [i for i in range(N_CELLS * N_CELLS) if not (i // N_CELLS >= 4 and i % N_CELLS < 4)]
CELLS = {s[0]: FREE[i] for i, s in enumerate(SPEC)}


def cell_rc(name):
    i = CELLS[name]
    return i % N_CELLS, i // N_CELLS


def cell_uv_at(name, u, v):
    """u, v in 0..1 inside the cell (v = 0 at the top of the picture)"""
    c, r = cell_rc(name)
    m = 0.04
    return ((c + m + (1 - 2 * m) * u) / N_CELLS, 1.0 - (r + m + (1 - 2 * m) * v) / N_CELLS)


def cell_uv(name, t=0.5):
    c, r = cell_rc(name)
    return ((c + 0.5) / N_CELLS, 1.0 - (r + 0.12 + 0.76 * t) / N_CELLS)


def cell_uv_box(name, x0, y0, x1=0, y1=0):
    c, r = cell_rc(name)
    m = 0.06
    return ((c + m + (1 - 2 * m) * x0) / N_CELLS, 1.0 - (r + m + (1 - 2 * m) * y0) / N_CELLS)


FX, FZ0, FZ1 = 0.27, 0.34, -0.34


def face_uv(x, z):
    """planar front projection of the head into the 512 x 512 face region (rows 4-7, cols 0-3 of the atlas)"""
    u = (6 + (np.clip(x, -FX, FX) + FX) / (2 * FX) * 500) / 1024.0
    py = 512 + 6 + (FZ0 - np.clip(z, FZ1, FZ0)) / (FZ0 - FZ1) * 500
    return (float(u), float(1.0 - py / 1024.0))


def paint_face():
    """skin colour map of the face: warm cheeks blended into the skin (wide soft gradients, no discs), baked AO in the sockets / under the nose /
    under the lower lip / along the jaw, and a subsurface-like warm red rim toward the face edge (ears, jaw, hairline)"""
    px = np.arange(512)
    X = -FX + (np.clip(px, 6, 506) - 6) / 500 * 2 * FX
    Z = FZ0 - (np.clip(px, 6, 506) - 6) / 500 * (FZ0 - FZ1)
    XX, ZZ = np.meshgrid(X, Z)
    base = np.array([243, 201, 180.])
    col = np.ones((512, 512, 3)) * base
    rng = np.random.default_rng(3)

    def blob(cx, cz, sx, sz, rgb, amp, power=1.0):
        g = np.exp(-0.5 * (((XX - cx) / sx) ** 2 + ((ZZ - cz) / sz) ** 2)) ** power * amp
        c = np.array(rgb, float)
        col[:] = col * (1 - g[..., None]) + c * g[..., None]

    def mul(cx, cz, sx, sz, k, tint=(1.0, 1.0, 1.0)):   # multiplicative shading (AO): k = strength
        g = np.exp(-0.5 * (((XX - cx) / sx) ** 2 + ((ZZ - cz) / sz) ** 2)) * k
        col[:] = col * (1 - g[..., None] * (1 - np.array(tint)[None, None, :]))
    # forehead a touch lighter
    blob(0, 0.16, 0.20, 0.09, (250, 226, 210), 0.40)
    for s_ in (1, -1):
        # cheeks: very wide, low amplitude, two layers: reads as warm skin, never as a disc
        blob(s_ * 0.130, -0.100, 0.085, 0.060, (240, 160, 148), 0.42)
        blob(s_ * 0.120, -0.090, 0.140, 0.100, (242, 178, 160), 0.30)
        blob(s_ * 0.120, -0.040, 0.100, 0.060, (246, 196, 176), 0.12)
        # eye socket: warm, soft (no pale ring): slightly pinker orbit + AO in the inner corner and under the brow ridge
        blob(s_ * 0.096, -0.002, 0.070, 0.050, (240, 190, 172), 0.10)
        mul(s_ * 0.052, -0.020, 0.020, 0.035, 0.22, (0.90, 0.80, 0.78))      # inner corner (tear duct side) AO
        mul(s_ * 0.100, 0.034, 0.060, 0.014, 0.18, (0.92, 0.84, 0.82))       # under the brow ridge
        mul(s_ * 0.100, -0.060, 0.050, 0.010, 0.10, (0.95, 0.90, 0.88))      # faint line under the lower lid (not a crescent)
        blob(s_ * 0.0165, -0.1315, 0.0062, 0.0042, (150, 84, 82), 0.80)      # nostrils
        blob(s_ * 0.027, -0.124, 0.011, 0.010, (232, 160, 148), 0.35)        # alae
        blob(s_ * 0.052, -0.178, 0.0075, 0.0075, (206, 134, 128), 0.35)      # mouth corners
        mul(s_ * 0.058, -0.160, 0.012, 0.030, 0.12, (0.93, 0.86, 0.84))      # nasolabial AO
        mul(s_ * 0.185, -0.060, 0.050, 0.150, 0.28, (0.88, 0.70, 0.66))      # side-of-face AO toward the ear
    blob(0, -0.112, 0.022, 0.017, (240, 172, 160), 0.38)                     # nose tip
    mul(0, -0.140, 0.020, 0.008, 0.28, (0.88, 0.74, 0.72))                   # shade under the nose
    mul(0, -0.2105, 0.040, 0.011, 0.26, (0.90, 0.76, 0.74))                  # AO under the lower lip
    blob(0, -0.272, 0.080, 0.050, (244, 196, 184), 0.25)                     # chin
    blob(0, -0.152, 0.007, 0.010, (232, 168, 160), 0.28)                     # philtrum
    mul(0, -0.340, 0.200, 0.050, 0.55, (0.84, 0.66, 0.62))                   # under the jaw -> neck
    # subsurface-like warm gradient: the further from the face centre, the redder / more saturated (light scatters through thin skin)
    rr = np.sqrt((XX / 0.205) ** 2 + ((ZZ + 0.04) / 0.34) ** 2)
    t = np.clip((rr - 0.62) / 0.50, 0, 1) ** 1.6
    warm = np.array([236, 150, 128.])
    col = col * (1 - 0.55 * t[..., None]) + warm * 0.55 * t[..., None]
    # tiny low-frequency mottling so flat areas do not read as clay
    nz = rng.normal(0, 1, (64, 64))
    nz = np.asarray(Image.fromarray(((nz * 40) + 128).clip(0, 255).astype(np.uint8)).resize((512, 512), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6)), float) - 128
    col = col * (1 + nz[..., None] / 128 * 0.07)
    return np.clip(col, 0, 255).astype(np.uint8), 0.62


def make_body_atlas():
    img = np.zeros((1024, 1024, 4), np.uint8)
    img[:] = hx("F2F3F7")
    orm = np.zeros((1024, 1024, 3), np.uint8)
    orm[:] = (255, 200, 0)
    for i0_, s in enumerate(SPEC):
        i = FREE[i0_]
        c, r = i % N_CELLS, i // N_CELLS
        y0, x0 = r * CELL, c * CELL
        kind = s[1]
        if kind == "flat":
            img[y0:y0 + CELL, x0:x0 + CELL] = s[2]; rough, met = s[3], s[4]
        elif kind == "lidg":
            sk = np.array(hx("F3C9B4")[:3], float); dk = np.array([86, 62, 50.], float)
            for y in range(CELL):
                t = np.clip((y - 15) / (CELL * 0.76), 0, 1)       # t as used by cell_uv
                k = np.clip((t - 0.14) / 0.20, 0, 1) ** 0.8
                sh = np.clip((t - 0.55) / 0.45, 0, 1) * 0.07       # soft crease shadow far from the margin
                c = dk + (sk - dk) * k
                c = c * (1 - sh) + np.array([210, 150, 140.]) * sh
                img[y0 + y, x0:x0 + CELL, :3] = c.astype(np.uint8); img[y0 + y, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        elif kind == "vgrad":
            a, b = np.array(s[2], float), np.array(s[3], float)
            for y in range(CELL):
                t = np.clip((y - 12) / (CELL - 24), 0, 1)
                img[y0 + y, x0:x0 + CELL] = (a + (b - a) * t).astype(np.uint8)
            rough, met = s[4], s[5]
        elif kind in ("hair", "hairB"):
            # u = across ONE lock (valley at both edges), v = along the strand. Fine strands + sheen band + baked AO in the valley
            rng = np.random.default_rng(5 if kind == "hair" else 8)
            yy, xx = np.mgrid[0:CELL, 0:CELL] / CELL
            base = np.array([214, 177, 122.]) if kind == "hair" else np.array([208, 170, 114.])
            lite = np.array([244, 214, 154.])
            deep = np.array([150, 112, 66.])
            fine = rng.normal(0, 1, CELL)
            fine = np.convolve(fine, np.ones(3) / 3, "same")
            fine2 = np.convolve(rng.normal(0, 1, CELL), np.ones(7) / 7, "same")
            st = (fine * 0.06 + fine2 * 0.12)[None, :]
            wob = 0.04 * np.sin(yy * 9 + xx * 14 + rng.random() * 6)         # strands drift a little along v
            st = st + wob
            edge = np.abs(xx - 0.5) * 2
            ao = np.clip(edge, 0, 1) ** 2.2                                   # 0 centre, 1 valley
            if kind == "hair":
                sheen = np.exp(-((yy - 0.42) / 0.20) ** 2) * (1 - edge ** 1.6)   # broad light band across the swept cap
                tip = np.clip((yy - 0.80) / 0.20, 0, 1) * 0.30
            else:
                sheen = np.exp(-((yy - 0.18) / 0.15) ** 2) * (1 - edge ** 1.6) * 0.9 + np.exp(-((yy - 0.55) / 0.12) ** 2) * (1 - edge) * 0.35
                tip = np.clip((yy - 0.55) / 0.45, 0, 1) * 0.45
            col = np.zeros((CELL, CELL, 3))
            for ci in range(3):
                c = base[ci] * (1 + st)
                c = c * (1 - 0.30 * ao) + deep[ci] * 0.30 * ao
                c = c + (lite[ci] - c) * np.clip(sheen * 0.62, 0, 1)
                c = c + (deep[ci] - c) * tip * 0.55
                col[..., ci] = c
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = col.clip(0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        elif kind == "lobe":     # one plait lobe: u across, v along (tips at v = 0 and 1)
            rng = np.random.default_rng(13)
            yy, xx = np.mgrid[0:CELL, 0:CELL] / CELL
            base = np.array([212, 172, 114.]); lite = np.array([244, 214, 154.]); deep = np.array([140, 102, 58.])
            edge = np.abs(xx - 0.5) * 2
            ends = np.abs(yy - 0.5) * 2
            fine = np.convolve(rng.normal(0, 1, CELL), np.ones(3) / 3, "same")[None, :] * 0.12
            lines = 0.5 + 0.5 * np.sin((xx - 0.5) * 2 * np.pi * 5 + 0.7 * np.sin(yy * 5))      # strands run along the lobe
            ao = np.clip(0.65 * edge ** 2 + 0.45 * ends ** 3, 0, 1)
            sh = np.clip((1 - edge ** 1.5) * (1 - 0.6 * ends), 0, 1)
            col = np.zeros((CELL, CELL, 3))
            for ci in range(3):
                c = base[ci] * (1 + fine + 0.10 * (lines - 0.5))
                c = c * (1 - ao * 0.5) + deep[ci] * ao * 0.5
                c = c + (lite[ci] - c) * sh * 0.45
                col[..., ci] = c
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = col.clip(0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        elif kind == "ribbon":   # navy ribbon: lighter soft centre, darker folds at the edges
            yy, xx = np.mgrid[0:CELL, 0:CELL] / CELL
            edge = np.abs(xx - 0.5) * 2
            ends = np.abs(yy - 0.5) * 2
            a = np.array([62, 76, 134.]); b = np.array([30, 38, 78.])
            t = np.clip(edge ** 1.4 * 0.9 + ends ** 4 * 0.5, 0, 1)[..., None]
            col = a + (b - a) * t
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = col.clip(0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        elif kind == "skirt":    # u across one pleat: lit face, dark crease at the fold; v: waist (dark) to hem
            yy, xx = np.mgrid[0:CELL, 0:CELL] / CELL
            lit = np.array([50, 62, 116.]); dk = np.array([18, 23, 50.])
            crease = np.clip(1.0 - xx, 0, 1) ** 2.2        # u = 0 fold (dark) ... u = 1 lit pleat face
            t = (crease * 0.85 + np.clip(0.25 - yy, 0, 1) * 1.0)[..., None]
            col = lit + (dk - lit) * np.clip(t, 0, 1)
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = col.clip(0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        elif kind == "braid":    # unused (kept for older scripts)
            rough, met = s[2], s[3]
        else:  # iris: radial, #6E8FA8 mid-tone, soft darker limbal ring, lighter inner glow (uv box 6 %..94 %: radius 1 = cell edge)
            yy, xx = np.mgrid[0:CELL, 0:CELL]
            r = np.hypot((xx + 0.5) / CELL - 0.5, (yy + 0.5) / CELL - 0.5) / 0.44
            inner, mid, rim = np.array([150, 186, 208.]), np.array([108, 147, 178.]), np.array([44, 68, 98.])
            t1 = np.clip(r / 0.6, 0, 1)[..., None]; t2 = np.clip((r - 0.6) / 0.4, 0, 1)[..., None] ** 1.5
            col = inner + (mid - inner) * t1
            col = col + (rim - col) * t2
            ang = np.arctan2((yy + 0.5) / CELL - 0.5, (xx + 0.5) / CELL - 0.5)
            fib = (0.5 + 0.5 * np.sin(ang * 23) * np.sin(ang * 7 + 1.3))[..., None] * np.clip(1.1 - r, 0, 1)[..., None]
            col = col * (0.88 + 0.22 * fib)
            ypos = ((yy + 0.5) / CELL)[..., None]
            lidsh = np.clip((0.50 - ypos) / 0.40, 0, 1) ** 1.3                    # upper lid casts a soft shadow on the top of the iris
            col = col * (1 - 0.50 * lidsh) + np.array([30, 40, 60.]) * 0.50 * lidsh
            bounce = np.clip((ypos - 0.62) / 0.30, 0, 1) ** 1.5 * np.clip(1.0 - r[..., None], 0, 1)   # light bounces into the lower iris
            col = col + (np.array([190, 214, 230.]) - col) * 0.35 * bounce
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = np.clip(col, 0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        orm[y0:y0 + CELL, x0:x0 + CELL] = (255, int(rough * 255), int(met * 255))
    face, froug = paint_face()
    img[512:1024, 0:512, :3] = face; img[512:1024, 0:512, 3] = 255
    orm[512:1024, 0:512] = (255, int(froug * 255), 0)
    return Image.fromarray(img, "RGBA"), Image.fromarray(orm, "RGB").resize((256, 256), Image.NEAREST)


def write_all(outdir=OUT):
    os.makedirs(outdir, exist_ok=True)
    body, orm = make_body_atlas()
    body.save(os.path.join(outdir, "molly_atlas_1024.png"))
    orm.save(os.path.join(outdir, "molly_orm_256.png"))


if __name__ == "__main__":
    write_all(sys.argv[1] if len(sys.argv) > 1 else OUT)
