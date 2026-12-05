# Builds a soft kids' music bed + pop/whoosh SFX at each on-screen appearance, ducked under the voice.
import json, wave
import numpy as np

SR = 48000
tl = json.load(open("timeline.json"))
pops = json.load(open("pops.json"))
with wave.open("voice.wav") as w:
    voice = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
N = len(voice)
rng = np.random.default_rng(3)

def env(n, a=0.005, r=0.3):
    t = np.arange(n) / SR
    return np.minimum(t / a, 1) * np.exp(-t / r)

# ── music: I–V–vi–IV arpeggio, soft pluck (sine + 2nd/3rd harmonics), 96 bpm
bpm = 96; step = 60 / bpm / 2  # eighth notes
chords = [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]]
music = np.zeros(N, np.float32)
note_len = int(SR * 0.9)
tt = np.arange(note_len) / SR
pattern = [0, 1, 2, 3, 2, 1, 2, 1]
k = 0; t = 0.0
while t < N / SR:
    ch = chords[(k // 16) % 4]
    m = ch[pattern[k % 8]] + 12
    f = 440 * 2 ** ((m - 69) / 12)
    s = (np.sin(2 * np.pi * f * tt) + .3 * np.sin(4 * np.pi * f * tt) + .1 * np.sin(6 * np.pi * f * tt)) * env(note_len, .004, .25)
    if k % 8 == 0:  # soft bass on the bar
        fb = 440 * 2 ** ((ch[0] - 12 - 69) / 12)
        s += .8 * np.sin(2 * np.pi * fb * tt) * env(note_len, .01, .5)
    i = int(t * SR); j = min(N, i + note_len)
    music[i:j] += s[: j - i] * .5
    k += 1; t += step
# duck under voice (smoothed envelope)
win = int(SR * .25)
c = np.concatenate([[0], np.cumsum(np.abs(voice))]); idx = np.arange(N); lo = np.clip(idx - win // 2, 0, N); hi = np.clip(idx + win // 2, 0, N)
v_env = (c[hi] - c[lo]) / win
duck = 1 - .65 * np.clip(v_env / (np.percentile(v_env, 80) + 1e-6), 0, 1)
fade = np.minimum(1, np.minimum(np.arange(N) / (SR * 2), (N - np.arange(N)) / (SR * 3)))
music *= duck * fade * 0.075

# ── sfx
sfx = np.zeros(N, np.float32)
def place(sig, t, gain):
    i = int(t * SR); j = min(N, i + len(sig))
    if 0 <= i < N: sfx[i:j] += sig[: j - i] * gain
def pop():
    n = int(SR * .12); t = np.arange(n) / SR
    f = 500 + 900 * (t / t[-1])
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .002, .035)
def whoosh():
    n = int(SR * .35); x = rng.standard_normal(n)
    x = np.convolve(x, np.ones(30) / 30, mode="same")
    return x * np.sin(np.pi * np.arange(n) / n) ** 2 * 2.2
def thump():
    n = int(SR * .25); t = np.arange(n) / SR
    f = 160 * np.exp(-t * 12) + 50
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .002, .09) * 1.4
last = -1
for p in sorted(pops, key=lambda p: p["t"]):
    if p["t"] - last < .12 or p["a"] == "fade": continue
    last = p["t"]
    if p["a"] == "stamp": place(thump(), p["t"] + .05, .35)
    elif p["a"] in ("up", "down", "left", "right"): place(whoosh(), p["t"], .06)
    else: place(pop(), p["t"] + .05, .16)

mix = voice + music + sfx
mix = mix / max(1e-6, np.abs(mix).max()) * 0.95
st = np.stack([mix, mix], 1)
with wave.open("mix.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())
print("mix ok", round(N / SR, 1), "s")
