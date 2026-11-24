"""Face close-up sheet: canon (03_molly_A-from-reference.jpg: front + 3/4 + side crops) above v3b (molly_face_closeup_raw.png: front, 3/4, side).
usage: python v3b_face_compare.py renders/molly_face_closeup_raw.png renders/molly_face_vs_canon.png"""
import os, sys
from PIL import Image, ImageDraw

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..", "..", "..", "..", "..")
canon = Image.open(os.path.join(root, "docs", "art", "concepts", "03_molly_A-from-reference.jpg")).convert("RGB")
k = canon.width / 2000.0
# crops (in the 2000 px wide display of the 2752 px sheet): front face, 3/4 face, side face
boxes = [(150, 50, 400, 330), (640, 50, 890, 330), (1100, 70, 1350, 350)]
crops = [canon.crop(tuple(int(v * k) for v in b)).resize((640, 640)) for b in boxes]
mine = Image.open(sys.argv[1]).convert("RGB")
W = 640
row2 = Image.new("RGB", (W * 3, 640), (190, 190, 190))
row2.paste(mine.crop((0, 0, mine.width, 640)).resize((W * 3, 640)) if mine.width != W * 3 else mine.crop((0, 0, W * 3, 640)), (0, 0))
sheet = Image.new("RGB", (W * 3, 1300), (200, 200, 200))
for i, c in enumerate(crops):
    sheet.paste(c, (i * W, 0))
sheet.paste(row2, (0, 660))
d = ImageDraw.Draw(sheet)
d.text((8, 6), "CANON (approved sheet 03_molly_A-from-reference): front / 3/4 / side", fill=(10, 10, 10))
d.text((8, 666), "v3b (MakeHuman CC0 base): front / 3/4 / side", fill=(10, 10, 10))
sheet.save(sys.argv[2])
