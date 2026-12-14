"""Editorial "newspaper" image for each Facebook post: a printed front page with the «ميكافيلي» masthead
and the post's headline, lying on a table in soft window light. Pure Pillow (no browser), Arabic shaped with
arabic_reshaper + python-bidi so it works on any runner. render(...) returns JPEG bytes."""
from __future__ import annotations

import io
import random
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

A = Path(__file__).resolve().parent / "fbassets"
W, H = 900, 1200                       # flat front page
QUAD = [(178, 300), (902, 262), (982, 1118), (104, 1160)]  # where the page lies in the 1080x1350 scene
PAPER = (236, 230, 218)
INK = (26, 24, 22)
RED = (178, 34, 44)
NAVY = (28, 46, 77)
MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر",
          "نوفمبر", "ديسمبر"]
DAYS = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]


def ar(text: str) -> str:
    import arabic_reshaper
    from bidi.algorithm import get_display
    return get_display(arabic_reshaper.reshape(text))


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(A / name), size, layout_engine=ImageFont.Layout.BASIC)


def wrap(text: str, f: ImageFont.FreeTypeFont, width: int, max_lines: int) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if f.getlength(ar(t)) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = lines[-1].rstrip("،,.") + "…"
    return lines


def _rtl(d: ImageDraw.ImageDraw, right: int, y: int, text: str, f, fill) -> None:
    s = ar(text)
    d.text((right - f.getlength(s), y), s, font=f, fill=fill)


def front_page(kicker: str, headline: str, when: datetime, seed: int) -> Image.Image:
    rnd = random.Random(seed)
    pg = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(pg)
    m = Image.open(A / "masthead.png").convert("RGBA")
    pg.paste(m, (0, 0), m)
    d.rectangle((40, 250, 860, 254), fill=INK)
    small = font("Cairo-Bold.ttf", 24)
    asmall = font("Amiri-Bold.ttf", 26)
    date = f"{DAYS[when.weekday()]} {when.day} {MONTHS[when.month - 1]} {when.year}"
    _rtl(d, 860, 258, date, asmall, (90, 86, 80))
    d.text((40, 264), "t.me/Machiavelli_Borsa_bot", font=small, fill=(90, 86, 80))
    d.rectangle((40, 306, 860, 307), fill=INK)
    # kicker
    kf = font("Amiri-Bold.ttf", 36)
    ks = ar(kicker)
    kw = kf.getlength(ks)
    d.rectangle((860 - kw - 36, 336, 860, 392), fill=RED)
    d.text((860 - kw - 18, 330), ks, font=kf, fill=(250, 244, 236))
    # headline: as big as fits in 4 lines
    for size in (84, 76, 68, 60, 54):
        hf = font("Amiri-Bold.ttf", size)
        lines = wrap(headline, hf, 820, 4)
        if len(lines) <= 4 and all(hf.getlength(ar(x)) <= 820 for x in lines):
            break
    y = 412
    for ln in lines:
        _rtl(d, 860, y, ln, hf, INK)
        y += int(size * 1.42)
    y += 18
    d.rectangle((40, y, 860, y + 2), fill=INK)
    # "photo" + columns, blurred like the back of a real paper
    body = Image.new("RGB", (W, H - y - 10), PAPER)
    bd = ImageDraw.Draw(body)
    bd.rectangle((470, 24, 860, 300), fill=(150, 146, 140))
    bd.rectangle((470, 24, 860, 300), outline=(120, 116, 110), width=3)
    for c0 in (40, 250):
        yy = 30
        while yy < body.height - 30:
            ww = rnd.randint(140, 190)
            bd.rectangle((c0 + 190 - ww, yy, c0 + 190, yy + 9), fill=(120, 116, 110))
            yy += 24
    for yy in range(330, body.height - 30, 24):
        ww = rnd.randint(280, 390)
        bd.rectangle((860 - ww, yy, 860, yy + 9), fill=(120, 116, 110))
    bd.rectangle((470, 312, 600, 318), fill=RED)
    body = body.filter(ImageFilter.GaussianBlur(5))
    pg.paste(body, (0, y + 10))
    # paper grain
    noise = Image.effect_noise((W, H), 18).convert("RGB")
    pg = Image.blend(pg, noise, 0.06)
    return pg


def _coeffs(src, dst):
    """Perspective coefficients mapping dst quad -> src rect (for Image.transform)."""
    import numpy as np
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    a = np.array(m, dtype=float)
    b = np.array(src, dtype=float).reshape(8)
    return np.linalg.solve(a, b).tolist()


def render(kicker: str, headline: str, when: datetime, corner: str, seed: int = 0) -> bytes:
    scene = Image.open(A / "scene.jpg").convert("RGB")
    sw, sh = scene.size
    pg = front_page(kicker, headline, when, seed)
    src = [(0, 0), (W, 0), (W, H), (0, H)]
    warped = pg.transform((sw, sh), Image.PERSPECTIVE, _coeffs(src, QUAD), Image.BICUBIC)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).polygon(QUAD, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(0.8))
    # soft shadow under the paper
    sh_mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(sh_mask).polygon([(x + 22, y + 26) for x, y in QUAD], fill=150)
    sh_mask = sh_mask.filter(ImageFilter.GaussianBlur(26))
    scene.paste(Image.new("RGB", (sw, sh), (10, 8, 6)), (0, 0), sh_mask)
    # light: brighter top-right, darker bottom-left, plus the window stripes across the page
    light = Image.new("L", (sw, sh), 0)
    ld = ImageDraw.Draw(light)
    for i in range(sh):
        ld.line((0, i, sw, i), fill=int(40 + 50 * i / sh))
    stripes = Image.new("L", (sw, sh), 0)
    sd = ImageDraw.Draw(stripes)
    for x0 in (520, 760, 1000):
        sd.polygon([(x0, 0), (x0 + 170, 0), (x0 + 170 - 760, sh), (x0 - 760, sh)], fill=34)
    stripes = stripes.filter(ImageFilter.GaussianBlur(18))
    shaded = Image.composite(Image.new("RGB", (sw, sh), (0, 0, 0)), warped, light)
    shaded = Image.composite(Image.new("RGB", (sw, sh), (255, 250, 238)), shaded, stripes)
    scene.paste(shaded, (0, 0), mask)
    # corner captions (editorial style)
    d = ImageDraw.Draw(scene)
    cf, cb = font("Cairo-Bold.ttf", 22), font("Cairo-Black.ttf", 28)
    af, ab = font("Amiri-Bold.ttf", 26), font("Amiri-Bold.ttf", 34)
    cream = (240, 234, 222)
    d.text((44, 40), "MACHIAVELLI", font=cf, fill=(200, 196, 188))
    d.text((44, 68), "EGX · NEWS", font=cb, fill=cream)
    _rtl(d, sw - 44, 30, "ميكافيلي البورصة", ab, cream)
    _rtl(d, sw - 44, 76, corner, af, (200, 196, 188))
    d.text((44, sh - 92), f"{when:%d · %m · %Y}", font=cb, fill=cream)
    d.text((44, sh - 60), ar("مش توصية شراء أو بيع"), font=af, fill=(200, 196, 188))
    link = "t.me/Machiavelli_Borsa_bot"
    d.text((sw - 44 - cb.getlength(link), sh - 92), link, font=cb, fill=cream)
    _rtl(d, sw - 44, sh - 60, "البوت مجاني", af, (200, 196, 188))
    out = io.BytesIO()
    scene.save(out, "JPEG", quality=86, optimize=True)
    return out.getvalue()
