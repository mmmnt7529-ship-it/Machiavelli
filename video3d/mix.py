# Cinematic mix for the 3D version: dark synth pad + sub pulse + ticking clock bed (ducked under the voice),
# whoosh on every hard cut, deep impact on each scene start, riser into each scene.
import json, wave
import numpy as np

SR = 48000
tl = json.load(open("timeline.json"))
with wave.open("voice.wav") as w:
    voice = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
N = len(voice)
T = np.arange(N) / SR
rng = np.random.default_rng(7)

def lowpass(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / fc) ** 4)
    return np.fft.irfft(X, len(x)).astype(np.float32)

def hz(m): return 440 * 2 ** ((m - 69) / 12)

# ── pad: Dm – Bb – F – C, detuned saws, 8 s per chord, crossfaded
chords = [[50, 57, 62, 65], [46, 53, 58, 62], [41, 48, 53, 57], [48, 55, 60, 64]]
CH = 8.0
pad = np.zeros(N, np.float32)
for k in range(int(N / SR / CH) + 2):
    a, b = int((k * CH - 1) * SR), int(((k + 1) * CH + 1) * SR)
    a0, b = max(0, a), min(N, b)
    if a0 >= b: continue
    t = np.arange(a0, b) / SR
    seg = np.zeros(b - a0, np.float32)
    for m in chords[k % 4]:
        for d in (-.08, .08):
            f = hz(m + d)
            seg += 2 * ((t * f) % 1) - 1
    x = (t - (k * CH - 1)) / (CH + 2)
    seg *= np.sin(np.pi * np.clip(x, 0, 1)) ** 1.2
    pad[a0:b] += seg
pad = lowpass(pad, 900) * .05

# ── sub pulse (heartbeat) at 72 bpm on chord roots
sub = np.zeros(N, np.float32); beat = 60 / 72
nb = int(SR * .35); tb = np.arange(nb) / SR
for i, t0 in enumerate(np.arange(0, N / SR, beat)):
    root = hz(chords[int(t0 // CH) % 4][0] - 12)
    s = np.sin(2 * np.pi * root * tb) * np.exp(-tb / .12) * (1 if i % 2 == 0 else .55)
    j = int(t0 * SR); e = min(N, j + nb); sub[j:e] += s[: e - j]
sub *= .22

# ── ticking clock (curiosity), only inside scenes 1–4
tick = np.zeros(N, np.float32); nt = int(SR * .025); tt = np.arange(nt) / SR
click = rng.standard_normal(nt) * np.exp(-tt / .004)
click = np.convolve(click, [1, -1], "same")
for sc in tl["scenes"]:
    if sc["scene"] not in (1, 2, 3, 4): continue
    for i, t0 in enumerate(np.arange(sc["start"], sc["end"], beat / 2)):
        j = int(t0 * SR); e = min(N, j + nt); tick[j:e] += click[: e - j] * (.9 if i % 2 == 0 else .5)
tick *= .05

bed = pad + sub + tick
# duck under voice
win = int(SR * .3)
c = np.concatenate([[0], np.cumsum(np.abs(voice))]); idx = np.arange(N)
lo = np.clip(idx - win // 2, 0, N); hi = np.clip(idx + win // 2, 0, N)
v_env = (c[hi] - c[lo]) / win
duck = 1 - .55 * np.clip(v_env / (np.percentile(v_env, 80) + 1e-6), 0, 1)
fade = np.minimum(1, np.minimum(T / 1.5, (N / SR - T) / 3))
bed *= duck * fade * .3

# ── sfx
sfx = np.zeros(N, np.float32)
def place(sig, t, gain):
    i = int(t * SR); j = min(N, i + len(sig))
    if i < 0: sig = sig[-i:]; i = 0
    if i < N: sfx[i:j] += sig[: j - i] * gain
def whoosh(d=.45):
    n = int(SR * d); x = rng.standard_normal(n).astype(np.float32)
    x = lowpass(x, 2500); env = np.sin(np.pi * np.arange(n) / n) ** 3
    return x / np.abs(x).max() * env
def impact():
    n = int(SR * 2.2); t = np.arange(n) / SR
    f = 30 + 90 * np.exp(-t * 9)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .6)
    noise = lowpass(rng.standard_normal(n).astype(np.float32), 400) * np.exp(-t / .25)
    return boom + noise / np.abs(noise).max() * .5
def riser(d=1.6):
    n = int(SR * d); t = np.arange(n) / SR
    f = 200 * 2 ** (t / d * 3)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * .3 + lowpass(rng.standard_normal(n).astype(np.float32), 4000) * .25
    return s * (t / d) ** 2

CONT = {'2:shield', '2:robot', '2:eye', '2:net', '4:ships', '5:r2', '5:r3', '5:lesson', '6:book', '6:sub', '6:bye'}
cues = sorted(tl["cues"], key=lambda c: c["t"])
for i, cu in enumerate(cues):
    key = f'{cu["scene"]}:{cu["tag"]}'
    if i and key not in CONT: place(whoosh(), cu["t"] - .3, .09)
for sc in tl["scenes"]:
    place(impact(), sc["start"] - .1, .32)
    if sc["scene"]: place(riser(), sc["start"] - 1.65, .1)

mix = voice + bed + sfx
mix = mix / max(1e-6, np.abs(mix).max()) * 0.95
st = np.stack([mix, mix], 1)
with wave.open("mix.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())
print("mix ok", round(N / SR, 1), "s")
