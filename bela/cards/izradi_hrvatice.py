"""Reže špil Hrvatice iz izvor/Karte_Hrvatice_1.jpg u cards/h i izoštrava ga modelom Real-ESRGAN x4plus-anime (BSD-3-Clause).

  MODEL=mapa/s/modelima python3 bela/cards/izradi_hrvatice.py
Treba: pip install pillow numpy ncnn. Model (realesrgan-x4plus-anime.param i .bin) je u paketu realesrgan-ncnn-py na PyPI-ju.
"""
import os
import ncnn
import numpy as np
from PIL import Image, ImageDraw

D = os.path.dirname(os.path.abspath(__file__))
im = Image.open(D + "/izvor/Karte_Hrvatice_1.jpg").convert("RGB")
k0 = im.width / 865  # razmaci se traže u veličini izvornika, a reže se iz same slike
a = np.asarray(im.resize((865, round(im.height / k0)), Image.LANCZOS)).astype(int).max(2)  # karte su odvojene crnim razmacima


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
net = ncnn.Net(); net.opt.use_vulkan_compute = False
M = os.environ["MODEL"] + "/realesrgan-x4plus-anime"
assert net.load_param(M + ".param") == 0 and net.load_model(M + ".bin") == 0


def sharp(card, pad=10):
    """Četiri puta veća slika s čistim crtama."""
    v = np.pad(np.asarray(card).astype(np.float32) / 255, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
    v = np.ascontiguousarray(v.transpose(2, 0, 1)); m = ncnn.Mat(v).clone()
    ex = net.create_extractor(); ex.input("data", m); o = np.array(ex.extract("output")[1], copy=True).transpose(1, 2, 0)
    p = pad * 4; return Image.fromarray((o[p:-p, p:-p].clip(0, 1) * 255 + .5).astype(np.uint8))


# skupine 2x2: as, kralj, baba / dečko, 10, 9 / 8, 7, poleđine; u skupini žir, srce / bundeva, zelena
RANK, SUIT = [[7, 6, 5], [4, 3, 2], [1, 0, None]], [[3, 0], [1, 2]]
W, H = 360, 567
for r, (y0, y1) in enumerate(ys):
    for c, (x0, x1) in enumerate(xs):
        rank = RANK[r // 2][c // 2]
        if rank is None: continue
        card = sharp(im.crop([round(v * k0) for v in (x0 + 1, y0 + 1, x1 - 2, y1 - 4)])).resize((W, H), Image.LANCZOS)
        m = Image.new("L", (W * 4, H * 4)); ImageDraw.Draw(m).rounded_rectangle((0, 0, W * 4 - 1, H * 4 - 1), 76, fill=255)
        m = m.resize((W, H), Image.LANCZOS); k = SUIT[r % 2][c % 2] * 8 + rank
        # rub karte: tanka siva crta da se susjedne bijele karte razlikuju
        d = ImageDraw.Draw(card); d.rounded_rectangle((0, 0, W - 1, H - 1), 19, outline=(120, 120, 120), width=2)
        card.putalpha(m); card.save(f"{D}/h/{k}.webp", quality=86, method=6)
print("stupci", xs, "redovi", ys, len([f for f in os.listdir(D + "/h") if f.endswith(".webp")]), "karata")
