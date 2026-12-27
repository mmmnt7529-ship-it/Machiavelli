"""🖼 A shareable image of a player's real rank in تحدي ميكا (for WhatsApp / Facebook / stories).
Only real numbers from the board; the bot's link and «لعبة بفلوس افتراضية… مش توصية» are on the picture."""
from __future__ import annotations

import io
from pathlib import Path

from PIL import Image, ImageDraw

from .fbimage import ar, font

ROOT = Path(__file__).resolve().parent.parent
BG, GOLD, WHITE, GREY, GREEN, RED = (12, 14, 18), (212, 175, 55), (240, 240, 240), (150, 150, 150), (60, 190, 110), (220, 70, 70)
S = 1080


def _c(d: ImageDraw.ImageDraw, y: int, text: str, f, fill, arabic: bool = True) -> None:
    s = ar(text) if arabic else text
    d.text(((S - f.getlength(s)) / 2, y), s, font=f, fill=fill)


def rank_card(name: str, rank: int, total: int, pct: float, picks: list[str], after: str, bot_username: str) -> bytes:
    im = Image.new("RGB", (S, S), BG)
    d = ImageDraw.Draw(im)
    d.rectangle([30, 30, S - 30, S - 30], outline=GOLD, width=4)
    try:
        logo = Image.open(ROOT / "assets" / "group_logo.png").convert("RGBA").resize((170, 170))
        mask = Image.new("L", (170, 170), 0)
        ImageDraw.Draw(mask).ellipse([4, 4, 166, 166], fill=255)
        im.paste(logo, ((S - 170) // 2, 60), mask)
    except Exception:
        pass
    A, L = "Amiri-Bold.ttf", "Cairo-Black.ttf"   # Amiri has every Arabic letter form; Cairo for Latin and digits
    from .fbimage import MONTHS
    y, m, dd = after.split("-")
    when = f"{int(dd)} {MONTHS[int(m) - 1]}"
    _c(d, 245, "تحدي ميكا للبورصة المصرية", font(A, 60), GOLD)
    _c(d, 330, name, font(A, 54), WHITE)
    _c(d, 400, f"#{rank}", font(L, 170), WHITE, arabic=False)
    _c(d, 625, f"من {total} لاعب", font(A, 46), GREY)
    col = GREEN if pct >= 0 else RED   # «محفظتي» + the number drawn apart, so bidi can't flip the sign
    fa, fl = font(A, 62), font(L, 58)
    word, num = ar("محفظتي"), f"{pct:+.2f}%"
    wa, wn, gap = fa.getlength(word), fl.getlength(num), 24
    x0 = (S - wa - wn - gap) / 2
    d.text((x0, 700), num, font=fl, fill=col)
    d.text((x0 + wn + gap, 688), word, font=fa, fill=col)
    _c(d, 785, "  ".join(picks), font(L, 40), WHITE, arabic=False)
    _c(d, 845, f"بعد إغلاق {when} · 100 ألف افتراضي و5 أسهم", font(A, 34), GREY)
    _c(d, 900, "تقدر تغلبني؟ ادخل من هنا", font(A, 44), GOLD)
    _c(d, 955, f"t.me/{bot_username}", font(L, 40), WHITE, arabic=False)
    _c(d, 1012, "لعبة بفلوس افتراضية على أسعار حقيقية · مش توصية", font(A, 26), GREY)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return buf.getvalue()
