"""Side by side: the approved sheet (round3/02_turn_barbara views 1-4) above the turntable render. usage: python barbara_compare.py turntable.png out.png"""
import sys, os
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
sheet = Image.open(os.path.join(here, "..", "..", "..", "..", "docs", "art", "concepts", "round3", "02_turn_barbara.jpg")).convert("RGB")
W, H = sheet.size
sheet = sheet.crop((0, int(H * 0.12), W, int(H * 0.70)))      # 5 views; the silhouette row below (generation artefact) is cropped off
tt = Image.open(sys.argv[1]).convert("RGB")
w = 2240
sheet = sheet.resize((w, int(sheet.height * w / sheet.width)))
tt = tt.resize((w, int(tt.height * w / tt.width)))
out = Image.new("RGB", (w, sheet.height + tt.height), (200, 200, 200))
out.paste(sheet, (0, 0)); out.paste(tt, (0, sheet.height))
out.save(sys.argv[2])
