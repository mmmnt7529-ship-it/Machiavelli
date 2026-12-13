"""Original, copyright-free soundtrack synthesized from scratch and arranged to the episode timeline.

D Hijaz (D Eb F# G A Bb C), maqsum darbuka groove + trap kick/hats, 808 bass, Karplus-Strong
"qanun" plucks, detuned pad. Energy per scene, impacts on riddle titles, risers into reveals.
usage: python3 music.py <work_dir>   -> <work_dir>/music.wav
"""
import json, sys, wave
import numpy as np

SR = 44100
work = sys.argv[1]
TL = json.load(open(f"{work}/timeline.json"))
T = TL["total"]
N = int(T * SR) + SR
L = np.zeros(N); R = np.zeros(N)
BPM = 96; BEAT = 60 / BPM; BAR = 4 * BEAT; E8 = BEAT / 2; E16 = BEAT / 4
rng = np.random.default_rng(7)

def mtof(m): return 440 * 2 ** ((m - 69) / 12)
HIJAZ = [0, 1, 4, 5, 7, 8, 10]          # D Eb F# G A Bb C
D3 = 50
def deg(d, octv=0):                      # scale degree -> midi
    return D3 + 12 * (octv + d // 7) + HIJAZ[d % 7]

def put(sig, t, g=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N or i + len(sig) <= 0: return
    s = sig[: max(0, N - i)]
    l = g * np.cos((pan + 1) * np.pi / 4) * 1.414; r = g * np.sin((pan + 1) * np.pi / 4) * 1.414
    L[i:i + len(s)] += s * l; R[i:i + len(s)] += s * r

def env(n, a=0.002, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)

from scipy.signal import lfilter
def lp(x, a):                            # one-pole lowpass
    return lfilter([a], [1, a - 1], x)

# ---------------- instruments (pre-rendered one-shots) ----------------
def kick():
    n = int(.45 * SR); t = np.arange(n) / SR
    f = 48 + 110 * np.exp(-t * 32); ph = 2 * np.pi * np.cumsum(f) / SR
    return np.tanh(2.2 * np.sin(ph) * np.exp(-t * 7)) * .9
def doum():
    n = int(.35 * SR); t = np.arange(n) / SR
    f = 75 + 60 * np.exp(-t * 25); ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9) + rng.normal(0, .15, n) * np.exp(-t * 80)
def tek(bright=1.0):
    n = int(.12 * SR); t = np.arange(n) / SR
    nz = rng.normal(0, 1, n); hp = nz - np.concatenate([[0], nz[:-1]])
    return (hp * .35 * bright + np.sin(2 * np.pi * 820 * t) * .5) * np.exp(-t * 55)
def clap():
    n = int(.25 * SR); t = np.arange(n) / SR
    nz = rng.normal(0, 1, n); hp = nz - np.concatenate([[0], nz[:-1]])
    e = sum(np.exp(-np.clip(t - k * .011, 0, None) * 60) * (t >= k * .011) for k in range(3)) + np.exp(-t * 18) * .5
    return hp * e * .45
def hat(open_=False):
    n = int((.25 if open_ else .05) * SR); t = np.arange(n) / SR
    nz = rng.normal(0, 1, n); hp = nz - np.concatenate([[0], nz[:-1]]); hp = hp - np.concatenate([[0], hp[:-1]])
    return hp * np.exp(-t * (14 if open_ else 90)) * .18
def bass808(m, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(np.full(n, mtof(m))) / SR
    return np.tanh(1.8 * np.sin(ph)) * np.minimum(1, t / .005) * np.exp(-t * 1.6) * .55
_pl = {}
def pluck(m, dur=1.4):
    k = (m, dur)
    if k not in _pl:
        n = int(dur * SR); p = int(SR / mtof(m)); buf = rng.uniform(-1, 1, p); out = np.empty(n)
        for i in range(n):
            out[i] = buf[i % p]; buf[i % p] = .5 * (buf[i % p] + buf[(i + 1) % p]) * .996
        out += .3 * np.sin(2 * np.pi * mtof(m) * 2 * np.arange(n) / SR) * np.exp(-np.arange(n) / SR * 6)
        _pl[k] = out * .5
    return _pl[k]
def pad(ms, dur):
    n = int(dur * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for m in ms:
        for dt in (-.09, 0, .09):
            f = mtof(m + dt); s += 2 * ((t * f) % 1) - 1
    s = lp(s / (3 * len(ms)), .035)
    a = np.minimum(1, t / .6) * np.minimum(1, (dur - t) / .6)
    return s * a * .5
def riser(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    nz = rng.normal(0, 1, n); f = 200 + 4000 * (t / dur) ** 2
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * .25 + (nz - np.concatenate([[0], nz[:-1]])) * .15 * (t / dur)
    return s * (t / dur) ** 1.5
def impact():
    n = int(2.2 * SR); t = np.arange(n) / SR
    f = 38 + 80 * np.exp(-t * 12); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    nz = rng.normal(0, 1, n); s += lp(nz, .08) * np.exp(-t * 3) * .8
    return np.tanh(1.6 * s) * .9

K, DM, CL = kick(), doum(), clap()
TK = [tek(1), tek(.6)]; HC, HO = hat(), hat(True)

# ---------------- arrangement ----------------
ENERGY = {"spike": 1, "ocean": 2, "char": 3, "title": 0, "accum": 1, "lens": 1, "breakout": 3, "wick": 2,
          "rumor": 2, "paradox": 1, "law": 2, "quiz": 1, "quote": 0, "outro": 3,
          "flash": 3, "tagline": 3, "idx": 2, "movers": 3, "fx": 1, "bullets": 2, "next": 1, "outro2": 3}
segs = TL["segments"]
def level_at(t):
    for s in segs:
        if s["vstart"] <= t < s["vend"]: return ENERGY.get(s["scene"], 2), s
    return 2, segs[-1]

PROG = [0, 1, 0, -1]                     # D  Eb  D  C   (hijaz cadence)
MOTIFS = [[0, 1, 2, 1, 4, 2, 1, 0], [4, 5, 4, 2, 1, 2, 4, 1], [7, 5, 4, 2, 4, 2, 1, 0], [0, 2, 4, 7, 5, 4, 2, 1]]
nbars = int(T / BAR) + 1
for b in range(nbars):
    t0 = b * BAR
    lvl, s = level_at(t0 + .01)
    root = PROG[b % 4]
    rm = D3 - 12 + root
    # pad always (tension bed), louder in quiet sections
    put(pad([D3 + root, D3 + root + 7, D3 + root + 13 if root == 0 else D3 + root + 12], BAR + .3), t0, .22 if lvl <= 1 else .14, 0)
    if lvl == 0:
        for k in range(0, 8, 2):
            put(pluck(deg(MOTIFS[b % 4][k], 1), 2.0), t0 + k * E8, .25, .3 * np.sin(k))
        continue
    # darbuka maqsum: D T . T D . T .
    for k, h in enumerate("DT.TD.T."):
        tt = t0 + k * E8
        if h == "D": put(DM, tt, .55, -.1)
        if h == "T": put(TK[k % 2], tt, .32 if lvl >= 2 else .22, .25)
    if lvl >= 2:
        for k in (0, 2.5):
            put(K, t0 + k * BEAT, .75)
        for k in range(16):
            put(HC, t0 + k * E16, .9 if k % 2 == 0 else .5, -.3)
        if b % 2 == 1: put(HO, t0 + 3.5 * BEAT, .6, -.3)
        put(bass808(rm, BEAT * 1.5), t0, .8); put(bass808(rm, BEAT), t0 + 2.5 * BEAT, .65)
    if lvl >= 3:
        put(CL, t0 + BEAT, .7, .05); put(CL, t0 + 3 * BEAT, .7, -.05)
        if b % 4 == 3:
            for k in range(8): put(HC, t0 + 3 * BEAT + k * E16 / 2, .5 + k * .05, -.3)  # hat roll
    mot = MOTIFS[(b // 2) % 4]
    for k in range(8):
        if lvl == 1 and k % 2: continue
        put(pluck(deg(mot[k], 1), 1.2), t0 + k * E8, .28 if lvl >= 2 else .22, .35 * np.sin(k * 1.3))
    if lvl >= 3 and b % 2 == 0:
        for k in range(4): put(pluck(deg(mot[k * 2] + 2, 2), .9), t0 + k * BEAT + E16, .12, -.4)

# impacts + risers around riddle titles; mute the groove right at the title hit
for s in segs:
    if s["scene"] == "title":
        hit = s["start"] - .35
        a, z = int((hit - .1) * SR), int((hit + 1.2) * SR)
        fade = np.linspace(1, .15, 4000)
        L[a:a + 4000] *= fade; R[a:a + 4000] *= fade; L[a + 4000:z] *= .15; R[a + 4000:z] *= .15
        put(riser(2.4), hit - 2.4, .5); put(impact(), hit, .9)
# final hit
put(impact(), T - 2.6, .6)

mix = np.stack([L, R], 1)[: int(T * SR)]
fi = int(1.5 * SR); mix[:fi] *= np.linspace(0, 1, fi)[:, None]
fo = int(3 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
mix = np.tanh(mix / (np.abs(mix).max() + 1e-9) * 1.4) * .89
with wave.open(f"{work}/music.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype(np.int16).tobytes())
print("music.wav", round(T, 1), "s,", nbars, "bars")
