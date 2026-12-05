# Generates per-line TTS, assembles voice.wav, writes timeline.json (line timings + mouth amplitude per frame)
import json, os, subprocess, asyncio, wave
import numpy as np
import edge_tts

VOICE, RATE, PITCH = "ar-EG-ShakirNeural", "-6%", "+0Hz"
FPS, SR = 25, 48000
GAP, SCENE_GAP, HEAD, TAIL = 0.35, 1.1, 0.8, 2.0
os.makedirs("tts", exist_ok=True)
lines = json.load(open("lines.json"))
proxy = os.environ.get("HTTPS_PROXY")

async def gen(i, text):
    mp3 = f"tts/{i:03d}.mp3"
    if not os.path.exists(mp3) or os.path.getsize(mp3) == 0:
        await edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH, proxy=proxy).save(mp3)
    return mp3

async def main():
    sem = asyncio.Semaphore(4)
    async def one(i, t):
        async with sem:
            for k in range(4):
                try: return await gen(i, t)
                except Exception as e:
                    print("retry", i, e); await asyncio.sleep(2 * (k + 1))
            raise RuntimeError(i)
    await asyncio.gather(*(one(i, l["say"]) for i, l in enumerate(lines)))
asyncio.run(main())

def load(mp3):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp3, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    nz = np.where(np.abs(x) > 0.01)[0]  # trim silence at both ends
    return x[max(0, nz[0] - 800): nz[-1] + 2400] if len(nz) else x

out, t, prev = [np.zeros(int(HEAD * SR), np.float32)], HEAD, None
for i, l in enumerate(lines):
    if prev is not None:
        g = SCENE_GAP if l["scene"] != prev else GAP
        out.append(np.zeros(int(g * SR), np.float32)); t += g
    x = load(f"tts/{i:03d}.mp3")
    l["start"], l["end"] = round(t, 3), round(t + len(x) / SR, 3)
    out.append(x); t += len(x) / SR; prev = l["scene"]
out.append(np.zeros(int(TAIL * SR), np.float32)); t += TAIL
audio = np.concatenate(out)
audio = audio / max(1e-6, np.abs(audio).max()) * 0.89
with wave.open("voice.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((audio * 32767).astype(np.int16).tobytes())

hop = SR // FPS
n = len(audio) // hop
rms = np.array([np.sqrt(np.mean(audio[k*hop:(k+1)*hop] ** 2)) for k in range(n)])
amp = np.clip(rms / (np.percentile(rms[rms > 0.01], 90) if (rms > 0.01).any() else 1), 0, 1)
scenes = {}
for l in lines:
    s = scenes.setdefault(l["scene"], {"start": l["start"], "end": l["end"]}); s["end"] = l["end"]
json.dump({"fps": FPS, "duration": round(t, 3), "lines": lines, "scenes": scenes,
           "amp": [round(float(v), 2) for v in amp]}, open("timeline.json", "w"), ensure_ascii=False)
print("duration", round(t, 1), "s")
