"""Molly v3b atlas: one 1024 base-colour atlas (+ 256 ORM). Procedural, Pillow + numpy. No letters.
Layout (pixels): face skin 512x512 at (0,0) with a planar front mapping; hair strands 256x256 at (512,0); braid 128 at (768,0); iris 128 at (896,0);
flat palette cells of 128 px fill the rest. No third-party textures: MakeHuman contributes geometry only."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "build")
A = 1024


def hx(s, a=255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


# flat cells: name -> (rgba, roughness, metallic)
FLAT = {
    "skin": (hx("F1C9B1"), 0.62, 0.0), "navy": (hx("26305C"), 0.80, 0.0), "navy_lt": (hx("3A4780"), 0.75, 0.0),
    "coat": (hx("F2F3F7"), 0.78, 0.0), "coat_dk": (hx("DADDE6"), 0.80, 0.0), "sclera": (hx("F4F1EE"), 0.45, 0.0),
    "pupil": (hx("15171D"), 0.6, 0.0), "brow": (hx("B8935C"), 0.85, 0.0), "lash": (hx("3E2C25"), 0.80, 0.0),
    "lip": (hx("CB7872"), 0.5, 0.0), "mouth": (hx("5E2530"), 0.45, 0.0), "shoe": (hx("20284E"), 0.5, 0.0),
    "sole": (hx("F2F3F7"), 0.70, 0.0), "sock": (hx("F5F5F8"), 0.85, 0.0), "gold": (hx("DDB647"), 0.40, 0.5),
    "star": (hx("FFD23A"), 0.40, 0.0), "frame": (hx("3B4250"), 0.45, 0.0), "lens": (hx("E4F0F8", 38), 0.05, 0.0),
    "hair_dk": (hx("C2A06C"), 0.70, 0.0), "navy_sk": (hx("2B3668"), 0.80, 0.0), "leg": (hx("2A3566"), 0.78, 0.0),
    "tooth": (hx("F6F1EA"), 0.5, 0.0), "tongue": (hx("D9737B"), 0.5, 0.0),
}
FLAT_SLOTS = [(c * 128, 512 + r * 128) for r in range(4) for c in range(8)] + [(512 + c * 128, 256 + r * 128) for r in range(2) for c in range(4)]
CELLS = {n: FLAT_SLOTS[i] for i, n in enumerate(FLAT)}
REG = {"face": (0, 0, 512, 512), "hair": (512, 0, 256, 256), "braid": (768, 0, 128, 128), "iris": (896, 0, 128, 128)}
# face planar mapping (final coordinates): x in [-FX, FX], z in [FZ0, FZ1]
FX, FZ0, FZ1 = 0.22, 1.92, 2.54


def face_px(x, z):
    return (np.asarray(x) + FX) / (2 * FX) * 512, (FZ1 - np.asarray(z)) / (FZ1 - FZ0) * 512


def face_uv(x, z):
    px, py = face_px(x, z)
    return (np.clip(px, 2, 510) / A, 1 - np.clip(py, 2, 510) / A)


def uv_flat(name, t=0.5):
    x0, y0 = CELLS[name]
    return ((x0 + 64) / A, 1 - (y0 + 16 + 96 * t) / A)


def uv_reg(name, fx, fy, m=0.04):
    x0, y0, w, h = REG[name]
    return ((x0 + w * (m + (1 - 2 * m) * fx)) / A, 1 - (y0 + h * (m + (1 - 2 * m) * fy)) / A)


def gauss(X, Z, cx, cz, sx, sz):
    return np.exp(-(((X - cx) / sx) ** 2 + ((Z - cz) / sz) ** 2))


def paint_face(LM):
    """512x512 RGB: warm, soft skin with painted subtle features. LM: landmarks in final coordinates."""
    px, py = np.meshgrid(np.arange(512) + 0.5, np.arange(512) + 0.5)
    X = px / 512 * 2 * FX - FX
    Z = FZ1 - py / 512 * (FZ1 - FZ0)
    base = np.array([241, 203, 183], float)
    img = np.ones((512, 512, 3)) * base
    ex, ez = LM["eye_x"], LM["eye_z"]

    def tint(col, amt):
        nonlocal img
        img = img * (1 - amt[..., None]) + np.array(col, float) * amt[..., None]
    ax = np.abs(X)
    # cooler, slightly darker toward the ears and under the jaw (form shading), warm cheeks, rosy nose tip and ear rims
    tint((225, 172, 150), np.clip((ax - 0.115) / 0.09, 0, 1) * 0.55)
    tint((228, 176, 156), np.clip((LM["chin_z"] + 0.05 - Z) / 0.07, 0, 1) * 0.5)
    for s in (1, -1):
        tint((236, 148, 140), gauss(X, Z, s * LM["cheek_x"], LM["cheek_z"], 0.050, 0.038) * 0.36)       # cheek blush
        tint((232, 170, 155), gauss(X, Z, s * ex, ez - 0.032, 0.040, 0.016) * 0.35)                       # soft warm under the eye
        tint((206, 146, 128), gauss(X, Z, s * ex, ez + 0.043, 0.050, 0.012) * 0.45)                       # lid crease shadow
        tint((228, 150, 140), gauss(X, Z, s * LM["nostril_x"], LM["nostril_z"], 0.012, 0.007) * 0.55)     # nostril shade
        tint((236, 160, 148), gauss(X, Z, s * 0.150, ez - 0.02, 0.020, 0.040) * 0.35)                      # ear-side flush
    tint((238, 158, 146), gauss(X, Z, 0, LM["nose_z"], 0.020, 0.014) * 0.40)                               # nose tip
    tint((250, 224, 208), gauss(X, Z, 0, ez + 0.07, 0.060, 0.050) * 0.25)                                  # forehead highlight
    tint((250, 226, 210), gauss(X, Z, 0, (ez + LM["nose_z"]) / 2 + 0.01, 0.010, 0.040) * 0.22)            # nose bridge
    # lips: soft, painted under the lip overlay (so the closed mouth reads even without it)
    lz = LM["lip_z"]
    lipw = LM["lip_w"]
    up = gauss(X, Z, 0, lz + 0.010, lipw * 0.62, 0.0085)
    lo = gauss(X, Z, 0, lz - 0.014, lipw * 0.55, 0.0105)
    tint((205, 115, 112), np.clip(up, 0, 1) * 0.85)
    tint((214, 126, 122), np.clip(lo, 0, 1) * 0.85)
    tint((120, 55, 60), np.exp(-(((X) / (lipw * 0.95)) ** 6 + ((Z - lz) / 0.0022) ** 2)) * 0.75)       # mouth line
    # freckle hint (very light) across the nose and cheeks
    rng = np.random.default_rng(3)
    for _ in range(26):
        fx_ = rng.normal(0, 0.05); fz_ = LM["nose_z"] + 0.012 + rng.normal(0, 0.012)
        tint((214, 160, 130), gauss(X, Z, fx_, fz_, 0.0032, 0.0032) * 0.22)
    img = np.clip(img, 0, 255)
    im = Image.fromarray(img.astype(np.uint8), "RGB").filter(ImageFilter.GaussianBlur(0.7))
    return im


def paint_hair(w=256, h=256):
    """vertical strands; v=0 top (crown, bright band) to v=1 tip (darker, warmer). Canon: light golden blonde with soft highlights."""
    rng = np.random.default_rng(11)
    ys = np.arange(h)[:, None] / h
    xs = np.arange(w)[None, :]
    st1 = rng.normal(0, 1, (1, w)); st2 = rng.normal(0, 1, (1, w // 3 + 1))
    st = np.repeat(st1, h, 0) * 0.6 + np.repeat(np.repeat(st2, 3, 1)[:, :w], h, 0) * 0.8
    st = np.asarray(Image.fromarray(((st * 13) + 128).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), float) - 128
    wob = 0.5 + 0.5 * np.sin(xs / 7.0 + ys * 9.0)
    base = np.array([222, 190, 140], float)
    dark = np.array([190, 152, 100], float)
    t = np.clip(ys * 1.15, 0, 1)
    col = np.zeros((h, w, 3))
    for c in range(3):
        col[..., c] = base[c] * (1 - 0.55 * t) + dark[c] * 0.55 * t
    band = np.exp(-((ys - 0.16) / 0.07) ** 2) * 0.17 + np.exp(-((ys - 0.52) / 0.05) ** 2) * 0.07
    f = 1 + st[..., None] / 128 * 1.0 + band[..., None] + (wob[..., None] - 0.5) * 0.05
    return Image.fromarray(np.clip(col * f, 0, 255).astype(np.uint8), "RGB")


def paint_braid(w=128, h=128):
    base = np.array([218, 184, 132], float)
    yy, xx = np.mgrid[0:h, 0:w] / h
    band = 0.5 + 0.5 * np.cos(2 * np.pi * (yy * 5 + (xx - 0.5) * 1.1))
    fine = 0.5 + 0.5 * np.cos(2 * np.pi * (xx * 14 + yy * 1.5))
    f = 0.72 + 0.24 * band + 0.06 * fine
    return Image.fromarray(np.clip(base[None, None, :] * f[..., None], 0, 255).astype(np.uint8), "RGB")


def paint_iris(n=128):
    """uv box: radius 1 = cell edge. Soft blue-grey iris (canon) with darker limbal ring, radial fibres, pupil and one catch-light."""
    yy, xx = np.mgrid[0:n, 0:n]
    dx, dy = (xx + 0.5) / n - 0.5, (yy + 0.5) / n - 0.5
    r = np.hypot(dx, dy) / 0.46
    th = np.arctan2(dy, dx)
    inner, mid, rim = np.array([150, 180, 205.]), np.array([108, 142, 172.]), np.array([62, 90, 120.])
    t1 = np.clip(r / 0.62, 0, 1)[..., None]; t2 = np.clip((r - 0.62) / 0.38, 0, 1)[..., None] ** 1.6
    col = inner + (mid - inner) * t1
    col = col + (rim - col) * t2
    fib = (0.5 + 0.5 * np.sin(th * 28 + r * 3))[..., None]
    col = col * (0.92 + 0.14 * fib * np.clip(r * 1.6, 0, 1)[..., None])
    pup = np.clip((0.34 - r) / 0.04, 0, 1)[..., None]
    col = col * (1 - pup) + np.array([14, 16, 22.]) * pup
    gl = np.exp(-(((dx + 0.15) / 0.07) ** 2 + ((dy + 0.17) / 0.07) ** 2))[..., None]
    col = col * (1 - gl * 0.95) + np.array([255, 255, 255.]) * gl * 0.95
    gl2 = np.exp(-(((dx - 0.17) / 0.035) ** 2 + ((dy - 0.16) / 0.035) ** 2))[..., None] * 0.5
    col = col * (1 - gl2) + 255 * gl2
    outside = (r > 1.0)[..., None]
    col = np.where(outside, rim, col)
    return Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), "RGB")


def make_atlas(LM):
    img = Image.new("RGBA", (A, A), hx("F2F3F7"))
    orm = Image.new("RGB", (A, A), (255, 200, 0))
    d = ImageDraw.Draw(orm)
    img.paste(paint_face(LM).convert("RGBA"), (0, 0)); d.rectangle([0, 0, 511, 511], fill=(255, 165, 0))
    img.paste(paint_hair().convert("RGBA"), (512, 0)); d.rectangle([512, 0, 767, 255], fill=(255, 150, 0))
    img.paste(paint_braid().convert("RGBA"), (768, 0)); d.rectangle([768, 0, 895, 127], fill=(255, 165, 0))
    img.paste(paint_iris().convert("RGBA"), (896, 0)); d.rectangle([896, 0, 1023, 127], fill=(255, 100, 0))
    for n, (col, rough, met) in FLAT.items():
        x0, y0 = CELLS[n]
        img.paste(Image.new("RGBA", (128, 128), col), (x0, y0))
        d.rectangle([x0, y0, x0 + 127, y0 + 127], fill=(255, int(rough * 255), int(met * 255)))
    # leggings: very light knit stripe so the navy is not dead flat
    x0, y0 = CELLS["leg"]
    a = np.array(img.crop((x0, y0, x0 + 128, y0 + 128)).convert("RGB"), float)
    a *= (0.96 + 0.06 * np.sin(np.arange(128)[None, :, None] * 1.1))
    img.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB").convert("RGBA"), (x0, y0))
    return img, orm.resize((256, 256), Image.NEAREST)


def write_all(LM, outdir=OUT):
    os.makedirs(outdir, exist_ok=True)
    a, o = make_atlas(LM)
    a.save(os.path.join(outdir, "molly_atlas_1024.png"))
    o.save(os.path.join(outdir, "molly_orm_256.png"))
