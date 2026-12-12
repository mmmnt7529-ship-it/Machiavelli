"""Approximate word timings without STT: split speech into voiced runs, spread script words over them by length.
usage: python3 align.py <mp3> "<text>" > out.json   (writes an STT-shaped json: {"text","words":[{text,start,end,type}]})"""
import sys, json, re, subprocess
import numpy as np
mp3, text = sys.argv[1], sys.argv[2]
raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", mp3, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"])
x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
hop = 160; n = len(x) // hop
rms = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1))
on = rms > max(0.012, np.percentile(rms, 60) * 0.18)
# close tiny gaps (<120ms), drop tiny blips
runs, i = [], 0
while i < n:
    if on[i]:
        j = i
        while j < n and on[j]: j += 1
        runs.append([i, j]); i = j
    else: i += 1
merged = []
for r in runs:
    if merged and r[0] - merged[-1][1] < 12: merged[-1][1] = r[1]
    else: merged.append(r)
merged = [r for r in merged if r[1] - r[0] > 5]
words = re.sub(r"\[[^\]]*\]", "", text).split()
L = np.array([len(re.sub(r"[^\w]", "", w)) + 1 for w in words], float)
spans = [(a * hop / 16000, b * hop / 16000) for a, b in merged]
tot = sum(b - a for a, b in spans)
# cumulative voiced-time mapping
cum = np.cumsum(L) / L.sum() * tot
def vt(v):
    acc = 0
    for a, b in spans:
        if acc + (b - a) >= v: return a + (v - acc)
        acc += b - a
    return spans[-1][1]
out, prev = [], 0
for w, c in zip(words, cum):
    s, e = vt(prev + 1e-3), vt(c)
    out.append({"text": w, "start": round(s, 3), "end": round(e, 3), "type": "word"}); prev = c
print(json.dumps({"text": " ".join(words), "words": out}, ensure_ascii=False))
