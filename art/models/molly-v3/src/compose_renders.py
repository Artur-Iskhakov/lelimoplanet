"""Compose the review sheets from the single shots made by renders.sh.  python compose_renders.py <shots dir> <out dir>"""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

S, O = sys.argv[1], sys.argv[2]
BG = (217, 218, 220)
L = lambda n: Image.open(os.path.join(S, n)).convert("RGB")


def label(im, text, xy=(8, 6), fill=(40, 40, 60)):
    ImageDraw.Draw(im).text(xy, text, fill=fill); return im


def hstack(ims, pad=0):
    h = max(i.size[1] for i in ims); w = sum(i.size[0] for i in ims) + pad * (len(ims) - 1)
    out = Image.new("RGB", (w, h), BG); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.size[0] + pad
    return out


def vstack(ims, pad=0):
    w = max(i.size[0] for i in ims); h = sum(i.size[1] for i in ims) + pad * (len(ims) - 1)
    out = Image.new("RGB", (w, h), BG); y = 0
    for i in ims: out.paste(i, (0, y)); y += i.size[1] + pad
    return out


# 1. first concept (face, hair, coat) | v3 | approved outfit sheet, same height. The renders frame the figure at 1/1.06 of the image height, feet at the same line.
H = 1024
con = Image.open(CONCEPT_FRONT).convert("RGB")
fig = 970.0                                   # concept figure height in px (rows 23..993)
k = (H / 1.06) / fig
cw = con.resize((int(1024 * k), int(1024 * k)), Image.LANCZOS)
canvas = Image.new("RGB", (620, H), tuple(np.asarray(con)[5, 5]))
feet_row = H / 2 + (H / 1.06) / 2             # render: figure centred vertically
canvas.paste(cw, (int(310 - CON_X0 * k), int(feet_row - 993 * k)))
osh = Image.open(OUTFIT_FRONT).convert("RGB")      # figure rows 20..1058 of the crop, centre column 281
k2 = (H / 1.06) / 1038.0
ocan = Image.new("RGB", (620, H), tuple(np.asarray(osh)[5, 5]))
ocan.paste(osh.resize((int(osh.size[0] * k2), int(osh.size[1] * k2)), Image.LANCZOS), (int(310 - 281 * k2), int(feet_row - 1058 * k2)))
sheet = hstack([label(canvas, "face, hair, coat: 03_molly_A (canon face)"), label(L("front.png"), "Molly v3 (LOD0), neutral light"), label(ocan, "outfit: round4/03_molly_turn_v2 (approved)")], 4)
sheet.save(os.path.join(O, "molly_v3_vs_concept.png"))

# 2. turntable LOD0 / LOD1
vstack([label(L("tt0.png"), "LOD0  0 / 45 / 90 / 180"), label(L("tt1.png"), "LOD1  0 / 45 / 90 / 180")], 4).save(os.path.join(O, "molly_v3_turntable.png"))

# 3. face close-ups next to the concept face crop
box = (FACE_PX[0] - 99, 188 - 113, FACE_PX[0] + 99, 188 + 85)
cf = con.crop(tuple(int(v) for v in box)).resize((480, 480), Image.LANCZOS)
hstack([label(cf, "concept face"), label(L("face.png"), "v3: 0 / 30 / -30 / 90")], 4).save(os.path.join(O, "molly_v3_face.png"))

# 4. poses
vstack([label(L("poses1.png"), "Idle | Walk | Walk | Run | Run"), label(L("poses2.png"), "Wave | Wave | Punch | Punch | Walk (side)"),
        label(L("poses3.png"), "Run (side) | Run (back) | Wave (back) | Punch (side) | Walk (back)"),
        label(L("poses4.png"), "Jump_Idle | Jump_Idle (side) | HitReact | Death (falling) | Death (end)")], 4).save(os.path.join(O, "molly_v3_poses.png"))

# 5. morph targets
vstack([label(L("morph1.png"), "neutral | happy | laugh | surprised | thinking"), label(L("morph2.png"), "sad | determined | blink | mouth_open | blink + happy (30 deg)")], 4).save(os.path.join(O, "molly_v3_morphs.png"))

# 6. game scale: native pixels on top, the same enlarged (nearest) below
rows = []
for px in (64, 128):
    for lod in (0, 1):
        im = L(f"px{px}_{lod}.png")
        z = 4 if px == 64 else 2
        big = im.resize((im.size[0] * z, im.size[1] * z), Image.NEAREST)
        row = Image.new("RGB", (max(big.size[0], 780), im.size[1] + big.size[1] + 22), BG)
        label(row, f"{px} px tall, LOD{lod}: native size, then x{z} (nearest)", (4, 4))
        row.paste(im, (4, 20)); row.paste(big, (4, 22 + im.size[1]))
        rows.append(row)
vstack(rows, 6).save(os.path.join(O, "molly_v3_game_scale_64_128px.png"))
print("sheets written to", O)
