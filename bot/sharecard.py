"""🖼 A shareable image of a player's real rank in تحدي ميكا (WhatsApp / Facebook / stories), 2160×2160.
Owner 2026-12-31: «نطوّر شكلها… الفونت والألوان والخط… 4K 3D… اسمه ثنائي أو اسمه على تليجرام مع صورته».
Only real numbers from the board; the bot's link and «لعبة بفلوس افتراضية… مش توصية» are on the picture.
Arabic is shaped by libraqm when Pillow has it (Cairo, modern); otherwise reshaper + bidi with Amiri."""
from __future__ import annotations

import io
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, features

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "bot" / "fbassets"
S = 2160
RAQM = features.check("raqm")

NAVY, DEEP = (14, 26, 58), (3, 5, 12)
GOLD_HI, GOLD, GOLD_LO = (255, 236, 170), (232, 186, 72), (140, 96, 22)
WHITE, GREY = (248, 248, 250), (160, 170, 190)
GREEN, RED = (52, 211, 120), (244, 84, 84)
MEDAL = {1: ((255, 236, 170), (232, 186, 72), (140, 96, 22)),      # gold
         2: ((250, 252, 255), (196, 204, 216), (110, 118, 132)),   # silver
         3: ((255, 214, 176), (205, 127, 50), (110, 60, 20))}      # bronze


def _font(size: int, weight: str = "Black", arabic: bool = True) -> ImageFont.FreeTypeFont:
    if arabic and not RAQM:
        return ImageFont.truetype(str(FONTS / "Amiri-Bold.ttf"), size, layout_engine=ImageFont.Layout.BASIC)
    return ImageFont.truetype(str(FONTS / f"Cairo-{weight}.ttf"), size,
                              layout_engine=ImageFont.Layout.RAQM if RAQM else ImageFont.Layout.BASIC)


def _shape(text: str, arabic: bool) -> str:
    if not arabic or RAQM:
        return text
    import arabic_reshaper
    from bidi.algorithm import get_display
    return get_display(arabic_reshaper.reshape(text))


def _mask(text: str, size: int, weight: str = "Black", arabic: bool = True) -> Image.Image:
    """The text as an 'L' mask cropped to its ink (with a little padding)."""
    f, t = _font(size, weight, arabic), _shape(text, arabic)
    kw = {"direction": "rtl"} if arabic and RAQM else {}
    box = f.getbbox(t, **kw)
    w, h = box[2] - box[0] + 40, box[3] - box[1] + 40
    m = Image.new("L", (max(w, 1), max(h, 1)), 0)
    ImageDraw.Draw(m).text((20 - box[0], 20 - box[1]), t, font=f, fill=255, **kw)
    return m


def _fit(text: str, size: int, width: int, weight: str = "Black", arabic: bool = True) -> Image.Image:
    m = _mask(text, size, weight, arabic)
    while m.width > width and size > 30:
        size = int(size * 0.92)
        m = _mask(text, size, weight, arabic)
    return m


def _vgrad(w: int, h: int, top, mid, bottom) -> Image.Image:
    g = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(h - 1, 1)
        a, b, u = (top, mid, t * 2) if t < 0.5 else (mid, bottom, (t - 0.5) * 2)
        g.putpixel((0, y), tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3)))
    return g.resize((w, h))


def _put(im: Image.Image, m: Image.Image, cx: float, y: float, fill, shadow: int = 0, glow=None) -> tuple[int, int]:
    """Paste mask m centred at cx (top at y), in a colour or a gradient (3 colours), with a soft shadow / glow."""
    x, y = int(cx - m.width / 2), int(y)
    P = 90   # blur on a padded canvas, so the glow / shadow never shows a box edge
    pm = Image.new("L", (m.width + 2 * P, m.height + 2 * P), 0)
    pm.paste(m, (P, P))
    if glow:
        g = pm.filter(ImageFilter.GaussianBlur(28)).point(lambda v: int(v * 0.55))
        im.paste(Image.new("RGB", pm.size, glow), (x - P, y - P), g)
    if shadow:
        sh = pm.filter(ImageFilter.GaussianBlur(shadow)).point(lambda v: int(v * 0.8))
        im.paste(Image.new("RGB", pm.size, (0, 0, 0)), (x - P + shadow // 2, y - P + shadow), sh)
    src = _vgrad(m.width, m.height, *fill) if isinstance(fill[0], tuple) else Image.new("RGB", m.size, fill)
    im.paste(src, (x, y), m)
    return x, x + m.width


def _extruded(im: Image.Image, m: Image.Image, cx: float, y: float, colors, depth: int = 26) -> None:
    """3D gold number: a stack of darker layers going down-right, then the lit face and a top highlight."""
    hi, mid, lo = colors
    x0, y0 = int(cx - m.width / 2), int(y)
    P = 90
    pm = Image.new("L", (m.width + 2 * P, m.height + 2 * P), 0)
    pm.paste(m, (P, P))
    im.paste(Image.new("RGB", pm.size, (0, 0, 0)), (x0 - P + depth + 20, y0 - P + depth + 40), pm.filter(ImageFilter.GaussianBlur(30)))
    for i in range(depth, 0, -1):
        k = 0.35 + 0.35 * (1 - i / depth)
        im.paste(Image.new("RGB", m.size, tuple(int(c * k) for c in lo)), (x0 + i, y0 + i), m)
    im.paste(_vgrad(m.width, m.height, hi, mid, lo), (x0, y0), m)
    edge = ImageChops.subtract(m, m.filter(ImageFilter.MinFilter(9)))   # thin bright rim on the face
    im.paste(Image.new("RGB", m.size, hi), (x0, y0), edge.point(lambda v: int(v * 0.6)))


def _background() -> Image.Image:
    im = Image.new("RGB", (S, S), DEEP)
    # radial navy glow
    r = Image.radial_gradient("L").resize((S * 2, S * 2))
    r = r.crop((S // 2, S // 3, S // 2 + S, S // 3 + S))
    im = Image.composite(Image.new("RGB", (S, S), DEEP), Image.new("RGB", (S, S), NAVY), r)
    d = ImageDraw.Draw(im, "RGBA")
    # perspective floor grid (the 3D stage)
    hz, vx = int(S * 0.70), S // 2
    for i in range(-14, 15):
        d.line([(vx + i * 40, hz), (vx + i * 330, S)], fill=(232, 186, 72, 34), width=3)
    yy = hz
    for k in range(14):
        yy = hz + int((S - hz) * (k / 13) ** 1.8)
        d.line([(0, yy), (S, yy)], fill=(232, 186, 72, 26), width=2)
    # light rays from the top
    rays = Image.new("L", (S, S), 0)
    rd = ImageDraw.Draw(rays)
    for a in range(-60, 61, 12):
        t = math.radians(a)
        rd.polygon([(S // 2, -200), (S // 2 + int(2600 * math.sin(t - 0.03)), 2400),
                    (S // 2 + int(2600 * math.sin(t + 0.03)), 2400)], fill=26)
    rays = rays.filter(ImageFilter.GaussianBlur(40))
    im.paste(Image.new("RGB", (S, S), GOLD), (0, 0), rays)
    # gold bokeh
    rnd = random.Random(7)
    bok = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bok)
    for _ in range(46):
        x, y, rr = rnd.randint(0, S), rnd.randint(0, S), rnd.randint(6, 34)
        bd.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(255, 214, 120, rnd.randint(30, 90)))
    im.paste(bok.filter(ImageFilter.GaussianBlur(6)), (0, 0), bok.filter(ImageFilter.GaussianBlur(6)))
    # vignette
    v = Image.radial_gradient("L").resize((S, S)).point(lambda p: int(min(255, max(0, (p - 120) * 1.4))))
    im.paste(Image.new("RGB", (S, S), (0, 0, 0)), (0, 0), v)
    return im


def _panel(im: Image.Image, box, radius: int = 60) -> None:
    """Frosted-glass card with a gold hairline and a shadow."""
    x0, y0, x1, y1 = box
    sh = Image.new("L", (S, S), 0)
    ImageDraw.Draw(sh).rounded_rectangle([x0 + 20, y0 + 40, x1 + 20, y1 + 40], radius, fill=170)
    im.paste(Image.new("RGB", (S, S), (0, 0, 0)), (0, 0), sh.filter(ImageFilter.GaussianBlur(40)))
    region = im.crop(box).filter(ImageFilter.GaussianBlur(30))
    m = Image.new("L", region.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, region.width - 1, region.height - 1], radius, fill=255)
    im.paste(region, (x0, y0), m)
    d = ImageDraw.Draw(im, "RGBA")
    d.rounded_rectangle(box, radius, fill=(255, 255, 255, 16), outline=(232, 186, 72, 150), width=4)


def _initials(name: str) -> str:
    w = [x for x in name.split() if x]
    return "".join(x[0] for x in w[:2]) or "م"


def _avatar(im: Image.Image, photo: bytes | None, name: str, cx: int, cy: int, r: int, colors) -> None:
    hi, mid, lo = colors
    glow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glow).ellipse([cx - r - 60, cy - r - 60, cx + r + 60, cy + r + 60], fill=150)
    im.paste(Image.new("RGB", (S, S), mid), (0, 0), glow.filter(ImageFilter.GaussianBlur(60)))
    ring = r + 30
    ring_img = _vgrad(2 * ring, 2 * ring, hi, mid, lo)
    rm = Image.new("L", (2 * ring, 2 * ring), 0)
    ImageDraw.Draw(rm).ellipse([0, 0, 2 * ring - 1, 2 * ring - 1], fill=255)
    im.paste(ring_img, (cx - ring, cy - ring), rm)
    face = None
    if photo:
        try:
            p = Image.open(io.BytesIO(photo)).convert("RGB")
            side = min(p.size)
            p = p.crop(((p.width - side) // 2, (p.height - side) // 2, (p.width + side) // 2, (p.height + side) // 2))
            face = p.resize((2 * r, 2 * r), Image.LANCZOS)
        except Exception:
            face = None
    if face is None:   # no photo (or hidden by privacy): the initials on a dark gradient
        face = _vgrad(2 * r, 2 * r, (40, 58, 110), (20, 30, 64), (8, 12, 28))
        m = _fit(_initials(name), int(r * 0.9), int(r * 1.5))
        face_rgba = face.copy()
        _put(face_rgba, m, r, r - m.height / 2 - 10, (hi, mid, lo), shadow=8)
        face = face_rgba
    fm = Image.new("L", (2 * r, 2 * r), 0)
    ImageDraw.Draw(fm).ellipse([0, 0, 2 * r - 1, 2 * r - 1], fill=255)
    im.paste(face, (cx - r, cy - r), fm)
    shine = Image.new("L", (2 * r, 2 * r), 0)   # glass highlight on the top of the photo
    ImageDraw.Draw(shine).ellipse([int(r * 0.25), int(r * 0.05), int(r * 1.75), int(r * 0.9)], fill=40)
    shine = ImageChops.multiply(shine.filter(ImageFilter.GaussianBlur(20)), fm)
    im.paste(Image.new("RGB", (2 * r, 2 * r), WHITE), (cx - r, cy - r), shine)


def _pct_txt(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}{abs(v):.2f}%"


def _pct1(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}{abs(v):.1f}%"


def rank_card(name: str, rank: int, total: int, pct: float, picks: list[str], after: str, bot_username: str,
              photo: bytes | None = None, value: float | None = None, pick_pcts: dict | None = None) -> bytes:
    from .fbimage import MONTHS
    im = _background()
    colors = MEDAL.get(rank, MEDAL[1])
    _, m_, dd = after.split("-")
    when = f"{int(dd)} {MONTHS[int(m_) - 1]}"

    # header
    try:
        logo = Image.open(ROOT / "assets" / "group_logo.png").convert("RGBA").resize((170, 170), Image.LANCZOS)
        lm = Image.new("L", (170, 170), 0)
        ImageDraw.Draw(lm).ellipse([0, 0, 169, 169], fill=255)
        im.paste(logo, ((S - 170) // 2, 70), lm)
    except Exception:
        pass
    _put(im, _fit("تحدي ميكا", 150, 1800), S / 2, 230, (GOLD_HI, GOLD, GOLD_LO), shadow=14, glow=GOLD)
    _put(im, _mask("الموسم الأول · البورصة المصرية", 56, "Bold"), S / 2, 405, GREY)

    # avatar + name
    _avatar(im, photo, name, S // 2, 790, 240, colors)
    _put(im, _fit(name, 112, 1800), S / 2, 1065, WHITE, shadow=12)

    # 3D rank + «من N لاعب»
    rm = _mask(f"#{rank}", 300, "Black", arabic=False)
    of = _mask(f"من {total} لاعب", 74, "Bold")
    gap = 50
    wtot = rm.width + gap + of.width
    left = (S - wtot) / 2
    _extruded(im, rm, left + of.width + gap + rm.width / 2, 1190, colors)   # Arabic reads right→left: number on the right
    _put(im, of, left + of.width / 2, 1190 + rm.height / 2 - of.height / 2 + 10, GREY)

    # glass panel: portfolio result + the 5 stocks with their own real %
    _panel(im, (170, 1560, S - 170, 1880))
    col = GREEN if pct >= 0 else RED
    word = _mask("محفظتي", 84)
    num = _mask(_pct_txt(pct), 96, arabic=False)
    val = _mask(f"{value:,.0f} ج" if value else "", 58, "Bold") if value else None
    w2 = word.width + 40 + num.width
    xs = (S - w2) / 2
    _put(im, num, xs + num.width / 2, 1580, col, glow=col)
    _put(im, word, xs + num.width + 40 + word.width / 2, 1575, WHITE)
    if val:
        _put(im, val, S / 2, 1705, GREY)
    chips = [f"{s} {_pct1(pick_pcts[s])}" if pick_pcts and s in pick_pcts else s for s in picks]
    cm = [_mask(c, 44, "Bold", arabic=False) for c in chips]
    tw = sum(c.width for c in cm) + 24 * (len(cm) - 1)
    scale = min(1.0, (S - 420) / tw) if tw else 1
    if scale < 1:
        cm = [c.resize((int(c.width * scale), int(c.height * scale)), Image.LANCZOS) for c in cm]
        tw = sum(c.width for c in cm) + 24 * (len(cm) - 1)
    x = (S - tw) / 2
    y = 1785 if val else 1740
    d = ImageDraw.Draw(im, "RGBA")
    for c, s in zip(cm, picks):
        p = (pick_pcts or {}).get(s)
        tint = GREEN if p is not None and p >= 0 else RED if p is not None else WHITE
        d.rounded_rectangle([x - 6, y + 6, x + c.width + 6, y + c.height - 6], 30, fill=tint + (40,))
        _put(im, c, x + c.width / 2, y, tint)
        x += c.width + 24

    # footer
    _put(im, _mask(f"بعد إغلاق {when} · 100 ألف افتراضي و5 أسهم", 46, "Bold"), S / 2, 1905, GREY)
    cta = _mask("تقدر تغلبني؟", 64)
    link = _mask(f"t.me/{bot_username or 'Machiavelli_Borsa_bot'}", 56, "Bold", arabic=False)
    w3 = cta.width + 40 + link.width
    xs = (S - w3) / 2
    _put(im, link, xs + link.width / 2, 1990, WHITE)
    _put(im, cta, xs + link.width + 40 + cta.width / 2, 1980, (GOLD_HI, GOLD, GOLD_LO))
    _put(im, _mask("لعبة بفلوس افتراضية على أسعار حقيقية · مش توصية", 38, "Bold"), S / 2, 2080, GREY)

    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=93, optimize=True, subsampling=0)
    return buf.getvalue()
