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
S = 2160          # the old square card size (kept for helpers)
W, H = 1728, 2160  # 4:5 portrait: the size Instagram / Facebook / WhatsApp show best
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




def _initials(name: str) -> str:
    """Latin names: two letters («AS»). Arabic: the first letter only (two letters join or drift apart)."""
    w = [x for x in name.split() if x]
    ini = [x[0] for x in w[:2]] or ["م"]
    return "".join(ini).upper() if all(c.isascii() for c in ini) else ini[0]   # one Arabic letter: two never sit right


def _pct_txt(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}{abs(v):.2f}%"


def _pct1(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}{abs(v):.1f}%"


# ───────────── blue «glass + sparkles» style (owner 2026-12-31, two reference posters) ─────────────
INK, BLUE, ELECTRIC, CYAN, ICE = (2, 4, 16), (10, 38, 140), (38, 92, 255), (96, 206, 255), (214, 236, 255)
CHROME = ((255, 255, 255), (200, 220, 255), (90, 120, 200))


def _diag(w: int, h: int, c0, c1, c2) -> Image.Image:
    """Diagonal gradient: c0 top-right → c1 middle → c2 bottom-left."""
    small = Image.new("RGB", (64, 80))
    for y in range(80):
        for x in range(64):
            t = min(1.0, max(0.0, (y / 79) * 0.75 + (1 - x / 63) * 0.45 - 0.1))
            a, b, u = (c0, c1, t * 2) if t < 0.5 else (c1, c2, (t - 0.5) * 2)
            small.putpixel((x, y), tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3)))
    return small.resize((w, h), Image.BICUBIC)


def _sparkle(im: Image.Image, cx: int, cy: int, r: int, color=(150, 170, 255)) -> None:
    """A soft 4-point star (the posters' ✦), with a glow."""
    w = int(r * 0.22)
    pts = [(cx, cy - r), (cx + w, cy - w), (cx + r, cy), (cx + w, cy + w), (cx, cy + r), (cx - w, cy + w), (cx - r, cy), (cx - w, cy - w)]
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    im.paste(Image.new("RGB", im.size, color), (0, 0), m.filter(ImageFilter.GaussianBlur(r // 3)).point(lambda v: int(v * 0.7)))
    face = _vgrad(2 * r, 2 * r, (240, 244, 255), color, tuple(int(c * 0.55) for c in color))
    im.paste(face, (cx - r, cy - r), m.crop((cx - r, cy - r, cx + r, cy + r)))


def _blue_bg(w: int = W, h: int = H) -> Image.Image:
    im = _diag(w, h, INK, BLUE, ELECTRIC)
    d = ImageDraw.Draw(im, "RGBA")
    # big soft waves (top-left and bottom-right), like the first poster
    waves = Image.new("L", (w, h), 0)
    wd = ImageDraw.Draw(waves)
    for k, (x0, y0, x1, y1, wd_) in enumerate([(-900, -1300, 700, 500, 70), (-1000, -1200, 560, 380, 18),
                                              (w - 520, h - 700, w + 1100, h + 900, 80), (w - 380, h - 520, w + 900, h + 700, 14)]):
        wd.arc([x0, y0, x1, y1], 0, 360, fill=90 if k % 2 == 0 else 160, width=wd_)
    im.paste(Image.new("RGB", (w, h), ICE), (0, 0), waves.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.35)))
    # circuit lines (second poster): thin cyan paths with right angles and end dots
    for (pts) in [[(0, 1150), (150, 1150), (230, 1230), (230, 1600)], [(w, 1000), (w - 170, 1000), (w - 250, 1080), (w - 250, 1450)],
                  [(0, 1780), (260, 1780), (330, 1850), (560, 1850)], [(w, 1840), (w - 300, 1840), (w - 360, 1900), (w - 620, 1900)],
                  [(120, 0), (120, 230), (200, 310), (420, 310)], [(w - 110, 0), (w - 110, 180), (w - 190, 260), (w - 380, 260)]]:
        d.line(pts, fill=CYAN + (90,), width=4, joint="curve")
        x, y = pts[-1]
        d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=CYAN + (160,))
    # faint grid
    for x in range(0, w, 96):
        d.line([(x, 0), (x, h)], fill=(255, 255, 255, 7), width=1)
    for y in range(0, h, 96):
        d.line([(0, y), (w, y)], fill=(255, 255, 255, 7), width=1)
    # vignette
    v = Image.radial_gradient("L").resize((w, h)).point(lambda p: int(min(255, max(0, (p - 140) * 1.3))))
    im.paste(Image.new("RGB", (w, h), INK), (0, 0), v)
    return im


def _photo_or_initials(photo: bytes | None, name: str, w: int, h: int) -> Image.Image:
    if photo:
        try:
            p = Image.open(io.BytesIO(photo)).convert("RGB")
            ratio = w / h
            if p.width / p.height > ratio:
                nw = int(p.height * ratio)
                p = p.crop(((p.width - nw) // 2, 0, (p.width + nw) // 2, p.height))
            else:
                nh = int(p.width / ratio)
                p = p.crop((0, max(0, (p.height - nh) // 4), p.width, max(0, (p.height - nh) // 4) + nh))
            return p.resize((w, h), Image.LANCZOS)
        except Exception:
            pass
    face = _vgrad(w, h, (70, 120, 255), (24, 52, 170), (6, 14, 60))
    m = _fit(_initials(name), int(min(w, h) * 0.42), int(w * 0.8))
    _put(face, m, w / 2, h / 2 - m.height / 2 - 10, CHROME, shadow=10)
    return face


def _glass_card(content: Image.Image, glow=CYAN, radius: int = 70, border: int = 6) -> Image.Image:
    """The content inside a rounded glass card with a bright rim and outer bloom; RGBA with transparent margins."""
    P = 120
    w, h = content.width + 2 * P, content.height + 2 * P
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bloom = Image.new("L", (w, h), 0)
    ImageDraw.Draw(bloom).rounded_rectangle([P - 10, P - 10, w - P + 10, h - P + 10], radius + 10, fill=200)
    out.paste(Image.new("RGBA", (w, h), glow + (255,)), (0, 0), bloom.filter(ImageFilter.GaussianBlur(48)).point(lambda v: int(v * 0.75)))
    m = Image.new("L", content.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, content.width - 1, content.height - 1], radius, fill=255)
    tint = Image.blend(content, Image.new("RGB", content.size, (40, 110, 255)), 0.12)
    out.paste(tint, (P, P), m)
    d = ImageDraw.Draw(out)
    d.rounded_rectangle([P, P, w - P - 1, h - P - 1], radius, outline=(200, 235, 255, 255), width=border)
    # glass highlight across the top third
    hl = Image.new("L", content.size, 0)
    ImageDraw.Draw(hl).polygon([(0, 0), (content.width, 0), (content.width, int(content.height * 0.18)), (0, int(content.height * 0.34))], fill=34)
    hl = ImageChops.multiply(hl, m)
    out.paste(Image.new("RGBA", content.size, (255, 255, 255, 255)), (P, P), hl)
    return out


def _frames(im: Image.Image, box, radius: int = 90) -> None:
    """The first poster's double thin outlines, offset behind the photo card."""
    d = ImageDraw.Draw(im, "RGBA")
    x0, y0, x1, y1 = box
    d.rounded_rectangle([x0 - 70, y0 + 60, x1 - 150, y1 - 40], radius, fill=(120, 170, 255, 70))
    for k, a in ((0, 150), (22, 90)):
        d.rounded_rectangle([x0 - 90 - k, y0 + 40 - k, x1 - 130 + k, y1 - 20 + k], radius + k, outline=(220, 235, 255, a), width=3)
        d.rounded_rectangle([x0 + 150 - k, y0 + 220 - k, x1 + 90 + k, y1 + 70 + k], radius + k, outline=(220, 235, 255, a), width=3)


def _paste_rgba(im: Image.Image, layer: Image.Image, cx: float, cy: float, angle: float = 0) -> None:
    if angle:
        layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    im.paste(layer, (int(cx - layer.width / 2), int(cy - layer.height / 2)), layer)


def _row(im: Image.Image, parts: list[tuple[Image.Image, object]], cy: float, gap: int = 30) -> None:
    """Masks laid out right→left (Arabic order) around the centre line, vertically centred on cy."""
    tw = sum(m.width for m, _ in parts) + gap * (len(parts) - 1)
    x = W / 2 + tw / 2
    for m, fill in parts:
        x -= m.width
        _put(im, m, x + m.width / 2, cy - m.height / 2, fill)
        x -= gap


def _header(im: Image.Image, title: str, sub: str) -> None:
    try:
        logo = Image.open(ROOT / "assets" / "group_logo.png").convert("RGBA").resize((150, 150), Image.LANCZOS)
        lm = Image.new("L", (150, 150), 0)
        ImageDraw.Draw(lm).ellipse([0, 0, 149, 149], fill=255)
        im.paste(logo, (W - 230, 70), lm)
    except Exception:
        pass
    _put(im, _mask("MIKA · EGX", 40, "Bold", arabic=False), 230, 120, ICE)
    _put(im, _mask(sub, 46, "Bold"), W / 2, 250, ICE)
    _put(im, _fit(title, 150, 1400), W / 2, 300, CHROME, shadow=12, glow=ELECTRIC)


def _footer(im: Image.Image, bot_username: str, cta: str) -> None:
    link = _mask(f"t.me/{bot_username or 'Machiavelli_Borsa_bot'}", 50, "Bold", arabic=False)
    _row(im, [(_mask(cta, 58), CHROME), (link, (255, 255, 255))], 1990, 40)
    _put(im, _mask("لعبة بفلوس افتراضية على أسعار حقيقية · مش توصية", 34, "Bold"), W / 2, 2050, ICE)
    _put(im, _mask("© MIKA 2027", 30, "Bold", arabic=False), 200, 2100, ICE)
    _put(im, _mask("الموسم الأول", 30, "Bold"), W - 200, 2092, ICE)


def _chips(im: Image.Image, picks: list[str], pcts: dict | None, y: int, size: int = 42) -> None:
    cm = []
    for s_ in picks:
        p = (pcts or {}).get(s_)
        txt = f"{s_} {_pct1(p)}" if p is not None else s_
        cm.append((_mask(txt, size, "Bold", arabic=False), GREEN if p is not None and p >= 0 else RED if p is not None else WHITE))
    tw = sum(m.width for m, _ in cm) + 18 * (len(cm) - 1)
    if tw > W - 200:
        k = (W - 200) / tw
        cm = [(m.resize((int(m.width * k), int(m.height * k)), Image.LANCZOS), c) for m, c in cm]
        tw = sum(m.width for m, _ in cm) + 18 * (len(cm) - 1)
    x = (W - tw) / 2
    d = ImageDraw.Draw(im, "RGBA")
    for m, col in cm:
        d.rounded_rectangle([x - 4, y + 8, x + m.width + 4, y + m.height - 8], 26, fill=col + (46,), outline=col + (120,), width=2)
        _put(im, m, x + m.width / 2, y, col)
        x += m.width + 18


def rank_card(name: str, rank: int, total: int, pct: float, picks: list[str], after: str, bot_username: str,
              photo: bytes | None = None, value: float | None = None, pick_pcts: dict | None = None,
              player_no: int | None = None, duels: tuple[int, int, int] | None = None,
              provisional: bool = False, status: str = "day1") -> bytes:
    from .fbimage import MONTHS
    im = _blue_bg()
    _, m_, dd = after.split("-")
    when = f"{int(dd)} {MONTHS[int(m_) - 1]}"
    _header(im, "تحدي ميكا", "مسابقة البورصة المصرية")

    # photo card with the double frames + sparkles
    pw, ph = 660, 780
    cx, cy = W / 2, 930
    _frames(im, (cx - pw / 2, cy - ph / 2, cx + pw / 2, cy + ph / 2))
    card = _glass_card(_photo_or_initials(photo, name, pw, ph))
    _paste_rgba(im, card, cx, cy, angle=-3)
    _sparkle(im, int(cx + pw / 2 + 60), int(cy - ph / 2 + 120), 90)
    _sparkle(im, int(cx + pw / 2 + 10), int(cy - ph / 2 + 300), 60, (120, 150, 255))
    _sparkle(im, int(cx - pw / 2 - 90), int(cy + ph / 2 - 40), 55, (170, 120, 255))

    # rank badge on the photo's lower-left corner (3D, gold/silver/bronze for the top 3, chrome otherwise)
    if rank:
        rm = _mask(f"#{rank}", 250, "Black", arabic=False)
        _extruded(im, rm, cx - pw / 2 + 60, cy + ph / 2 - 230, MEDAL.get(rank, CHROME), depth=20)
    else:      # not ranked yet: «جديد»
        rm = _mask("انتظار" if status == "wait" else "جديد", 155, "Black")
        _extruded(im, rm, cx - pw / 2 + 70, cy + ph / 2 - 200, CHROME, depth=16)

    # name + player number (big, white, slightly tilted like the poster's «NAME»)
    nm = _fit(name, 120, 1450)
    layer = Image.new("RGBA", (nm.width + 200, nm.height + 200), (0, 0, 0, 0))
    _put_rgba(layer, nm, layer.width / 2, 100, (255, 255, 255))
    _paste_rgba(im, layer, W / 2, 1460, angle=3)
    where = (f"المركز {'المؤقت ' if provisional else ''}{rank} من {total}" if rank
             else "البيانات قيد المراجعة" if status == "wait" else "دخل التحدي")
    sub = f"لاعب رقم {player_no:03d} · {where}" if player_no else where
    _put(im, _mask(sub, 52, "Bold"), W / 2, 1570, ICE)

    # stats line: portfolio % + value + duel record
    parts = [(_mask("رأس مال افتراضي" if not rank and value else "محفظتي", 64), (255, 255, 255))]
    if pct is not None:
        parts.append((_mask(_pct_txt(pct), 70, arabic=False), GREEN if pct >= 0 else RED))
    if value:
        parts.append((_mask(f"{value:,.0f} ج", 50, "Bold"), ICE))
    _row(im, parts, 1700, 34)
    _chips(im, picks, pick_pcts, 1755)
    extra = (f"بعد إغلاق {when}" if rank else f"البيانات لحد {when} قيد التحقق" if status == "wait"
             else f"سعر الدخول: إغلاق {when} · الترتيب بيبدأ بعده")
    if duels and sum(duels):
        extra += f" · مبارزات: {duels[0]} فوز {duels[1]} خسارة"
    _put(im, _mask(extra, 38, "Bold"), W / 2, 1850, ICE)
    _footer(im, bot_username, "تقدر تغلبني؟")
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=93, optimize=True, subsampling=0)
    return buf.getvalue()


def _put_rgba(layer: Image.Image, m: Image.Image, cx: float, y: float, color) -> None:
    sh = m.filter(ImageFilter.GaussianBlur(10))
    x = int(cx - m.width / 2)
    layer.paste(Image.new("RGBA", m.size, (0, 0, 30, 255)), (x + 6, int(y) + 12), sh)
    layer.paste(Image.new("RGBA", m.size, color + (255,)), (x, int(y)), m)


def duel_card(a: dict, b: dict, day: str, result: str | None, bot_username: str) -> bytes:
    """⚔️ VS picture. a/b = {name, photo, sym, pct (None before the result), no}; result = 'a' / 'b' / 'draw' / None."""
    from .fbimage import MONTHS
    im = _blue_bg()
    _, m_, dd = day.split("-")
    _header(im, "مبارزة يوم ضد يوم", f"تحدي ميكا · جلسة {int(dd)} {MONTHS[int(m_) - 1]}")
    pw, ph = 600, 720
    for side, p, cx, ang in (("b", b, W * 0.27, 5), ("a", a, W * 0.73, -5)):   # «a» on the right (read first in Arabic)
        win = result == side
        card = _glass_card(_photo_or_initials(p.get("photo"), p["name"], pw, ph),
                           glow=(255, 200, 80) if win else CYAN, border=10 if win else 6)
        _paste_rgba(im, card, cx, 900, angle=ang)
        _put(im, _fit(p["name"], 76, 700), cx, 1330, (255, 255, 255), shadow=8)
        _put(im, _mask(p["sym"], 90, "Black", arabic=False), cx, 1430, CHROME, shadow=8)
        if p.get("pct") is not None:
            col = GREEN if p["pct"] >= 0 else RED
            _put(im, _mask(_pct_txt(p["pct"]), 96, arabic=False), cx, 1560, col, glow=col)
        else:
            _put(im, _mask("؟", 110), cx, 1550, ICE)
        if win:
            _put(im, _mask("الفائز", 64), cx, 1700, (MEDAL[1][0], MEDAL[1][1], MEDAL[1][2]), glow=(255, 200, 80))
    vs = _mask("VS", 260, "Black", arabic=False)
    _extruded(im, vs, W / 2, 780, ((255, 255, 255), CYAN, ELECTRIC), depth=18)
    _sparkle(im, int(W / 2 + 170), 760, 60)
    _sparkle(im, int(W / 2 - 180), 1060, 44, (170, 120, 255))
    if result == "draw":
        _put(im, _mask("تعادل", 90), W / 2, 1720, CHROME, glow=CYAN)
    elif result is None:
        _put(im, _mask(f"النتيجة بعد إغلاق {int(dd)} {MONTHS[int(m_) - 1]} الرسمي", 50, "Bold"), W / 2, 1730, ICE)
    _put(im, _mask("النسبة = إغلاق يوم المبارزة مقارنة بالإغلاق اللي قبله", 38, "Bold"), W / 2, 1860, ICE)
    _footer(im, bot_username, "تبارزني؟")
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=93, optimize=True, subsampling=0)
    return buf.getvalue()
