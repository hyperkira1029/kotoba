# Kotoba icon: Adobe-style "Kt" (teal on very dark teal).  python -X utf8 tools/make_icon.py
import os
from PIL import Image, ImageDraw, ImageFont

FG = (45, 212, 191, 255)
BG = (3, 36, 33, 255)
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)
ROOT = os.path.dirname(SRC)
FONT = r"C:\Windows\Fonts\segoeuib.ttf"


def render(size, rounded=True):
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0) if rounded else BG)
    d = ImageDraw.Draw(im)
    pad = S * 0.04 if rounded else 0
    box = [pad, pad, S - pad, S - pad]
    rad = (S - 2 * pad) * 0.2 if rounded else 0
    d.rounded_rectangle(box, radius=rad, fill=BG)
    rim = max(4, S // 26)
    if rounded:
        d.rounded_rectangle([pad + rim / 2, pad + rim / 2, S - pad - rim / 2, S - pad - rim / 2],
                            radius=rad - rim / 2, outline=FG, width=rim)
    font = ImageFont.truetype(FONT, int(S * (0.46 if rounded else 0.42)))
    b = d.textbbox((0, 0), "Kt", font=font)
    w, h = b[2] - b[0], b[3] - b[1]
    d.text(((S - w) / 2 - b[0], (S - h) / 2 - b[1]), "Kt", font=font, fill=FG)
    return im.resize((size, size), Image.LANCZOS)


os.makedirs(os.path.join(SRC, "web", "icons"), exist_ok=True)
# iOS rounds the corners itself: full-bleed square
for n in (180, 192, 512):
    render(n, rounded=False).convert("RGB").save(os.path.join(SRC, "web", "icons", f"icon-{n}.png"))
render(64).save(os.path.join(SRC, "web", "icons", "favicon.png"))
render(256).save(os.path.join(ROOT, "logo.png"))
render(256).save(os.path.join(ROOT, "icon.ico"), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("ok")
