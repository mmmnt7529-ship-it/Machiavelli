# -*- coding: utf-8 -*-
"""Mixes VO + music (ducked under the voice) + whooshes + impacts, then muxes the preview MP4."""
import json, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TL = json.load(open(os.path.join(ROOT, "timeline.json"), encoding="utf-8"))

whooshes = [s["start"] - 0.35 for s in TL["scenes"][1:]]
impacts = [s["start"] + e["t"] - 0.02 for s in TL["scenes"] for e in s["elements"] if e["type"] in ("counter", "ring")]

inputs = ["-i", os.path.join(ROOT, "voiceover", "vo_full.wav"), "-i", os.path.join(ROOT, "audio", "music_bed.wav")]
fc = ["[0:a]asplit=2[vo][vokey]", "[1:a]volume=0.30[mus]", "[mus][vokey]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=350[musd]"]
labels = ["[vo]", "[musd]"]
n = 2
for t in whooshes:
    inputs += ["-i", os.path.join(ROOT, "audio", "sfx_whoosh.wav")]
    fc.append("[%d:a]volume=0.42,adelay=%d:all=1[w%d]" % (n, max(0, t) * 1000, n)); labels.append("[w%d]" % n); n += 1
for t in impacts:
    inputs += ["-i", os.path.join(ROOT, "audio", "sfx_impact.wav")]
    fc.append("[%d:a]volume=0.55,adelay=%d:all=1[i%d]" % (n, max(0, t) * 1000, n)); labels.append("[i%d]" % n); n += 1
fc.append("".join(labels) + "amix=inputs=%d:duration=first:normalize=0,alimiter=limit=0.89[mix]" % len(labels))

out_wav = os.path.join(HERE, "out", "mix.wav")
subprocess.check_call(["ffmpeg", "-y", "-v", "error"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[mix]",
                       "-t", "%.3f" % TL["duration"], "-ar", "48000", out_wav])
os.makedirs(os.path.join(ROOT, "render"), exist_ok=True)
final = os.path.join(ROOT, "render", "bourse_recap_preview.mp4")
subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", os.path.join(HERE, "out", "video_silent.mp4"), "-i", out_wav,
                       "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", final])
print("final:", final)
