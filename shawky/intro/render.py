"""Shawky intro short (1080x1920, 30 fps): voice + maqsoum + sfx, camera cuts, talking bounce,
word-by-word Arabic captions, per-line graphics, permanent AI disclosure badge, end card."""
import json, math, os, subprocess
import numpy as np, soundfile as sf, librosa
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "..", "..", "bot", "fbassets")
W, H, FPS, SR = 1080, 1920, 30, 44100
GOLD, NAVY, CREAM, RED, GREEN = (240, 184, 52), (17, 32, 61), (255, 246, 226), (226, 54, 54), (46, 170, 90)


def F(size, w="Black"):
    return ImageFont.truetype(os.path.join(FONTS, f"Cairo-{w}.ttf"), size)


def tw(d, t, f):
    return d.textlength(t, font=f, direction="rtl")


def text_img(text, f, fill=(255, 255, 255), stroke=0, sfill=(0, 0, 0), pad=20):
    d = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    b = d.textbbox((0, 0), text, font=f, direction="rtl", stroke_width=stroke)
    im = Image.new("RGBA", (b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((pad - b[0], pad - b[1]), text, font=f, fill=fill, direction="rtl",
                            stroke_width=stroke, stroke_fill=sfill)
    return im


def paste_c(base, im, cx, cy, scale=1.0, rot=0.0, alpha=1.0):
    if scale != 1.0:
        im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.BICUBIC)
    if rot:
        im = im.rotate(rot, resample=Image.BICUBIC, expand=True)
    if alpha < 1.0:
        a = im.split()[3].point(lambda v: int(v * alpha))
        im = im.copy(); im.putalpha(a)
    base.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))


def ease_pop(t, d=0.18):
    if t < 0:
        return 0.0
    if t >= d:
        return 1.0
    x = t / d
    return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2   # back-out overshoot


# ------------------------------------------------------------------ timeline
lines = json.load(open(os.path.join(HERE, "script.json")))
picked = json.load(open(os.path.join(HERE, "picked.json")))
GAP = 0.2
t = 0.45
segs = []
for L, P in zip(lines, picked):
    y, _ = librosa.load(os.path.join(HERE, P["file"]), sr=SR)
    words = L["cap"].split()
    ws = P["words"]
    s0 = ws[0][1] if ws else 0.0
    s1 = ws[-1][2] if ws else len(y) / SR
    s1 = min(max(s1, s0 + 0.3), len(y) / SR)
    lens = [max(1, len(w)) for w in words]
    tot = sum(lens)
    acc, wt = 0, []
    for w, n in zip(words, lens):  # spread caption words over the heard speech, by length
        wt.append(t + s0 + (s1 - s0) * acc / tot)
        acc += n
    segs.append({"start": t, "end": t + len(y) / SR, "audio": y, "words": words, "wt": wt})
    t += len(y) / SR + GAP
END_CARD = 2.2
TOTAL = t + END_CARD

# ------------------------------------------------------------------ audio
voice = np.zeros(int(TOTAL * SR) + SR)
for s in segs:
    i = int(s["start"] * SR)
    voice[i:i + len(s["audio"])] += s["audio"]
pk = np.max(np.abs(voice)) or 1
voice = voice / pk * 0.92
music, _ = librosa.load(os.path.join(HERE, "music.wav"), sr=SR)
music = np.tile(music, 3)[: len(voice)]
# duck music under the voice
env = np.convolve(np.abs(voice), np.ones(4410) / 4410, mode="same")
duck = np.where(env > 0.02, 0.10, 0.22)
duck = np.convolve(duck, np.ones(8820) / 8820, mode="same")
duck[int((TOTAL - END_CARD) * SR):] = 0.28
mix = voice + music[: len(voice)] * duck


def sfx(name, at, vol=0.5):
    y, _ = librosa.load(os.path.join(HERE, f"sfx_{name}.wav"), sr=SR)
    i = int(at * SR)
    n = min(len(y), len(mix) - i)
    if n > 0:
        mix[i:i + n] += y[:n] * vol


sfx("scratch", 0.0, 0.55)
for k, s in enumerate(segs[1:], 1):
    sfx("whoosh", s["start"] - 0.12, 0.28)
# per-line events filled below (word-triggered graphics)

# voice loudness per frame -> talking bounce
nfr = int(TOTAL * FPS)
rms = np.array([np.sqrt(np.mean(voice[int(f / FPS * SR): int((f + 1) / FPS * SR)] ** 2) + 1e-9) for f in range(nfr)])
rms = rms / (rms.max() or 1)
rms = np.convolve(rms, [0.25, 0.5, 0.25], mode="same")

# ------------------------------------------------------------------ static layers
bg = Image.new("RGBA", (W, H))
bd = ImageDraw.Draw(bg)
for yy in range(H):
    k = yy / H
    bd.line([0, yy, W, yy], fill=(int(252 - 40 * k), int(228 - 62 * k), int(186 - 80 * k), 255))
glow = Image.new("L", (W, H), 0)
ImageDraw.Draw(glow).ellipse([60, 350, 1020, 1350], fill=150)
glow = glow.filter(ImageFilter.GaussianBlur(160))
bg = Image.composite(Image.new("RGBA", (W, H), (255, 240, 205, 255)), bg, glow)
# faint skyline
sk = ImageDraw.Draw(bg)
import random
r = random.Random(4)
x = 0
while x < W:
    bw, bh = r.randint(70, 150), r.randint(220, 520)
    sk.rectangle([x, H - bh, x + bw, H], fill=(205, 160, 102, 255))
    for wy in range(H - bh + 30, H - 20, 46):
        for wx in range(x + 14, x + bw - 18, 34):
            if r.random() < 0.4:
                sk.rectangle([wx, wy, wx + 12, wy + 18], fill=(236, 196, 130, 255))
    x += bw + r.randint(4, 16)
rays = Image.new("L", (2600, 2600), 0)
rd = ImageDraw.Draw(rays)
for a in range(0, 360, 20):
    rd.pieslice([0, 0, 2600, 2600], a, a + 8, fill=60)
rays = rays.filter(ImageFilter.GaussianBlur(14))

char = Image.open(os.path.join(HERE, "..", "character.png")).convert("RGBA")
CW = 1250
char = char.resize((CW, int(char.height * CW / char.width)), Image.LANCZOS)
CH = char.height
CX0, CY0 = -60, H - CH          # left cut sits off-screen, bottom cut on the frame edge
FACE = (CX0 + 0.545 * CW, CY0 + 0.27 * CH)
CROWN = (CX0 + 0.64 * CW, CY0 + 0.07 * CH)

# camera shots per line: (zoom, centre)
WIDE = (1.0, (W / 2, H / 2))
MID = (1.22, (FACE[0], FACE[1] + 170))
FACEZ = (1.55, (FACE[0], FACE[1] + 40))
CROWNZ = (1.75, (CROWN[0] - 40, CROWN[1] + 330))
SHOTS = [FACEZ, MID, WIDE, FACEZ, MID, WIDE, CROWNZ, MID, WIDE, FACEZ, MID, FACEZ, WIDE, MID]

# per-line poses: shawky/poses/1.png ... 14.png (any background; cut out once with rembg, cached)
POSE_DIR = os.path.join(HERE, "..", "poses")
POSES = {}
for i in range(len(SHOTS)):
    src = None
    for ext in ("png", "jpg", "jpeg", "webp"):
        p = os.path.join(POSE_DIR, f"{i + 1}.{ext}")
        if os.path.exists(p):
            src = p
            break
    if not src:
        continue
    cut = os.path.join(POSE_DIR, f"cut_{i + 1}.png")
    if not os.path.exists(cut):
        from rembg import remove, new_session
        remove(Image.open(src).convert("RGB"), session=new_session("isnet-general-use")).save(cut)
    im = Image.open(cut).convert("RGBA")
    im = im.crop(im.getbbox())
    s_ = min(1000 / im.width, 1450 / im.height)      # fits the frame under the captions zone
    im = im.resize((int(im.width * s_), int(im.height * s_)), Image.LANCZOS)
    POSES[i] = im
POSE_SHOTS = [(1.0, (W / 2, H / 2)), (1.12, (W / 2, H * 0.47)), (1.25, (W / 2, H * 0.42))]

# ------------------------------------------------------------------ graphics
f_cap = F(92)
f_big = F(150)
f_mid = F(84)
f_sm = F(44, "Bold")


def stamp(text, color, size=96, rot=-8):
    f = F(size)
    ti = text_img(text, f, fill=color, pad=10)
    im = Image.new("RGBA", (ti.width + 60, ti.height + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([6, 6, im.width - 6, im.height - 6], radius=24, outline=color, width=10, fill=(255, 250, 238, 235))
    im.alpha_composite(ti, (30, 20))
    return im.rotate(rot, resample=Image.BICUBIC, expand=True)


def pill(text, fg, bgc, size=52, pad=(34, 14), outline=None):
    f = F(size)
    ti = text_img(text, f, fill=fg, pad=4)
    im = Image.new("RGBA", (ti.width + 2 * pad[0], ti.height + 2 * pad[1]), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=im.height // 2, fill=bgc,
                                         outline=outline, width=4 if outline else 0)
    im.alpha_composite(ti, (pad[0], pad[1]))
    return im


def check_item(text):
    f = F(64)
    ti = text_img(text, f, fill=NAVY, pad=4)
    im = Image.new("RGBA", (ti.width + 150, ti.height + 36), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=28, fill=(255, 250, 238, 240), outline=GOLD, width=5)
    im.alpha_composite(ti, (30, 18))
    cx = im.width - 62
    cy = im.height // 2
    d.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill=GREEN)
    d.line([cx - 16, cy + 2, cx - 4, cy + 15, cx + 18, cy - 12], fill=(255, 255, 255), width=10, joint="curve")
    return im


def bubble_quote(text):
    f = F(70)
    ti = text_img(text, f, fill=NAVY, pad=4)
    im = Image.new("RGBA", (ti.width + 80, ti.height + 90), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, im.width - 1, im.height - 50], radius=40, fill=(255, 255, 255, 245))
    d.polygon([(im.width - 150, im.height - 52), (im.width - 90, im.height - 52), (im.width - 160, im.height)], fill=(255, 255, 255, 245))
    im.alpha_composite(ti, (40, 22))
    return im


def comment_mock():
    im = Image.new("RGBA", (900, 250), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, 899, 249], radius=36, fill=(255, 255, 255, 245))
    d.ellipse([780, 40, 870, 130], fill=(200, 200, 210))
    d.ellipse([805, 55, 845, 95], fill=(150, 150, 165))
    d.text((750, 40), "انت", font=F(40, "Bold"), fill=(120, 120, 130), anchor="ra", direction="rtl")
    d.text((750, 96), "ميزانيتي ...... وعاوز في ......", font=F(56), fill=NAVY, anchor="ra", direction="rtl")
    d.text((750, 180), "رد  ·  إعجاب", font=F(34, "Bold"), fill=(150, 150, 160), anchor="ra", direction="rtl")
    return im


G = {
    "wait": text_img("استنى!", f_big, fill=RED, stroke=10, sfill=(255, 255, 255)),
    "cartoon": stamp("كرتون 100%", RED, 92, -9),
    "ai": stamp("ذكاء اصطناعي", NAVY, 76, 7),
    "real": stamp("دي حقيقية!", GREEN, 100, -6),
    "name1": text_img("شوقي", F(190), fill=CREAM, stroke=12, sfill=NAVY),
    "name2": pill("ملك العقارات", NAVY, GOLD, 70),
    "taste": stamp("بدوق قبلك", NAVY, 96, -7),
    "c1": check_item("الدولاب"),
    "c2": check_item("الصيانة المستخبية"),
    "yes": stamp("تتاكل", GREEN, 110, -10),
    "no": stamp("ولا لأ", RED, 110, 9),
    "quote": bubble_quote("آخر وحدة يا باشا!"),
    "ep": pill("حلقة لوحدها… قريب", CREAM, NAVY, 58, outline=GOLD),
    "comment": comment_mock(),
    "follow": pill("تابع شوقي  +", (255, 255, 255), (238, 29, 82), 74, (50, 22)),
    "handle": pill("@shawky.akarat", NAVY, GOLD, 50),
}
BADGE = pill("شخصية بالذكاء الاصطناعي", CREAM, (17, 32, 61, 215), 36, (26, 10))

# (line, word index that triggers, graphic, x, y, sfx)
EVENTS = [
    (0, 0, "wait", 540, 470, None),
    (1, 2, "cartoon", 540, 430, "pop"),
    (2, 0, "ai", 560, 430, "pop"),
    (4, 3, "real", 560, 430, "ding"),
    (5, 1, "name1", 600, 360, "ding"),
    (5, 2, "name2", 600, 520, "pop"),
    (7, 2, "taste", 560, 430, "pop"),
    (8, 2, "c1", 640, 360, "pop"),
    (8, 5, "c2", 600, 500, "pop"),
    (9, 5, "yes", 720, 420, "ding"),
    (9, 6, "no", 380, 520, "boing"),
    (10, 3, "quote", 560, 430, "pop"),
    (11, 0, "ep", 560, 440, "pop"),
    (12, 3, "comment", 540, 450, "pop"),
    (13, 0, "follow", 540, 420, "pop"),
    (13, 2, "handle", 540, 560, None),
]
ev = []
for li, wi, g, x, y, snd in EVENTS:
    s = segs[li]
    at = s["wt"][min(wi, len(s["wt"]) - 1)]
    ev.append((li, at, g, x, y))
    if snd:
        sfx(snd, at, 0.45 if snd != "ding" else 0.35)
STRIKE_AT = segs[10]["end"] - 0.15      # red line through the broker's line
sfx("boing", STRIKE_AT, 0.4)

# ------------------------------------------------------------------ captions
cap_cache = {}


def caption(words, active):
    key = (tuple(words), active)
    if key in cap_cache:
        return cap_cache[key]
    d = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    sp = 26
    ws = [tw(d, w, f_cap) for w in words]
    total = sum(ws) + sp * (len(words) - 1)
    im = Image.new("RGBA", (int(total) + 60, 190), (0, 0, 0, 0))
    dd = ImageDraw.Draw(im)
    x = im.width - 30
    for k, (w, wd) in enumerate(zip(words, ws)):
        col = GOLD if k == active else (255, 255, 255)
        dd.text((x, 95), w, font=f_cap, fill=col, anchor="rm", direction="rtl", stroke_width=9, stroke_fill=(0, 0, 0))
        x -= wd + sp
    if im.width > 880:
        s = 880 / im.width
        im = im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
    cap_cache[key] = im
    return im


chunks = []  # (start, end, words, word_times)
for s in segs:
    ws, wt = s["words"], s["wt"]
    k = 0
    while k < len(ws):
        n = 3 if len(ws) - k > 4 else len(ws) - k if len(ws) - k <= 3 else 2
        part, times = ws[k:k + n], wt[k:k + n]
        nxt = wt[k + n] if k + n < len(ws) else s["end"] + 0.12
        chunks.append((times[0], nxt, part, times))
        k += n

# ------------------------------------------------------------------ render
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                       "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264",
                       "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", os.path.join(HERE, "video_noaudio.mp4")],
                      stdin=subprocess.PIPE)


def seg_at(tt):
    for i, s in enumerate(segs):
        if tt < s["end"] + GAP:
            return i
    return len(segs)


for fi in range(nfr):
    tt = fi / FPS
    si = seg_at(tt)
    endcard = tt >= TOTAL - END_CARD
    frame = bg.copy()
    # slow rotating light rays behind Shawky
    rr = rays.rotate(tt * 6, resample=Image.BILINEAR).crop((760, 560, 760 + W, 560 + H))
    frame = Image.composite(Image.new("RGBA", (W, H), (255, 248, 225, 255)), frame, rr)
    # talking bounce: squash & stretch with the voice, slight sway
    a = float(rms[fi]) if fi < len(rms) else 0.0
    sx, sy = 1 + 0.012 * a, 1 + 0.028 * a
    rot = 1.3 * math.sin(tt * 2.3) + (2.0 * math.sin(tt * 38) * max(0, 1 - tt / 0.6) if tt < 0.6 else 0)
    pose = POSES.get(min(si, len(segs) - 1)) if not endcard else None
    src, sw_, sh_ = (pose, pose.width, pose.height) if pose is not None else (char, CW, CH)
    c = src.resize((int(sw_ * sx), int(sh_ * sy)), Image.BILINEAR)
    if abs(rot) > 0.05:
        c = c.rotate(rot, resample=Image.BILINEAR, expand=True, center=(c.width / 2, c.height))
    if pose is not None:   # pose stands centred on the bottom edge
        frame.alpha_composite(c, (int(W / 2 - c.width / 2), int(H - c.height + 8)))
    else:
        frame.alpha_composite(c, (int(CX0 + CW / 2 - c.width / 2), int(CY0 + CH - c.height + 8)))
    # camera: cut per line + punch-in at each line start
    if endcard:
        z, (cx, cy) = WIDE
    else:
        z, (cx, cy) = SHOTS[min(si, len(SHOTS) - 1)]
        if min(si, len(segs) - 1) in POSES:
            z, (cx, cy) = POSE_SHOTS[si % 3]
        st = segs[min(si, len(segs) - 1)]["start"]
        z *= 1 + 0.07 * math.exp(-max(0, tt - st + 0.12) / 0.14)
    if tt < 0.7:  # opening shake
        k = max(0, 1 - tt / 0.7)
        cx += 26 * k * math.sin(tt * 77)
        cy += 18 * k * math.cos(tt * 63)
    vw, vh = W / z, H / z
    x0 = min(max(cx - vw / 2, 0), W - vw)
    y0 = min(max(cy - vh / 2, 0), H - vh)
    if z != 1.0 or x0 or y0:
        frame = frame.crop((int(x0), int(y0), int(x0 + vw), int(y0 + vh))).resize((W, H), Image.BILINEAR)
    # red flash on the opening "wait!"
    if tt < 0.35:
        fl = Image.new("RGBA", (W, H), (226, 54, 54, int(110 * (1 - tt / 0.35))))
        frame.alpha_composite(fl)
    # graphics of the current line
    if not endcard:
        for li, at, g, x, y in ev:
            if li == si and tt >= at:
                p = ease_pop(tt - at)
                jitter = 6 * math.sin(tt * 50) if g == "wait" else 0
                paste_c(frame, G[g], x + jitter, y, scale=max(0.05, p), alpha=min(1, (tt - at) / 0.08))
        if si == 10 and tt >= STRIKE_AT:
            k = min(1, (tt - STRIKE_AT) / 0.15)
            d = ImageDraw.Draw(frame)
            qw = G["quote"].width
            d.line([560 + qw / 2 - 10, 420, 560 + qw / 2 - 10 - (qw - 20) * k, 440], fill=RED, width=16)
        # captions
        for c0, c1, part, times in chunks:
            if c0 <= tt < c1:
                act = max(k for k, t0 in enumerate(times) if tt >= t0)
                im = caption(part, act)
                p = ease_pop(tt - c0, 0.14)
                paste_c(frame, im, 500, 1290, scale=0.75 + 0.25 * p)
                break
    else:
        k = tt - (TOTAL - END_CARD)
        dim = Image.new("RGBA", (W, H), (17, 32, 61, int(min(1, k / 0.25) * 200)))
        frame.alpha_composite(dim)
        paste_c(frame, G["name1"], W / 2, 640, scale=ease_pop(k))
        paste_c(frame, G["name2"], W / 2, 820, scale=ease_pop(k - 0.15))
        paste_c(frame, pill("بدوق الشقة قبلك… وأقولك تتاكل ولا لأ", CREAM, (0, 0, 0, 0), 50), W / 2, 960,
                scale=ease_pop(k - 0.3))
        paste_c(frame, G["follow"], W / 2, 1120, scale=ease_pop(k - 0.45) * (1 + 0.04 * math.sin(k * 9)))
        paste_c(frame, G["handle"], W / 2, 1260, scale=ease_pop(k - 0.6))
    frame.alpha_composite(BADGE, (40, 250))
    ff.stdin.write(frame.convert("RGB").tobytes())
ff.stdin.close()
ff.wait()

mix = mix / max(1e-6, np.max(np.abs(mix))) * 0.95
sf.write(os.path.join(HERE, "mix.wav"), mix[: int(TOTAL * SR)], SR)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(HERE, "video_noaudio.mp4"), "-i",
                os.path.join(HERE, "mix.wav"), "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100", "-c:a", "aac", "-b:a", "192k", "-shortest",
                os.path.join(HERE, "shawky_intro.mp4")], check=True)
print("done", round(TOTAL, 1), "s")
