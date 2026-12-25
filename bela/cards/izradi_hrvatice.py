"""Reže špil Hrvatice iz izvor/Karte_Hrvatice_1.jpg u cards/h: python3 bela/cards/izradi_hrvatice.py (treba Pillow i numpy)."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

D = os.path.dirname(os.path.abspath(__file__))
im = Image.open(D + "/izvor/Karte_Hrvatice_1.jpg").convert("RGB")
a = np.asarray(im).astype(int).max(2)  # karte su odvojene crnim razmacima


def runs(v, least):
    out, s = [], None
    for i, x in enumerate(list(v) + [False]):
        if x and s is None: s = i
        if not x and s is not None:
            if i - s > least: out.append((s, i))
            s = None
    return out


xs = runs((a > 90).mean(0) > .5, 60)
ys = runs((a > 90).mean(1) > .5, 100)
assert (len(xs), len(ys)) == (6, 6), (xs, ys)
# skupine 2x2: as, kralj, baba / dečko, 10, 9 / 8, 7, poleđine; u skupini žir, srce / bundeva, zelena
RANK, SUIT = [[7, 6, 5], [4, 3, 2], [1, 0, None]], [[3, 0], [1, 2]]
W, H = 288, 454
for r, (y0, y1) in enumerate(ys):
    for c, (x0, x1) in enumerate(xs):
        rank = RANK[r // 2][c // 2]
        if rank is None: continue
        card = im.crop((x0, y0, x1, y1)).resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 70, 2))
        m = Image.new("L", (W * 4, H * 4)); ImageDraw.Draw(m).rounded_rectangle((0, 0, W * 4 - 1, H * 4 - 1), 60, fill=255)
        m = m.resize((W, H), Image.LANCZOS); k = SUIT[r % 2][c % 2] * 8 + rank
        # rub karte: tanka siva crta da se susjedne bijele karte razlikuju
        d = ImageDraw.Draw(card); d.rounded_rectangle((0, 0, W - 1, H - 1), 15, outline=(120, 120, 120), width=2)
        card.putalpha(m); card.save(f"{D}/h/{k}.webp", quality=86, method=6)
print("stupci", xs, "redovi", ys, len([f for f in os.listdir(D + "/h") if f.endswith(".webp")]), "karata")
