"""موسيقى الفيديو متولّدة بالكود (numpy بس) ومتظبطة على مشاهد anim.js.
تشغيل: python3 music.py out.wav
"""
import sys, wave
import numpy as np

SR = 44100
DUR = 34.3
N = int(SR * DUR)
L = np.zeros(N); Rr = np.zeros(N)
rng = np.random.default_rng(7)
BEAT = 0.5  # 120 bpm


def note(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def env(n, a=0.005, d=0.25):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def add(t0, sig, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= N or i + len(sig) <= 0:
        return
    sig = sig[: N - i] * gain
    L[i:i + len(sig)] += sig * (1 - max(pan, 0))
    Rr[i:i + len(sig)] += sig * (1 + min(pan, 0))


def osc(f, dur, kind="sine"):
    t = np.arange(int(dur * SR)) / SR
    ph = (f * t) % 1
    if kind == "sine":
        return np.sin(2 * np.pi * f * t)
    if kind == "square":
        return np.where(ph < .5, 1.0, -1.0) * .6
    if kind == "saw":
        return (2 * ph - 1) * .6
    if kind == "tri":
        return (4 * np.abs(ph - .5) - 1)


def lowpass(x, k):
    # فلتر بسيط بمتوسط متحرك (أسرع من حلقة بايثون)
    w = max(1, int(k))
    return np.convolve(x, np.ones(w) / w, mode="same")


def kick(t0, g=1.0):
    n = int(.35 * SR); t = np.arange(n) / SR
    f = 50 + 120 * np.exp(-t * 30)
    add(t0, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9), .9 * g)


def snare(t0, g=1.0):
    n = int(.2 * SR); t = np.arange(n) / SR
    s = rng.standard_normal(n) * np.exp(-t * 22) * .5 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .4
    add(t0, s, .55 * g)


def hat(t0, g=1.0, pan=.3):
    n = int(.05 * SR); s = rng.standard_normal(n); s = s - lowpass(s, 4)
    add(t0, s * env(n, .001, .015), .25 * g, pan)


def clank(t0, g=1.0):
    # ضربة معدن: نغمات غير متناسقة بتتلاشى
    n = int(.5 * SR); t = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * f * t) for f in (523, 1307, 2011, 2897)) / 4
    add(t0, s * np.exp(-t * 9) + rng.standard_normal(n) * np.exp(-t * 60) * .3, .35 * g, -.2)


def doum(t0, g=1.0):  # دُم الدربكة
    n = int(.3 * SR); t = np.arange(n) / SR
    f = 90 + 60 * np.exp(-t * 25)
    add(t0, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 10), .8 * g)


def tek(t0, g=1.0):  # تِك الدربكة
    n = int(.08 * SR); t = np.arange(n) / SR
    s = rng.standard_normal(n); s = s - lowpass(s, 3)
    add(t0, (s * .6 + np.sin(2 * np.pi * 900 * t)) * np.exp(-t * 55), .35 * g, .25)


def pluck(t0, m, dur=.35, kind="tri", g=.25, pan=0, d=.18):
    s = osc(note(m), dur, kind) * env(int(dur * SR), .003, d)
    add(t0, s, g, pan)


def bass(t0, m, dur=.45, g=.35, kind="saw"):
    s = lowpass(osc(note(m), dur, kind), 18) * env(int(dur * SR), .005, dur * .7)
    add(t0, s, g)


def whoosh(t0, dur=.7, g=.5, up=True):
    n = int(dur * SR); t = np.arange(n) / SR
    s = rng.standard_normal(n)
    # فلتر بيتفتح مع الوقت: خليط بين الضوضاء الخام والمنعّمة
    k = t / dur if up else 1 - t / dur
    s = lowpass(s, 30) * (1 - k) + (s - lowpass(s, 6)) * k
    shape = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    add(t0, s * shape, g, .0)


def riser(t0, dur, m0, m1, g=.18):
    n = int(dur * SR); t = np.arange(n) / SR
    f = note(m0) * (note(m1) / note(m0)) ** (t / dur)
    s = np.where((np.cumsum(f) / SR) % 1 < .5, 1, -1) * .5
    add(t0, s * np.minimum(1, t / dur * 3), g)


def chord(t0, ms, dur, kind="saw", g=.12):
    for m in ms:
        add(t0, lowpass(osc(note(m), dur, kind), 10) * env(int(dur * SR), .02, dur * .6), g / len(ms) * 2)


# ---------- 0 - 1.6 افتتاحية ----------
for i, m in enumerate([60, 64, 67, 72, 67, 72, 76]):
    pluck(.1 + i * .17, m, .3, "square", .16)
kick(0.0, .8)

# ---------- 1.6 - 4 لقطات سريعة ----------
riser(1.6, 2.4, 48, 72)
for i in range(4):
    t = 1.6 + i * .42
    whoosh(t - .05, .45, .4)
    kick(t, .7); chord(t, [[60, 64, 67], [62, 65, 69], [63, 67, 70], [65, 69, 72]][i], .4, "square", .12)
for k in range(8):
    hat(3.0 + k * .125, .8)

# ---------- 4 - 9.5 المؤشرات: بيانو مرح + إيقاع ----------
prog = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]
t = 4.0; bar = 0
while t < 9.5 - 1e-6:
    c = prog[bar % 4]
    for b in range(4):
        tb = t + b * BEAT
        if tb >= 9.5: break
        kick(tb) if b % 2 == 0 else snare(tb)
        hat(tb + BEAT / 2)
        bass(tb, c[0] - 24, .45)
        for j in range(2):
            pluck(tb + j * BEAT / 2, c[(b * 2 + j) % 3] + 12, .3, "tri", .2, (-.4 if j else .4))
    t += 4 * BEAT; bar += 1
pluck(4.0, 84, .6, "sine", .25)

# ---------- 9.5 - 15 البورصة: ماكينة صناعية ----------
whoosh(8.8, .7, .6)
t = 9.5; k = 0
while t < 15 - 1e-6:
    kick(t, 1.1) if k % 2 == 0 else (snare(t), clank(t + .25))
    hat(t + .125, .6); hat(t + .375, .6, -.3)
    bass(t, [38, 38, 41, 36][(k // 4) % 4], .45, .4, "square")
    if k % 4 == 3:
        clank(t + .375, .8)
    # صوت شاشة الأسعار (بيب)
    if k % 2 == 1:
        pluck(t + .25, 88 + (k % 3) * 2, .06, "square", .06, .5)
    t += BEAT; k += 1

# ---------- 15 - 19.5 مصر: مقام حجاز + دربكة ----------
whoosh(14.3, .7, .6)
hijaz = [62, 63, 66, 67, 69, 70, 72, 74]  # D Eb F# G A Bb C D
melody = [0, 1, 2, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 4, 5, 4, 3, 2, 1, 0, 0, 2, 4, 7, 6, 5, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4]
t = 15.0; k = 0
while t < 19.5 - 1e-6:
    # إيقاع مقسوم: دم تك تك دم تك
    for off, f in ((0, doum), (.25, tek), (.5, doum), (.75, tek), (1.0, tek), (1.25, doum), (1.5, tek), (1.75, tek)):
        if t + off < 19.5: f(t + off)
    t += 2.0
for i, d in enumerate(melody):
    tt = 15.0 + i * .125
    if tt >= 19.4: break
    pluck(tt, hijaz[d % 8] + 12, .18, "saw", .14, .2, .1)
chord(15.0, [50, 57, 62], 4.5, "saw", .1)
bass(15.0, 38, 2.0, .3); bass(17.0, 38, 2.4, .3)

# ---------- 19.5 - 26 المضاربة: سينث هاكر ----------
whoosh(18.8, .7, .6)
for i in range(32):  # صوت كتابة على الكيبورد
    hat(19.6 + i * .038 + rng.random() * .01, .9, .4)
arp = [57, 60, 64, 67, 69, 67, 64, 60]
t = 19.5; k = 0
while t < 26 - 1e-6:
    kick(t, 1.0) if k % 2 == 0 else snare(t, 1.1)
    for j in range(4):
        hat(t + j * .125, .7 if j % 2 else .4)
    root = [45, 41, 43, 40][(k // 4) % 4]
    bass(t, root, .25, .35, "saw"); bass(t + .25, root + 12, .25, .25, "saw")
    for j in range(4):
        pluck(t + j * .125, arp[(k * 4 + j) % 8] + 12 + (root - 45), .12, "square", .09, (-.5 if j % 2 else .5), .06)
    t += BEAT; k += 1
riser(21.6, 0.6, 60, 96, .14)  # الزووم على الخريطة الحرارية
whoosh(21.7, .6, .5)

# ---------- 26 - 29 الشبكة 2×2: كل الأصوات مع بعض ----------
kick(26.0, 1.2); chord(26.0, [57, 61, 64, 69], 3.0, "saw", .14)
t = 26.0; k = 0
while t < 29 - 1e-6:
    kick(t) if k % 2 == 0 else snare(t)
    hat(t + .25); tek(t + .125, .6); clank(t + .375, .4)
    pluck(t, [69, 72, 76, 81][k % 4], .25, "tri", .16)
    t += BEAT; k += 1

# ---------- 29 - 31.6 الانهيار ----------
whoosh(29.0, 1.0, .6, up=False)
riser(29.0, 1.4, 84, 48, .12)
kick(30.4, 1.2)

# ---------- 31.6 - 34.3 الختام ----------
for i, m in enumerate([72, 67, 64, 60]):
    pluck(31.7 + i * .14, m, .3, "square", .15)
chord(32.3, [48, 55, 60, 64, 67], 2.0, "saw", .2)
kick(32.3, 1.0)
pluck(32.3, 84, 1.6, "sine", .2, 0, .8)

# ---------- ماستر ----------
st = np.stack([L, Rr], 1)
fade = np.ones(N); fl = int(.5 * SR); fade[-fl:] = np.linspace(1, 0, fl)
st *= fade[:, None]
st = np.tanh(st * 1.3) / np.tanh(1.3)
st /= np.max(np.abs(st)) / .92
out = sys.argv[1] if len(sys.argv) > 1 else "music.wav"
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())
print("wrote", out)
