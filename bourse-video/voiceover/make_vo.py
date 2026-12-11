"""Generate the Egyptian-Arabic voiceover per scene with Microsoft Edge neural TTS (ar-EG-ShakirNeural)."""
import json, asyncio, ssl, subprocess, os, sys
import edge_tts, edge_tts.communicate as ec
ca = os.environ.get("SSL_CERT_FILE")
if ca: ec.SSL_CTX = ssl.create_default_context(cafile=ca)
here = os.path.dirname(os.path.abspath(__file__))
sc = json.load(open(os.path.join(here, "scenes_tts.json"), encoding="utf-8"))
only = sys.argv[1:]
VOICE = os.environ.get("VOICE", "ar-EG-ShakirNeural")
async def one(s):
        c = edge_tts.Communicate(s["tts"], VOICE, rate=s.get("rate", os.environ.get("RATE", "+10%")), pitch="-2Hz", boundary="WordBoundary")
        words = []
        with open(os.path.join(here, s["id"] + ".mp3"), "wb") as f:
            async for ch in c.stream():
                if ch["type"] == "audio": f.write(ch["data"])
                elif ch["type"] == "WordBoundary":
                    words.append({"t": round(ch["offset"]/1e7, 3), "d": round(ch["duration"]/1e7, 3), "w": ch["text"]})
        json.dump(words, open(os.path.join(here, s["id"] + ".words.json"), "w", encoding="utf-8"), ensure_ascii=False)
async def main():
    for s in sc:
        if only and s["id"] not in only: continue
        for attempt in range(8):
            try:
                await one(s); break
            except Exception as e:
                print("retry", s["id"], attempt, type(e).__name__); await asyncio.sleep(2 + attempt * 2)
        else:
            raise SystemExit("TTS failed for " + s["id"])
asyncio.run(main())
tot = 0
for s in sc:
    d = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",os.path.join(here, s["id"]+".mp3")]))
    tot += d; print(s["id"], round(d, 2))
print("total", round(tot, 2))
