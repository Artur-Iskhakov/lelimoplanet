"""Builds game assets from the Gemini art of Professor Dr. Molly (stored outside the repo).
usage: python3 tools/make_molly.py <folder with 'Molly Pic 1/2/3.jpeg'>
Outputs to client/public/assets/molly/.
"""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

src = sys.argv[1]
out = os.path.join(os.path.dirname(__file__), '..', 'client', 'public', 'assets', 'molly')
os.makedirs(out, exist_ok=True)

# ---------- 1. Molly Star: cut out from the black background ----------
star = np.asarray(Image.open(os.path.join(src, 'Molly Pic 3.jpeg')).convert('RGB')).astype(np.float32)
mx = star.max(axis=2)
alpha = np.clip((mx - 10) / 45, 0, 1)
# the star body (largest bright shape, holes filled) is solid; everything else (sparkles, glow) keeps a soft alpha
body = cv2.morphologyEx((mx > 60).astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(body)
main = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
cnts, _ = cv2.findContours((lab == main).astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
solid = np.zeros(mx.shape, np.uint8); cv2.drawContours(solid, cnts, -1, 255, -1)
solid = cv2.GaussianBlur(solid, (0, 0), 1.2).astype(np.float32) / 255
alpha = np.maximum(alpha, solid)
rgb = np.where(alpha[..., None] > 0.01, star / np.maximum(alpha[..., None], 0.01), 0)  # un-premultiply (no dark fringe)
rgba = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
img = Image.fromarray(rgba, 'RGBA')
bbox = img.getbbox(); img = img.crop(bbox)
side = max(img.size); sq = Image.new('RGBA', (side, side)); sq.paste(img, ((side - img.width) // 2, (side - img.height) // 2)); img = sq
for s in (512, 128, 48):
    img.resize((s, s), Image.LANCZOS).save(os.path.join(out, f'molly-star-{s}.png'), optimize=True)

# ---------- 2. Portrait: replace the made-up formulas with real science ----------
por = cv2.imread(os.path.join(src, 'Molly Pic 2.jpeg'))
H, W = por.shape[:2]
k = W / 1100.0
bad = [(95, 380, 235, 485), (170, 500, 330, 585), (825, 250, 950, 335)]  # boxes in 1100-px preview coordinates
m = np.zeros((H, W), np.uint8)
for x0, y0, x1, y1 in bad: cv2.rectangle(m, (int(x0 * k), int(y0 * k)), (int(x1 * k), int(y1 * k)), 255, -1)
clean = cv2.inpaint(por, m, 12, cv2.INPAINT_TELEA)
clean = cv2.GaussianBlur(clean, (0, 0), 0.1)
# soften the inpainted areas a bit more so they melt into the background
blur = cv2.GaussianBlur(clean, (0, 0), 25)
mm = cv2.GaussianBlur(m, (0, 0), 20).astype(np.float32)[..., None] / 255
clean = (clean * (1 - mm) + blur * mm).astype(np.uint8)
pim = Image.fromarray(cv2.cvtColor(clean, cv2.COLOR_BGR2RGB)).convert('RGBA')

def glow_text(base, text, xy, size, color=(255, 214, 160)):
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf', size) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf') else ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', size)
    layer = Image.new('RGBA', base.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.text(xy, text, font=font, fill=color + (255,))
    glow = layer.filter(ImageFilter.GaussianBlur(size * 0.35))
    g2 = Image.new('RGBA', base.size, (0, 0, 0, 0)); g2.paste((255, 150, 60, 0), (0, 0, *base.size)); g2.putalpha(glow.getchannel('A').point(lambda a: int(a * 0.9)))
    base = Image.alpha_composite(base, g2)
    return Image.alpha_composite(base, layer)

pim = glow_text(pim, 'E = mc²', (int(105 * k), int(400 * k)), int(46 * k))
pim = glow_text(pim, 'H₂O', (int(215 * k), int(515 * k)), int(44 * k))
pim = glow_text(pim, 'a² + b² = c²', (int(800 * k), int(270 * k)), int(36 * k))
pim = pim.convert('RGB')
pim.resize((1024, 1024), Image.LANCZOS).save(os.path.join(out, 'molly-portrait.jpg'), quality=88)
# round avatar for the radio / HUD (face area)
face = pim.crop((int(330 * k), int(150 * k), int(830 * k), int(650 * k))).resize((256, 256), Image.LANCZOS).convert('RGBA')
mask = Image.new('L', (256, 256), 0); ImageDraw.Draw(mask).ellipse((0, 0, 255, 255), fill=255)
face.putalpha(mask); face.save(os.path.join(out, 'molly-avatar-256.png'), optimize=True)

# ---------- 3. Character sheet: reference for the 3D model (kept small) ----------
sheet = Image.open(os.path.join(src, 'Molly Pic 1.jpeg')).convert('RGB')
sheet.thumbnail((1600, 1600))
art = os.path.join(os.path.dirname(__file__), '..', 'art'); os.makedirs(art, exist_ok=True)
sheet.save(os.path.join(art, 'molly-sheet.jpg'), quality=85)  # reference for the 3D model only, not shipped with the game
print('ok', os.listdir(out))
