"""For every script line pick the clearest TTS take (Whisper vs the text), trim it, keep word timings."""
import json, re, difflib, glob
import numpy as np, librosa, soundfile as sf
from faster_whisper import WhisperModel

SR = 44100
lines = json.load(open("script.json"))
m = WhisperModel("small", device="cpu", compute_type="int8")


def norm(s):
    s = re.sub(r"[^\u0621-\u064A ]", " ", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ة", "ه"), ("ى", "ي"), ("ئ", "ء"), ("ؤ", "ء"), ("ق", "ء")):
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", s).strip()


out = []
for i, L in enumerate(lines):
    best = None
    for f in sorted(glob.glob(f"l{i:02d}_s*.wav")):
        y, sr = librosa.load(f, sr=SR)
        y, idx = librosa.effects.trim(y, top_db=35)
        dur = len(y) / SR
        segs, _ = m.transcribe(librosa.resample(y, orig_sr=SR, target_sr=16000), language="ar", word_timestamps=True)
        words = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]
        text = " ".join(w[0] for w in words)
        score = difflib.SequenceMatcher(None, norm(text), norm(L["tts"])).ratio()
        # penalise rambling / long pauses
        exp = len(norm(L["tts"])) / 13.0
        if dur > exp * 1.9:
            score -= 0.25
        gaps = [b[1] - a[2] for a, b in zip(words, words[1:])]
        if gaps and max(gaps) > 1.1:
            score -= 0.15
        print(f, round(dur, 2), round(score, 3), "|", text)
        if best is None or score > best[0]:
            best = (score, f, y, words, text)
    score, f, y, words, text = best
    name = f"pick_{i:02d}.wav"
    sf.write(name, y, SR)
    out.append({"i": i, "file": name, "src": f, "score": round(score, 3), "dur": len(y) / SR,
                "words": words, "heard": text})
json.dump(out, open("picked.json", "w"), ensure_ascii=False, indent=1)
print("picked", [(o["src"], o["score"]) for o in out])
