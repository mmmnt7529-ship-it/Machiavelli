# ElevenLabs TTS (George, eleven_v4) per scene with character timestamps -> voice.wav + timeline.json
# usage: python3 voice.py [scene_idx ...]   (cached per scene in tts/; delete a file to regenerate)
import json, os, re, sys, base64, subprocess, urllib.request, wave
import numpy as np
from script import SCENES

VOICE = "JBFqnCBsd6RMkjVDRZzb"  # George
MODEL = "eleven_v4"
SR, FPS = 48000, 30
HEAD, SCENE_GAP, TAIL = 0.6, 0.9, 1.8
URL = f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128"
os.makedirs("tts", exist_ok=True)

def clean(s): return re.sub(r"\[\[\w+\]\]", "", s)

def tts(i):
    path = f"tts/s{i}.json"
    if os.path.exists(path): return json.load(open(path))
    body = {"text": clean(SCENES[i]), "model_id": MODEL, "language_code": "ar",
            "voice_settings": {"stability": 0.42, "similarity_boost": 0.8, "style": 0.35, "use_speaker_boost": True, "speed": 1.05}}
    if i > 0: body["previous_text"] = clean(SCENES[i - 1])[-300:]
    if i + 1 < len(SCENES): body["next_text"] = clean(SCENES[i + 1])[:300]
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), method="POST",
                                 headers={"xi-api-key": "proxy-injected", "Content-Type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=300))
    json.dump(d, open(path, "w"))
    return d

only = [int(x) for x in sys.argv[1:]]
data = [tts(i) for i in (only or range(len(SCENES)))]
if only: print("generated", only); sys.exit()

def decode(b64):
    open("/tmp/_s.mp3", "wb").write(base64.b64decode(b64))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "/tmp/_s.mp3", "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768

out, t = [np.zeros(int(HEAD * SR), np.float32)], HEAD
scenes, cues, words = [], [], []
for i, d in enumerate(data):
    if i: out.append(np.zeros(int(SCENE_GAP * SR), np.float32)); t += SCENE_GAP
    x = decode(d["audio_base64"]); t0 = t
    al = d.get("normalized_alignment") or d["alignment"]
    chars, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    text = "".join(chars)
    # cues: map [[tag]] positions in the original script onto the spoken text
    raw = SCENES[i]; pos = 0; plain = ""
    for m in re.finditer(r"\[\[(\w+)\]\]|([^\[]+|\[)", raw):
        if m.group(1):
            k = min(len(plain), len(st) - 1)
            cues.append({"scene": i, "tag": m.group(1), "t": round(t0 + st[k], 3)})
        else: plain += m.group(2)
    # words
    for m in re.finditer(r"\S+", text):
        a, b = m.start(), m.end() - 1
        words.append({"scene": i, "w": m.group(), "s": round(t0 + st[a], 3), "e": round(t0 + en[b], 3)})
    scenes.append({"scene": i, "start": round(t0, 3), "end": round(t0 + len(x) / SR, 3)})
    out.append(x); t += len(x) / SR
out.append(np.zeros(int(TAIL * SR), np.float32)); t += TAIL
audio = np.concatenate(out); audio = audio / np.abs(audio).max() * 0.9
with wave.open("voice.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((audio * 32767).astype(np.int16).tobytes())
# sentence-ish phrases for captions: break on punctuation or 7 words
phr, cur = [], []
for wd in words:
    cur.append(wd)
    if (re.search(r"[.،؟?!…:,]$", wd["w"]) and len(cur) >= 3) or len(cur) >= 7:
        phr.append(cur); cur = []
if cur: phr.append(cur)
hop = SR // FPS
rms = np.array([np.sqrt(np.mean(audio[k*hop:(k+1)*hop] ** 2)) for k in range(len(audio) // hop)])
amp = np.clip(rms / np.percentile(rms[rms > .01], 90), 0, 1)
json.dump({"fps": FPS, "duration": round(t, 3), "scenes": scenes, "cues": cues, "phrases": phr,
           "amp": [round(float(v), 2) for v in amp]}, open("timeline.json", "w"), ensure_ascii=False)
print("duration", round(t, 1), "cues", len(cues), "words", len(words))
