"""canon face (03_molly_A-from-reference.jpg, front + 3/4 crops) above v3c face renders. usage: python molly_compare_face.py front.png q.png out.png"""
import sys, os
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
canon = Image.open(os.path.join(here, "..", "..", "..", "..", "..", "docs", "art", "concepts", "03_molly_A-from-reference.jpg")).convert("RGB")
c1 = canon.crop((190, 60, 560, 480))      # front: hair + face (2752 px wide original)
c2 = canon.crop((880, 60, 1250, 480))     # 3/4
mine = [Image.open(p).convert("RGB") for p in sys.argv[1:3]]
H = 840
def fit(im, box=None):
    if box: im = im.crop(box)
    return im.resize((int(im.width * H / im.height), H), Image.LANCZOS)
row1 = [fit(c1), fit(c2)]
row2 = [fit(mine[0], (110, 140, 690, 900)), fit(mine[1], (110, 140, 690, 900))]
W = sum(i.width for i in row1) + 20
out = Image.new("RGB", (max(W, sum(i.width for i in row2) + 20), H * 2 + 40), (196, 196, 196))
x = 0
for i in row1: out.paste(i, (x, 0)); x += i.width + 20
x = 0
for i in row2: out.paste(i, (x, H + 40)); x += i.width + 20
d = ImageDraw.Draw(out)
d.text((8, 6), "canon: 03_molly_A-from-reference.jpg", fill=(10, 10, 10))
d.text((8, H + 46), "v3c (procedural head, LOD0, neutral)", fill=(10, 10, 10))
out.save(sys.argv[3])
