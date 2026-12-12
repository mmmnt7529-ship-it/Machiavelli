"""Re-generate given segments N times; keep the take whose transcript best matches the script (dialect check)."""
import json, sys, os, re, subprocess, difflib, urllib.request
ep, out, ids, n = sys.argv[1], sys.argv[2], sys.argv[3].split(","), int(sys.argv[4])
S = json.load(open(f"{ep}/script.json")); v = S["voice"]
norm = lambda t: re.sub(r"[^ء-ي ]", "", re.sub(r"\[[^\]]*\]", "", t)).replace("أ","ا").replace("إ","ا").replace("ى","ي")
def tts(text, path):
    body = json.dumps({"text": text, "model_id": v["model_id"], "language_code": "ar", "voice_settings": {"stability": v["stability"]}}).encode()
    r = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{v['voice_id']}?output_format=mp3_44100_128", body, {"xi-api-key": "dummy", "Content-Type": "application/json"})
    open(path, "wb").write(urllib.request.urlopen(r, timeout=300).read())
def stt(path):
    return json.loads(subprocess.run(["curl","-s","https://api.elevenlabs.io/v1/speech-to-text","-H","xi-api-key: dummy","-F","model_id=scribe_v1","-F",f"file=@{path}"],capture_output=True,text=True).stdout)
for s in [x for x in S["segments"] if x["id"] in ids]:
    best = None
    for k in range(n):
        p = f"{out}/vo/{s['id']}_t{k}.mp3"; tts(s["vo"], p); d = stt(p)
        sc = difflib.SequenceMatcher(None, norm(s["vo"]), norm(d["text"])).ratio()
        print(s["id"], k, round(sc, 3), d["text"][:80])
        if not best or sc > best[0]: best = (sc, p, d)
    os.replace(best[1], f"{out}/vo/{s['id']}.mp3"); json.dump(best[2], open(f"{out}/vo/{s['id']}.json", "w"), ensure_ascii=False)
