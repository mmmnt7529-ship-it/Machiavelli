"""Local speech-to-text (faster-whisper) -> ElevenLabs-shaped json {text, words:[{text,start,end,type}]}.
usage: python3 wstt.py <audio> [model=small]"""
import sys, json, subprocess
import numpy as np
from faster_whisper import WhisperModel
_m = {}
def model(name="small"):
    if name not in _m: _m[name] = WhisperModel(name, device="cpu", compute_type="int8")
    return _m[name]
def pcm(p):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"])
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768
def stt(p, name="small", prompt=None):
    segs, _ = model(name).transcribe(pcm(p), language="ar", word_timestamps=True, beam_size=5, initial_prompt=prompt)
    words = []
    for s in segs:
        for w in s.words or []:
            words.append({"text": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3), "type": "word"})
    return {"text": " ".join(w["text"] for w in words), "words": words}
if __name__ == "__main__":
    print(json.dumps(stt(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "small"), ensure_ascii=False))
