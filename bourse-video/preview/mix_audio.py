# -*- coding: utf-8 -*-
"""Mixes VO + music (ducked under the voice) + whooshes + impacts, then muxes the preview MP4."""
import json, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TL = json.load(open(os.path.join(ROOT, "timeline.json"), encoding="utf-8"))

inputs = ["-i", os.path.join(ROOT, "voiceover", "vo_full.wav"), "-i", os.path.join(ROOT, "audio", "music_bed.wav"),
          "-i", os.path.join(ROOT, "audio", "sfx_track.wav")]
fc = ["[0:a]asplit=2[vo][vokey]", "[1:a]volume=0.34[mus]",
      "[mus][vokey]sidechaincompress=threshold=0.04:ratio=5:attack=15:release=300[musd]",
      "[2:a]volume=1.0[sfx]",
      "[vo][musd][sfx]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.92[mix]"]

out_wav = os.path.join(HERE, "out", "mix.wav")
subprocess.check_call(["ffmpeg", "-y", "-v", "error"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[mix]",
                       "-t", "%.3f" % TL["duration"], "-ar", "48000", out_wav])
os.makedirs(os.path.join(ROOT, "render"), exist_ok=True)
final = os.path.join(ROOT, "render", "bourse_recap_preview.mp4")
subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", os.path.join(HERE, "out", "video_silent.mp4"), "-i", out_wav,
                       "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", final])
print("final:", final)
