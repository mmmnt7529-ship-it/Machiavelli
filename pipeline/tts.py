"""Generate voice-over per segment with ElevenLabs, then word timings via STT."""
import json, sys, os, subprocess, urllib.request
ep = sys.argv[1]; out = sys.argv[2]
S = json.load(open(f"{ep}/script.json")); v = S["voice"]
os.makedirs(f"{out}/vo", exist_ok=True)
H = {"xi-api-key": "dummy"}
def req(url, data=None, headers=None, files=None):
    r = urllib.request.Request(url, data=data, headers={**H, **(headers or {})})
    return urllib.request.urlopen(r, timeout=300).read()
for s in S["segments"]:
    mp3 = f"{out}/vo/{s['id']}.mp3"
    if not os.path.exists(mp3):
        body = json.dumps({"text": s["vo"], "model_id": v["model_id"], "language_code": "ar",
                           "voice_settings": {"stability": v["stability"]}}).encode()
        open(mp3, "wb").write(req(f"https://api.elevenlabs.io/v1/text-to-speech/{v['voice_id']}?output_format=mp3_44100_128",
                                   body, {"Content-Type": "application/json"}))
    tj = f"{out}/vo/{s['id']}.json"
    if not os.path.exists(tj):
        r = subprocess.run(["curl", "-s", "https://api.elevenlabs.io/v1/speech-to-text", "-H", "xi-api-key: dummy",
                            "-F", "model_id=scribe_v1", "-F", f"file=@{mp3}"], capture_output=True, text=True)
        open(tj, "w").write(r.stdout)
    d = json.load(open(tj))
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3]))
    print(s["id"], round(dur, 1), "|", d.get("text", d)[:90])
