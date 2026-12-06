# Designs an original Egyptian male voice with ElevenLabs Voice Design (works on the free plan).
import json, base64, urllib.request, os, sys
H = {"Content-Type": "application/json", "xi-api-key": "dummy"}  # real key injected by proxy
def post(url, body):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), H)))
    except urllib.error.HTTPError as e: sys.exit(f"HTTP {e.code}: {e.read().decode()}")
sample = "المؤشر نزل أقل من خمس في المية، طب ليه محفظتك خسرانة أكتر؟ إي جي إكس تلاتين قفل النهارده عند خمسين ألف وتمنمية وعشرة نقطة. خلّيك فاهم الأرقام قبل ما تاخد أي قرار."
d = post("https://api.elevenlabs.io/v1/text-to-voice/design", {
  "voice_description": "A middle-aged Egyptian man from Cairo speaking colloquial Egyptian Arabic. Deep, calm, low-pitched and confident voice, measured pace, like a financial news narrator. Studio quality, close mic, no background noise.",
  "model_id": "eleven_multilingual_ttv_v2", "text": sample, "guidance_scale": 5})
out = os.path.join(os.path.dirname(__file__), "..", "voice_previews"); os.makedirs(out, exist_ok=True)
for i, p in enumerate(d["previews"]):
    open(f"{out}/preview_{i+1}.mp3", "wb").write(base64.b64decode(p["audio_base_64"]))
    print(i+1, p["generated_voice_id"], round(p.get("duration_secs", 0), 1))
json.dump([p["generated_voice_id"] for p in d["previews"]], open(f"{out}/ids.json", "w"))
