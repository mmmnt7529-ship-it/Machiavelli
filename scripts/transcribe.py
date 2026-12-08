"""Transcribe the song with faster-whisper (large-v3, Arabic, word timestamps) -> data/whisper_raw.json"""
import json, sys, subprocess
import numpy as np
from faster_whisper import WhisperModel
model_name = sys.argv[1] if len(sys.argv) > 1 else "large-v3"
model = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=4)
src = sys.argv[2] if len(sys.argv) > 2 else "audio/layl-w-sahar-remix.mp3"
pcm = np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",src,"-ac","1","-ar","16000","-f","f32le","-"],capture_output=True,check=True).stdout, dtype=np.float32).copy()
segments, info = model.transcribe(pcm, language="ar", word_timestamps=True,
                                  vad_filter=False, beam_size=5, condition_on_previous_text=False,
                                  initial_prompt="أغنية مصرية باللهجة المصرية.")
out = []
for s in segments:
    seg = {"start": s.start, "end": s.end, "text": s.text.strip(),
           "words": [{"start": w.start, "end": w.end, "word": w.word.strip(), "p": w.probability} for w in (s.words or [])]}
    print(f"[{s.start:6.2f}-{s.end:6.2f}] {seg['text']}", flush=True)
    out.append(seg)
json.dump(out, open(f"data/whisper_raw_{model_name}{sys.argv[3] if len(sys.argv) > 3 else ''}.json", "w"), ensure_ascii=False, indent=1)
print("DONE")
