"""Free offline voice-over (Piper, ar_JO-kareem) with pronunciation QA by local Whisper.

Each sentence is synthesized in several variants (diacritized text "vo_tashkeel" if given, plain text,
two speeds); Whisper transcribes each and the closest match to the script wins. A sentence that still
scores below the threshold is reported so the wording can be changed. Then: deeper pitch + EQ +
compression, concatenated with short pauses -> vo/<id>.mp3 + vo/<id>.json (word timings).
usage: python3 tts_piper.py <episode_dir> <work_dir> [ids,comma]"""
import json, os, re, sys, subprocess, difflib, wave
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from wstt import stt
from piper import PiperVoice
from piper.config import SynthesisConfig

ep, work = sys.argv[1], os.path.abspath(sys.argv[2])
only = sys.argv[3].split(",") if len(sys.argv) > 3 else None
S = json.load(open(f"{ep}/script.json"))
VOICE = os.environ.get("PIPER_VOICE", "/tmp/claude-0/s/877806952917/scratchpad/piper/ar_JO-kareem-medium.onnx")
voice = PiperVoice.load(VOICE)
os.makedirs(f"{work}/vo/tmp", exist_ok=True)
STRIP = re.compile(r"[ً-ْٰـ]")
def norm(t):
    t = STRIP.sub("", re.sub(r"\[[^\]]*\]", "", t))
    t = t.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return re.sub(r"[^ء-ي ]", "", t).split()
def cnorm(t): return "".join(norm(t)).replace("ث", "ت").replace("ذ", "د").replace("ظ", "ض")
def score(a, b): return difflib.SequenceMatcher(None, cnorm(a), cnorm(b)).ratio()
def synth(text, path, ls):
    with wave.open(path, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=ls, noise_scale=0.6, noise_w_scale=0.7))
def sentences(t): return [x.strip() for x in re.split(r"(?<=[.!؟?…])\s+", t) if x.strip()]

report = []
for s in S["segments"]:
    if only and s["id"] not in only: continue
    if s.get("clip"):  # pre-recorded line (e.g. Callum's tagline) used as-is
        out = f"{work}/vo/{s['id']}.mp3"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", os.path.join(os.path.dirname(os.path.abspath(__file__)), s["clip"]), "-ar", "44100", "-b:a", "160k", out], check=True)
        json.dump(stt(out), open(f"{work}/vo/{s['id']}.json", "w"), ensure_ascii=False); report.append((s["id"], 0, 1.0, "clip")); continue
    plain, tash = sentences(s["vo"]), sentences(s.get("vo_tashkeel", s["vo"]))
    if len(tash) != len(plain): tash = plain
    parts = []
    for k, (p, d) in enumerate(zip(plain, tash)):
        best = None
        alts = (s.get("vo_alts") or [[]] * len(plain))[k] if len(s.get("vo_alts") or []) == len(plain) else []
        cands = [(d, 1.0), (p, 1.0)] + [(a, 1.0) for a in alts] + [(d, 1.08), (p, 1.08)]
        seen = set(); cands = [c for c in cands if not (c in seen or seen.add(c))]
        for vi, (txt, ls) in enumerate(cands):
            f = f"{work}/vo/tmp/{s['id']}_{k}_{vi}.wav"; synth(txt, f, ls)
            sc = score(p, stt(f)["text"])
            if not best or sc > best[0]: best = (sc, f)
            if sc >= 0.95: break
        parts.append(best[1]); report.append((s["id"], k, round(best[0], 3), p[:60]))
    # concat with 0.28s pauses, then voice processing
    lst = f"{work}/vo/tmp/{s['id']}.txt"
    sil = f"{work}/vo/tmp/sil.wav"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=22050:cl=mono", "-t", "0.28", sil], check=True)
    open(lst, "w").write("".join(f"file '{x}'\nfile '{sil}'\n" for x in parts[:-1]) + f"file '{parts[-1]}'\n")
    out = f"{work}/vo/{s['id']}.mp3"
    af = "asetrate=22050*0.93,aresample=44100,atempo=1.0753,highpass=f=70,equalizer=f=180:t=q:w=1:g=3,equalizer=f=3200:t=q:w=1.5:g=2,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,loudnorm=I=-16:TP=-1.5"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-af", af, "-ar", "44100", "-b:a", "160k", out], check=True)
    json.dump(stt(out), open(f"{work}/vo/{s['id']}.json", "w"), ensure_ascii=False)
for r in report:
    print(("OK " if r[2] >= 0.9 else "LOW") , *r)
