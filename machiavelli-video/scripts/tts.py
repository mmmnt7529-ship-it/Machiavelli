# Generates VO via ElevenLabs with timestamps. Auth is injected by the network proxy; no key is read or stored here.
import json, sys, base64, urllib.request, subprocess, os
VOICE = "nPczCjzI2devNBz1zQrb"  # Brian (premade, Arabic-verified; free plan)
here = os.path.dirname(os.path.abspath(__file__))
pub = os.path.join(here, "..", "public")
text = open(os.path.join(here, "vo_text.txt"), encoding="utf-8").read().strip()
def gen(speed, with_lang=True):
    body = {"text": text, "model_id": "eleven_multilingual_v2",
            "voice_settings": {"stability": 0.45, "similarity_boost": 0.75, "style": 0.25, "use_speaker_boost": True, "speed": speed}}
    if with_lang: body["language_code"] = "ar"
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128",
        data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "xi-api-key": os.environ.get("ELEVENLABS_API_KEY", "dummy")})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        msg = e.read().decode()
        if with_lang and "language" in msg: print("language_code rejected, retrying without it"); return gen(speed, False)
        sys.exit(f"HTTP {e.code}: {msg}")
speed = 1.0
for attempt in range(3):
    d = gen(speed)
    mp3 = os.path.join(pub, "vo.mp3")
    open(mp3, "wb").write(base64.b64decode(d["audio_base64"]))
    dur = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",mp3]))
    print(f"attempt {attempt+1}: speed={speed} duration={dur:.2f}s")
    json.dump({"speed": speed, "alignment": d["alignment"], "normalized_alignment": d.get("normalized_alignment")},
              open(os.path.join(pub, "alignment.json"), "w", encoding="utf-8"), ensure_ascii=False)
    if 33 <= dur <= 37: break
    speed = 1.07 if dur > 37 else 0.95
print(f"FINAL duration={dur:.2f}s speed={speed}")
