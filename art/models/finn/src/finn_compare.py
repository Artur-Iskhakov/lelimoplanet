"""Side by side: the approved sheet (round3/02_turn_finn views 1-4) above the turntable render. usage: python finn_compare.py turntable.png out.png"""
import sys, os
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
sheet = Image.open(os.path.join(here, "..", "..", "..", "..", "docs", "art", "concepts", "round3", "02_turn_finn.jpg")).convert("RGB")
W, H = sheet.size
sheet = sheet.crop((0, 0, int(W * 0.735), H))      # views 1-4 only: view 5 (no helmet) is not used
tt = Image.open(sys.argv[1]).convert("RGB")
w = 2240
sheet = sheet.resize((w, int(sheet.height * w / sheet.width)))
tt = tt.resize((w, int(tt.height * w / tt.width)))
out = Image.new("RGB", (w, sheet.height + tt.height), (200, 200, 200))
out.paste(sheet, (0, 0)); out.paste(tt, (0, sheet.height))
out.save(sys.argv[2])
