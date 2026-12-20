"""Synthesised audio (no licences needed): maqsoum darbuka loop + bass, whoosh, pop, ding, scratch."""
import numpy as np
import soundfile as sf

SR = 44100
rng = np.random.default_rng(3)


def env(n, a=0.002, d=0.15):
    t = np.arange(n) / SR
    e = np.minimum(t / a, 1.0) * np.exp(-t / d)
    return e


def dum(n=int(0.5 * SR)):
    t = np.arange(n) / SR
    f = 95 * np.exp(-t * 6) + 55          # pitch drop = goblet-drum "dum"
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * env(n, 0.001, 0.18)
    slap = rng.normal(0, 1, n) * env(n, 0.0005, 0.01) * 0.25
    return (body + slap) * 0.9


def tek(n=int(0.18 * SR), bright=1.0):
    noise = rng.normal(0, 1, n)
    # crude high-pass: difference
    hp = np.diff(noise, prepend=0) * 0.6
    t = np.arange(n) / SR
    ring = np.sin(2 * np.pi * 2400 * t) * 0.25 + np.sin(2 * np.pi * 3800 * t) * 0.12
    return (hp + ring) * env(n, 0.0005, 0.03 * bright) * 0.55


def bass(freq, n):
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * 2 * freq * t)
    return s * env(n, 0.005, 0.25) * 0.35


def maqsoum(seconds, bpm=104):
    beat = 60 / bpm
    total = int(seconds * SR) + SR
    out = np.zeros(total)
    # maqsoum in 8 eighths: D T . T D . T .
    pattern = [("D", 0), ("T", 1), ("T", 3), ("D", 4), ("T", 6), ("t", 7)]
    bassline = [110, 110, 130.8, 98]   # A A C G (one per bar)
    bar = 4 * beat
    nb = int(seconds / bar) + 1
    for b in range(nb):
        t0 = b * bar
        for kind, eighth in pattern:
            i = int((t0 + eighth * beat / 2) * SR)
            s = dum() if kind == "D" else tek(bright=1.0 if kind == "T" else 0.6) * (1 if kind == "T" else 0.6)
            out[i:i + len(s)] += s[: max(0, total - i)]
        for k, eighth in enumerate((0, 4)):
            i = int((t0 + eighth * beat / 2) * SR)
            s = bass(bassline[b % 4] / (1 if k == 0 else 1), int(beat * SR))
            out[i:i + len(s)] += s[: max(0, total - i)]
    return out[: int(seconds * SR)]


def whoosh(d=0.45):
    n = int(d * SR)
    noise = rng.normal(0, 1, n)
    t = np.linspace(0, 1, n)
    # moving band via two one-pole filters with a swept coefficient
    out = np.zeros(n)
    y = 0
    for i in range(n):
        a = 0.02 + 0.5 * t[i]
        y = y + a * (noise[i] - y)
        out[i] = y
    e = np.sin(np.pi * t) ** 2
    return out * e * 1.2


def pop(d=0.12):
    n = int(d * SR)
    t = np.arange(n) / SR
    f = 900 * np.exp(-t * 30) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.04) * 0.6


def ding(d=1.2):
    n = int(d * SR)
    t = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((1318, 0.5), (2637, 0.25), (3951, 0.12)))
    return s * env(n, 0.002, 0.35) * 0.5


def scratch(d=0.5):
    n = int(d * SR)
    t = np.arange(n) / SR
    f = 600 + 500 * np.sin(2 * np.pi * 7 * t)
    s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.25 + rng.normal(0, 0.15, n)
    return s * env(n, 0.002, 0.25) * 0.7


def boing(d=0.6):
    n = int(d * SR)
    t = np.arange(n) / SR
    f = 180 + 140 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 4)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.003, 0.3) * 0.6


if __name__ == "__main__":
    for name, fn in [("whoosh", whoosh), ("pop", pop), ("ding", ding), ("scratch", scratch), ("boing", boing)]:
        sf.write(f"sfx_{name}.wav", fn(), SR)
    sf.write("music.wav", maqsoum(60) * 0.6, SR)
    print("ok")
