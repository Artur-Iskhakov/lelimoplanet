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
    ("skin",     "flat", hx("F6D3C2"), 0.70, 0.0),
    ("blush",    "flat", hx("F2AFA2"), 0.75, 0.0),
    ("hair",     "hair", 0.62, 0.0),
    ("navy",     "flat", hx("26305C"), 0.80, 0.0),
    ("navy_lt",  "flat", hx("3A4780"), 0.75, 0.0),
    ("coat",     "flat", hx("F2F3F7"), 0.78, 0.0),
    ("coat_dk",  "flat", hx("DADDE6"), 0.80, 0.0),
    ("sclera",   "flat", hx("F7F5F2"), 0.55, 0.0),   # matte, not glossy
    ("iris",     "iris", 0.60, 0.0),                   # #6E8FA8 with a darker rim ring, matte
    ("pupil",    "flat", hx("15171D"), 0.60, 0.0),
    ("glint",    "flat", hx("FFFFFF"), 0.50, 0.0),
    ("brow",     "flat", hx("A8844F"), 0.85, 0.0),
    ("lash",     "flat", hx("5B4334"), 0.80, 0.0),
    ("lip",      "flat", hx("D58880"), 0.55, 0.0),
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
]
CELLS = {s[0]: i for i, s in enumerate(SPEC)}


def cell_rc(name):
    i = CELLS[name]
    return i % N_CELLS, i // N_CELLS


def cell_uv(name, t=0.5):
    c, r = cell_rc(name)
    return ((c + 0.5) / N_CELLS, 1.0 - (r + 0.12 + 0.76 * t) / N_CELLS)


def cell_uv_box(name, x0, y0, x1=0, y1=0):
    c, r = cell_rc(name)
    m = 0.06
    return ((c + m + (1 - 2 * m) * x0) / N_CELLS, 1.0 - (r + m + (1 - 2 * m) * y0) / N_CELLS)


def make_body_atlas():
    img = np.zeros((1024, 1024, 4), np.uint8)
    img[:] = hx("F2F3F7")
    orm = np.zeros((1024, 1024, 3), np.uint8)
    orm[:] = (255, 200, 0)
    for i, s in enumerate(SPEC):
        c, r = i % N_CELLS, i // N_CELLS
        y0, x0 = r * CELL, c * CELL
        kind = s[1]
        if kind == "flat":
            img[y0:y0 + CELL, x0:x0 + CELL] = s[2]; rough, met = s[3], s[4]
        elif kind == "vgrad":
            a, b = np.array(s[2], float), np.array(s[3], float)
            for y in range(CELL):
                t = np.clip((y - 12) / (CELL - 24), 0, 1)
                img[y0 + y, x0:x0 + CELL] = (a + (b - a) * t).astype(np.uint8)
            rough, met = s[4], s[5]
        elif kind == "hair":     # vertical strands, a soft highlight band near the top (fy ~ 0.12-0.22), darker toward the tips
            rng = np.random.default_rng(5)
            base = np.array(hx("D8B888")[:3], float)
            col = np.zeros((CELL, CELL, 3))
            streak = np.repeat(rng.normal(0, 1, (1, CELL)), CELL, axis=0)
            streak = np.asarray(Image.fromarray(((streak * 38) + 128).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)), float) - 128
            yy = np.arange(CELL)[:, None] / CELL
            band = np.exp(-((yy - 0.17) / 0.07) ** 2) * 0.16
            shade = 1 - 0.14 * np.clip((yy - 0.45) / 0.5, 0, 1)
            f = (1 + streak / 128 * 0.9 + band) * shade
            for ci in range(3):
                col[..., ci] = base[ci] * f[..., 0] if f.ndim == 3 else base[ci] * f
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = col.clip(0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        elif kind == "braid":    # plait: horizontal bands with a diagonal tilt, 4 periods
            base = np.array(hx("D8B888")[:3], float)
            yy, xx = np.mgrid[0:CELL, 0:CELL] / CELL
            band = 0.5 + 0.5 * np.cos(2 * np.pi * (yy * 4 + (xx - 0.5) * 0.9))
            f = 0.80 + 0.26 * band
            for ci in range(3):
                img[y0:y0 + CELL, x0:x0 + CELL, ci] = np.clip(base[ci] * f, 0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        else:  # iris: radial, #6E8FA8 mid-tone, soft darker limbal ring, lighter inner glow (uv box 6 %..94 %: radius 1 = cell edge)
            yy, xx = np.mgrid[0:CELL, 0:CELL]
            r = np.hypot((xx + 0.5) / CELL - 0.5, (yy + 0.5) / CELL - 0.5) / 0.44
            inner, mid, rim = np.array([138, 168, 192.]), np.array([110, 143, 168.]), np.array([78, 108, 136.])
            t1 = np.clip(r / 0.6, 0, 1)[..., None]; t2 = np.clip((r - 0.6) / 0.4, 0, 1)[..., None] ** 1.5
            col = inner + (mid - inner) * t1
            col = col + (rim - col) * t2
            img[y0:y0 + CELL, x0:x0 + CELL, :3] = np.clip(col, 0, 255).astype(np.uint8)
            img[y0:y0 + CELL, x0:x0 + CELL, 3] = 255
            rough, met = s[2], s[3]
        orm[y0:y0 + CELL, x0:x0 + CELL] = (255, int(rough * 255), int(met * 255))
    return Image.fromarray(img, "RGBA"), Image.fromarray(orm, "RGB").resize((256, 256), Image.NEAREST)


def write_all(outdir=OUT):
    os.makedirs(outdir, exist_ok=True)
    body, orm = make_body_atlas()
    body.save(os.path.join(outdir, "molly_atlas_1024.png"))
    orm.save(os.path.join(outdir, "molly_orm_256.png"))


if __name__ == "__main__":
    write_all(sys.argv[1] if len(sys.argv) > 1 else OUT)
