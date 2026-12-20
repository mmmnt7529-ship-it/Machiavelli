import sys, numpy as np, librosa
from faster_whisper import WhisperModel
m = WhisperModel("small", device="cpu", compute_type="int8")
for f in sys.argv[1:]:
    segs, _ = m.transcribe(librosa.load(f, sr=16000)[0].astype(np.float32), language="ar", word_timestamps=True)
    print(f, "=>", " ".join(s.text.strip() for s in segs))
