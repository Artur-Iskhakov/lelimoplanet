import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
src = Image.open(sys.argv[1]).convert("RGB")
out_dir = sys.argv[2]
S = 1024
# face crop: centre & radius tuned to the source image (1765x1765)
cx, cy, r = 985, 860, 470
face = src.crop((cx - r, cy - r, cx + r, cy + r)).resize((620, 620), Image.LANCZOS)

img = Image.new("RGB", (S, S))
# radial gold gradient
d = ImageDraw.Draw(img)
for i in range(S // 2, 0, -1):
    t = i / (S / 2)
    c = (int(250 - 70 * t), int(210 - 70 * t), int(110 - 60 * t))
    d.ellipse((S/2 - i, S/2 - i, S/2 + i, S/2 + i), fill=c)
# face in circular mask
mask = Image.new("L", (620, 620), 0)
ImageDraw.Draw(mask).ellipse((0, 0, 620, 620), fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(6))
img.paste(face, (S//2 - 310, S//2 - 300), mask)
d = ImageDraw.Draw(img)
# rings
d.ellipse((12, 12, S-12, S-12), outline=(255, 226, 140), width=10)
d.ellipse((70, 70, S-70, S-70), outline=(190, 140, 40), width=6)
# diamonds around rim
n = 64
for k in range(n):
    a = 2 * math.pi * k / n
    x = S/2 + math.cos(a) * (S/2 - 42); y = S/2 + math.sin(a) * (S/2 - 42)
    d.ellipse((x-15, y-15, x+15, y+15), fill=(225, 230, 245), outline=(150, 150, 170), width=2)
    d.ellipse((x-7, y-9, x+1, y-1), fill=(255, 255, 255))
font = ImageFont.truetype("/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf", 120)
def arc_text(text, radius, top=True):
    layer = Image.new("RGBA", (S, S), (0,0,0,0))
    widths = [font.getlength(ch) for ch in text]
    total = sum(widths) + 10 * (len(text) - 1)
    ang_total = total / radius
    start = -math.pi/2 - ang_total/2 if top else math.pi/2 + ang_total/2
    pos = 0
    for ch, w in zip(text, widths):
        mid = pos + w/2
        a = start + mid/radius if top else start - mid/radius
        g = Image.new("RGBA", (200, 200), (0,0,0,0))
        gd = ImageDraw.Draw(g)
        gd.text((100, 100), ch, font=font, anchor="mm", fill=(120, 240, 255, 255), stroke_width=6, stroke_fill=(20, 120, 200, 255))
        rot = -math.degrees(a + math.pi/2) if top else -math.degrees(a - math.pi/2)
        g = g.rotate(rot, resample=Image.BICUBIC)
        x = S/2 + math.cos(a) * radius; y = S/2 + math.sin(a) * radius
        layer.alpha_composite(g, (int(x - 100), int(y - 100)))
        pos += w + 10
    return layer
txt = Image.new("RGBA", (S, S), (0,0,0,0))
txt.alpha_composite(arc_text("LEVI", 375, True))
txt.alpha_composite(arc_text("COIN", 375, False))
glow = txt.filter(ImageFilter.GaussianBlur(14))
base = img.convert("RGBA")
base.alpha_composite(glow); base.alpha_composite(glow); base.alpha_composite(txt)
# outside circle transparent for icon use
cm = Image.new("L", (S, S), 0); ImageDraw.Draw(cm).ellipse((4, 4, S-4, S-4), fill=255)
base.putalpha(cm)
base.save(f"{out_dir}/levi-coin.png")
base.resize((128, 128), Image.LANCZOS).save(f"{out_dir}/levi-coin-icon.png")
base.convert("RGB").resize((512, 512), Image.LANCZOS).save(f"{out_dir}/levi-coin-face.jpg", quality=88)
