"""Shawky brand kit: flat logo + platform banners (Pillow + raqm for Arabic).
Run: python3 shawky/make_brand.py  -> shawky/out/*.png
If shawky/character.png exists (transparent 3D Shawky), banners use it instead of the flat logo."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
FONTS = os.path.join(HERE, "..", "bot", "fbassets")
os.makedirs(OUT, exist_ok=True)

NAVY = (17, 32, 61)
NAVY2 = (28, 50, 92)
GOLD = (232, 179, 58)
GOLD_D = (176, 126, 28)
CREAM = (255, 244, 220)
SKIN = (242, 190, 150)
SKIN_D = (214, 152, 112)
CHEEK = (236, 118, 104)
HAIR = (40, 28, 24)
WHITE = (255, 255, 255)


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


def ar(draw, xy, text, fnt, fill, anchor="ra", stroke=0, stroke_fill=None):
    draw.text(xy, text, font=fnt, fill=fill, anchor=anchor, direction="rtl",
              features=["liga", "kern"], stroke_width=stroke, stroke_fill=stroke_fill)


# ---------------------------------------------------------------- the logo head
def head(size=1200):
    """Shawky's head, flat style, drawn at 4x and downscaled for clean edges."""
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    u = S / 100.0

    def E(x0, y0, x1, y1, **kw):
        d.ellipse([x0 * u, y0 * u, x1 * u, y1 * u], **kw)

    # crown of rooftops (behind the head top)
    roofs = [(30, 30, 38, 17, 46, 30), (40, 28, 50, 11, 60, 28), (54, 30, 62, 17, 70, 30)]
    d.rounded_rectangle([28 * u, 26 * u, 72 * u, 36 * u], radius=2 * u, fill=GOLD, outline=GOLD_D, width=int(0.8 * u))
    for x0, y0, xm, ym, x1, y1 in roofs:
        d.polygon([(x0 * u, y0 * u), (xm * u, ym * u), (x1 * u, y1 * u)], fill=GOLD, outline=GOLD_D, width=int(0.8 * u))
    # little windows / chimney on the middle roof
    d.rectangle([47.5 * u, 20 * u, 52.5 * u, 25 * u], fill=NAVY)
    d.line([50 * u, 20 * u, 50 * u, 25 * u], fill=GOLD, width=int(0.6 * u))
    d.line([47.5 * u, 22.5 * u, 52.5 * u, 22.5 * u], fill=GOLD, width=int(0.6 * u))
    for cx in (35.5, 64.5):
        d.ellipse([(cx - 1.4) * u, 23.5 * u, (cx + 1.4) * u, 26.3 * u], fill=NAVY)

    # ears
    E(14, 50, 25, 64, fill=SKIN, outline=SKIN_D, width=int(0.8 * u))
    E(75, 50, 86, 64, fill=SKIN, outline=SKIN_D, width=int(0.8 * u))
    # side hair (short, neat) — not curly
    d.chord([18 * u, 34 * u, 34 * u, 56 * u], 90, 270, fill=HAIR)
    d.chord([66 * u, 34 * u, 82 * u, 56 * u], 270, 90, fill=HAIR)
    # big round face, wide jowls
    E(19, 31, 81, 92, fill=SKIN, outline=SKIN_D, width=int(1 * u))
    # forehead shine
    E(38, 36, 52, 41, fill=(255, 226, 196))
    # double-chin line
    d.arc([33 * u, 74 * u, 67 * u, 94 * u], 20, 160, fill=SKIN_D, width=int(1 * u))
    # cheeks
    E(23, 63, 35, 72, fill=(240, 160, 135))
    E(65, 63, 77, 72, fill=(240, 160, 135))
    # eyebrows (thick, friendly arch)
    d.line([31 * u, 48 * u, 36 * u, 45.5 * u, 43 * u, 46.5 * u], fill=HAIR, width=int(2.6 * u), joint="curve")
    d.line([57 * u, 46.5 * u, 64 * u, 45.5 * u, 69 * u, 48 * u], fill=HAIR, width=int(2.6 * u), joint="curve")
    # eyes: whites, brown iris, highlight — a little smug side glance
    for cx in (38, 62):
        E(cx - 5.2, 49.5, cx + 5.2, 59, fill=WHITE, outline=SKIN_D, width=int(0.5 * u))
        E(cx - 2.2, 51.8, cx + 3.6, 58, fill=(92, 52, 30))
        E(cx - 0.6, 53.2, cx + 2.2, 56.4, fill=(20, 12, 8))
        E(cx + 0.9, 52.6, cx + 2.4, 54.1, fill=WHITE)
    # nose (round button)
    E(45.5, 57, 54.5, 66, fill=SKIN_D)
    E(46.5, 57.5, 53.5, 64.5, fill=(236, 172, 130))
    # mustache: thick, two rounded wings
    d.chord([32 * u, 63.5 * u, 51 * u, 74 * u], 180, 360, fill=HAIR)
    d.chord([49 * u, 63.5 * u, 68 * u, 74 * u], 180, 360, fill=HAIR)
    E(30.5, 67, 36, 71.5, fill=HAIR)
    E(64, 67, 69.5, 71.5, fill=HAIR)
    # smile
    d.arc([40 * u, 66 * u, 60 * u, 79 * u], 25, 155, fill=(120, 50, 40), width=int(1.4 * u))
    # collar + gold bow tie
    d.polygon([(30 * u, 92 * u), (50 * u, 100 * u), (70 * u, 92 * u), (70 * u, 100 * u), (30 * u, 100 * u)], fill=NAVY)
    d.polygon([(50 * u, 93 * u), (38 * u, 88 * u), (38 * u, 99 * u)], fill=GOLD, outline=GOLD_D, width=int(0.6 * u))
    d.polygon([(50 * u, 93 * u), (62 * u, 88 * u), (62 * u, 99 * u)], fill=GOLD, outline=GOLD_D, width=int(0.6 * u))
    E(47.3, 90.3, 52.7, 95.7, fill=GOLD_D)
    return im.resize((size, size), Image.LANCZOS)


def keyring(size=300):
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    u = S / 100
    d.ellipse([20 * u, 8 * u, 56 * u, 44 * u], outline=GOLD, width=int(4 * u))
    for i, (x, y) in enumerate([(30, 40), (44, 42), (56, 36)]):
        d.ellipse([(x - 6) * u, y * u, (x + 6) * u, (y + 12) * u], outline=GOLD, width=int(3 * u))
        d.line([x * u, (y + 12) * u, x * u, (y + 46) * u], fill=GOLD, width=int(3.6 * u))
        for t in range(2):
            d.line([x * u, (y + 36 + t * 6) * u, (x + 6) * u, (y + 36 + t * 6) * u], fill=GOLD, width=int(3 * u))
    return im.resize((size, size), Image.LANCZOS)


def character(h):
    """3D render if the owner dropped it in, else the flat head."""
    p = os.path.join(HERE, "character.png")
    if os.path.exists(p):
        c = Image.open(p).convert("RGBA")
        return c.resize((int(c.width * h / c.height), h), Image.LANCZOS)
    return head(h)


# ---------------------------------------------------------------- backgrounds
def background(w, h):
    bg = Image.new("RGB", (w, h), NAVY)
    d = ImageDraw.Draw(bg)
    for y in range(h):  # vertical gradient navy -> deeper navy
        t = y / h
        d.line([0, y, w, y], fill=tuple(int(NAVY2[i] * (1 - t) + NAVY[i] * t) for i in range(3)))
    # warm sun glow behind the character side (left)
    glow = Image.new("L", (w, h), 0)
    ImageDraw.Draw(glow).ellipse([int(-0.05 * w), int(0.05 * h), int(0.5 * w), int(1.4 * h)], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(h // 4))
    bg = Image.composite(Image.new("RGB", (w, h), (120, 88, 40)), bg, glow)
    # skyline silhouette along the bottom
    d = ImageDraw.Draw(bg)
    import random
    rnd = random.Random(7)
    x, base = 0, h
    sky = (12, 22, 44)
    win = (232, 179, 58)
    while x < w:
        bw = rnd.randint(int(h * 0.07), int(h * 0.16))
        bh = rnd.randint(int(h * 0.12), int(h * 0.34))
        d.rectangle([x, base - bh, x + bw, base], fill=sky)
        for wy in range(base - bh + int(h * 0.03), base - int(h * 0.02), int(h * 0.045)):
            for wx in range(x + int(bw * 0.18), x + bw - int(bw * 0.18), int(bw * 0.28) or 1):
                if rnd.random() < 0.35:
                    d.rectangle([wx, wy, wx + max(2, h // 140), wy + max(3, h // 90)], fill=win)
        x += bw + rnd.randint(0, int(h * 0.02))
    # thin gold line on top of the skyline zone
    return bg


def shadowed(base, im, xy):
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
    sh.putalpha(im.split()[3].point(lambda a: int(a * 0.45)))
    sh = sh.filter(ImageFilter.GaussianBlur(max(4, im.width // 60)))
    base.paste((0, 0, 0), (xy[0] + im.width // 60, xy[1] + im.width // 45), sh)
    base.paste(im, xy, im)


# ---------------------------------------------------------------- banners
def banner(w, h, safe, name, show_handle=True):
    """safe = (x0, y0, x1, y1): area visible on every device; text + face stay inside."""
    bg = background(w, h).convert("RGBA")
    sx0, sy0, sx1, sy1 = safe
    sw, sh = sx1 - sx0, sy1 - sy0
    p3d = os.path.join(HERE, "character.png")
    if os.path.exists(p3d):
        # 3D Shawky: cut at left/bottom in the source, so he stands on the bottom edge
        # and his cut arm fades into the background
        bottom = sy1 if h - sy1 > sh * 0.5 else h
        ext = 0 if bottom < h else 1
        cx = sx0 + int(sw * 0.01)
        top = sy0 - int(sh * 0.02)
        ch = character(int((bottom - top) * (0.98 if ext else 1.0)))
        cy = bottom - ch.height
        pw = ch.width
        # a framed "window": the source is cut at left/bottom, the frame makes the cut look designed
        r = int(pw * 0.08)
        panel = Image.new("RGBA", bg.size, (0, 0, 0, 0))
        pm = Image.new("L", bg.size, 0)
        ImageDraw.Draw(pm).rounded_rectangle([cx, top, cx + pw, bottom + r * ext], radius=r, fill=255)
        warm = Image.new("RGBA", bg.size, (0, 0, 0, 0))
        wd = ImageDraw.Draw(warm)
        for i in range(40):  # warm radial gradient inside the frame
            t = i / 39
            col = tuple(int((236, 196, 120)[k] * (1 - t) + (120, 80, 36)[k] * t) for k in range(3))
            m = int(pw * 0.75 * (1 - t)) + 4
            ccx, ccy = cx + int(pw * 0.55), top + int((bottom - top) * 0.35)
            wd.ellipse([ccx - m - int(pw * 0.25), ccy - m, ccx + m + int(pw * 0.25), ccy + m], fill=col + (255,))
        warm = warm.filter(ImageFilter.GaussianBlur(int(pw * 0.05)))
        inner = Image.new("RGBA", bg.size, (120, 80, 36, 255))
        inner.alpha_composite(warm)
        inner.alpha_composite(ch, (cx, cy))
        panel.paste(inner, (0, 0), pm)
        sh_l = pm.filter(ImageFilter.GaussianBlur(int(pw * 0.04))).point(lambda v: int(v * 0.6))
        bg = Image.composite(Image.new("RGBA", bg.size, (0, 0, 0, 255)), bg, sh_l)
        bg.alpha_composite(panel)
        ImageDraw.Draw(bg).rounded_rectangle([cx, top, cx + pw, bottom + r * ext], radius=r, outline=GOLD,
                                             width=max(3, int((bottom - top) * 0.012)))
        ch_right = cx + ch.width
    else:
        ch = character(int(sh * 0.96))
        shadowed(bg, ch, (sx0 + int(sw * 0.02), sy0 + int(sh * 0.03)))
        keys = keyring(int(sh * 0.30))
        shadowed(bg, keys, (sx0 + ch.width - int(sh * 0.06), sy1 - keys.height - int(sh * 0.02)))
        ch_right = sx0 + ch.width
    d = ImageDraw.Draw(bg)
    right = sx1 - int(sw * 0.03)
    left = ch_right + int(sw * 0.03)          # text never touches the character
    avail = right - left

    def fit(fname, size, text):
        while size > 10:
            f = font(fname, size)
            if d.textlength(text, font=f, direction="rtl") <= avail:
                return f
            size -= 2
        return font(fname, size)

    title = fit("Cairo-Black.ttf", int(sh * 0.26), "شوقي  ملك العقارات")
    _sub = fit("Cairo-Bold.ttf", int(sh * 0.11), "بدوق الشقة قبلك… وأقولك تتاكل ولا لأ")
    block = int(title.size * 1.6) + int(_sub.size * 1.9) + int(sh * 0.13)
    y = sy0 + max(int(sh * 0.04), (int(sh * 0.86) - block) // 2)
    ar(d, (right, y), "شوقي", title, CREAM, stroke=int(sh * 0.006), stroke_fill=NAVY)
    tw = d.textlength("شوقي", font=title, direction="rtl")
    king = font("Cairo-Black.ttf", int(title.size * 0.62))
    ar(d, (right - tw - int(sh * 0.04), y + int(title.size * 0.42)), "ملك العقارات", king, GOLD)
    y += int(title.size * 1.6)
    tag = "بدوق الشقة قبلك… وأقولك تتاكل ولا لأ"
    sub = fit("Cairo-Bold.ttf", int(sh * 0.11), tag)
    ar(d, (right, y), tag, sub, WHITE)
    y += int(sub.size * 1.9)
    pills = ["شقق حقيقية", "أرقام حقيقية", "فريق حقيقي"]
    gap = int(sh * 0.03)
    size = int(sh * 0.075)
    while True:  # shrink until the three pills really fit next to the character
        small = font("Cairo-Bold.ttf", size)
        pad = int(small.size * 0.9)
        total = sum(int(d.textlength(p, font=small, direction="rtl")) + 2 * pad for p in pills) + gap * 2
        if total <= avail - int(sw * 0.02) or size < 12:
            break
        size -= 2
    px = right
    for p in pills:
        pw = int(d.textlength(p, font=small, direction="rtl")) + 2 * pad
        ph = int(small.size * 1.7)
        d.rounded_rectangle([px - pw, y, px, y + ph], radius=ph // 2, outline=GOLD, width=max(2, int(sh * 0.008)))
        ar(d, (px - pad, y + ph // 2), p, small, CREAM, anchor="rm")
        px -= pw + gap
    if show_handle:
        hf = font("Cairo-Bold.ttf", int(sh * 0.08))
        bx = d.textbbox((right, sy1 - int(sh * 0.03)), "@shawky.akarat", font=hf, anchor="rd")
        d.rounded_rectangle([bx[0] - hf.size // 2, bx[1] - hf.size // 4, bx[2] + hf.size // 2, bx[3] + hf.size // 4],
                            radius=hf.size // 2, fill=NAVY)
        d.text((right, sy1 - int(sh * 0.03)), "@shawky.akarat", font=hf, fill=GOLD, anchor="rd")
    bg.convert("RGB").save(os.path.join(OUT, name), quality=95)
    return bg


def guide(img, safe, name, extra=()):
    """Same banner with the safe area drawn, so the owner sees what phones crop."""
    g = img.copy().convert("RGB")
    d = ImageDraw.Draw(g)
    d.rectangle(safe, outline=(255, 60, 60), width=max(3, img.height // 200))
    for box in extra:
        d.ellipse(box, outline=(80, 220, 255), width=max(3, img.height // 200))
    g.save(os.path.join(OUT, name), quality=85)


def avatar(size=1080):
    bg = Image.new("RGBA", (size, size), NAVY + (255,))
    d = ImageDraw.Draw(bg)
    d.ellipse([0, 0, size, size], fill=NAVY2)
    d.ellipse([size * 0.03, size * 0.03, size * 0.97, size * 0.97], outline=GOLD, width=size // 60)
    p3d = os.path.join(HERE, "character.png")
    if os.path.exists(p3d):
        c = Image.open(p3d).convert("RGBA")
        face = c.crop((int(c.width * 0.30), 0, int(c.width * 0.86), int(c.width * 0.56)))  # head + crown
        face = face.resize((int(size * 0.84), int(size * 0.84)), Image.LANCZOS)
        glow = Image.new("L", (size, size), 0)
        ImageDraw.Draw(glow).ellipse([size * .12, size * .12, size * .88, size * .88], fill=200)
        glow = glow.filter(ImageFilter.GaussianBlur(size // 8))
        bg = Image.composite(Image.new("RGBA", (size, size), (214, 160, 70, 255)), bg, glow)
        d = ImageDraw.Draw(bg)
        d.ellipse([size * 0.03, size * 0.03, size * 0.97, size * 0.97], outline=GOLD, width=size // 60)
        bg.alpha_composite(face, (int(size * 0.08), int(size * 0.1)))
        m = Image.new("L", (size, size), 0)
        ImageDraw.Draw(m).ellipse([size * 0.03, size * 0.03, size * 0.97, size * 0.97], fill=255)
        out = Image.new("RGBA", (size, size), NAVY + (255,))
        out.paste(bg, (0, 0), m)
        ImageDraw.Draw(out).ellipse([size * 0.03, size * 0.03, size * 0.97, size * 0.97], outline=GOLD, width=size // 60)
        bg = out
    else:
        h = head(int(size * 0.86))
        bg.paste(h, (int(size * 0.07), int(size * 0.1)), h)
    bg.convert("RGB").save(os.path.join(OUT, "avatar_1080.png"))
    # round preview (how TikTok / X show it)
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).ellipse([0, 0, size, size], fill=255)
    r = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    r.paste(bg, (0, 0), m)
    r.save(os.path.join(OUT, "avatar_round_preview.png"))


if __name__ == "__main__":
    avatar()
    # Facebook page cover 1640x624; phones crop the sides (~1640 wide centre 1280),
    # the profile photo covers the bottom-left on desktop.
    fb_safe = (200, 60, 1440, 564)
    fb = banner(1640, 624, fb_safe, "facebook_cover_1640x624.png")
    guide(fb, fb_safe, "facebook_cover_GUIDE.png")
    # YouTube 2560x1440; only the centre 1546x423 shows on every device.
    yt_safe = (507, 508, 2053, 931)
    yt = banner(2560, 1440, yt_safe, "youtube_banner_2560x1440.png")
    guide(yt, yt_safe, "youtube_banner_GUIDE.png")
    # X header 1500x500; the round avatar covers the bottom-left, top/bottom may crop ~60px.
    x_safe = (330, 60, 1460, 440)
    xh = banner(1500, 500, x_safe, "x_header_1500x500.png")
    guide(xh, x_safe, "x_header_GUIDE.png", extra=[(40, 330, 300, 590)])
    print("ok", sorted(os.listdir(OUT)))
