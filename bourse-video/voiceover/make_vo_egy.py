# -*- coding: utf-8 -*-
import os
"""
Egyptian-Arabic voiceover with NAMAA-Egyptian-TTS (Chatterbox fine-tuned on Egyptian speech, built-in male voice).
- one sentence at a time, natural pauses between sentences (longer after questions)
- higher "exaggeration" for an energetic, expressive delivery (more on the hook)
- every sentence is checked with an Egyptian ASR model; bad takes are regenerated, best take kept
Outputs voiceover/<scene>.mp3 + <scene>.words.json (word times estimated per sentence) for build_spec.py.

Needs: pip install chatterbox-tts (--no-deps) + librosa soundfile transformers, and the models
NAMAA-Space/NAMAA-Egyptian-TTS, ResembleAI/chatterbox, MAdel121/whisper-small-egyptian-arabic.
usage: python make_vo_egy.py <models_dir> [scene_id ...]
"""
import json, os, re, sys, subprocess, difflib, time
import numpy as np, torch, librosa, soundfile as sf
from safetensors.torch import load_file
from chatterbox.mtl_tts import ChatterboxMultilingualTTS, Conditionals
from transformers import pipeline

torch.set_num_threads(4)
HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = sys.argv[1]
ONLY = sys.argv[2:]
SR_OUT = 24000

tts = ChatterboxMultilingualTTS.from_local(os.path.join(MODELS, "chatterbox"), "cpu")
nd = os.path.join(MODELS, "NAMAA-Egyptian-TTS")
st = load_file(os.path.join(nd, "t3_mtl23ls_v2.safetensors")); st = st["model"][0] if "model" in st else st
tts.t3.load_state_dict(st)
tts.conds = Conditionals.load(os.path.join(nd, "conds.pt"), map_location="cpu")
asr = pipeline("automatic-speech-recognition", model="MAdel121/whisper-small-egyptian-arabic", device="cpu")

TASHKEEL = re.compile("[ً-ْٰـ]")
def norm(s):
    s = TASHKEEL.sub("", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ة", "ه"), ("ى", "ي")): s = s.replace(a, b)
    return re.sub(r"[^\w ]", " ", s).split()

def score(text, wav):
    a = librosa.resample(wav, orig_sr=tts.sr, target_sr=16000)
    hyp = asr(a, generate_kwargs={"language": "arabic", "task": "transcribe"})["text"]
    ref_w = [w for w in norm(text)]; hyp_w = [w for w in norm(hyp) if not w.isdigit()]
    # numbers come back as digits from ASR: compare only on words, and penalise long/short takes
    r = difflib.SequenceMatcher(None, " ".join(ref_w), " ".join(hyp_w)).ratio()
    return r, hyp

def split_sentences(t):
    parts = re.findall(r"[^.!؟?:]+(?:\.\.\.|[.!؟?:])*", t)
    out = []
    for p in parts:
        p = p.strip()
        if not p: continue
        if out and len(norm(p)) <= 2: out[-1] += " " + p      # glue tiny fragments
        else: out.append(p)
    return out

def gen(text, ex):
    best = None
    for attempt in range(int(os.environ.get("TAKES", "2"))):
        w = tts.generate(text, language_id="ar", exaggeration=ex, cfg_weight=0.35, temperature=0.75)
        w = w.squeeze(0).numpy()
        w, _ = librosa.effects.trim(w, top_db=38)
        w = np.concatenate([np.zeros(int(0.03 * tts.sr)), w])
        r, hyp = score(text, w)
        # speaking-rate sanity (Egyptian news read ~13-19 chars/sec)
        cps = len(text) / max(0.1, len(w) / tts.sr)
        ok = r >= float(os.environ.get("SIM_OK", "0.65")) and 9 <= cps <= 24
        print("   take %d  sim %.2f  cps %.1f  %s" % (attempt, r, cps, "OK" if ok else "retry"), flush=True)
        if best is None or r > best[0]: best = (r, w)
        if ok: break
    return best[1]

scenes = json.load(open(os.path.join(HERE, "scenes_tts.json"), encoding="utf-8"))
for sc in scenes:
    if ONLY and sc["id"] not in ONLY: continue
    t0 = time.time()
    ex = 0.85 if sc["id"] in ("s01_hook", "s08_twist") else 0.7
    sents = split_sentences(sc["tts"])
    audio, words, cur = [], [], 0.0
    for k, s in enumerate(sents):
        print(sc["id"], k, s, flush=True)
        w = gen(s, ex)
        dur = len(w) / tts.sr
        # word times: proportional to letters inside the sentence
        toks = s.split(); weights = np.array([len(TASHKEEL.sub("", x)) + 1.5 for x in toks], float)
        starts = np.concatenate([[0], np.cumsum(weights)[:-1]]) / weights.sum() * dur
        for x, st_, wt in zip(toks, starts, weights / weights.sum() * dur):
            words.append({"t": round(cur + float(st_), 3), "d": round(float(wt), 3), "w": re.sub(r"[^\w]", "", x)})
        audio.append(w); cur += dur
        if k < len(sents) - 1:
            gap = 0.32 if s.endswith(("؟", "?", "!")) else (0.26 if s.endswith(("...", ":")) else 0.16)
            audio.append(np.zeros(int(gap * tts.sr))); cur += gap
    y = np.concatenate(audio)
    wav = os.path.join(HERE, sc["id"] + ".wav")
    sf.write(wav, y, tts.sr)
    subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", wav, "-ar", "48000", "-ac", "1", "-b:a", "160k", os.path.join(HERE, sc["id"] + ".mp3")])
    os.remove(wav)
    json.dump(words, open(os.path.join(HERE, sc["id"] + ".words.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("==> %s %.2fs (took %.0fs)" % (sc["id"], len(y) / tts.sr, time.time() - t0), flush=True)
