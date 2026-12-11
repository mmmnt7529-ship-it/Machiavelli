# -*- coding: utf-8 -*-
"""
Synthesizes the music bed + SFX from scratch (royalty-free, no samples):
  music_bed.wav   dark "breaking news" pulse in A minor, 96 BPM, length = timeline
  sfx_whoosh.wav  filtered-noise swoosh for cuts
  sfx_impact.wav  sub boom + transient for big numbers
"""
import json, os, wave
import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)

def write(path, x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1: x = np.stack([x, x], 1)
    peak = np.max(np.abs(x)) or 1.0
    x = x / peak * 0.89
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())

def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR); y = np.empty_like(x); s = 0.0
    for i in range(len(x)): s = (1 - a) * x[i] + a * s; y[i] = s
    return y

def lp_fast(x, cutoff):
    # one-pole low-pass via FFT magnitude response (fast for long signals)
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR)
    H = 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * H, n)

def hp_fast(x, cutoff):
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR)
    H = 1 / np.sqrt(1 + (cutoff / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * H, n)

def note(midi): return 440.0 * 2 ** ((midi - 69) / 12)

def music(duration):
    bpm = 96; beat = 60 / bpm; n = int(duration * SR); t = np.arange(n) / SR
    out = np.zeros((n, 2))
    # chord progression per bar (4 beats): Am - F - Dm - E
    prog = [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]]
    bass = [45, 41, 38, 40]
    bar = 4 * beat
    # pad: detuned saw (additive, 8 harmonics), slow swell per bar
    pad = np.zeros(n)
    for b in range(int(duration / bar) + 1):
        s0 = int(b * bar * SR); s1 = min(n, int((b + 1) * bar * SR) + int(0.3 * SR))
        if s0 >= n: break
        tt = np.arange(s1 - s0) / SR
        env = np.minimum(1, tt / 0.6) * np.exp(-tt * 0.15)
        seg = np.zeros(s1 - s0)
        for m in prog[b % 4]:
            for det in (-0.07, 0.07):
                f0 = note(m) * 2 ** (det / 12)
                for h in range(1, 9):
                    seg += np.sin(2 * np.pi * f0 * h * tt + rng.uniform(0, 6.28)) / h
        pad[s0:s1] += seg * env
    pad = lp_fast(pad, 1400)
    # sub pulse on 8ths, sidechain-like
    sub = np.zeros(n)
    eighth = beat / 2
    for k in range(int(duration / eighth) + 1):
        s0 = int(k * eighth * SR)
        if s0 >= n: break
        L = min(n - s0, int(eighth * SR)); tt = np.arange(L) / SR
        f0 = note(bass[int(k * eighth / bar) % 4] - 12) * 2
        sub[s0:s0 + L] += np.sin(2 * np.pi * f0 * tt) * np.exp(-tt * 9) * (1.0 if k % 2 == 0 else 0.6)
    # kick on beats 1 & 3, starts after the hook's first bar
    kick = np.zeros(n)
    for k in range(int(duration / beat) + 1):
        if k % 2: continue
        s0 = int(k * beat * SR)
        if s0 >= n or k < 4: continue
        L = min(n - s0, int(0.35 * SR)); tt = np.arange(L) / SR
        ph = 2 * np.pi * np.cumsum(45 + 90 * np.exp(-tt * 30)) / SR
        kick[s0:s0 + L] += np.sin(ph) * np.exp(-tt * 9)
    # ticking hats (16ths) = clock-like tension
    hat = np.zeros(n)
    sixteenth = beat / 4
    noise = hp_fast(rng.standard_normal(int(0.05 * SR)), 7000)
    for k in range(int(duration / sixteenth) + 1):
        s0 = int(k * sixteenth * SR)
        if s0 >= n: break
        L = min(n - s0, len(noise)); tt = np.arange(L) / SR
        acc = 1.0 if k % 4 == 2 else 0.45
        hat[s0:s0 + L] += noise[:L] * np.exp(-tt * 70) * acc
    # clap on 2 & 4 (layered noise bursts), from bar 2
    clap = np.zeros(n)
    cn = lp_fast(hp_fast(rng.standard_normal(int(0.25 * SR)), 900), 6000)
    for k in range(int(duration / beat) + 1):
        if k % 2 == 0 or k < 4: continue
        s0 = int(k * beat * SR)
        if s0 >= n: break
        L = min(n - s0, len(cn)); tt = np.arange(L) / SR
        env = np.exp(-tt * 22) + 0.6 * np.exp(-np.maximum(tt - 0.012, 0) * 30) * (tt > 0.012) + 0.4 * np.exp(-np.maximum(tt - 0.024, 0) * 18) * (tt > 0.024)
        clap[s0:s0 + L] += cn[:L] * env
    # hat rolls (32nds) on the last beat of every 2nd bar
    for b in range(1, int(duration / bar) + 1, 2):
        for j in range(8):
            s0 = int((b * bar - beat + j * beat / 8) * SR)
            if s0 >= n or s0 < 0: continue
            L = min(n - s0, len(noise)); tt = np.arange(L) / SR
            hat[s0:s0 + L] += noise[:L] * np.exp(-tt * 90) * (0.3 + 0.07 * j)
    # 808: long sine with pitch drop on beat 1 of each bar
    b808 = np.zeros(n)
    for b in range(1, int(duration / bar) + 1):
        s0 = int(b * bar * SR)
        if s0 >= n: break
        L = min(n - s0, int(bar * 0.9 * SR)); tt = np.arange(L) / SR
        f0 = note(bass[b % 4] - 12)
        ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.5 * np.exp(-tt * 25))) / SR
        b808[s0:s0 + L] += np.tanh(np.sin(ph) * 1.6) * np.exp(-tt * 1.2)
    sub = sub * 0.6 + b808 * 0.7
    hat = hat * 1.3
    kick = kick + clap * 0.55
    # pad duck under each 8th (pump)
    pump = 0.55 + 0.45 * np.minimum(1, ((t % eighth) / eighth) * 2.5)
    mix_l = pad * 0.16 * pump + sub * 0.55 + kick * 0.7 + hat * 0.09
    mix_r = pad * 0.16 * pump + sub * 0.55 + kick * 0.7 + np.roll(hat, int(0.004 * SR)) * 0.09
    fade = np.minimum(1, t / 1.5) * np.minimum(1, (duration - t) / 2.5)
    return np.stack([mix_l * fade, mix_r * fade], 1)

def whoosh():
    L = int(0.8 * SR); t = np.arange(L) / SR
    x = rng.standard_normal(L)
    # time-varying band-pass via STFT masking (center 300 Hz -> 4.5 kHz -> 900 Hz)
    win = 2048; hop = 512; y = np.zeros(L + win); wsum = np.zeros(L + win)
    w = np.hanning(win); freqs = np.fft.rfftfreq(win, 1 / SR)
    for s in range(0, L - win, hop):
        p = (s + win / 2) / L
        fc = 300 * (15 ** np.sin(np.pi * min(1, p * 1.25)))
        mask = np.exp(-0.5 * (np.log(np.maximum(freqs, 1) / fc) / 0.55) ** 2)
        seg = np.fft.irfft(np.fft.rfft(x[s:s + win] * w) * mask, win)
        y[s:s + win] += seg * w; wsum[s:s + win] += w ** 2
    y = y[:L] / np.maximum(wsum[:L], 1e-6)
    env = np.sin(np.pi * np.minimum(1, t / 0.8)) ** 1.6
    pan = np.sin(np.pi * t / 0.8)
    return np.stack([y * env * (1.2 - pan * 0.4), y * env * (0.8 + pan * 0.4)], 1)

def impact():
    L = int(1.6 * SR); t = np.arange(L) / SR
    ph = 2 * np.pi * np.cumsum(32 + 70 * np.exp(-t * 14)) / SR
    boom = np.sin(ph) * np.exp(-t * 2.6)
    click = hp_fast(rng.standard_normal(L), 1500) * np.exp(-t * 60) * 0.5
    tail = lp_fast(rng.standard_normal(L), 600) * np.exp(-t * 3.5) * 0.25
    x = np.tanh((boom + click + tail) * 1.8)
    return x

def env_exp(L, k): return np.exp(-np.arange(L) / SR * k)

def pop():
    L = int(0.18 * SR); t = np.arange(L) / SR
    ph = 2 * np.pi * np.cumsum(900 * np.exp(-t * 40) + 180) / SR
    return np.sin(ph) * np.exp(-t * 32) + hp_fast(rng.standard_normal(L), 3000) * np.exp(-t * 200) * 0.3

def swish():
    w = whoosh(); L = int(0.45 * SR)
    x = w[::2][:L] if len(w[::2]) >= L else w
    return hp_fast(x[:, 0], 900) * np.hanning(len(x))[:len(x)] * 0.8

def hit():
    L = int(0.9 * SR); t = np.arange(L) / SR
    ph = 2 * np.pi * np.cumsum(55 + 160 * np.exp(-t * 35)) / SR
    body = np.sin(ph) * np.exp(-t * 6)
    snap = hp_fast(rng.standard_normal(L), 1200) * np.exp(-t * 35)
    return np.tanh((body * 1.2 + snap * 0.7) * 2.2)

def boom():
    L = int(2.8 * SR); t = np.arange(L) / SR
    ph = 2 * np.pi * np.cumsum(28 + 60 * np.exp(-t * 6)) / SR
    x = np.sin(ph) * np.exp(-t * 1.3) + lp_fast(rng.standard_normal(L), 250) * np.exp(-t * 2.0) * 0.6
    return np.tanh(x * 2.0)

def riser(dur=1.1):
    L = int(dur * SR); t = np.arange(L) / SR; p = t / dur
    nz = rng.standard_normal(L)
    out = np.zeros(L); win = 2048; hop = 512; wsum = np.zeros(L + win); y = np.zeros(L + win)
    w = np.hanning(win); fr = np.fft.rfftfreq(win, 1 / SR)
    for s0 in range(0, L - win, hop):
        fc = 400 * (20 ** ((s0 + win / 2) / L))
        mask = np.exp(-0.5 * (np.log(np.maximum(fr, 1) / fc) / 0.4) ** 2)
        y[s0:s0 + win] += np.fft.irfft(np.fft.rfft(nz[s0:s0 + win] * w) * mask, win) * w; wsum[s0:s0 + win] += w ** 2
    y = y[:L] / np.maximum(wsum[:L], 1e-6)
    tone = np.sin(2 * np.pi * np.cumsum(200 * 2 ** (p * 2.5)) / SR) * 0.25
    return (y + tone) * p ** 2.2

def ticks():
    L = int(1.25 * SR); x = np.zeros(L)
    clk = hp_fast(rng.standard_normal(int(0.012 * SR)), 2500) * env_exp(int(0.012 * SR), 400)
    tt = 0.0; k = 0
    while tt < 1.2:
        s0 = int(tt * SR); x[s0:s0 + len(clk)] += clk * (0.6 + 0.4 * (k % 2)); k += 1
        tt += 0.035 + 0.09 * (tt / 1.2) ** 2   # slows down like a counter settling
    return x

def glitch():
    L = int(0.35 * SR); x = np.zeros(L)
    for j in range(9):
        s0 = int(rng.uniform(0, 0.3) * SR); n = int(rng.uniform(0.008, 0.04) * SR)
        f = rng.choice([180, 440, 1200, 2600, 5000])
        tt = np.arange(min(n, L - s0)) / SR
        x[s0:s0 + len(tt)] += np.sign(np.sin(2 * np.pi * f * tt)) * 0.5 + rng.standard_normal(len(tt)) * 0.4
    return np.round(x * 6) / 6   # bit-crush

def shutter():
    L = int(0.12 * SR); t = np.arange(L) / SR
    a = hp_fast(rng.standard_normal(L), 2000) * np.exp(-t * 120)
    b = np.roll(a, int(0.045 * SR)) * 0.7
    return a + b

def bell():
    L = int(2.2 * SR); t = np.arange(L) / SR
    return sum(np.sin(2 * np.pi * 880 * r * t) * np.exp(-t * d) * g for r, d, g in [(1, 2.2, 1), (2.76, 4, .4), (5.4, 7, .2), (0.5, 1.6, .5)])

def heart():
    L = int(1.7 * SR); x = np.zeros(L)
    for k, o in enumerate([0, 0.22, 0.85, 1.07]):
        s0 = int(o * SR); n = int(0.25 * SR); tt = np.arange(n) / SR
        x[s0:s0 + n] += np.sin(2 * np.pi * np.cumsum(50 + 40 * np.exp(-tt * 40)) / SR) * np.exp(-tt * 14) * (1 if k % 2 == 0 else .7)
    return x

def norm1(x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 2: x = x.mean(1)
    return x / (np.max(np.abs(x)) or 1)

def sfx_track(tl):
    """one stereo SFX stem with every hit placed on its frame (also imported by After Effects)."""
    lib = {k: norm1(f()) for k, f in dict(pop=pop, swish=swish, hit=hit, boom=boom, riser=riser, riser_s=lambda: riser(0.6),
           ticks=ticks, glitch=glitch, shutter=shutter, bell=bell, heart=heart, whoosh=whoosh, impact=impact).items()}
    lvl = dict(pop=.32, swish=.30, hit=.55, boom=.75, riser=.28, riser_s=.22, ticks=.30, glitch=.35, shutter=.4, bell=.3, heart=.6, whoosh=.38, impact=.6)
    n = int((tl["duration"] + 3) * SR); out = np.zeros((n, 2))
    for k, e in enumerate(tl["sfx"]):
        x = lib[e["k"]] * lvl[e["k"]] * e["g"] * 2
        s0 = int(e["t"] * SR); L = min(len(x), n - s0)
        if L <= 0: continue
        pan = 0.5 + 0.25 * np.sin(k * 1.7)
        out[s0:s0 + L, 0] += x[:L] * (1.2 - pan * 0.4); out[s0:s0 + L, 1] += x[:L] * (0.8 + pan * 0.4)
    out = out[:int(tl["duration"] * SR)]
    return np.tanh(out * 1.2) / 1.2

if __name__ == "__main__":
    dur = json.load(open(os.path.join(HERE, "..", "timeline.json")))["duration"]
    write(os.path.join(HERE, "music_bed.wav"), music(dur))
    write(os.path.join(HERE, "sfx_whoosh.wav"), whoosh())
    write(os.path.join(HERE, "sfx_impact.wav"), impact())
    tl = json.load(open(os.path.join(HERE, "..", "timeline.json"), encoding="utf-8"))
    x = sfx_track(tl)
    with wave.open(os.path.join(HERE, "sfx_track.wav"), "wb") as w:   # keep relative levels (no peak normalise)
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    print("audio ok, %.1fs" % dur)
