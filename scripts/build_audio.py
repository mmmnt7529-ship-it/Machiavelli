#!/usr/bin/env python3
"""
Builds every audio asset used by the Remotion composition.

  * Voice-over: Egyptian Arabic lines rendered with ElevenLabs TTS
    (cached in public/audio/vo/*.wav), silence-trimmed, pause-tightened and
    time-fitted to the slot each line has in src/audio/timeline.json.
    Every line is checked back with ElevenLabs speech-to-text.
  * Sound effects: synthesised procedurally with numpy (100% original).
  * Music bed: synthesised procedurally with numpy (100% original).

Usage:  python3 scripts/build_audio.py [--force-vo]

The ElevenLabs key is injected by the environment's network proxy; set
ELEVENLABS_API_KEY yourself when running elsewhere.
"""
import difflib
import hashlib
import json
import os
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
TIMELINE = json.loads((ROOT / "src/audio/timeline.json").read_text())
OUT = ROOT / "public/audio"
VO_DIR = OUT / "vo"
SFX_DIR = OUT / "sfx"
CACHE = ROOT / ".cache/vo"
SR = 48000
FPS = TIMELINE["fps"]
API_KEY = os.environ.get("ELEVENLABS_API_KEY", "proxy-injected")
rng = np.random.default_rng(7)


# --------------------------------------------------------------------------- io
def write_wav(path: Path, data: np.ndarray, sr: int = SR):
    path.parent.mkdir(parents=True, exist_ok=True)
    if data.ndim == 1:
        data = np.stack([data, data], axis=1)
    peak = np.max(np.abs(data))
    if peak > 0.98:
        data = data * (0.98 / peak)
    pcm = (data * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True).stdout
    return float(out)


# ------------------------------------------------------------------------ dsp
def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def env_exp(sec, decay, attack=0.002):
    t = t_axis(sec)
    a = np.clip(t / attack, 0, 1)
    return a * np.exp(-t / decay)


def lowpass_fft(x, cutoff, order=2.0):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    X *= 1 / np.sqrt(1 + (f / cutoff) ** (2 * order))
    return np.fft.irfft(X, n)


def highpass_fft(x, cutoff, order=2.0):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = 1e-6
    X *= 1 / np.sqrt(1 + (cutoff / f) ** (2 * order))
    return np.fft.irfft(X, n)


def bandpass_fft(x, lo, hi):
    return highpass_fft(lowpass_fft(x, hi), lo)


def sweep(f0, f1, sec, curve=3.0):
    t = t_axis(sec)
    f = f1 + (f0 - f1) * np.exp(-t * curve)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def saw(freq, sec, detune=0.0):
    t = t_axis(sec)
    ph = (t * freq * (1 + detune)) % 1.0
    return 2 * ph - 1


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def norm(x, peak=0.9):
    m = np.max(np.abs(x))
    return x * (peak / m) if m > 0 else x


def pad_to(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros(n - len(x))])


def stereo(x, width=0.0):
    """Cheap widening with a short Haas delay on the right channel."""
    d = int(0.011 * SR)
    r = np.concatenate([np.zeros(d), x[:-d]]) if width > 0 else x
    return np.stack([x, x * (1 - width) + r * width], axis=1)


# ------------------------------------------------------------------- sfx bank
def sfx_notify():
    s = np.zeros(int(0.5 * SR))
    for i, f in enumerate([1318.5, 1975.5]):
        start = int(i * 0.085 * SR)
        tone = (np.sin(2 * np.pi * f * t_axis(0.35)) + 0.3 * np.sin(2 * np.pi * 2 * f * t_axis(0.35)))
        tone *= env_exp(0.35, 0.09)
        s[start:start + len(tone)] += tone[: len(s) - start]
    click = highpass_fft(noise(0.01), 3000) * env_exp(0.01, 0.002)
    s[: len(click)] += 0.6 * click
    return norm(s, 0.8)


def sfx_click():
    s = highpass_fft(noise(0.06), 1800) * env_exp(0.06, 0.006)
    s += 0.6 * np.sin(2 * np.pi * 2400 * t_axis(0.06)) * env_exp(0.06, 0.01)
    s += 0.8 * sweep(260, 90, 0.06, 40) * env_exp(0.06, 0.02)
    return norm(s, 0.8)


def sfx_whoosh_up():
    sec = 0.55
    n = noise(sec)
    t = t_axis(sec)
    lo = bandpass_fft(n, 300, 1200)
    hi = bandpass_fft(n, 1500, 7000)
    mix = t / sec
    s = lo * (1 - mix) + hi * mix
    s *= np.sin(np.pi * np.clip(t / sec, 0, 1)) ** 1.5
    return norm(s, 0.6)


def sfx_heartbeat():
    s = np.zeros(int(0.6 * SR))
    for start, f, amp in [(0.0, 62, 1.0), (0.17, 52, 0.75)]:
        b = sweep(f * 1.8, f, 0.25, 30) * env_exp(0.25, 0.06, 0.004) * amp
        b += 0.15 * lowpass_fft(noise(0.25), 200) * env_exp(0.25, 0.03)
        i = int(start * SR)
        s[i:i + len(b)] += b
    return norm(np.tanh(s * 1.6), 0.95)


def sfx_bass_hit():
    sec = 1.6
    s = sweep(140, 38, sec, 9) * env_exp(sec, 0.45, 0.002)
    s += 0.5 * sweep(70, 30, sec, 6) * env_exp(sec, 0.7)
    s += 0.35 * lowpass_fft(noise(sec), 900) * env_exp(sec, 0.05)
    s = np.tanh(s * 2.2)
    return norm(lowpass_fft(s, 2500), 0.97)


def sfx_tick(pitch=1.0):
    sec = 0.09
    s = highpass_fft(noise(sec), 2500) * env_exp(sec, 0.004)
    s += 0.5 * np.sin(2 * np.pi * 1850 * pitch * t_axis(sec)) * env_exp(sec, 0.018)
    s += 0.3 * np.sin(2 * np.pi * 3700 * pitch * t_axis(sec)) * env_exp(sec, 0.01)
    return norm(s, 0.55)


def sfx_air_rush():
    sec = 1.8
    t = t_axis(sec)
    n = noise(sec)
    a = bandpass_fft(n, 150, 900)
    b = bandpass_fft(n, 900, 5000)
    s = a * 0.9 + b * (0.6 * np.exp(-t * 2))
    s *= np.clip(t / 0.12, 0, 1) * np.exp(-np.maximum(t - 0.5, 0) * 2.2)
    s += 0.6 * sweep(90, 30, sec, 2) * np.exp(-t * 1.5)
    return norm(s, 0.85)


def sfx_breath():
    """Two shaky breaths (inhale, exhale)."""
    out = []
    for sec, lo, hi, shake in [(0.75, 500, 2600, 9.0), (0.95, 350, 1800, 7.0)]:
        t = t_axis(sec)
        n = bandpass_fft(noise(sec), lo, hi)
        envl = np.sin(np.pi * t / sec) ** 2
        trem = 0.65 + 0.35 * np.sin(2 * np.pi * shake * t + rng.random() * 6)
        out.append(n * envl * trem)
        out.append(np.zeros(int(0.12 * SR)))
    return norm(np.concatenate(out), 0.6)


def sfx_gold_impact():
    sec = 3.2
    t = t_axis(sec)
    boom = sweep(110, 41, sec, 5) * env_exp(sec, 0.8)
    bell = np.zeros_like(t)
    for f, a, d in [(220, 0.5, 1.6), (440, 0.35, 1.3), (554.4, 0.25, 1.1), (659.3, 0.28, 1.2), (880, 0.18, 0.9), (1318.5, 0.1, 0.6), (1760, 0.06, 0.4)]:
        bell += a * np.sin(2 * np.pi * f * t + rng.random()) * np.exp(-t / d)
    shimmer = bandpass_fft(noise(sec), 4000, 11000) * np.exp(-t / 0.5) * 0.15
    s = np.tanh(boom * 1.4) * 0.9 + bell * 0.8 + shimmer
    s[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
    return norm(s, 0.95)


def sfx_shield():
    sec = 1.4
    t = t_axis(sec)
    s = np.zeros_like(t)
    for i, f in enumerate([440, 554.4, 659.3, 880, 1108.7]):
        st = i * 0.07
        e = np.clip((t - st) / 0.02, 0, 1) * np.exp(-np.maximum(t - st, 0) / 0.55)
        s += np.sin(2 * np.pi * f * t) * e * (0.9 - i * 0.12)
    s *= 1 + 0.15 * np.sin(2 * np.pi * 11 * t)
    return norm(s, 0.6)


def sfx_rule():
    sec = 0.6
    t = t_axis(sec)
    s = np.sin(2 * np.pi * 523.25 * t) * np.exp(-t / 0.18) + 0.4 * np.sin(2 * np.pi * 1046.5 * t) * np.exp(-t / 0.08)
    s += 0.5 * sweep(160, 70, sec, 25) * np.exp(-t / 0.06)
    return norm(s, 0.65)


def sfx_slam():
    sec = 0.9
    t = t_axis(sec)
    s = np.tanh(2.5 * sweep(180, 45, sec, 18) * np.exp(-t / 0.18))
    s += 0.5 * highpass_fft(noise(sec), 1500) * np.exp(-t / 0.01)
    return norm(s, 0.95)


def sfx_debris():
    sec = 1.2
    s = np.zeros(int(sec * SR))
    for _ in range(28):
        st = int(rng.random() * (sec - 0.1) * SR)
        g = bandpass_fft(noise(0.05), 600 + rng.random() * 2500, 6000) * env_exp(0.05, 0.008)
        s[st:st + len(g)] += g * (0.3 + rng.random() * 0.7) * (1 - st / len(s))
    return norm(s, 0.5)


def sfx_crack():
    sec = 0.9
    s = np.zeros(int(sec * SR))
    times = np.sort(rng.random(22) ** 1.6) * (sec - 0.1)
    for i, tt in enumerate(times):
        st = int(tt * SR)
        g = highpass_fft(noise(0.03), 1200) * env_exp(0.03, 0.004) * (0.4 + i / 30)
        s[st:st + len(g)] += g
    return norm(s, 0.6)


def sfx_glitch():
    sec = 0.18
    t = t_axis(sec)
    s = np.sign(np.sin(2 * np.pi * 95 * t)) * 0.4 + bandpass_fft(noise(sec), 800, 5000)
    s *= np.exp(-t / 0.07)
    return norm(s, 0.5)


def sfx_flood():
    sec = 1.6
    t = t_axis(sec)
    s = lowpass_fft(noise(sec), 400) * np.clip(t / 0.4, 0, 1) * np.exp(-np.maximum(t - 1.0, 0) * 4)
    s += 0.6 * sweep(45, 80, sec, 1) * np.clip(t / 0.3, 0, 1) * np.exp(-np.maximum(t - 1.0, 0) * 4)
    return norm(s, 0.8)


def sfx_stamp():
    sec = 0.3
    t = t_axis(sec)
    s = np.tanh(3 * sweep(220, 80, sec, 30) * np.exp(-t / 0.05)) + 0.4 * bandpass_fft(noise(sec), 1000, 6000) * np.exp(-t / 0.02)
    return norm(s, 0.7)


SFX = {
    "notify": sfx_notify,
    "click": sfx_click,
    "whoosh_up": sfx_whoosh_up,
    "heartbeat": sfx_heartbeat,
    "bass_hit": sfx_bass_hit,
    "tick": lambda: sfx_tick(1.0),
    "tock": lambda: sfx_tick(0.78),
    "air_rush": sfx_air_rush,
    "breath": sfx_breath,
    "gold_impact": sfx_gold_impact,
    "shield": sfx_shield,
    "rule": sfx_rule,
    "slam": sfx_slam,
    "debris": sfx_debris,
    "crack": sfx_crack,
    "glitch": sfx_glitch,
    "flood": sfx_flood,
    "stamp": sfx_stamp,
}


# ---------------------------------------------------------------------- music
def f2s(frame):
    return frame / FPS


def build_music():
    total = TIMELINE["durationInFrames"] / FPS
    n = int(total * SR)
    t = np.arange(n) / SR
    L = np.zeros(n)

    # --- Dark section (0 – 14.67 s): drone + low pulse that accelerates.
    dark_end = f2s(440)
    drone = np.zeros(n)
    for f, a in [(55.0, 1.0), (55.0 * 1.006, 0.8), (82.4, 0.45), (58.27, 0.18)]:  # A1, A1 detuned, E2, Bb1 (dread)
        drone += a * (2 * ((t * f) % 1.0) - 1)
    drone = lowpass_fft(drone, 260)
    # filter slowly "opens" with tension: blend in a brighter copy
    bright = lowpass_fft(drone, 900)
    tension = np.clip(t / dark_end, 0, 1) ** 1.5
    drone = drone * (1 - 0.5 * tension) + bright * 0.5 * tension

    # pulse: period shrinks from 0.6 s to 0.36 s
    pulse = np.zeros(n)
    tt = 0.0
    while tt < dark_end:
        per = 0.6 - 0.24 * (tt / dark_end)
        k = sweep(90, 40, 0.5, 14) * env_exp(0.5, 0.12)
        i = int(tt * SR)
        pulse[i:i + len(k)] += k[: n - i]
        tt += per
    # high dissonant whine creeping in (A5 + Bb5)
    whine = (np.sin(2 * np.pi * 880 * t) + np.sin(2 * np.pi * 932.3 * t)) * 0.05 * tension ** 2
    whine *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * t)

    dark = drone * 0.32 + pulse * 0.55 + whine
    # Duck under the cliff-hang (frames 407–432), then dead silence 440–448.
    g = np.ones(n)
    g = np.where((t >= f2s(405)) & (t < f2s(436)), 0.35, g)
    fade = (t >= f2s(432)) & (t < f2s(440))
    g = np.where(fade, 0.35 * (1 - (t - f2s(432)) / (f2s(440) - f2s(432))), g)
    g = np.where(t >= f2s(440), 0.0, g)
    # smooth the gain curve (avoid clicks)
    k = np.ones(int(0.03 * SR)) / int(0.03 * SR)
    g = np.convolve(g, k, mode="same")
    L += dark * g

    # --- Confident section (448 → end): A minor → F → C → G, warm pad + steady pulse.
    start = f2s(448)
    chords = [
        [110.0, 220.0, 261.63, 329.63],   # Am
        [87.31, 174.61, 261.63, 349.23],  # F
        [130.81, 196.0, 261.63, 329.63],  # C
        [98.0, 196.0, 246.94, 293.66],    # G
    ]
    seg = (total - start) / 4
    pad = np.zeros(n)
    for ci, ch in enumerate(chords):
        s0 = start + ci * seg
        idx = (t >= s0 - 0.05) & (t < s0 + seg + 0.25)
        tt = t[idx] - s0
        e = np.clip((tt + 0.05) / 0.25, 0, 1) * np.clip((seg + 0.25 - tt) / 0.3, 0, 1)
        v = np.zeros(idx.sum())
        for f in ch:
            v += (2 * ((tt * f) % 1.0) - 1) + 0.7 * (2 * ((tt * f * 1.004) % 1.0) - 1)
        pad[idx] += v * e
    pad = lowpass_fft(pad, 1100)
    beat = np.zeros(n)
    tt = start + 0.0
    step = 60 / 92
    while tt < total:
        kk = sweep(120, 45, 0.4, 16) * env_exp(0.4, 0.1)
        i = int(tt * SR)
        beat[i:i + len(kk)] += kk[: n - i]
        tt += step
    pluck = np.zeros(n)
    tt = start + step / 2
    notes = [440, 523.25, 659.3, 523.25, 349.23, 440, 523.25, 440, 392, 523.25, 659.3, 523.25, 392, 493.88, 587.33, 493.88]
    ni = 0
    while tt < total:
        f = notes[ni % len(notes)]
        p = np.sin(2 * np.pi * f * t_axis(0.5)) * env_exp(0.5, 0.12)
        i = int(tt * SR)
        pluck[i:i + len(p)] += p[: n - i]
        tt += step / 2
        ni += 1
    warm = pad * 0.16 + beat * 0.5 + pluck * 0.12
    ramp = np.clip((t - start) / 0.6, 0, 1)
    # gentle fade at the very end so the loop back to the dark pulse is soft
    ramp *= np.clip((total - t) / 0.35, 0.25, 1)
    L += warm * ramp

    L = np.tanh(L * 1.2) * 0.8
    return stereo(L, 0.35)


# ------------------------------------------------------------------------- vo
def tts(text: str, speed: float, out: Path):
    body = json.dumps({
        "text": text,
        "model_id": TIMELINE["voice"]["model"],
        "voice_settings": {"stability": 0.55, "similarity_boost": 0.75, "style": 0.0, "speed": speed},
    })
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{TIMELINE['voice']['voiceId']}?output_format=mp3_44100_128"
    subprocess.run(["curl", "-sf", "-o", str(out), "-X", "POST", url, "-H", f"xi-api-key: {API_KEY}",
                    "-H", "Content-Type: application/json", "--data-binary", body], check=True)


def stt(path: Path) -> str:
    r = subprocess.run(["curl", "-s", "-X", "POST", "https://api.elevenlabs.io/v1/speech-to-text",
                        "-H", f"xi-api-key: {API_KEY}", "-F", "model_id=scribe_v1", "-F", "language_code=ar",
                        "-F", f"file=@{path}"], capture_output=True, text=True)
    try:
        return json.loads(r.stdout).get("text", "?")
    except json.JSONDecodeError:
        return "?"


AR_STRIP = str.maketrans("", "", "\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0640.,،:;؛!؟?…\"'\u202b\u202c")


def similarity(a: str, b: str) -> float:
    norm_ = lambda s: " ".join(s.translate(AR_STRIP).replace("أ", "ا").replace("إ", "ا").replace("ة", "ه").replace("ى", "ي").split())
    return difflib.SequenceMatcher(None, norm_(a), norm_(b)).ratio()


def pick_take(line, force: bool, takes: int = 5) -> Path:
    """Render up to `takes` TTS takes and keep the one whose speech-to-text best matches the script."""
    key = hashlib.md5(f"{line.get('tts', line['text'])}|{line['speed']}".encode()).hexdigest()[:8]
    chosen = CACHE / f"{line['id']}-{key}.mp3"
    if chosen.exists() and not force:
        return chosen
    best, best_score = None, -1.0
    for i in range(takes):
        cand = CACHE / f"{line['id']}-{key}-take{i}.mp3"
        tts(line.get("tts", line["text"]), line["speed"], cand)
        score = similarity(stt(cand), line["text"])
        print(f"   {line['id']} take {i}: match {score:.2f}")
        if score > best_score:
            best, best_score = cand, score
        if score >= 0.97:
            break
    best.replace(chosen)
    return chosen


def build_vo(force: bool):
    CACHE.mkdir(parents=True, exist_ok=True)
    VO_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    for line in TIMELINE["vo"]:
        raw = pick_take(line, force)
        tight = CACHE / f"{line['id']}-tight.wav"
        # trim head/tail silence, tighten internal pauses to <= line['pause'] s, gentle voice EQ + compression
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af",
            "silenceremove=start_periods=1:start_threshold=-45dB,"
            "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
            f"silenceremove=stop_periods=-1:stop_duration={line.get('pause', 0.3)}:stop_threshold=-42dB,"
            "highpass=f=75,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3200:t=q:w=1.2:g=2,"
            "acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=3",
            "-ar", str(SR), "-ac", "2", str(tight)], check=True)
        d = duration(tight)
        slot = line["maxFrames"] / FPS
        tempo = max(1.0, d / slot)
        final = VO_DIR / f"{line['id']}.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(tight), "-af",
                        f"atempo={tempo:.4f},afade=t=out:st={max(0, min(d / tempo, slot) - 0.04):.3f}:d=0.04",
                        "-ar", str(SR), str(final)], check=True)
        fd = duration(final)
        frames = int(np.ceil(fd * FPS))
        heard = stt(final)
        print(f"{line['id']}: natural {d:.2f}s  tempo x{tempo:.2f}  -> {fd:.2f}s ({frames}f, slot {line['maxFrames']}f)")
        print(f"      expected: {line['text']}\n      heard:    {heard}")
        manifest.append({"id": line["id"], "start": line["start"], "frames": frames, "tempo": round(tempo, 3), "heard": heard})
    (ROOT / "src/audio/vo-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


def main():
    force = "--force-vo" in sys.argv
    build_vo(force)
    for name, fn in SFX.items():
        write_wav(SFX_DIR / f"{name}.wav", fn())
    write_wav(OUT / "music.wav", build_music())
    print("sfx:", ", ".join(SFX))
    print("music: public/audio/music.wav")


if __name__ == "__main__":
    main()
