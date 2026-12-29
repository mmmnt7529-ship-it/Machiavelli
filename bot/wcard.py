"""🖼 The workshop's own cards: navy and gold, one question and its explained answer, made-up numbers always labelled. Internal previews only
(/wspreview): nothing here publishes anything."""
from __future__ import annotations

import io
import re

from PIL import Image, ImageDraw

from .fbimage import ar, font, wrap

NAVY, PANEL, GOLD, WHITE, GREY = (12, 26, 51), (20, 40, 74), (212, 175, 55), (243, 240, 232), (160, 172, 192)
S = 1080


def card(title: str, body: str) -> bytes:
    im = Image.new("RGB", (S, S), NAVY)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, S, 14], fill=GOLD)
    d.rounded_rectangle([60, 470, S - 60, 900], 28, fill=PANEL)

    def right(y: int, text: str, f, fill) -> None:
        s = ar(text)
        d.text((S - 100 - f.getlength(s), y), s, font=f, fill=fill)
    right(70, "ميكا | ورشة السهم المصري", font("Amiri-Bold.ttf", 44), GOLD)
    ft, y = font("Amiri-Bold.ttf", 66), 170
    for ln in wrap(title, ft, S - 200, 3):
        right(y, ln, ft, WHITE)
        y += 92
    fb, y = font("Amiri-Bold.ttf", 42), 505
    for ln in wrap(re.sub(r"<[^>]+>", "", body), fb, S - 220, 6):
        right(y, ln, fb, WHITE)
        y += 62
    right(935, "بيانات تدريب، مش سهم حقيقي · مش توصية", font("Amiri-Bold.ttf", 34), GREY)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return buf.getvalue()
