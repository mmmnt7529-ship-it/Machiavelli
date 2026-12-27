import sys
from faster_whisper import WhisperModel
m=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=4)
s,_=m.transcribe(__import__("scipy.io.wavfile",fromlist=["x"]).read(sys.argv[1])[1].astype("float32")/32768,language="ar",word_timestamps=True,vad_filter=False)
for g in s:
    print("%.2f-%.2f %s"%(g.start,g.end,g.text));print("   "," ".join("%s@%.2f"%(w.word.strip(),w.start) for w in g.words),flush=True)
