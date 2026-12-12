"""Build timeline.json (segment timing, word timings, mouth envelope, sfx cues) and the mixed audio track.

usage: python3 build_timeline.py <episode_dir> <work_dir>
work_dir must contain vo/<id>.mp3 + vo/<id>.json (from tts.py) and sfx/*.mp3
"""
import json, os, subprocess, sys
import numpy as np

FPS = 30
GAP = 0.45          # silence between segments
TITLE_PRE = 0.9     # extra lead-in before riddle title cards (whoosh + boom)
ep, work = sys.argv[1], sys.argv[2]
S = json.load(open(f"{ep}/script.json"))


def dur(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]))


def pcm(p, sr=16000):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"])
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768, sr


# scene -> sfx cues relative to segment start (name, offset, gain dB)
SCENE_SFX = {
    "hook": [("riser", 0.0, -8), ("pulse", 1.5, -10), ("boom", 9.0, -8)],
    "char": [("whoosh", -0.2, -10)],
    "title": [("whoosh", -0.9, -6), ("boom", -0.35, -4)],
    "fed": [("riser", 0.0, -10), ("ding", 4.0, -12)],
    "stat2": [("pulse", 0.3, -14), ("coins", 7.0, -14)],
    "chess": [("chess", 0.6, -4), ("chess", 1.6, -4), ("chess", 2.6, -4)],
    "stock": [("pulse", 0.2, -12), ("ding", 2.5, -12)],
    "cables": [("pulse", 1.0, -14), ("pulse", 9.0, -14)],
    "toll": [("coins", 7.0, -10), ("ding", 13.0, -10)],
    "bars": [("whoosh", 0.2, -12), ("boom", 6.0, -14)],
    "calendar": [("tick", 6.0, -12)],
    "valve": [("water", 9.0, -12), ("coins", 15.0, -14)],
    "summary": [("ding", 0.2, -14)],
    "quote": [("riser", 0.0, -14)],
    "outro": [("ding", 6.5, -10)],
}

t = 0.6
segs, cues = [], []
for s in S["segments"]:
    if s["scene"] == "title":
        t += TITLE_PRE
    mp3 = f"{work}/vo/{s['id']}.mp3"
    d = dur(mp3)
    stt = json.load(open(f"{work}/vo/{s['id']}.json"))
    words = [{"w": w["text"], "s": round(t + w["start"], 3), "e": round(t + w["end"], 3)}
             for w in stt["words"] if w["type"] == "word"]
    segs.append({**s, "start": round(t, 3), "dur": round(d, 3), "words": words})
    for name, off, g in SCENE_SFX.get(s["scene"], []):
        cues.append({"name": name, "t": round(max(0, t + off), 3), "gain": g})
    t += d + GAP
total = t + 1.2

# segment visual windows: each segment owns the screen until the next one starts
for i, s in enumerate(segs):
    s["vstart"] = 0 if i == 0 else round(s["start"] - (TITLE_PRE if s["scene"] == "title" else GAP / 2), 3)
for i, s in enumerate(segs):
    s["vend"] = segs[i + 1]["vstart"] if i + 1 < len(segs) else round(total, 3)

# mouth envelope at FPS from the VO
nfr = int(np.ceil(total * FPS))
env = np.zeros(nfr, np.float32)
for s in segs:
    x, sr = pcm(f"{work}/vo/{s['id']}.mp3")
    hop = sr // FPS
    n = len(x) // hop
    rms = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1))
    f0 = int(round(s["start"] * FPS))
    env[f0: f0 + n] = np.maximum(env[f0: f0 + n], rms[: max(0, min(n, nfr - f0))])
env = env / (np.percentile(env[env > 0], 95) + 1e-6)
env = np.clip(env, 0, 1)
# light smoothing so the jaw doesn't jitter
env = np.convolve(env, [0.25, 0.5, 0.25], mode="same")

json.dump({"fps": FPS, "total": round(total, 3), "title": S["title"], "segments": segs,
           "cues": cues, "env": [round(float(v), 3) for v in env]},
          open(f"{work}/timeline.json", "w"), ensure_ascii=False)

# ---- audio mix: VO + SFX + ducked music bed ----
inputs, filt, labels = [], [], []
for i, s in enumerate(segs):
    inputs += ["-i", f"{work}/vo/{s['id']}.mp3"]
    ms = int(s["start"] * 1000)
    filt.append(f"[{i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]")
    labels.append(f"[v{i}]")
filt.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0[vo]")
k = len(segs)
sl = []
for j, c in enumerate(cues):
    inputs += ["-i", f"{work}/sfx/{c['name']}.mp3"]
    ms = int(c["t"] * 1000)
    filt.append(f"[{k + j}:a]aresample=44100,aformat=channel_layouts=stereo,volume={c['gain']}dB,adelay={ms}|{ms}[x{j}]")
    sl.append(f"[x{j}]")
k += len(cues)
# music bed: alternate two 22s beds with crossfades, looped to length
inputs += ["-stream_loop", "-1", "-i", f"{work}/sfx/bed1.mp3"]
filt.append(f"[{k}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:{total:.2f},volume=-17dB,afade=t=in:d=2,afade=t=out:st={total - 2.5:.2f}:d=2.5[bed]")
filt.append("[vo]asplit=2[vo1][vo2]")
filt.append("[bed][vo2]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[bedd]")
filt.append(f"[vo1]{''.join(sl)}[bedd]amix=inputs={2 + len(sl)}:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=11[out]")
subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filt), "-map", "[out]",
                "-ar", "48000", "-c:a", "aac", "-b:a", "192k", f"{work}/mix.m4a"], check=True)
print(f"total {total:.1f}s, {len(segs)} segments, {len(cues)} sfx cues, frames {nfr}")
