"""Synthesize a cartoon/editing SFX library (no samples, copyright-free). usage: python3 sfx_synth.py <out_dir>"""
import sys, os, wave
import numpy as np
from scipy.signal import lfilter, butter

SR = 44100; out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(3)
t_ = lambda d: np.arange(int(d * SR)) / SR
def bp(x, lo, hi): b, a = butter(2, [lo / (SR / 2), hi / (SR / 2)], "band"); return lfilter(b, a, x)
def lpf(x, f): b, a = butter(2, f / (SR / 2)); return lfilter(b, a, x)
def hpf(x, f): b, a = butter(2, f / (SR / 2), "high"); return lfilter(b, a, x)
def sweep(f0, f1, d, curve=1.0): t = t_(d); f = f0 + (f1 - f0) * (t / d) ** curve; return np.sin(2 * np.pi * np.cumsum(f) / SR)
def save(name, x, g=0.9):
    x = x / (np.abs(x).max() + 1e-9) * g
    with wave.open(f"{out}/{name}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes())

t = t_(.18); save("pop", sweep(300, 1100, .18, .5) * np.exp(-t * 28) + bp(rng.normal(0, 1, len(t)), 2000, 6000) * np.exp(-t * 90) * .3)
t = t_(.5); n1 = np.sin(2 * np.pi * 1318 * t) * np.exp(-t * 9) * (t < .5); n2 = np.sin(2 * np.pi * 1760 * t) * np.exp(-np.clip(t - .11, 0, None) * 9) * (t > .11)
save("notif", (n1 + n2) * np.minimum(1, t / .003), .7)
x = np.zeros(int(1.2 * SR))
for k in range(9):
    s = int(rng.uniform(0, 1.0) * SR); d = rng.uniform(.04, .09); tt = t_(d)
    b = sweep(rng.uniform(400, 900), rng.uniform(1200, 2600), d, .7) * np.sin(np.pi * tt / d)
    x[s:s + len(b)] += b[: len(x) - s] * rng.uniform(.4, 1)
save("bubbles", x, .6)
t = t_(.45); g = np.sign(np.sin(2 * np.pi * 90 * t)) * .5 + bp(rng.normal(0, 1, len(t)), 800, 5000)
g *= (np.floor(t * 40) % 3 != 0); save("glitch", g * np.exp(-t * 3), .7)
def thump(d=.18): t = t_(d); return sweep(90, 45, d) * np.exp(-t * 18)
hb = np.zeros(int(.9 * SR)); a = thump(); hb[:len(a)] += a; s = int(.22 * SR); hb[s:s + len(a)] += a * .7
save("heart", lpf(hb, 300), .9)
t = t_(.6); gv = sweep(220, 120, .6) * np.exp(-t * 12) + lpf(rng.normal(0, 1, len(t)), 1500) * np.exp(-t * 40) * 2
save("gavel", np.tanh(2 * gv), .9)
t = t_(.25); sh = bp(rng.normal(0, 1, len(t)), 1500, 7000) * (np.exp(-t * 60) + .7 * np.exp(-np.clip(t - .08, 0, None) * 50) * (t > .08))
save("shutter", sh, .7)
t = t_(3.0); f = 140 + 60 * np.sin(np.pi * t / 3) - 30 * t / 3
wh = np.sin(2 * np.pi * np.cumsum(f) / SR) + .4 * np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR)
save("whale", lpf(wh * np.sin(np.pi * t / 3) ** 1.5 * (1 + .2 * np.sin(2 * np.pi * 5 * t)), 900), .8)
t = t_(.5); sc = bp(rng.normal(0, 1, len(t)), 300, 3000) * np.abs(np.sin(2 * np.pi * 7 * t)) + sweep(900, 200, .5) * .4
save("scratch", sc * np.exp(-t * 3), .7)
t = t_(.55); nz = rng.normal(0, 1, len(t)); env = np.sin(np.pi * t / .55) ** 2
sw = sum(bp(nz, f, f * 1.6) * np.exp(-((t - c) / .12) ** 2) for f, c in [(600, .15), (1000, .27), (1600, .38)])
save("swoosh", sw * env, .7)
t = t_(.7); save("buzz", np.sign(np.sin(2 * np.pi * 160 * t)) * .5 * ((t % .35) < .25) * lpf(np.ones(len(t)), 50), .45)
t = t_(.5); st = thump(.3); st = np.concatenate([st, np.zeros(len(t) - len(st))]) + hpf(rng.normal(0, 1, len(t)), 2000) * np.exp(-t * 35) * .6
save("stamp", np.tanh(2.5 * st), .9)
t = t_(.9); bell = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, d in [(2093, 5), (2637, 6), (3136, 7), (4186, 9)])
save("kaching", bell + bp(rng.normal(0, 1, len(t)), 3000, 8000) * np.exp(-t * 30) * .5, .7)
t = t_(.12); save("beep", np.sin(2 * np.pi * 1000 * t) * (t < .1), .6)
t = t_(.45); save("beephi", np.sin(2 * np.pi * 1500 * t) * np.minimum(1, (0.45 - t) / .1), .6)
t = t_(1.4); save("drop", np.tanh(3 * sweep(1200, 60, 1.4, .5) * np.exp(-t * 1.5)) * .8, .8)
t = t_(.6); save("wrong", np.sign(np.sin(2 * np.pi * 150 * t)) * .4 * (t < .55), .5)
t = t_(.7); save("correct", sum(np.sin(2 * np.pi * f * t) * (t > k * .09) * np.exp(-np.clip(t - k * .09, 0, None) * 6) for k, f in enumerate([1047, 1319, 1568])), .6)
t = t_(1.2); cr = np.zeros(len(t))
for k in range(26): s = int(rng.uniform(0, 1.0) * SR); d = t_(.03); cr[s:s + len(d)] += bp(rng.normal(0, 1, len(d)), 1500, 6000) * np.exp(-d * 120)
save("typing", cr, .5)
print(sorted(os.listdir(out)))
