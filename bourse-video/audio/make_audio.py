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

if __name__ == "__main__":
    dur = json.load(open(os.path.join(HERE, "..", "timeline.json")))["duration"]
    write(os.path.join(HERE, "music_bed.wav"), music(dur))
    write(os.path.join(HERE, "sfx_whoosh.wav"), whoosh())
    write(os.path.join(HERE, "sfx_impact.wav"), impact())
    print("audio ok, %.1fs" % dur)
